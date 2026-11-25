// routes/attendanceRoute.js
const express = require("express");
const attendanceRoute = express.Router();
const mongoose = require("mongoose");
const User = require("../models/User");
const Attendance = require("../models/Attendance");
const Subject = require("../models/Subject");
const MentorAssignment = require("../models/MentorAssignment");
const Timetable = require("../models/Timetable");
const Course = require("../models/Course");
const {
  authenticateToken,
  teacherAuth,
  studentAuth,
  adminAuth,
  authorizeRoles,
} = require("../middleware/auth");
const { featureGuard } = require("../middleware/featureGuard");
const { requirePermission, getRolePermissions } = require("../middleware/permission");
const { escapeRegExp } = require("../utils/sanitize");
const { getTeacherAssignedSections } = require("../utils/sectionHelper");
const logger = require("../utils/logger");
const { toISODateString } = require("../utils/dateFormatter");
const validate = require("../middleware/validate");
const {
  markAttendance,
  updateAttendanceRecord,
  getAttendanceSummary,
  getAttendanceByDate,
} = require("../validators/attendance");
const {
  markAttendance: markAttendanceCtrl,
  getAttendanceRecords,
  getAttendanceSummary: getAttendanceSummaryCtrl,
  getStudentAttendanceStats,
  getAttendanceByDate: getAttendanceByDateCtrl,
  updateAttendanceRecord: updateAttendanceRecordCtrl,
  deleteAttendanceRecord,
  getAttendanceHistory,
  getDeficitTrajectory,
  getBatchRiskAnalytics,
  getEventAttendanceProofs,
} = require("../controllers/attendanceController");

// ==================== PHASE 9: PREDICTIVE DROPOUT & RISK ANALYTICS ====================

/**
 * GET /api/attendance/analytics/deficit
 * Student & Staff endpoint for 75% attendance trajectory & classes needed
 * Query: ?studentId=xxx&subjectId=xxx
 */
attendanceRoute.get(
  "/analytics/deficit",
  authenticateToken,
  featureGuard("attendance"),
  getDeficitTrajectory
);

/**
 * GET /api/attendance/analytics/risk
 * Staff batch endpoint for section/subject at-risk rosters & summary
 * Query: ?section=A&subjectId=xxx&courseId=xxx
 */
attendanceRoute.get(
  "/analytics/risk",
  authenticateToken,
  authorizeRoles("teacher", "admin", "super_admin"),
  featureGuard("attendance"),
  getBatchRiskAnalytics
);

// ==================== TEACHER-ONLY ROUTES ====================

/**
 * POST /api/attendance/mark
 * Mark attendance for a class session
 * Body: { subjectId, section, date, attendanceData }
 */
attendanceRoute.post("/mark", authenticateToken, teacherAuth, featureGuard("attendance"), markAttendance, markAttendanceCtrl);

/**
 * GET /api/attendance/summary
 * Get attendance summary for teacher's class
 * Query: ?subjectId=xxx&section=A
 */
attendanceRoute.get(
  "/summary",
  authenticateToken,
  teacherAuth,
  featureGuard("attendance"),
  getAttendanceSummary,
  getAttendanceSummaryCtrl,
);

/**
 * GET /api/attendance/by-date
 * Get attendance for a specific date
 * Query: ?date=2024-01-01&subjectId=xxx&section=A
 */
/**
 * GET /api/attendance/event-proofs
 * Query: ?date=YYYY-MM-DD&section=A
 * Returns verified event attendance proofs for students on that date
 */
attendanceRoute.get(
  "/event-proofs",
  authenticateToken,
  teacherAuth,
  getEventAttendanceProofs
);

attendanceRoute.get(
  "/by-date",
  authenticateToken,
  teacherAuth,
  featureGuard("attendance"),
  getAttendanceByDate,
  getAttendanceByDateCtrl,
);

/**
 * PUT /api/attendance/:attendanceId
 * Update an attendance record
 * Body: { status, remarks }
 */
attendanceRoute.put(
  "/:attendanceId",
  authenticateToken,
  teacherAuth,
  featureGuard("attendance"),
  updateAttendanceRecord,
  updateAttendanceRecordCtrl,
);

/**
 * DELETE /api/attendance/:attendanceId
 * Delete an attendance record
 */
attendanceRoute.delete(
  "/:attendanceId",
  authenticateToken,
  teacherAuth,
  featureGuard("attendance"),
  deleteAttendanceRecord,
);

// ==================== STUDENT-ONLY ROUTES ====================

/**
 * GET /api/attendance/records
 * Get student's own attendance records
 * Query: ?subjectId=xxx&fromDate=2024-01-01&toDate=2024-12-31
 */
attendanceRoute.get(
  "/records",
  authenticateToken,
  (req, res, next) => {
    if (["student", "admin", "super_admin"].includes(req.user?.role)) return next();
    return res.status(403).json({ success: false, message: "Access denied" });
  },
  featureGuard("attendance"),
  getAttendanceRecords,
);

/**
 * GET /api/attendance/stats
 * Get student's attendance statistics
 * Query: ?subjectId=xxx
 */
attendanceRoute.get(
  "/stats",
  authenticateToken,
  authorizeRoles(["student", "teacher", "admin", "super_admin", "parent"]),
  featureGuard("attendance"),
  getStudentAttendanceStats,
);

attendanceRoute.get(
  "/student/stats",
  authenticateToken,
  authorizeRoles(["student", "teacher", "admin", "super_admin", "parent"]),
  featureGuard("attendance"),
  getStudentAttendanceStats,
);

/**
 * GET /api/attendance/history
 * Full attendance history for all roles (student/teacher/parent/admin)
 * Query: ?studentId=&subjectId=&section=&fromDate=&toDate=&status=&page=&limit=
 */
attendanceRoute.get(
  "/history",
  authenticateToken,
  authorizeRoles(["student", "teacher", "admin", "super_admin", "parent"]),
  featureGuard("attendance"),
  getAttendanceHistory
);

/**
 * GET /api/attendance
 * General attendance query (aliases to getAttendanceHistory)
 * Supports: ?subjectId=&section=&date=&fromDate=&toDate=&status=&page=&limit=
 */
attendanceRoute.get(
  "/",
  authenticateToken,
  authorizeRoles(["student", "teacher", "admin", "super_admin", "parent"]),
  featureGuard("attendance"),
  getAttendanceHistory
);

// ==================== ADMIN ROUTES ====================
// For tenant admins to view any attendance within their institution

/**
 * GET /api/attendance/admin/students
 * Get all students with attendance summary
 * Query: ?section=A&page=1&limit=50&sortBy=name&sortOrder=asc&courseId=X&branch=Y&semester=1
 */
attendanceRoute.get(
  "/admin/students",
  authenticateToken,
  authorizeRoles(["admin", "teacher"]),
  featureGuard("attendance"),
  async (req, res) => {
    try {
      const tenantId = req.user.tenantId;
      const {
        section,
        page = 1,
        limit = 50,
        search,
        sortBy = 'name',
        sortOrder = 'asc',
        courseId,
        branch,
        semester,
        cohortType = 'all'
      } = req.query;

      // Base query for active students within tenant
      let query = {
        tenantId: tenantId,
        role: 'student',
        isActive: true
      };

      let isTeacherScoped = false;
      let mentoringConditions = [];
      let teachingConditions = [];
      let cohortStats = { all: 0, mentoring: 0, teaching: 0 };
      let filterOptions = null;

      // Teachers without tenant-wide management permissions are scoped to their assigned subjects + mentored cohorts
      if (req.user.role === 'teacher') {
        const userPermissions = await getRolePermissions(req.user);
        const hasManageAll = userPermissions.has("students:manage") || userPermissions.has("campus_access:manage");

        if (!hasManageAll) {
          isTeacherScoped = true;

          // 1. Mentoring cohorts from MentorAssignment & CustomRoles
          const [mentorAssignments, freshUser] = await Promise.all([
            MentorAssignment.find({
              tenantId,
              teacherId: req.user._id,
              isActive: true,
            }).lean(),
            User.findById(req.user._id).select("assignedSubjects customRoles").lean(),
          ]);

          for (const ma of mentorAssignments) {
            const sec = (ma.section || "").trim().toUpperCase();
            if (sec) {
              const cond = { section: sec };
              if (ma.courseId) cond.courseId = ma.courseId;
              if (ma.branch) cond.branch = new RegExp(`^${ma.branch.trim()}$`, "i");
              if (ma.semester) {
                const sem = parseInt(ma.semester, 10);
                cond.$or = [{ semester: sem }, { semester: String(sem) }];
              }
              mentoringConditions.push(cond);
            }
          }

          for (const cr of (freshUser?.customRoles || [])) {
            const sec = (cr.section || "").trim().toUpperCase();
            if (sec) {
              const cond = { section: sec };
              if (cr.courseId) cond.courseId = cr.courseId;
              if (cr.branch) cond.branch = new RegExp(`^${cr.branch.trim()}$`, "i");
              if (cr.semester) {
                const sem = parseInt(cr.semester, 10);
                cond.$or = [{ semester: sem }, { semester: String(sem) }];
              }
              mentoringConditions.push(cond);
            }
          }

          // 2. Teaching cohorts from assignedSubjects
          const teacherSubjects = freshUser?.assignedSubjects || req.user.assignedSubjects || [];
          if (teacherSubjects.length > 0) {
            const subjectIds = teacherSubjects.map((a) => a.subjectId).filter(Boolean);
            const subjects = await Subject.find({ _id: { $in: subjectIds } }).lean();
            const subjectMap = new Map(subjects.map((s) => [s._id.toString(), s]));

            for (const as of teacherSubjects) {
              const sub = subjectMap.get(as.subjectId?.toString());
              const sec = (as.section || "").trim().toUpperCase();
              if (sub && sec) {
                const cond = { section: sec };
                if (sub.courseId) cond.courseId = sub.courseId;
                if (sub.branch) cond.branch = new RegExp(`^${sub.branch.trim()}$`, "i");
                if (sub.semester) {
                  const sem = parseInt(sub.semester, 10);
                  cond.$or = [{ semester: sem }, { semester: String(sem) }];
                }
                teachingConditions.push(cond);
              }
            }
          }

          // 3. Teaching cohorts from active Timetable slots
          const timetables = await Timetable.find({
            tenantId,
            teacherId: req.user._id,
            isActive: true,
          }).lean();

          for (const tt of timetables) {
            const sec = (tt.section || "").trim().toUpperCase();
            if (sec) {
              const cond = { section: sec };
              if (tt.courseId) cond.courseId = tt.courseId;
              if (tt.branch) cond.branch = new RegExp(`^${tt.branch.trim()}$`, "i");
              if (tt.semester) {
                const sem = parseInt(tt.semester, 10);
                cond.$or = [{ semester: sem }, { semester: String(sem) }];
              }
              teachingConditions.push(cond);
            }
          }

          // If teacher has neither mentoring nor teaching assignments
          if (mentoringConditions.length === 0 && teachingConditions.length === 0) {
            return res.status(200).json({
              success: true,
              data: [],
              pagination: { page: 1, limit: parseInt(limit, 10) || 50, total: 0, pages: 0 },
              cohortStats: { all: 0, mentoring: 0, teaching: 0 },
              isTeacherScoped: true,
              filterOptions: { courses: [], branches: [], semesters: [], sections: [] },
              message: "Currently you are not assigned to any subjects or mentorship sections."
            });
          }

          // Compute teacher cohort stats (independent of pagination/search/status filters)
          const baseCountQuery = { tenantId, role: 'student', isActive: true };
          const [mentorCount, teachingCount, allCount] = await Promise.all([
            mentoringConditions.length > 0 ? User.countDocuments({ ...baseCountQuery, $or: mentoringConditions }) : 0,
            teachingConditions.length > 0 ? User.countDocuments({ ...baseCountQuery, $or: teachingConditions }) : 0,
            User.countDocuments({ ...baseCountQuery, $or: [...mentoringConditions, ...teachingConditions] })
          ]);
          cohortStats = { all: allCount, mentoring: mentorCount, teaching: teachingCount };

          // Build filter dropdown options allowed for this teacher
          const allowedCourseIds = new Set();
          const allowedBranches = new Set();
          const allowedSemesters = new Set();
          const allowedSections = new Set();

          const unionForOptions = [...mentoringConditions, ...teachingConditions];
          for (const c of unionForOptions) {
            if (c.courseId) allowedCourseIds.add(c.courseId.toString());
            if (c.section) allowedSections.add(c.section);
            if (c.branch && typeof c.branch === 'object' && c.branch.source) {
              const bName = c.branch.source.replace(/^\^|\$$/g, '');
              if (bName) allowedBranches.add(bName);
            }
            if (c.$or) {
              for (const o of c.$or) {
                if (typeof o.semester === 'number') allowedSemesters.add(o.semester);
              }
            }
          }

          const allowedCourseDocs = allowedCourseIds.size > 0
            ? await Course.find({ _id: { $in: Array.from(allowedCourseIds) } }).select('name code branches').lean()
            : [];

          filterOptions = {
            courses: allowedCourseDocs.map((c) => ({ _id: c._id, name: c.name, code: c.code })),
            branches: Array.from(allowedBranches).sort(),
            semesters: Array.from(allowedSemesters).sort((a, b) => a - b),
            sections: Array.from(allowedSections).sort(),
          };

          // Select active conditions according to cohortType ('all' | 'mentoring' | 'teaching')
          let activeConditions = unionForOptions;
          if (cohortType === 'mentoring') {
            activeConditions = mentoringConditions;
          } else if (cohortType === 'teaching') {
            activeConditions = teachingConditions;
          }

          if (activeConditions.length === 0) {
            return res.status(200).json({
              success: true,
              data: [],
              pagination: { page: 1, limit: parseInt(limit, 10) || 50, total: 0, pages: 0 },
              cohortStats,
              isTeacherScoped: true,
              filterOptions,
            });
          }

          query.$and = query.$and || [];
          query.$and.push({ $or: activeConditions });
        }
      }

      // Course filter
      if (courseId) {
        query.$and = query.$and || [];
        if (mongoose.Types.ObjectId.isValid(courseId)) {
          query.$and.push({ courseId: { $in: [courseId, new mongoose.Types.ObjectId(courseId)] } });
        } else {
          query.$and.push({ courseId });
        }
      }

      // Branch filter (case-insensitive)
      if (branch) {
        query.$and = query.$and || [];
        query.$and.push({ branch: new RegExp(`^${branch.trim()}$`, "i") });
      }

      // Semester filter
      if (semester) {
        const semNum = parseInt(String(semester).replace(/\D/g, ""), 10);
        if (!isNaN(semNum) && semNum > 0) {
          query.$and = query.$and || [];
          query.$and.push({ $or: [{ semester: semNum }, { semester: String(semNum) }] });
        }
      }

      // Section filter
      if (section && section !== 'all') {
        query.$and = query.$and || [];
        query.$and.push({ section: section.trim().toUpperCase() });
      }

      // Global search
      if (search) {
        const safeSearch = escapeRegExp(search);
        query.$and = query.$and || [];
        query.$and.push({
          $or: [
            { name: { $regex: safeSearch, $options: 'i' } },
            { rollNo: { $regex: safeSearch, $options: 'i' } },
            { email: { $regex: safeSearch, $options: 'i' } }
          ]
        });
      }

      const safeLimit = Math.min(2000, Math.max(1, parseInt(limit, 10) || 50));
      const safePage = Math.max(1, parseInt(page, 10) || 1);
      const skip = (safePage - 1) * safeLimit;

      // Get students with pagination
      const students = await User.find(query)
        .select('name email section rollNo phone parentName parentPhone courseId courseName branch semester admissionYear academicStatus totalSemesters')
        .populate('courseId', 'name code branches durationYears semestersPerYear')
        .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean();

      const total = await User.countDocuments(query);

      // Single aggregation for all students in current page (Item #12 optimization)
      const studentIdList = students.map(s => s._id);
      const statsMap = new Map();

      if (studentIdList.length > 0) {
        const studentObjIds = studentIdList.map(id => {
          try {
            return mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : id;
          } catch {
            return id;
          }
        });
        const tenantMatches = [tenantId];
        if (mongoose.Types.ObjectId.isValid(tenantId)) {
          tenantMatches.push(new mongoose.Types.ObjectId(tenantId));
        }

        const statsAgg = await Attendance.aggregate([
          {
            $match: {
              tenantId: { $in: tenantMatches },
              studentId: { $in: studentObjIds }
            }
          },
          {
            $group: {
              _id: "$studentId",
              totalClasses: { $sum: 1 },
              presentCount: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              absentCount: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              leaveCount: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } }
            }
          }
        ]);

        statsAgg.forEach(stat => {
          statsMap.set(stat._id.toString(), stat);
        });
      }

      const studentsWithAttendance = students.map((student) => {
        const overall = statsMap.get(student._id.toString()) || { totalClasses: 0, presentCount: 0, absentCount: 0, leaveCount: 0 };
        const attendancePercentage = overall.totalClasses > 0
          ? ((overall.presentCount / overall.totalClasses) * 100).toFixed(2)
          : 0;

        const resolvedCourseName = student.courseName || student.courseId?.name || student.courseId?.code || "";
        const resolvedCourseId = student.courseId?._id || student.courseId || null;

        let cleanBranch = "";
        if (student.branch) {
          if (typeof student.branch === "object") {
            cleanBranch = student.branch.code || student.branch.name || "";
          } else {
            const str = String(student.branch).trim();
            if (str.startsWith("{") || str.includes("name:") || str.includes('"name":')) {
              const codeMatch = str.match(/code[:=]\s*['"]?([^,'"}]+)/i);
              const nameMatch = str.match(/name[:=]\s*['"]?([^,'"}]+)/i);
              cleanBranch = (codeMatch && codeMatch[1]) ? codeMatch[1].trim() : (nameMatch && nameMatch[1]) ? nameMatch[1].trim() : "Core";
              // Auto-heal dirty record in DB asynchronously
              User.updateOne({ _id: student._id }, { $set: { branch: cleanBranch } }).exec().catch(() => {});
              Enrollment.updateOne({ userId: student._id }, { $set: { branch: cleanBranch } }).exec().catch(() => {});
            } else {
              cleanBranch = str;
            }
          }
        }

        const matchesConds = (s, conds) => {
          if (!conds || conds.length === 0) return false;
          const sSec = (s.section || "").trim().toUpperCase();
          const sCid = s.courseId?._id ? s.courseId._id.toString() : s.courseId ? s.courseId.toString() : "";
          const sSem = parseInt(s.semester, 10);
          const sBranch = typeof s.branch === 'object' ? s.branch.code || s.branch.name : String(s.branch || "");

          return conds.some((c) => {
            if (c.section && c.section !== sSec) return false;
            if (c.courseId && sCid && c.courseId.toString() !== sCid) return false;
            if (c.$or && !isNaN(sSem)) {
              const semMatch = c.$or.some((o) => parseInt(o.semester, 10) === sSem);
              if (!semMatch) return false;
            }
            if (c.branch && sBranch && c.branch instanceof RegExp && !c.branch.test(sBranch)) return false;
            return true;
          });
        };

        const resolvedBatch = student.batch || student.admissionYear || 2025;

        return {
          id: student._id,
          _id: student._id,
          name: student.name,
          email: student.email,
          section: student.section,
          rollNo: student.rollNo,
          phone: student.phone || "",
          parentName: student.parentName || "",
          parentPhone: student.parentPhone || "",
          courseId: resolvedCourseId,
          courseName: resolvedCourseName,
          course: student.courseId ? { _id: student.courseId._id, name: student.courseId.name, code: student.courseId.code } : null,
          branch: cleanBranch,
          semester: student.semester || 1,
          admissionYear: resolvedBatch,
          batch: resolvedBatch,
          academicStatus: student.academicStatus || "active",
          isMentored: isTeacherScoped ? matchesConds(student, mentoringConditions) : false,
          isTaught: isTeacherScoped ? matchesConds(student, teachingConditions) : false,
          attendance: {
            totalClasses: overall.totalClasses,
            presentCount: overall.presentCount,
            absentCount: overall.absentCount,
            leaveCount: overall.leaveCount,
            percentage: parseFloat(attendancePercentage),
            status: attendancePercentage >= 75 ? 'good' : attendancePercentage >= 60 ? 'warning' : 'critical'
          }
        };
      });

      return res.status(200).json({
        success: true,
        message: 'Students attendance summary retrieved',
        data: studentsWithAttendance,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.ceil(total / safeLimit)
        },
        cohortStats,
        isTeacherScoped,
        filterOptions,
      });

    } catch (error) {
      logger.error('Error fetching students attendance:', { error: error.message });
      return res.status(500).json({
        success: false,
        message: 'Error fetching students attendance'
      });
    }
  }
);

/**
 * GET /api/attendance/admin/student/:studentId
 * Admin view complete student attendance details
 * Query: ?subjectId=xxx&fromDate=2024-01-01&toDate=2024-12-31&page=1&limit=50
 */
attendanceRoute.get(
  "/admin/student/:studentId",
  authenticateToken,
  adminAuth,
  async (req, res) => {
    try {
      const { studentId } = req.params;
      const tenantId = req.user.tenantId;
      const {
        subjectId,
        fromDate,
        toDate,
        page = 1,
        limit = 50,
        status,
        sortBy = 'date',
        sortOrder = 'desc'
      } = req.query;

      // Verify student belongs to tenant
      const student = await User.findOne({
        _id: studentId,
        tenantId: tenantId,
        role: 'student',
        isActive: true
      }).select('name email section rollNo phone address parentName parentPhone');

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found in your institution'
        });
      }

      // Build query
      let query = {
        studentId: studentId,
        tenantId: tenantId
      };

      if (subjectId) {
        const subject = await Subject.findOne({ _id: subjectId, tenantId: tenantId });
        if (!subject) {
          return res.status(404).json({
            success: false,
            message: 'Subject not found in your institution'
          });
        }
        query.subjectId = subjectId;
      }

      if (fromDate || toDate) {
        query.date = {};
        if (fromDate) query.date.$gte = new Date(fromDate);
        if (toDate) query.date.$lte = new Date(toDate);
      }

      if (status && ['present', 'absent', 'leave'].includes(status)) {
        query.status = status;
      }

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const limitNum = parseInt(limit);

      // Get attendance records
      const [attendanceRecords, totalRecords] = await Promise.all([
        Attendance.find(query)
          .populate('subjectId', 'subjectCode subjectName semester credits')
          .populate('teacherId', 'name email')
          .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        Attendance.countDocuments(query)
      ]);

      // Calculate overall statistics
      const overallStats = await Attendance.aggregate([
        { $match: { studentId: new mongoose.Types.ObjectId(studentId), tenantId: new mongoose.Types.ObjectId(tenantId) } },
        {
          $group: {
            _id: null,
            totalClasses: { $sum: 1 },
            presentCount: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
            absentCount: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            leaveCount: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } },
            firstAttendance: { $min: '$date' },
            lastAttendance: { $max: '$date' }
          }
        }
      ]);

      // Calculate subject-wise statistics
      const subjectWiseStats = await Attendance.aggregate([
        { $match: { studentId: new mongoose.Types.ObjectId(studentId), tenantId: new mongoose.Types.ObjectId(tenantId) } },
        {
          $group: {
            _id: '$subjectId',
            subjectCode: { $first: '$subject.subjectCode' },
            subjectName: { $first: '$subject.subjectName' },
            totalClasses: { $sum: 1 },
            presentCount: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
            absentCount: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            leaveCount: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } }
          }
        },
        {
          $addFields: {
            attendancePercentage: {
              $cond: [
                { $eq: ['$totalClasses', 0] },
                0,
                { $multiply: [{ $divide: ['$presentCount', '$totalClasses'] }, 100] }
              ]
            }
          }
        },
        { $sort: { attendancePercentage: -1 } }
      ]);

      // Calculate risk assessment
      const overall = overallStats[0] || { totalClasses: 0, presentCount: 0 };
      const attendancePercentage = overall.totalClasses > 0
        ? (overall.presentCount / overall.totalClasses) * 100
        : 0;

      let riskLevel = 'good';
      let riskMessage = '✅ GOOD: Attendance is excellent. Keep it up!';
      let riskColor = 'green';

      if (attendancePercentage < 60) {
        riskLevel = 'critical';
        riskMessage = '⚠️ CRITICAL: Attendance is severely low. Immediate intervention required.';
        riskColor = 'red';
      } else if (attendancePercentage < 75) {
        riskLevel = 'warning';
        riskMessage = '⚠️ WARNING: Attendance is below required 75% threshold.';
        riskColor = 'orange';
      } else if (attendancePercentage < 85) {
        riskLevel = 'moderate';
        riskMessage = '✓ MODERATE: Attendance is acceptable but can be improved.';
        riskColor = 'yellow';
      }

      return res.status(200).json({
        success: true,
        message: 'Student attendance details retrieved',
        data: {
          student: {
            id: student._id,
            name: student.name,
            email: student.email,
            section: student.section,
            rollNo: student.rollNo,
            phone: student.phone || 'N/A',
            address: student.address || 'N/A',
            parentName: student.parentName || 'N/A',
            parentPhone: student.parentPhone || 'N/A'
          },
          summary: {
            totalClasses: overall.totalClasses,
            presentCount: overall.presentCount,
            absentCount: overall.absentCount || 0,
            leaveCount: overall.leaveCount || 0,
            attendancePercentage: attendancePercentage.toFixed(2),
            firstAttendance: overall.firstAttendance,
            lastAttendance: overall.lastAttendance,
            riskAssessment: {
              level: riskLevel,
              message: riskMessage,
              color: riskColor
            }
          },
          subjectWise: subjectWiseStats.map(sub => ({
            subjectCode: sub.subjectCode,
            subjectName: sub.subjectName,
            totalClasses: sub.totalClasses,
            presentCount: sub.presentCount,
            absentCount: sub.absentCount,
            leaveCount: sub.leaveCount,
            attendancePercentage: sub.attendancePercentage.toFixed(2)
          })),
          attendanceRecords,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: totalRecords,
            pages: Math.ceil(totalRecords / parseInt(limit))
          }
        }
      });

    } catch (error) {
      logger.error('Error fetching student attendance:', { error: error.message });
      return res.status(500).json({
        success: false,
        message: 'Error fetching student attendance details'
      });
    }
  }
);

/**
 * GET /api/attendance/admin/section/:section
 * Get attendance summary for all students in a section
 * Query: ?page=1&limit=50
 */
attendanceRoute.get(
  "/admin/section/:section",
  authenticateToken,
  adminAuth,
  async (req, res) => {
    try {
      const { section } = req.params;
      const tenantId = req.user.tenantId;
      const { page = 1, limit = 50, sortBy = 'name', sortOrder = 'asc' } = req.query;

      const skip = (parseInt(page) - 1) * parseInt(limit);

      // Find all students in the section
      const students = await User.find({
        tenantId: tenantId,
        role: 'student',
        section: section,
        isActive: true
      })
        .select('name email rollNo')
        .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
        .skip(skip)
        .limit(parseInt(limit));

      const total = await User.countDocuments({
        tenantId: tenantId,
        role: 'student',
        section: section,
        isActive: true
      });

      // Get attendance statistics for each student
      const studentsWithAttendance = await Promise.all(
        students.map(async (student) => {
          const stats = await Attendance.aggregate([
            {
              $match: {
                studentId: student._id,
                tenantId: tenantId
              }
            },
            {
              $group: {
                _id: null,
                totalClasses: { $sum: 1 },
                presentCount: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                absentCount: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
                leaveCount: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } }
              }
            }
          ]);

          const overall = stats[0] || { totalClasses: 0, presentCount: 0 };
          const attendancePercentage = overall.totalClasses > 0
            ? ((overall.presentCount / overall.totalClasses) * 100).toFixed(2)
            : 0;

          return {
            id: student._id,
            name: student.name,
            rollNo: student.rollNo,
            email: student.email,
            totalClasses: overall.totalClasses,
            presentCount: overall.presentCount,
            attendancePercentage: parseFloat(attendancePercentage),
            status: attendancePercentage >= 75 ? 'good' : attendancePercentage >= 60 ? 'warning' : 'critical'
          };
        })
      );

      // Calculate section summary
      const sectionSummary = studentsWithAttendance.reduce(
        (acc, student) => {
          acc.totalStudents++;
          acc.totalClasses += student.totalClasses;
          acc.totalPresent += student.presentCount;
          if (student.status === 'good') acc.goodCount++;
          else if (student.status === 'warning') acc.warningCount++;
          else acc.criticalCount++;
          return acc;
        },
        {
          totalStudents: 0,
          totalClasses: 0,
          totalPresent: 0,
          goodCount: 0,
          warningCount: 0,
          criticalCount: 0
        }
      );

      sectionSummary.averageAttendance = sectionSummary.totalClasses > 0
        ? ((sectionSummary.totalPresent / sectionSummary.totalClasses) * 100).toFixed(2)
        : 0;

      return res.status(200).json({
        success: true,
        message: `Attendance summary for section ${section}`,
        data: {
          section,
          summary: sectionSummary,
          students: studentsWithAttendance,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / parseInt(limit))
          }
        }
      });

    } catch (error) {
      logger.error('Error fetching section attendance:', { error: error.message });
      return res.status(500).json({
        success: false,
        message: 'Error fetching section attendance'
      });
    }
  }
);

/**
 * GET /api/attendance/admin/subject/:subjectId
 * Get attendance summary for all students in a subject
 * Query: ?section=A&page=1&limit=50
 */
attendanceRoute.get(
  "/admin/subject/:subjectId",
  authenticateToken,
  adminAuth,
  async (req, res) => {
    try {
      const { subjectId } = req.params;
      const tenantId = req.user.tenantId;
      const { section, page = 1, limit = 50, sortBy = 'name', sortOrder = 'asc' } = req.query;

      // Verify subject belongs to tenant
      const subject = await Subject.findOne({ _id: subjectId, tenantId: tenantId });
      if (!subject) {
        return res.status(404).json({
          success: false,
          message: 'Subject not found in your institution'
        });
      }

      const skip = (parseInt(page) - 1) * parseInt(limit);

      // Build query for students
      let studentQuery = {
        tenantId: tenantId,
        role: 'student',
        isActive: true
      };
      if (section) studentQuery.section = section;

      const students = await User.find(studentQuery)
        .select('name email rollNo section')
        .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
        .skip(skip)
        .limit(parseInt(limit));

      const total = await User.countDocuments(studentQuery);

      // Get attendance for each student for this subject
      const studentsWithAttendance = await Promise.all(
        students.map(async (student) => {
          const stats = await Attendance.aggregate([
            {
              $match: {
                studentId: student._id,
                subjectId: new mongoose.Types.ObjectId(subjectId),
                tenantId: tenantId
              }
            },
            {
              $group: {
                _id: null,
                totalClasses: { $sum: 1 },
                presentCount: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                absentCount: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
                leaveCount: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } }
              }
            }
          ]);

          const overall = stats[0] || { totalClasses: 0, presentCount: 0 };
          const attendancePercentage = overall.totalClasses > 0
            ? ((overall.presentCount / overall.totalClasses) * 100).toFixed(2)
            : 0;

          return {
            id: student._id,
            name: student.name,
            rollNo: student.rollNo,
            section: student.section,
            email: student.email,
            totalClasses: overall.totalClasses,
            presentCount: overall.presentCount,
            absentCount: overall.absentCount || 0,
            leaveCount: overall.leaveCount || 0,
            attendancePercentage: parseFloat(attendancePercentage)
          };
        })
      );

      // Calculate subject summary
      const subjectSummary = studentsWithAttendance.reduce(
        (acc, student) => {
          acc.totalStudents++;
          acc.totalClasses += student.totalClasses;
          acc.totalPresent += student.presentCount;
          return acc;
        },
        { totalStudents: 0, totalClasses: 0, totalPresent: 0 }
      );

      subjectSummary.averageAttendance = subjectSummary.totalClasses > 0
        ? ((subjectSummary.totalPresent / subjectSummary.totalClasses) * 100).toFixed(2)
        : 0;

      return res.status(200).json({
        success: true,
        message: `Attendance summary for subject ${subject.subjectName}`,
        data: {
          subject: {
            id: subject._id,
            name: subject.subjectName,
            code: subject.subjectCode
          },
          summary: subjectSummary,
          students: studentsWithAttendance,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / parseInt(limit))
          }
        }
      });

    } catch (error) {
      logger.error('Error fetching subject attendance:', { error: error.message });
      return res.status(500).json({
        success: false,
        message: 'Error fetching subject attendance'
      });
    }
  }
);

/**
 * GET /api/attendance/admin/dashboard/stats
 * Get admin dashboard statistics for attendance
 */
attendanceRoute.get(
  "/admin/dashboard/stats",
  authenticateToken,
  adminAuth,
  async (req, res) => {
    try {
      const tenantId = req.user.tenantId;
      const { date = toISODateString(new Date()) } = req.query;

      const selectedDate = new Date(date);
      const startOfDay = new Date(selectedDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(selectedDate);
      endOfDay.setHours(23, 59, 59, 999);

      // Get today's attendance statistics
      const todayStats = await Attendance.aggregate([
        {
          $match: {
            tenantId: new mongoose.Types.ObjectId(tenantId),
            date: { $gte: startOfDay, $lte: endOfDay }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
            absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            leave: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } }
          }
        }
      ]);

      // Get overall statistics
      const overallStats = await Attendance.aggregate([
        {
          $match: {
            tenantId: new mongoose.Types.ObjectId(tenantId)
          }
        },
        {
          $group: {
            _id: null,
            totalClasses: { $sum: 1 },
            presentCount: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
            absentCount: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            leaveCount: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } }
          }
        }
      ]);

      // Get section-wise attendance
      const sectionStats = await User.aggregate([
        {
          $match: {
            tenantId: new mongoose.Types.ObjectId(tenantId),
            role: 'student',
            isActive: true
          }
        },
        {
          $group: {
            _id: '$section',
            totalStudents: { $sum: 1 }
          }
        }
      ]);

      // Get low attendance students (below 75%)
      const lowAttendanceStudents = await Attendance.aggregate([
        {
          $match: {
            tenantId: new mongoose.Types.ObjectId(tenantId)
          }
        },
        {
          $group: {
            _id: '$studentId',
            totalClasses: { $sum: 1 },
            presentCount: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } }
          }
        },
        {
          $addFields: {
            percentage: {
              $cond: [
                { $eq: ['$totalClasses', 0] },
                0,
                { $multiply: [{ $divide: ['$presentCount', '$totalClasses'] }, 100] }
              ]
            }
          }
        },
        {
          $match: { percentage: { $lt: 75 } }
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'student'
          }
        },
        { $unwind: '$student' },
        {
          $project: {
            studentId: '$_id',
            name: '$student.name',
            rollNo: '$student.rollNo',
            section: '$student.section',
            totalClasses: 1,
            presentCount: 1,
            percentage: { $round: ['$percentage', 2] }
          }
        },
        { $sort: { percentage: 1 } },
        { $limit: 10 }
      ]);

      const overall = overallStats[0] || { totalClasses: 0, presentCount: 0, absentCount: 0, leaveCount: 0 };
      const today = todayStats[0] || { total: 0, present: 0, absent: 0, leave: 0 };
      const overallPercentage = overall.totalClasses > 0
        ? ((overall.presentCount / overall.totalClasses) * 100).toFixed(2)
        : 0;

      return res.status(200).json({
        success: true,
        message: 'Admin dashboard statistics retrieved',
        data: {
          today: {
            totalRecords: today.total,
            present: today.present,
            absent: today.absent,
            leave: today.leave,
            attendanceRate: today.total > 0 ? ((today.present / today.total) * 100).toFixed(2) : 0
          },
          overall: {
            totalClasses: overall.totalClasses,
            presentCount: overall.presentCount,
            absentCount: overall.absentCount,
            leaveCount: overall.leaveCount,
            attendanceRate: overallPercentage
          },
          sections: sectionStats,
          lowAttendanceStudents,
          totalStudents: sectionStats.reduce((sum, s) => sum + s.totalStudents, 0)
        }
      });

    } catch (error) {
      logger.error('Error fetching admin stats:', { error: error.message });
      return res.status(500).json({
        success: false,
        message: 'Error fetching dashboard statistics'
      });
    }
  }
);

// ==================== FEATURE-GATED ROUTES (Commented for future use) ====================
// Advanced Analytics (Basic+)
// attendanceRoute.get('/analytics/predictive',
//   authenticateToken,
//   teacherAuth,
//   featureGuard('analytics'),
//   getPredictiveAnalytics
// );

// Bulk Operations (Enterprise only)
// attendanceRoute.post('/bulk-upload',
//   authenticateToken,
//   teacherAuth,
//   featureGuard('bulk_operations'),
//   bulkUploadAttendance
// );

module.exports = attendanceRoute;