const crypto = require("crypto");
const CampusAccessLog = require("../models/CampusAccessLog");
const Attendance = require("../models/Attendance");
const User = require("../models/User");
const Tenant = require("../models/Tenant");
const LeaveRequest = require("../models/LeaveRequest");
const Alert = require("../models/Alert");
const MentorAssignment = require("../models/MentorAssignment");
const JobTracker = require("../utils/jobTracker");
const { resolvePrimaryMentor } = require("./leaveController");
const { publishAlertCreated } = require("../events/publishers");
const { getRolePermissions } = require("../middleware/permission");
const cache = require("../middleware/cache");
const logger = require("../utils/logger");

const PASS_SECRET = process.env.JWT_SECRET || "attendease-campus-pass-hmac-secret";

/**
 * ─── HELPER: GENERATE DYNAMIC ROLLING HMAC TOKEN ───
 */
function createPassToken(studentId, tenantId) {
  const payload = {
    sid: studentId.toString(),
    tid: tenantId.toString(),
    ts: Date.now(),
    nonce: crypto.randomBytes(4).toString("hex"),
  };
  const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const hmac = crypto
    .createHmac("sha256", PASS_SECRET)
    .update(`${payloadStr}.${tenantId}`)
    .digest("base64url");
  return `${payloadStr}.${hmac}`;
}

/**
 * ─── HELPER: VERIFY DYNAMIC ROLLING HMAC TOKEN ───
 */
function verifyPassToken(token, expectedTenantId, maxValiditySec = 30) {
  if (!token || typeof token !== "string") {
    return { valid: false, message: "Token missing or malformed." };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, message: "Invalid pass token format." };
  }

  const [payloadStr, providedHmac] = parts;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadStr, "base64url").toString("utf8"));
  } catch (err) {
    return { valid: false, message: "Failed to decode pass token payload." };
  }

  if (payload.tid !== expectedTenantId.toString()) {
    return { valid: false, message: "Token does not belong to this institution." };
  }

  const expectedHmac = crypto
    .createHmac("sha256", PASS_SECRET)
    .update(`${payloadStr}.${expectedTenantId}`)
    .digest("base64url");

  // Constant-time comparison to prevent timing attacks
  const bufA = Buffer.from(providedHmac);
  const bufB = Buffer.from(expectedHmac);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { valid: false, message: "Cryptographic signature mismatch. Pass token may be tampered." };
  }

  // Token age verification (with generous 15-second clock skew margin)
  const ageSec = (Date.now() - payload.ts) / 1000;
  if (ageSec > maxValiditySec + 15) {
    return { valid: false, expired: true, message: "Pass token expired. Please refresh your dynamic QR code." };
  }

  return { valid: true, payload };
}

/**
 * ─── STUDENT: GET MY DYNAMIC ROLLING PASS ───
 * GET /api/campus-access/my-pass
 */
exports.getMyPass = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?._id;

    const tenant = await Tenant.findById(tenantId).select("settings.campusAccess name");
    const campusConfig = tenant?.settings?.campusAccess || {};

    if (campusConfig.enabled === false) {
      return res.status(200).json({
        success: true,
        enabled: false,
        message: "Campus turnstile and gate pass system is currently disabled by institution administration.",
      });
    }

    const userDoc = await User.findById(userId).select("name rollNo role avatar avatarStatus avatarRejectionReason");
    if (!userDoc) {
      return res.status(404).json({ success: false, message: "User profile not found." });
    }

    // Optional Faculty Gate Access:
    if (userDoc.role === "teacher" && !campusConfig.trackFacultyGateAccess) {
      return res.status(200).json({
        success: true,
        enabled: false,
        message: "Faculty campus turnstile tracking is currently disabled.",
      });
    }

    // Strict Photo ID Verification Policy for Students:
    if (userDoc.role === "student" && userDoc.avatarStatus !== "verified") {
      return res.status(200).json({
        success: true,
        enabled: true,
        photoBlocked: true,
        avatarStatus: userDoc.avatarStatus || "none",
        avatar: userDoc.avatar || null,
        rejectionReason: userDoc.avatarRejectionReason || null,
        message:
          userDoc.avatarStatus === "pending"
            ? "Your uploaded photo ID is currently pending verification by your section mentor or administrator."
            : userDoc.avatarStatus === "rejected"
            ? `Your uploaded photo ID was rejected: "${userDoc.avatarRejectionReason || "Please upload a clearer passport-style portrait"}". Please upload a new photo in Profile.`
            : "Official Photo ID Required: Please upload your formal campus portrait in Profile to activate your turnstile gate pass.",
      });
    }

    const validitySec = campusConfig.passValiditySeconds || 30;
    const token = createPassToken(userId, tenantId);

    // Fetch today's ingress status
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const todayLogs = await CampusAccessLog.find({
      tenantId,
      studentId: userId,
      timestamp: { $gte: startOfToday },
    }).sort({ timestamp: -1 });

    const firstIn = todayLogs.slice().reverse().find((l) => l.direction === "IN");
    const lastLog = todayLogs[0];
    const isOnCampus = lastLog ? lastLog.direction === "IN" : false;

    return res.status(200).json({
      success: true,
      enabled: true,
      photoBlocked: false,
      data: {
        token,
        expiresIn: validitySec,
        serverTime: Date.now(),
        todayStatus: {
          isOnCampus,
          firstInTime: firstIn ? firstIn.timestamp : null,
          lastLogTime: lastLog ? lastLog.timestamp : null,
          lastDirection: lastLog ? lastLog.direction : null,
          lastGateId: lastLog ? lastLog.gateId : null,
          totalScansToday: todayLogs.length,
        },
      },
    });
  } catch (error) {
    logger.error("Error in getMyPass", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to generate dynamic campus pass." });
  }
};

/**
 * ─── SCANNER / GATE KIOSK: SCAN & LOG PASS ───
 * POST /api/campus-access/scan
 * Accessible by users with 'campus_access:scan' permission, or admin / super_admin
 */
exports.scanPass = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { token, gateId = "Main Campus Ingress Gate", direction = "IN", overridePassback = false } = req.body;

    if (!token) {
      return res.status(400).json({ success: false, message: "Pass token is required." });
    }

    const tenant = await Tenant.findById(tenantId).select("settings.campusAccess");
    const campusConfig = tenant?.settings?.campusAccess || {};

    if (campusConfig.enabled === false) {
      return res.status(403).json({
        success: false,
        message: "Campus turnstile pass system is disabled for this institution.",
      });
    }

    const validitySec = campusConfig.passValiditySeconds || 30;
    const verification = verifyPassToken(token, tenantId, validitySec);

    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        expired: verification.expired || false,
        message: verification.message,
      });
    }

    const { sid: studentId } = verification.payload;

    // Verify student or faculty exists and belongs to this tenant
    const student = await User.findOne({ _id: studentId, tenantId, role: { $in: ["student", "teacher"] } })
      .select("name rollNo role courseId courseName branch semester section avatar avatarStatus email phone")
      .populate("courseId", "courseName courseCode");

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Profile not found or user is not registered in this institution.",
      });
    }

    // Strict Photo ID Verification Policy for Students:
    // A student MUST have an official photo ID approved by their section mentor or admin.
    if (student.role === "student" && (!student.avatar || student.avatarStatus !== "verified")) {
      await CampusAccessLog.create({
        tenantId,
        studentId: student._id,
        gateId: gateId || "Main Campus Ingress Gate",
        direction: direction === "OUT" ? "OUT" : "IN",
        timestamp: new Date(),
        scanMethod: "dynamic_qr",
        verifiedBy: req.user._id,
        status: "denied",
        notes: `Turnstile access denied: Official photo ID missing or pending verification (status: ${student.avatarStatus || "none"})`,
      });

      return res.status(403).json({
        success: false,
        code: "PHOTO_NOT_VERIFIED",
        access: "DENIED",
        message: "Access Denied: Student photo ID is unverified or pending mentor approval. Direct student to Mentor Office.",
        student: {
          _id: student._id,
          name: student.name,
          rollNo: student.rollNo,
          role: student.role,
          course: student.courseName || student.courseId?.courseName || student.courseId?.courseCode || "N/A",
          branch: student.branch,
          semester: student.semester,
          section: student.section,
          avatar: student.avatar || null,
          avatarStatus: student.avatarStatus || "none",
        },
      });
    }

    // Check Anti-Passback & Cooldown
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const lastLog = await CampusAccessLog.findOne({
      tenantId,
      studentId,
      timestamp: { $gte: startOfToday },
    }).sort({ timestamp: -1 });

    const cooldownMinutes = campusConfig.cooldownMinutes || 2;
    if (lastLog) {
      const elapsedMinutes = (Date.now() - new Date(lastLog.timestamp).getTime()) / (1000 * 60);

      // Rapid double-tap cooldown protection
      if (lastLog.direction === direction && elapsedMinutes < cooldownMinutes) {
        return res.status(409).json({
          success: false,
          code: "COOLDOWN_ACTIVE",
          message: `Duplicate scan detected. ${direction === "IN" ? "Entry" : "Exit"} was already recorded ${Math.round(elapsedMinutes * 60)}s ago at ${new Date(lastLog.timestamp).toLocaleTimeString()}.`,
          student: {
            name: student.name,
            rollNo: student.rollNo,
            avatar: student.avatar,
          },
        });
      }

      // Anti-Passback check
      if (campusConfig.antiPassback !== false && lastLog.direction === direction) {
        if (!overridePassback) {
          return res.status(409).json({
            success: false,
            code: "ANTI_PASSBACK_VIOLATION",
            allowOverride: true,
            message: `Anti-Passback Alert: Student is already recorded as ${direction === "IN" ? "INSIDE" : "OUTSIDE"} campus since ${new Date(lastLog.timestamp).toLocaleTimeString()}.`,
            student: {
              name: student.name,
              rollNo: student.rollNo,
              avatar: student.avatar,
              course: student.courseName || student.courseId?.courseName || student.courseId?.courseCode || "N/A",
              branch: student.branch,
              semester: student.semester,
              section: student.section,
            },
          });
        }
      }
    }

    const logStatus = overridePassback ? "anti_passback_override" : "granted";
    const accessLog = await CampusAccessLog.create({
      tenantId,
      studentId: student._id,
      gateId: gateId || "Main Campus Ingress Gate",
      direction: direction === "OUT" ? "OUT" : "IN",
      timestamp: new Date(),
      scanMethod: "dynamic_qr",
      verifiedBy: req.user._id,
      status: logStatus,
      notes: overridePassback ? "Manual guard override for anti-passback violation" : "",
    });

    return res.status(200).json({
      success: true,
      access: "GRANTED",
      direction: accessLog.direction,
      timestamp: accessLog.timestamp,
      gateId: accessLog.gateId,
      student: {
        _id: student._id,
        name: student.name,
        rollNo: student.rollNo,
        course: student.courseName || student.courseId?.courseName || student.courseId?.courseCode || "N/A",
        branch: student.branch,
        semester: student.semester,
        section: student.section,
        avatar: student.avatar,
      },
    });
  } catch (error) {
    logger.error("Error in scanPass", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to process campus turnstile scan." });
  }
};

/**
 * ─── TEACHER / ROSTER: GET TODAY'S INGRESS STATUS FOR SECTION STUDENTS ───
 * GET /api/campus-access/today-status?studentIds=id1,id2,id3
 */
exports.getTodayStudentStatus = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { studentIds } = req.query;

    const tenant = await Tenant.findById(tenantId).select("settings.campusAccess");
    const campusConfig = tenant?.settings?.campusAccess || {};

    if (campusConfig.enabled === false) {
      return res.status(200).json({
        success: true,
        enabled: false,
        statusMap: {},
      });
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const query = {
      tenantId,
      timestamp: { $gte: startOfToday },
    };

    if (studentIds) {
      const ids = studentIds.split(",").map((s) => s.trim()).filter(Boolean);
      query.studentId = { $in: ids };
    }

    const logs = await CampusAccessLog.find(query).sort({ timestamp: 1 });

    const statusMap = {};
    for (const log of logs) {
      const sId = log.studentId.toString();
      if (!statusMap[sId]) {
        statusMap[sId] = {
          isOnCampus: log.direction === "IN",
          firstInTime: log.direction === "IN" ? log.timestamp : null,
          lastLogTime: log.timestamp,
          lastDirection: log.direction,
          gateId: log.gateId,
        };
      } else {
        if (!statusMap[sId].firstInTime && log.direction === "IN") {
          statusMap[sId].firstInTime = log.timestamp;
        }
        statusMap[sId].isOnCampus = log.direction === "IN";
        statusMap[sId].lastLogTime = log.timestamp;
        statusMap[sId].lastDirection = log.direction;
        statusMap[sId].gateId = log.gateId;
      }
    }

    return res.status(200).json({
      success: true,
      enabled: true,
      statusMap,
    });
  } catch (error) {
    logger.error("Error in getTodayStudentStatus", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch student ingress status." });
  }
};

/**
 * ─── GATE-VS-CLASSROOM CROSS-CHECK ("ON CAMPUS, MISSING LECTURE") ───
 * Cross-references today's CampusAccessLog IN scans against today's Attendance 'absent' records.
 */
exports.getTruancyAlerts = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { section } = req.query;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const inLogs = await CampusAccessLog.find({
      tenantId,
      direction: "IN",
      timestamp: { $gte: startOfToday },
    })
      .sort({ timestamp: 1 })
      .lean();

    const firstInByStudent = new Map();
    for (const log of inLogs) {
      const sId = String(log.studentId);
      if (!firstInByStudent.has(sId)) {
        firstInByStudent.set(sId, {
          firstInTime: log.timestamp,
          gateId: log.gateId || "Main Campus Ingress Gate",
        });
      }
    }

    const onCampusIds = [...firstInByStudent.keys()];
    if (onCampusIds.length === 0) {
      return res.status(200).json({ success: true, data: [], count: 0 });
    }

    const attQuery = {
      tenantId,
      studentId: { $in: onCampusIds },
      date: { $gte: startOfToday },
      status: "absent",
    };

    if (section) {
      attQuery.section = String(section).trim().toUpperCase();
    }

    if (req.user?.role === "parent" || req.user?.accessMode === "parent") {
      const wardIds = Array.isArray(req.user.wardIds) && req.user.wardIds.length > 0
        ? req.user.wardIds.map(String)
        : [String(req.user.studentId || req.user._id)];
      const filteredOnCampus = onCampusIds.filter((id) => wardIds.includes(id));
      if (filteredOnCampus.length === 0) {
        return res.status(200).json({ success: true, data: [], count: 0 });
      }
      attQuery.studentId = { $in: filteredOnCampus };
    }

    const absences = await Attendance.find(attQuery)
      .populate("studentId", "name rollNo section semester email")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const alerts = absences
      .filter((a) => a.studentId)
      .map((a) => {
        const sId = String(a.studentId._id);
        const gateInfo = firstInByStudent.get(sId) || {};
        return {
          _id: a._id,
          studentId: sId,
          studentName: a.studentId.name || "Student",
          rollNo: a.studentId.rollNo || "",
          section: a.section || a.studentId.section || "",
          gateId: gateInfo.gateId || "Main Campus Ingress Gate",
          firstInTime: gateInfo.firstInTime || null,
          subjectId: a.subjectId,
          subjectName: a.subject?.subjectName || "Lecture",
          subjectCode: a.subject?.subjectCode || "",
          startTime: a.startTime || "",
          endTime: a.endTime || "",
          room: a.room || "",
          date: a.date,
        };
      });

    return res.status(200).json({
      success: true,
      data: alerts,
      count: alerts.length,
    });
  } catch (error) {
    logger.error("Error in getTruancyAlerts", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to cross-check gate vs classroom attendance." });
  }
};

/**
 * ─── ADMIN: GET CAMPUS ACCESS AUDIT LOGS ───
 * GET /api/campus-access/logs
 */
exports.getAccessLogs = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { page = 1, limit = 25, direction, date, search } = req.query;

    const query = { tenantId };

    if (direction) {
      query.direction = direction;
    }

    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(date);
      end.setHours(23, 59, 59, 999);
      query.timestamp = { $gte: start, $lte: end };
    } else {
      // Default to today
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      query.timestamp = { $gte: start };
    }

    if (search) {
      const students = await User.find({
        tenantId,
        role: "student",
        $or: [
          { name: { $regex: search, $options: "i" } },
          { rollNo: { $regex: search, $options: "i" } },
        ],
      }).select("_id");
      query.studentId = { $in: students.map((s) => s._id) };
    }

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const [total, logs] = await Promise.all([
      CampusAccessLog.countDocuments(query),
      CampusAccessLog.find(query)
        .populate("studentId", "name rollNo avatar course branch semester section")
        .populate("verifiedBy", "name email role")
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(parseInt(limit, 10)),
    ]);

    return res.status(200).json({
      success: true,
      data: logs,
      total,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / parseInt(limit, 10)),
    });
  } catch (error) {
    logger.error("Error in getAccessLogs", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch campus access audit logs." });
  }
};

/**
 * ─── GET CAMPUS ACCESS SETTINGS & CONFIGURED GATES ───
 * GET /api/campus-access/settings
 */
exports.getSettings = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const tenant = await Tenant.findById(tenantId).select("settings.campusAccess");
    if (!tenant) {
      return res.status(404).json({ success: false, message: "Tenant not found." });
    }

    const defaultGates = [
      "Main Campus Ingress Gate",
      "North Academic Gate",
      "Library Turnstile Lane",
      "Hostel Perimeter Gate",
    ];

    const currentConfig = tenant.settings?.campusAccess || {};
    const allowedGates = Array.isArray(currentConfig.allowedGates) && currentConfig.allowedGates.length > 0
      ? currentConfig.allowedGates
      : defaultGates;

    return res.status(200).json({
      success: true,
      data: {
        enabled: currentConfig.enabled !== false,
        requireEntryPass: currentConfig.requireEntryPass !== false,
        antiPassback: currentConfig.antiPassback !== false,
        passValiditySeconds: currentConfig.passValiditySeconds || 30,
        cooldownMinutes: currentConfig.cooldownMinutes || 2,
        allowedGates,
        trackFacultyGateAccess: currentConfig.trackFacultyGateAccess === true,
        autoMentorReminder: currentConfig.autoMentorReminder === true,
        consecutiveAbsenceThreshold: currentConfig.consecutiveAbsenceThreshold || 3,
      },
    });
  } catch (error) {
    logger.error("Error in getSettings", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch campus access settings." });
  }
};

/**
 * ─── TENANT ADMIN: TOGGLE / UPDATE CAMPUS ACCESS SETTINGS ───
 * PUT /api/campus-access/settings
 */
exports.updateSettings = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;

    // Permissions check: only admin, super_admin, or users with campus_access:manage/settings:write
    if (req.user?.role === "teacher" && !["admin", "super_admin"].includes(req.user?.role)) {
      const userPermissions = await getRolePermissions(req.user);
      const canManage =
        userPermissions.has("campus_access:manage") ||
        userPermissions.has("settings:write");
      if (!canManage) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to modify institutional campus access policies.",
        });
      }
    }
    const {
      enabled,
      antiPassback,
      passValiditySeconds,
      cooldownMinutes,
      allowedGates,
      trackFacultyGateAccess,
      autoMentorReminder,
      consecutiveAbsenceThreshold,
    } = req.body;

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: "Tenant not found." });
    }

    if (!tenant.settings) {
      tenant.settings = {};
    }
    if (!tenant.settings.campusAccess) {
      tenant.settings.campusAccess = {};
    }

    if (typeof enabled === "boolean") tenant.settings.campusAccess.enabled = enabled;
    if (typeof antiPassback === "boolean") tenant.settings.campusAccess.antiPassback = antiPassback;
    if (typeof passValiditySeconds === "number") tenant.settings.campusAccess.passValiditySeconds = passValiditySeconds;
    if (typeof cooldownMinutes === "number") tenant.settings.campusAccess.cooldownMinutes = cooldownMinutes;
    if (Array.isArray(allowedGates)) tenant.settings.campusAccess.allowedGates = allowedGates;
    if (typeof trackFacultyGateAccess === "boolean") tenant.settings.campusAccess.trackFacultyGateAccess = trackFacultyGateAccess;
    if (typeof autoMentorReminder === "boolean") tenant.settings.campusAccess.autoMentorReminder = autoMentorReminder;
    if (typeof consecutiveAbsenceThreshold === "number") tenant.settings.campusAccess.consecutiveAbsenceThreshold = consecutiveAbsenceThreshold;

    await tenant.save();

    return res.status(200).json({
      success: true,
      message: "Campus turnstile & gate pass settings updated successfully.",
      data: tenant.settings.campusAccess,
    });
  } catch (error) {
    logger.error("Error in updateSettings", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to update campus access settings." });
  }
};

/**
 * ─── PHOTO ID APPROVAL QUEUE (Admin & Section Mentors) ───
 * GET /api/campus-access/photo-approvals
 */
exports.getPhotoApprovals = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { status = "pending", page = 1, limit = 20, search, course, branch, semester, section } = req.query;

    const query = { tenantId, role: "student" };

    if (status && status !== "all") {
      query.avatarStatus = status;
    } else {
      query.avatarStatus = { $in: ["pending", "verified", "rejected"] };
    }

    // Role Scoping for Mentor vs Admin
    if (req.user.role === "teacher" && !["admin", "super_admin"].includes(req.user.role)) {
      const userPermissions = await getRolePermissions(req.user);
      const hasManageAll = userPermissions.has("campus_access:manage");

      if (!hasManageAll) {
        const [mentorAssignments, freshUser] = await Promise.all([
          MentorAssignment.find({
            tenantId,
            teacherId: req.user._id,
            isActive: true,
          }).select("section courseId branch semester").lean(),
          User.findById(req.user._id).select("customRoles").lean(),
        ]);

        const assignedSectionsSet = new Set();
        const cohortConditions = [];

        for (const ma of mentorAssignments) {
          const sec = (ma.section || "").trim().toUpperCase();
          if (sec) {
            assignedSectionsSet.add(sec);
            const cond = { section: sec };
            if (ma.courseId) cond.courseId = ma.courseId;
            if (ma.branch) cond.branch = ma.branch;
            if (ma.semester) cond.semester = Number(ma.semester);
            cohortConditions.push(cond);
          }
        }

        for (const cr of (freshUser?.customRoles || [])) {
          const sec = (cr.section || "").trim().toUpperCase();
          if (sec) {
            assignedSectionsSet.add(sec);
            const cond = { section: sec };
            if (cr.courseId) cond.courseId = cr.courseId;
            if (cr.branch) cond.branch = cr.branch;
            if (cr.semester) cond.semester = Number(cr.semester);
            cohortConditions.push(cond);
          }
        }

        const allSections = Array.from(assignedSectionsSet);

        if (cohortConditions.length === 0) {
          return res.status(200).json({
            success: true,
            isAssignedMentor: false,
            message: "Currently you are assigned under no section, so there is nothing to perform.",
            total: 0,
            page: 1,
            totalPages: 1,
            data: [],
          });
        }

        if (section) {
          const reqSec = section.trim().toUpperCase();
          if (!assignedSectionsSet.has(reqSec)) {
            return res.status(200).json({
              success: true,
              isAssignedMentor: true,
              total: 0,
              page: 1,
              totalPages: 1,
              data: [],
            });
          }
          query.section = reqSec;
          const matching = cohortConditions.filter(c => c.section === reqSec);
          if (matching.length === 1) {
            Object.assign(query, matching[0]);
          } else if (matching.length > 1) {
            query.$or = matching;
          }
        } else if (cohortConditions.length === 1) {
          Object.assign(query, cohortConditions[0]);
        } else {
          query.$or = cohortConditions;
        }
      }
    }

    if (course) query.courseId = course;
    if (branch) query.branch = branch;
    if (semester) query.semester = Number(semester);
    if (section) query.section = section.trim().toUpperCase();

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { rollNo: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const [total, students] = await Promise.all([
      User.countDocuments(query),
      User.find(query)
        .select("name rollNo email avatar avatarStatus avatarVerifiedBy avatarVerifiedAt avatarRejectionReason courseId courseName branch semester section createdAt")
        .populate("avatarVerifiedBy", "name email role")
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(parseInt(limit, 10)),
    ]);

    return res.status(200).json({
      success: true,
      data: students,
      total,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / parseInt(limit, 10)),
    });
  } catch (error) {
    logger.error("Error in getPhotoApprovals", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch student photo approvals." });
  }
};

/**
 * ─── REVIEW STUDENT PHOTO ID (Approve / Reject) ───
 * PUT /api/campus-access/photo-approvals/:studentId
 */
exports.reviewPhotoApproval = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { studentId } = req.params;
    const { action, rejectionReason } = req.body;

    if (!["approve", "reject"].includes(action)) {
      return res.status(400).json({ success: false, message: "Invalid action. Must be 'approve' or 'reject'." });
    }

    const student = await User.findOne({ _id: studentId, tenantId, role: "student" });
    if (!student) {
      return res.status(404).json({ success: false, message: "Student not found." });
    }

    if (action === "approve") {
      student.avatarStatus = "verified";
      student.avatarVerifiedBy = req.user._id;
      student.avatarVerifiedAt = new Date();
      student.avatarRejectionReason = null;
    } else {
      student.avatarStatus = "rejected";
      student.avatarVerifiedBy = req.user._id;
      student.avatarVerifiedAt = new Date();
      student.avatarRejectionReason = rejectionReason || "Photo does not meet institutional portrait guidelines (must be a clear, front-facing passport style photo).";
    }

    await student.save();

    // Notify the student via in-app Alert
    try {
      const photoAlert = await Alert.create({
        tenantId,
        targetUsers: [student._id],
        title: action === "approve" ? "Campus Photo ID Approved" : "Campus Photo ID Rejected",
        message:
          action === "approve"
            ? "Your official campus portrait ID has been verified. Your turnstile gate pass is now active!"
            : `Your uploaded photo ID was rejected: "${student.avatarRejectionReason}". Please upload a compliant portrait in Profile.`,
        type: "system",
        priority: action === "approve" ? "low" : "high",
        actionUrl: "/profile",
        actionLabel: "View Profile",
        metadata: {
          action,
          reviewedBy: req.user._id,
        },
      });
      publishAlertCreated(tenantId, photoAlert);
    } catch (alertErr) {
      logger.warn("Failed to dispatch alert for photo review", { error: alertErr.message });
    }

    return res.status(200).json({
      success: true,
      message: action === "approve" ? "Student photo verified successfully." : "Student photo rejected.",
      data: {
        studentId: student._id,
        avatarStatus: student.avatarStatus,
        avatarRejectionReason: student.avatarRejectionReason,
      },
    });
  } catch (error) {
    logger.error("Error in reviewPhotoApproval", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to review student photo." });
  }
};

/**
 * ─── HIGH-PERFORMANCE COHORT MENTOR RESOLVER ───
 * Loads all active mentor assignments and teacher customRoles for the tenant
 * in 2 concurrent batch queries, returning an O(1) in-memory matcher function.
 * Eliminates N+1 query storms (400-800 queries down to 2).
 */
const buildCohortMentorResolver = async (tenantId) => {
  const [activeMentors, teachersWithRoles] = await Promise.all([
    MentorAssignment.find({ tenantId, isActive: true })
      .populate("teacherId", "name email department designation")
      .lean(),
    User.find({
      tenantId,
      role: "teacher",
      "customRoles.0": { $exists: true },
    }).select("name email department designation customRoles").lean(),
  ]);

  const exactMap = new Map();
  const sectionMap = new Map();

  for (const m of activeMentors) {
    const sec = (m.section || "").trim().toUpperCase();
    const crs = m.courseId ? String(m.courseId) : "";
    const br = (m.branch || "").trim().toUpperCase();
    const sem = m.semester ? String(m.semester) : "";

    if (crs || br || sem) {
      const key = `${crs}_${br}_${sem}_${sec}`;
      if (!exactMap.has(key) || m.isPrimary) {
        exactMap.set(key, m);
      }
    }
    if (sec && (!sectionMap.has(sec) || m.isPrimary)) {
      sectionMap.set(sec, m);
    }
  }

  const customRoleMap = new Map();
  for (const t of teachersWithRoles) {
    for (const cr of t.customRoles || []) {
      const sec = (cr.section || "").trim().toUpperCase();
      const crs = cr.courseId ? String(cr.courseId) : "";
      const br = (cr.branch || "").trim().toUpperCase();
      const sem = cr.semester ? String(cr.semester) : "";

      const mentorDoc = {
        teacherId: {
          _id: t._id,
          name: t.name,
          email: t.email,
          department: t.department,
          designation: t.designation,
        },
        section: sec,
        courseId: cr.courseId || null,
        branch: cr.branch || "",
        semester: cr.semester || null,
        isPrimary: Boolean(cr.isPrimary),
      };

      if (crs || br || sem) {
        const key = `${crs}_${br}_${sem}_${sec}`;
        if (!exactMap.has(key) || cr.isPrimary) {
          exactMap.set(key, mentorDoc);
        }
      }

      if (sec && !customRoleMap.has(sec)) {
        customRoleMap.set(sec, mentorDoc);
      }
    }
  }

  return (student) => {
    const sec = (student.section || "").trim().toUpperCase();
    const sCid = student.courseId ? String(student.courseId._id || student.courseId) : (student.course ? String(student.course) : "");
    const br = (typeof student.branch === 'object' ? student.branch.code || student.branch.name : String(student.branch || "")).trim().toUpperCase();
    const sem = student.semester ? String(student.semester) : "";

    const exactKey = `${sCid}_${br}_${sem}_${sec}`;
    if (exactMap.has(exactKey)) return exactMap.get(exactKey);
    if (customRoleMap.has(sec)) return customRoleMap.get(sec);
    if (sectionMap.has(sec)) return sectionMap.get(sec);
    return null;
  };
};

/**
 * ─── TRUANCY / 3-DAY CAMPUS ABSENCE ANOMALY ENGINE ───
 * GET /api/campus-access/absence-anomalies
 */
exports.getAbsenceAnomalies = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const tenant = await Tenant.findById(tenantId).select("settings.campusAccess");
    const thresholdDays = tenant?.settings?.campusAccess?.consecutiveAbsenceThreshold || 3;
    const { course, branch, semester, section, status = "all", page, limit } = req.query;

    const now = new Date();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - thresholdDays);
    cutoffDate.setHours(0, 0, 0, 0);

    const studentQuery = { tenantId, role: "student", isActive: { $ne: false } };
    if (course) studentQuery.courseId = course;
    if (branch) studentQuery.branch = branch;
    if (semester) studentQuery.semester = Number(semester);
    if (section) studentQuery.section = section.trim().toUpperCase();

    let isAssignedMentor = true;
    let hasManagePermission = false;
    let teacherAssignedSections = [];

    // Role Scoping for Teacher POV:
    // If user is a teacher without organization-wide campus_access:manage permission,
    // restrict view ONLY to cohorts/sections where they are assigned as mentor.
    if (req.user?.role === "teacher" && !["admin", "super_admin"].includes(req.user?.role)) {
      const userPermissions = await getRolePermissions(req.user);
      hasManagePermission = userPermissions.has("campus_access:manage");

      if (!hasManagePermission) {
        const [mentorAssignments, freshUser] = await Promise.all([
          MentorAssignment.find({
            tenantId,
            teacherId: req.user._id,
            isActive: true,
          }).select("section courseId branch semester").lean(),
          User.findById(req.user._id).select("customRoles").lean(),
        ]);

        const assignedSectionsSet = new Set();
        const cohortConditions = [];

        for (const ma of mentorAssignments) {
          const sec = (ma.section || "").trim().toUpperCase();
          if (sec) {
            assignedSectionsSet.add(sec);
            const cond = { section: sec };
            if (ma.courseId) cond.courseId = ma.courseId;
            if (ma.branch) cond.branch = ma.branch;
            if (ma.semester) cond.semester = Number(ma.semester);
            cohortConditions.push(cond);
          }
        }

        for (const cr of (freshUser?.customRoles || [])) {
          const sec = (cr.section || "").trim().toUpperCase();
          if (sec) {
            assignedSectionsSet.add(sec);
            const cond = { section: sec };
            if (cr.courseId) cond.courseId = cr.courseId;
            if (cr.branch) cond.branch = cr.branch;
            if (cr.semester) cond.semester = Number(cr.semester);
            cohortConditions.push(cond);
          }
        }

        teacherAssignedSections = Array.from(assignedSectionsSet);

        // If teacher is NOT assigned to ANY mentor cohort/section:
        if (cohortConditions.length === 0) {
          return res.status(200).json({
            success: true,
            thresholdDays,
            count: 0,
            isAssignedMentor: false,
            hasManagePermission: false,
            message: "Currently you are assigned under no section, so there is nothing to perform.",
            pagination: { page: 1, limit: 25, total: 0, pages: 1 },
            data: [],
          });
        }

        // If a specific section filter was requested
        if (section) {
          const reqSec = section.trim().toUpperCase();
          if (!assignedSectionsSet.has(reqSec)) {
            return res.status(200).json({
              success: true,
              thresholdDays,
              count: 0,
              isAssignedMentor: true,
              hasManagePermission: false,
              assignedSections: teacherAssignedSections,
              pagination: { page: 1, limit: 25, total: 0, pages: 1 },
              data: [],
            });
          }
          studentQuery.section = reqSec;
          const matching = cohortConditions.filter(c => c.section === reqSec);
          if (matching.length === 1) {
            Object.assign(studentQuery, matching[0]);
          } else if (matching.length > 1) {
            studentQuery.$or = matching;
          }
        } else if (cohortConditions.length === 1) {
          Object.assign(studentQuery, cohortConditions[0]);
        } else {
          studentQuery.$or = cohortConditions;
        }
      } else {
        isAssignedMentor = true;
      }
    } else {
      hasManagePermission = true;
    }

    // Fetch students
    const students = await User.find(studentQuery)
      .select("name rollNo email avatar avatarStatus courseId courseName branch semester section")
      .lean();

    if (!students.length) {
      return res.status(200).json({
        success: true,
        thresholdDays,
        count: 0,
        isAssignedMentor,
        hasManagePermission,
        assignedSections: teacherAssignedSections,
        pagination: { page: 1, limit: 25, total: 0, pages: 1 },
        data: [],
      });
    }

    const studentIds = students.map((s) => s._id);

    // Find any "IN" access logs within the threshold period
    const recentLogs = await CampusAccessLog.find({
      tenantId,
      studentId: { $in: studentIds },
      direction: "IN",
      timestamp: { $gte: cutoffDate },
      status: { $in: ["granted", "anti_passback_override"] },
    }).select("studentId timestamp").lean();

    const studentsWithRecentEntry = new Set(recentLogs.map((l) => l.studentId.toString()));

    // Students with NO entry in the threshold period
    const absentStudents = students.filter((s) => !studentsWithRecentEntry.has(s._id.toString()));

    if (!absentStudents.length) {
      return res.status(200).json({
        success: true,
        thresholdDays,
        count: 0,
        isAssignedMentor,
        hasManagePermission,
        assignedSections: teacherAssignedSections,
        pagination: { page: 1, limit: 25, total: 0, pages: 1 },
        data: [],
      });
    }

    const absentStudentIds = absentStudents.map((s) => s._id);

    // Cross-reference with LeaveRequest collection for approved leaves covering this period
    const approvedLeaves = await LeaveRequest.find({
      tenantId,
      student: { $in: absentStudentIds },
      status: "Approved",
      startDate: { $lte: now },
      endDate: { $gte: cutoffDate },
    }).select("student leaveType reason startDate endDate").lean();

    const leaveMap = new Map();
    approvedLeaves.forEach((lv) => {
      leaveMap.set(lv.student.toString(), lv);
    });

    // Resolve assigned mentor for each absent student via batch cohort resolver
    const resolveMentor = await buildCohortMentorResolver(tenantId);

    const enrichedResults = absentStudents.map((student) => {
      const approvedLeave = leaveMap.get(student._id.toString());
      const hasApprovedLeave = Boolean(approvedLeave);
      const mentor = resolveMentor(student);

      return {
        student: {
          _id: student._id,
          name: student.name,
          rollNo: student.rollNo,
          email: student.email,
          avatar: student.avatar,
          avatarStatus: student.avatarStatus,
          course: student.course,
          branch: student.branch,
          semester: student.semester,
          section: student.section,
        },
        consecutiveDaysAbsent: thresholdDays,
        hasApprovedLeave,
        leaveDetails: approvedLeave
          ? {
              leaveType: approvedLeave.leaveType,
              reason: approvedLeave.reason,
              startDate: approvedLeave.startDate,
              endDate: approvedLeave.endDate,
            }
          : null,
        assignedMentor: mentor
          ? {
              _id: mentor.teacherId?._id || mentor.teacherId,
              name: mentor.teacherId?.name || "Assigned Section Mentor",
              email: mentor.teacherId?.email || null,
              department: mentor.teacherId?.department || null,
            }
          : null,
      };
    });

    let filtered = enrichedResults;
    if (status === "unexcused") {
      filtered = enrichedResults.filter((item) => !item.hasApprovedLeave);
    } else if (status === "excused") {
      filtered = enrichedResults.filter((item) => item.hasApprovedLeave);
    }

    const total = filtered.length;
    const isPaginated = page !== undefined;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 25));

    const paginated = isPaginated
      ? filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum)
      : filtered;

    return res.status(200).json({
      success: true,
      thresholdDays,
      count: total,
      isAssignedMentor,
      hasManagePermission,
      assignedSections: teacherAssignedSections,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum) || 1,
      },
      data: paginated,
    });
  } catch (error) {
    logger.error("Error in getAbsenceAnomalies", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to evaluate absence anomalies." });
  }
};

/**
 * ─── DISPATCH REMINDER / ALERT TO ASSIGNED MENTOR ───
 * POST /api/campus-access/absence-anomalies/alert-mentor
 */
exports.alertMentor = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { studentId, studentIds, customNotes } = req.body;

    const targets = Array.isArray(studentIds) && studentIds.length > 0 ? studentIds : studentId ? [studentId] : [];

    if (!targets.length) {
      return res.status(400).json({ success: false, message: "Please specify studentId or studentIds." });
    }

    const students = await User.find({ _id: { $in: targets }, tenantId, role: "student" })
      .select("name rollNo section course branch semester")
      .lean();

    // Permission Enforcement for Teacher POV:
    // A teacher cannot dispatch alerts unless they possess desired role permissions (alerts:create or alerts:manage).
    // Furthermore, unless they have campus_access:manage, they can only alert for their assigned mentor cohorts.
    if (req.user?.role === "teacher" && !["admin", "super_admin"].includes(req.user?.role)) {
      const userPermissions = await getRolePermissions(req.user);
      const canDispatchAlerts =
        userPermissions.has("alerts:create") ||
        userPermissions.has("alerts:manage") ||
        userPermissions.has("campus_access:manage");

      if (!canDispatchAlerts) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to dispatch truancy alerts. (Requires 'alerts:create' or 'alerts:manage' permission).",
        });
      }

      // If teacher lacks organization-wide campus_access:manage, ensure all target students are in their assigned section
      if (!userPermissions.has("campus_access:manage")) {
        const [mentorAssignments, freshUser] = await Promise.all([
          MentorAssignment.find({
            tenantId,
            teacherId: req.user._id,
            isActive: true,
          }).select("section").lean(),
          User.findById(req.user._id).select("customRoles").lean(),
        ]);

        const allowedSections = new Set([
          ...mentorAssignments.map((m) => (m.section || "").trim().toUpperCase()),
          ...(freshUser?.customRoles || []).map((cr) => (cr.section || "").trim().toUpperCase()),
        ].filter(Boolean));

        const unauthorized = students.filter(
          (s) => !allowedSections.has((s.section || "").trim().toUpperCase())
        );

        if (unauthorized.length > 0) {
          return res.status(403).json({
            success: false,
            message: `You can only dispatch alerts for students under your assigned mentorship section. (${unauthorized.length} student(s) belong to outside cohorts).`,
          });
        }
      }
    }

    const resolveMentor = await buildCohortMentorResolver(tenantId);
    let alertsSent = 0;
    const mentorMap = new Map();

    for (const student of students) {
      const mentor = resolveMentor(student);

      const mentorTeacherId = mentor?.teacherId?._id || mentor?.teacherId;
      if (mentorTeacherId) {
        if (!mentorMap.has(mentorTeacherId.toString())) {
          mentorMap.set(mentorTeacherId.toString(), []);
        }
        mentorMap.get(mentorTeacherId.toString()).push(student);
      }
    }

    const totalMentors = mentorMap.size;
    let job = null;
    if (totalMentors > 1 || students.length > 5) {
      job = await JobTracker.createJob({
        tenantId,
        userId: req.user?._id,
        type: "mentor_alert_dispatch",
        title: `Notifying ${totalMentors} Mentors for Truancy (${students.length} students)`,
        total: totalMentors,
        metadata: { studentCount: students.length, mentorCount: totalMentors },
      });
    }

    let processedMentors = 0;
    for (const [mentorId, studentList] of mentorMap.entries()) {
      let studentSummary = "";
      if (studentList.length === 1) {
        studentSummary = `${studentList[0].name} (${studentList[0].rollNo || studentList[0].section})`;
      } else if (studentList.length <= 4) {
        studentSummary = studentList.map((s) => `${s.name} (${s.rollNo || s.section})`).join(", ");
      } else {
        const preview = studentList.slice(0, 3).map((s) => `${s.name} (${s.rollNo || s.section})`).join(", ");
        studentSummary = `${studentList.length} students (including ${preview}, and ${studentList.length - 3} others)`;
      }

      const noteText = customNotes ? ` Note: ${customNotes}` : "";
      let fullMessage = `The following student(s) under your mentorship have missed 3+ consecutive days of campus entry without approved leave: ${studentSummary}.${noteText}`;
      if (fullMessage.length > 3900) {
        fullMessage = fullMessage.substring(0, 3890) + "...";
      }

      const truancyAlert = await Alert.create({
        tenantId,
        targetUsers: [mentorId],
        title: "Truancy Escalation: Consecutive Campus Absence",
        message: fullMessage,
        type: "absence_escalation",
        priority: "high",
        actionUrl: "/mentor/cohort",
        actionLabel: "Investigate Anomaly",
        metadata: {
          escalatedBy: req.user._id,
          studentIds: studentList.map((s) => s._id),
          totalStudentsCount: studentList.length,
          previewStudents: studentList.slice(0, 10).map((s) => ({
            name: s.name,
            rollNo: s.rollNo,
            section: s.section,
          })),
        },
      });
      publishAlertCreated(tenantId, truancyAlert);
      alertsSent += studentList.length;
      processedMentors += 1;

      if (job) {
        await JobTracker.updateJobProgress(job.jobId, {
          current: processedMentors,
          total: totalMentors,
          message: `Notified mentor ${processedMentors} of ${totalMentors}...`,
        });
      }
    }

    if (job) {
      await JobTracker.completeJob(job.jobId, {
        result: { alertsSent, totalMentors },
        message: `Successfully notified assigned mentors for ${alertsSent} student(s).`,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Successfully notified assigned mentors for ${alertsSent} student(s).`,
      alertsSent,
      jobId: job?.jobId || null,
    });
  } catch (error) {
    logger.error("Error in alertMentor", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to dispatch mentor alert." });
  }
};

/**
 * ─── DISPATCH NOTIFICATION TO STUDENT'S GUARDIAN ───
 * POST /api/campus-access/absence-anomalies/notify-guardian
 */
exports.notifyGuardian = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { studentId, customMessage, channels = ["email", "in_app"] } = req.body;

    if (!studentId) {
      return res.status(400).json({ success: false, message: "studentId is required." });
    }

    const student = await User.findOne({ _id: studentId, tenantId, role: "student" })
      .select("name rollNo section courseId branch semester parentName parentPhone parentEmail")
      .lean();

    if (!student) {
      return res.status(404).json({ success: false, message: "Student record not found." });
    }

    // Role Scoping for Teacher POV:
    if (req.user?.role === "teacher" && !["admin", "super_admin"].includes(req.user?.role)) {
      const userPermissions = await getRolePermissions(req.user);
      const canManageAll = userPermissions.has("campus_access:manage");

      if (!canManageAll) {
        const [mentorAssignments, freshUser] = await Promise.all([
          MentorAssignment.find({
            tenantId,
            teacherId: req.user._id,
            isActive: true,
          }).select("section courseId branch semester").lean(),
          User.findById(req.user._id).select("customRoles").lean(),
        ]);

        const allowedConditions = [];
        for (const ma of mentorAssignments) {
          const sec = (ma.section || "").trim().toUpperCase();
          if (sec) {
            const cond = { section: sec };
            if (ma.courseId) cond.courseId = ma.courseId;
            if (ma.branch) cond.branch = ma.branch;
            if (ma.semester) cond.semester = Number(ma.semester);
            allowedConditions.push(cond);
          }
        }
        for (const cr of (freshUser?.customRoles || [])) {
          const sec = (cr.section || "").trim().toUpperCase();
          if (sec) {
            const cond = { section: sec };
            if (cr.courseId) cond.courseId = cr.courseId;
            if (cr.branch) cond.branch = cr.branch;
            if (cr.semester) cond.semester = Number(cr.semester);
            allowedConditions.push(cond);
          }
        }

        const isAuthorized = allowedConditions.some((c) => {
          if (c.section && c.section !== (student.section || "").trim().toUpperCase()) return false;
          if (c.courseId && student.courseId && String(c.courseId) !== String(student.courseId)) return false;
          if (c.semester && student.semester && Number(c.semester) !== Number(student.semester)) return false;
          return true;
        });

        if (!isAuthorized) {
          return res.status(403).json({
            success: false,
            message: "You can only notify guardians of students under your assigned section mentorship.",
          });
        }
      }
    }

    const guardianName = student.parentName || "Parent / Guardian";
    const guardianEmail = student.parentEmail;
    const guardianPhone = student.parentPhone;

    const noticeMessage =
      customMessage?.trim() ||
      `Dear ${guardianName}, your ward ${student.name} (${student.rollNo || student.section}) has been recorded absent from campus for 3 or more consecutive instructional days without approved leave. Please contact the institution or provide an explanation.`;

    // 1. Create an Alert record targeted to student & parent
    const alertRecord = await Alert.create({
      tenantId,
      targetUsers: [student._id],
      title: "Consecutive Absence Notice to Guardian",
      message: noticeMessage,
      type: "absence_escalation",
      priority: "high",
      createdBy: req.user._id,
      metadata: {
        action: "guardian_notification",
        studentId: student._id,
        studentName: student.name,
        rollNo: student.rollNo,
        guardianName,
        guardianPhone,
        guardianEmail,
        dispatchedBy: req.user.name || "Section Mentor",
        dispatchedAt: new Date(),
        channels,
      },
    });

    if (publishAlertCreated) {
      publishAlertCreated(tenantId, alertRecord);
    }

    // 2. Dispatch email if parent email exists
    let emailDispatched = false;
    if (guardianEmail) {
      try {
        const { sendMail } = require("../utils/emailService");
        await sendMail({
          to: guardianEmail,
          subject: `AttendEase Attendance Alert: Consecutive Campus Absence - ${student.name}`,
          text: noticeMessage,
          html: `<div style="font-family:sans-serif;line-height:1.6;color:#1e293b;max-width:600px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
            <h2 style="color:#e11d48;margin-top:0;">Attendance Warning Alert</h2>
            <p>Dear ${guardianName},</p>
            <p>${noticeMessage}</p>
            <div style="background:#f8fafc;padding:12px;border-radius:8px;margin:16px 0;font-size:13px;">
              <strong>Student:</strong> ${student.name} (${student.rollNo || "N/A"})<br/>
              <strong>Section:</strong> ${student.section}<br/>
              <strong>Reported by Mentor:</strong> ${req.user.name || "Academic Section Mentor"}
            </div>
            <p style="font-size:12px;color:#64748b;">This is an automated safety and academic monitoring notification from AttendEase.</p>
          </div>`,
          tenantId,
        });
        emailDispatched = true;
      } catch (err) {
        logger.warn("Failed to dispatch guardian email:", { error: err.message, studentId: student._id });
      }
    }

    return res.status(200).json({
      success: true,
      message: `Guardian notice dispatched for ${student.name}.${emailDispatched ? " Email sent to " + guardianEmail : ""}`,
      guardianDetails: {
        parentName: guardianName,
        parentPhone: guardianPhone || null,
        parentEmail: guardianEmail || null,
        emailDispatched,
      },
    });
  } catch (error) {
    logger.error("Error in notifyGuardian", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to dispatch guardian notice." });
  }
};

/**
 * ─── LOG MENTOR INTERVENTION REMARK ───
 * POST /api/campus-access/absence-anomalies/log-intervention
 */
exports.logIntervention = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { studentId, remark, status = "mentor_contacted" } = req.body;

    if (!studentId || !remark?.trim()) {
      return res.status(400).json({ success: false, message: "studentId and a remark are required." });
    }

    const student = await User.findOne({ _id: studentId, tenantId, role: "student" })
      .select("name rollNo section courseId branch semester")
      .lean();

    if (!student) {
      return res.status(404).json({ success: false, message: "Student record not found." });
    }

    // Role Scoping for Teacher POV:
    if (req.user?.role === "teacher" && !["admin", "super_admin"].includes(req.user?.role)) {
      const userPermissions = await getRolePermissions(req.user);
      const canManageAll = userPermissions.has("campus_access:manage");

      if (!canManageAll) {
        const [mentorAssignments, freshUser] = await Promise.all([
          MentorAssignment.find({
            tenantId,
            teacherId: req.user._id,
            isActive: true,
          }).select("section courseId branch semester").lean(),
          User.findById(req.user._id).select("customRoles").lean(),
        ]);

        const allowedConditions = [];
        for (const ma of mentorAssignments) {
          const sec = (ma.section || "").trim().toUpperCase();
          if (sec) {
            const cond = { section: sec };
            if (ma.courseId) cond.courseId = ma.courseId;
            if (ma.branch) cond.branch = ma.branch;
            if (ma.semester) cond.semester = Number(ma.semester);
            allowedConditions.push(cond);
          }
        }
        for (const cr of (freshUser?.customRoles || [])) {
          const sec = (cr.section || "").trim().toUpperCase();
          if (sec) {
            const cond = { section: sec };
            if (cr.courseId) cond.courseId = cr.courseId;
            if (cr.branch) cond.branch = cr.branch;
            if (cr.semester) cond.semester = Number(cr.semester);
            allowedConditions.push(cond);
          }
        }

        const isAuthorized = allowedConditions.some((c) => {
          if (c.section && c.section !== (student.section || "").trim().toUpperCase()) return false;
          if (c.courseId && student.courseId && String(c.courseId) !== String(student.courseId)) return false;
          if (c.semester && student.semester && Number(c.semester) !== Number(student.semester)) return false;
          return true;
        });

        if (!isAuthorized) {
          return res.status(403).json({
            success: false,
            message: "You can only record intervention remarks for students in your assigned mentorship cohort.",
          });
        }
      }
    }

    // Save intervention remark into Alert as audit record
    const interventionAlert = await Alert.create({
      tenantId,
      targetUsers: [student._id, req.user._id],
      title: "Mentor Truancy Intervention Recorded",
      message: `Mentor Remark for ${student.name} (${student.rollNo || student.section}): ${remark.trim()}`,
      type: "attendance_warning",
      priority: "normal",
      createdBy: req.user._id,
      metadata: {
        action: "mentor_intervention",
        studentId: student._id,
        studentName: student.name,
        rollNo: student.rollNo,
        section: student.section,
        remark: remark.trim(),
        status,
        mentorName: req.user.name || "Assigned Mentor",
        mentorId: req.user._id,
        recordedAt: new Date(),
      },
    });

    return res.status(200).json({
      success: true,
      message: `Intervention remark recorded for ${student.name}.`,
      interventionId: interventionAlert._id,
    });
  } catch (error) {
    logger.error("Error in logIntervention", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to record mentor intervention." });
  }
};

/**
 * ─── BATCH NOTIFY GUARDIANS FOR UNEXCUSED ANOMALIES ───
 * POST /api/campus-access/absence-anomalies/notify-guardians-bulk
 */
exports.notifyGuardiansBulk = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { studentIds, customMessage } = req.body;

    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({ success: false, message: "studentIds array is required." });
    }

    const students = await User.find({ _id: { $in: studentIds }, tenantId, role: "student" })
      .select("name rollNo section courseId branch semester parentName parentPhone parentEmail")
      .lean();

    if (req.user?.role === "teacher" && !["admin", "super_admin"].includes(req.user?.role)) {
      const userPermissions = await getRolePermissions(req.user);
      const canManageAll = userPermissions.has("campus_access:manage");

      if (!canManageAll) {
        const [mentorAssignments, freshUser] = await Promise.all([
          MentorAssignment.find({ tenantId, teacherId: req.user._id, isActive: true }).select("section courseId branch semester").lean(),
          User.findById(req.user._id).select("customRoles").lean(),
        ]);

        const allowedConditions = [];
        for (const ma of mentorAssignments) {
          const sec = (ma.section || "").trim().toUpperCase();
          if (sec) {
            const cond = { section: sec };
            if (ma.courseId) cond.courseId = ma.courseId;
            if (ma.branch) cond.branch = ma.branch;
            if (ma.semester) cond.semester = Number(ma.semester);
            allowedConditions.push(cond);
          }
        }
        for (const cr of (freshUser?.customRoles || [])) {
          const sec = (cr.section || "").trim().toUpperCase();
          if (sec) {
            const cond = { section: sec };
            if (cr.courseId) cond.courseId = cr.courseId;
            if (cr.branch) cond.branch = cr.branch;
            if (cr.semester) cond.semester = Number(cr.semester);
            allowedConditions.push(cond);
          }
        }

        const isAuthorizedForStudent = (s) => allowedConditions.some((c) => {
          if (c.section && c.section !== (s.section || "").trim().toUpperCase()) return false;
          if (c.courseId && s.courseId && String(c.courseId) !== String(s.courseId)) return false;
          if (c.semester && s.semester && Number(c.semester) !== Number(s.semester)) return false;
          return true;
        });

        const unauthorized = students.filter((s) => !isAuthorizedForStudent(s));
        if (unauthorized.length > 0) {
          return res.status(403).json({
            success: false,
            message: `You can only notify guardians for students under your assigned mentorship (${unauthorized.length} student(s) belong to outside cohorts).`,
          });
        }
      }
    }

    let sentCount = 0;
    const { sendMail } = require("../utils/emailService");

    for (const student of students) {
      const guardianName = student.parentName || "Parent / Guardian";
      const guardianEmail = student.parentEmail;
      const noticeMessage = customMessage?.trim() ||
        `Dear ${guardianName}, your ward ${student.name} (${student.rollNo || student.section}) has been recorded absent from campus for 3 or more consecutive instructional days without approved leave. Please contact the institution or verify their attendance.`;

      const alertRecord = await Alert.create({
        tenantId,
        targetUsers: [student._id],
        title: "Consecutive Absence Notice to Guardian",
        message: noticeMessage,
        type: "absence_escalation",
        priority: "high",
        createdBy: req.user._id,
        metadata: {
          action: "guardian_notification",
          studentId: student._id,
          studentName: student.name,
          rollNo: student.rollNo,
          guardianName,
          guardianPhone: student.parentPhone,
          guardianEmail,
          dispatchedBy: req.user.name || "Section Mentor",
          dispatchedAt: new Date(),
        },
      });

      if (publishAlertCreated) {
        publishAlertCreated(tenantId, alertRecord);
      }

      if (guardianEmail) {
        try {
          await sendMail({
            to: guardianEmail,
            subject: `AttendEase Attendance Alert: Consecutive Campus Absence - ${student.name}`,
            text: noticeMessage,
            html: `<div style="font-family:sans-serif;line-height:1.6;color:#1e293b;max-width:600px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
              <h2 style="color:#e11d48;margin-top:0;">Attendance Warning Alert</h2>
              <p>Dear ${guardianName},</p>
              <p>${noticeMessage}</p>
              <div style="background:#f8fafc;padding:12px;border-radius:8px;margin:16px 0;font-size:13px;">
                <strong>Student:</strong> ${student.name} (${student.rollNo || "N/A"})<br/>
                <strong>Section:</strong> ${student.section}<br/>
                <strong>Reported by Mentor:</strong> ${req.user.name || "Academic Section Mentor"}
              </div>
              <p style="font-size:12px;color:#64748b;">This is an automated safety and academic monitoring notification from AttendEase.</p>
            </div>`,
            tenantId,
          });
        } catch (e) {
          // non-blocking
        }
      }
      sentCount++;
    }

    return res.status(200).json({
      success: true,
      message: `Guardian notices dispatched for ${sentCount} student(s).`,
      sentCount,
    });
  } catch (error) {
    logger.error("Error in notifyGuardiansBulk", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to dispatch batch guardian notices." });
  }
};
