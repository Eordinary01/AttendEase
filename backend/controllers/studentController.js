const mongoose = require("mongoose");
const User = require("../models/User");
const Enrollment = require("../models/Enrollment");
const Course = require("../models/Course");
const bcrypt = require("bcryptjs");
const IdentityProvisioningService = require('../services/identity/identityProvisioningService');
const logger = require("../utils/logger");

const sanitizeSection = (section) => String(section || "").trim().toUpperCase();
const sanitizeStr = (v) => (v === undefined || v === null ? "" : String(v).trim());
const toSemester = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
};

/**
 * Resolves an optional courseId + branch into denormalized student fields.
 * Returns { courseId, courseName, branch, totalSemesters } and a warning if the
 * branch doesn't exist in the course.
 */
const resolveAcademicContext = async (courseId, branch, tenantId) => {
  if (!courseId) {
    return { courseId: null, courseName: "", branch: sanitizeStr(branch), totalSemesters: null, warning: null };
  }
  const course = await Course.findOne({ _id: courseId, tenantId, isActive: true }).lean();
  if (!course) {
    return { courseId: null, courseName: "", branch: sanitizeStr(branch), totalSemesters: null, warning: "Selected course was not found" };
  }

  const branchName = sanitizeStr(branch);
  const matched = branchName
    ? course.branches.find((b) => b.name.toLowerCase() === branchName.toLowerCase())
    : null;

  if (branchName && course.branches.length > 0 && !matched) {
    const valid = course.branches.map((b) => b.name).join(", ");
    return {
      courseId: course._id,
      courseName: course.name,
      branch: branchName,
      totalSemesters: null,
      warning: `Branch "${branchName}" is not defined for ${course.name}. Valid branches: ${valid || "none"}.`,
    };
  }

  const totalSemesters = matched
    ? matched.totalSemesters
    : course.durationYears * course.semestersPerYear;

  return {
    courseId: course._id,
    courseName: course.name,
    branch: matched ? matched.name : branchName,
    totalSemesters,
    warning: null,
  };
};

const createStudent = async (req, res) => {
  try {
    const {
      name, email, rollNo, section, password, phone, parentName, parentPhone, parentEmail,
      courseId, branch, semester, admissionYear,
    } = req.body;

    if (!name || !email || !rollNo || !section || !courseId) {
      return res.status(400).json({
        success: false,
        message: !courseId
          ? "Course is required for creating a student."
          : "Name, email, roll number and section are required",
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanRoll = rollNo.trim().toUpperCase();
    const cleanSection = sanitizeSection(section);
    const tenantId = req.user.tenantId;

    const existing = await User.findOne({ $or: [{ email: cleanEmail }, { rollNo: cleanRoll }], tenantId });
    if (existing) {
      return res.status(400).json({ success: false, message: "A student with this email or roll number already exists" });
    }

    const studentLimit = req.tenant?.limits?.maxStudents;
    if (studentLimit) {
      const count = await User.countDocuments({ tenantId, role: "student", isActive: true });
      if (count >= studentLimit) {
        return res.status(403).json({ success: false, message: "Institution has reached the maximum student limit.", upgradeRequired: true });
      }
    }

    const academic = await resolveAcademicContext(courseId, branch, tenantId);
    const cleanSemester = toSemester(semester);
    const cleanAdmissionYear = admissionYear ? parseInt(admissionYear, 10) : new Date().getFullYear();

    if (academic.warning) {
      return res.status(400).json({ success: false, message: academic.warning });
    }

    const hashPassword = await bcrypt.hash(password || "Student@123", 10);

    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      personalEmail: cleanEmail,
      password: hashPassword,
      section: cleanSection,
      role: "student",
      rollNo: cleanRoll,
      tenantId,
      isFirstLogin: true,
      createdByAdmin: true,
      phone: phone || "",
      parentName: parentName || "",
      parentPhone: parentPhone || "",
      parentEmail: parentEmail ? parentEmail.toLowerCase().trim() : "",
      emailVerified: true,
      courseId: academic.courseId,
      courseName: academic.courseName,
      branch: academic.branch,
      semester: cleanSemester,
      admissionYear: cleanAdmissionYear,
      totalSemesters: academic.totalSemesters,
      academicStatus: "active",
    });

    const enrollmentRecord = await Enrollment.create({
      enrollmentNumber: cleanRoll,
      email: cleanEmail,
      personalEmail: cleanEmail,
      firstName: name.trim().split(" ").slice(0, -1).join(" ") || name.trim(),
      lastName: name.trim().split(" ").pop() || "",
      section: cleanSection,
      isRegistered: true,
      registeredAt: new Date(),
      userId: user._id,
      tenantId,
      parentName: parentName || "",
      parentPhone: parentPhone || "",
      parentEmail: parentEmail ? parentEmail.toLowerCase().trim() : "",
      courseId: academic.courseId,
      courseName: academic.courseName,
      branch: academic.branch,
      semester: cleanSemester,
      admissionYear: cleanAdmissionYear,
      totalSemesters: academic.totalSemesters,
    });

    // Auto-provision institutional identity if enabled
    let idDoc = null;
    try {
      idDoc = await IdentityProvisioningService.provisionStudentAccount({
        tenantId,
        user,
        enrollmentId: enrollmentRecord._id,
        operatorId: req.user?._id,
      });
    } catch (e) {
      logger.warn('Identity provisioning deferred during direct student creation:', { error: e.message });
    }

    return res.status(201).json({
      success: true,
      message: "Student created successfully",
      data: {
        id: user._id, name: user.name, email: user.email, rollNo: user.rollNo, section: user.section,
        courseId: user.courseId, courseName: user.courseName, branch: user.branch,
        semester: user.semester, admissionYear: user.admissionYear,
      },
    });
  } catch (error) {
    logger.error("Error creating student", { error: error.message });
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "A student with this email or roll number already exists" });
    }
    return res.status(500).json({ success: false, message: "Failed to create student" });
  }
};

const updateStudent = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || id === "undefined" || id === "null" || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Valid student ID is required" });
    }
    const {
      name, email, rollNo, section, phone, parentName, parentPhone, parentEmail, isActive,
      courseId, branch, semester, admissionYear, totalSemesters, holdPromotion, academicStatus,
    } = req.body;
    const tenantId = req.user?.tenantId || req.tenantId;
    const query = { _id: id, role: "student" };
    if (req.user?.role !== "super_admin" && tenantId) {
      query.tenantId = tenantId;
    }

    const user = await User.findOne(query);
    if (!user) return res.status(404).json({ success: false, message: "Student not found" });

    if (name !== undefined) user.name = name.trim();
    if (phone !== undefined) user.phone = phone;
    if (parentName !== undefined) user.parentName = parentName;
    if (parentPhone !== undefined) user.parentPhone = parentPhone;
    if (parentEmail !== undefined) {
      const cleanParentEmail = parentEmail ? parentEmail.toLowerCase().trim() : "";
      if (cleanParentEmail !== user.parentEmail) {
        user.parentEmail = cleanParentEmail;
        user.parentEmailVerified = false; // Reset verification if email changed
      }
    }
    if (holdPromotion !== undefined) user.holdPromotion = Boolean(holdPromotion);
    if (semester !== undefined) user.semester = toSemester(semester);
    if (admissionYear !== undefined) user.admissionYear = admissionYear ? parseInt(admissionYear, 10) : new Date().getFullYear();
    if (totalSemesters !== undefined) user.totalSemesters = totalSemesters ? parseInt(totalSemesters, 10) : null;

    if (academicStatus !== undefined) {
      if (["active", "graduated", "transferred", "dropped"].includes(academicStatus)) {
        user.academicStatus = academicStatus;
        if (academicStatus === "graduated" && !user.graduatedAt) user.graduatedAt = new Date();
        if (academicStatus === "active") user.graduatedAt = null;
      }
    }

    if (email !== undefined) {
      const cleanEmail = email.toLowerCase().trim();
      const dup = await User.findOne({ email: cleanEmail, tenantId, _id: { $ne: user._id } });
      if (dup) return res.status(409).json({ success: false, message: "Email already in use by another student" });
      user.email = cleanEmail;
    }

    if (rollNo !== undefined) {
      const cleanRoll = rollNo.trim().toUpperCase();
      const dup = await User.findOne({ rollNo: cleanRoll, tenantId, _id: { $ne: user._id } });
      if (dup) return res.status(409).json({ success: false, message: "Roll number already in use by another student" });
      user.rollNo = cleanRoll;
    }

    if (section !== undefined) user.section = sanitizeSection(section);
    if (isActive !== undefined) user.isActive = isActive;

    // Course/branch changed? Re-resolve academic context
    if (courseId !== undefined || branch !== undefined) {
      const newCourseId = courseId !== undefined ? courseId : user.courseId;
      const newBranch = branch !== undefined ? branch : user.branch;
      const academic = await resolveAcademicContext(newCourseId, newBranch, tenantId);
      if (academic.warning) {
        return res.status(400).json({ success: false, message: academic.warning });
      }
      user.courseId = academic.courseId;
      user.courseName = academic.courseName;
      user.branch = academic.branch;
      if (user.totalSemesters === null || courseId !== undefined) {
        user.totalSemesters = academic.totalSemesters;
      }
    }

    await user.save();

    if (email !== undefined || rollNo !== undefined || section !== undefined || name !== undefined ||
        courseId !== undefined || branch !== undefined || semester !== undefined || admissionYear !== undefined) {
      await Enrollment.findOneAndUpdate(
        { userId: user._id, tenantId },
        {
          $set: {
            ...(email !== undefined && { email: user.email }),
            ...(rollNo !== undefined && { enrollmentNumber: user.rollNo }),
            ...(section !== undefined && { section: user.section }),
            ...(name !== undefined && { firstName: user.name.split(" ").slice(0, -1).join(" ") || user.name, lastName: user.name.split(" ").pop() || "" }),
            ...(courseId !== undefined && { courseId: user.courseId, courseName: user.courseName, totalSemesters: user.totalSemesters }),
            ...(branch !== undefined && { branch: user.branch }),
            ...(semester !== undefined && { semester: user.semester }),
            ...(admissionYear !== undefined && { admissionYear: user.admissionYear }),
          },
        },
        { upsert: false }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Student updated successfully",
      data: {
        id: user._id, name: user.name, email: user.email, rollNo: user.rollNo, section: user.section,
        courseId: user.courseId, courseName: user.courseName, branch: user.branch,
        semester: user.semester, admissionYear: user.admissionYear,
      },
    });
  } catch (error) {
    logger.error("Error updating student", { error: error.message });
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "Email or roll number already in use" });
    }
    return res.status(500).json({ success: false, message: "Failed to update student" });
  }
};

/**
 * 360° Comprehensive Student Profile for Central Modal
 */
const getStudentDetailed = async (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId || req.tenantId;

    if (!id || id === "undefined" || id === "null" || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Valid student ID is required" });
    }

    const query = { _id: id, role: "student" };
    if (req.user?.role !== "super_admin" && tenantId) {
      query.tenantId = tenantId;
    }

    const student = await User.findOne(query)
      .populate({ path: "courseId", select: "name code branches", strictPopulate: false })
      .lean();

    if (!student) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    let records = [];
    try {
      const Attendance = require("../models/Attendance");
      records = await Attendance.find({
        studentId: student._id,
      })
        .sort({ date: -1 })
        .limit(20)
        .lean();
    } catch (attErr) {
      logger.warn("Could not load recent attendance records", { error: attErr.message });
    }

    const totalClasses = student.attendance?.totalClasses || 0;
    const presentCount = student.attendance?.presentCount || 0;
    const absentCount = student.attendance?.absentCount || 0;
    const leaveCount = student.attendance?.leaveCount || 0;
    const currentPct = totalClasses > 0 ? Math.round((presentCount / totalClasses) * 100) : 0;

    let marginTo75 = 0;
    let marginStatus = "safe";
    if (totalClasses > 0) {
      if (currentPct >= 75) {
        marginTo75 = Math.floor((presentCount - 0.75 * totalClasses) / 0.75);
        marginStatus = "surplus";
      } else {
        marginTo75 = Math.ceil((0.75 * totalClasses - presentCount) / 0.25);
        marginStatus = "deficit";
      }
    }

    const detailedProfile = {
      ...student,
      faceRegistered: Boolean(
        student.faceRegistered ||
        student.isFaceRegistered ||
        (Array.isArray(student.faceDescriptor) && student.faceDescriptor.length > 0)
      ),
      descriptorLength: Array.isArray(student.faceDescriptor) ? student.faceDescriptor.length : 0,
      marginTo75,
      marginStatus,
      recentAttendance: Array.isArray(records) ? records.map(r => ({
        _id: r._id,
        date: r.date,
        status: r.status,
        subjectName: r.subject?.subjectName || r.subjectName || r.subjectCode || "Class",
        verifiedMethod: r.verifiedMethod || "manual",
      })) : [],
    };

    return res.status(200).json({
      success: true,
      data: detailedProfile,
    });
  } catch (error) {
    logger.error("Error fetching detailed student profile", { error: error.message, stack: error.stack });
    return res.status(500).json({ success: false, message: "Failed to fetch student details", error: error.message });
  }
};

/**
 * Tenant Admin Email Verification Override
 */
const overrideVerification = async (req, res) => {
  try {
    const { id } = req.params;
    const { target, verified } = req.body;
    const tenantId = req.user?.tenantId || req.tenantId;

    if (!id || id === "undefined" || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Valid student ID is required" });
    }

    if (!['student', 'guardian'].includes(target)) {
      return res.status(400).json({ success: false, message: "Target must be 'student' or 'guardian'" });
    }

    const query = { _id: id, role: "student" };
    if (req.user?.role !== "super_admin" && tenantId) {
      query.tenantId = tenantId;
    }

    const student = await User.findOne(query);
    if (!student) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    const isVerified = verified !== undefined ? Boolean(verified) : true;

    if (target === 'student') {
      student.emailVerified = isVerified;
      if (isVerified) {
        student.emailVerificationOTP = null;
        student.emailVerificationExpires = null;
      }
    } else {
      if (!student.parentEmail) {
        return res.status(400).json({ success: false, message: "Cannot verify guardian without a guardian email address" });
      }
      student.parentEmailVerified = isVerified;
      if (isVerified) {
        student.parentEmailVerificationOTP = null;
        student.parentEmailVerificationExpires = null;
      }
    }

    await student.save();

    logger.info(`[ADMIN OVERRIDE] Admin ${req.user.email} set ${target} verification to ${isVerified} for student ${student.name} (${student._id})`);

    return res.status(200).json({
      success: true,
      message: `${target === 'student' ? 'Student' : 'Guardian'} email verification updated to ${isVerified ? 'VERIFIED' : 'UNVERIFIED'}`,
      data: {
        studentId: student._id,
        emailVerified: student.emailVerified,
        parentEmailVerified: student.parentEmailVerified,
      },
    });
  } catch (error) {
    logger.error("Error overriding verification status", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to update verification status", error: error.message });
  }
};

/**
 * Resend Verification OTP to Student or Guardian
 */
const resendVerification = async (req, res) => {
  try {
    const { id } = req.params;
    const { target } = req.body;
    const tenantId = req.user?.tenantId || req.tenantId;

    if (!id || id === "undefined" || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Valid student ID is required" });
    }

    if (!['student', 'guardian'].includes(target)) {
      return res.status(400).json({ success: false, message: "Target must be 'student' or 'guardian'" });
    }

    const query = { _id: id, role: "student" };
    if (req.user?.role !== "super_admin" && tenantId) {
      query.tenantId = tenantId;
    }

    const student = await User.findOne(query);
    if (!student) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    const emailService = require("../utils/emailService");
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    if (target === 'student') {
      if (!student.email) {
        return res.status(400).json({ success: false, message: "Student has no email address configured" });
      }
      student.emailVerificationOTP = otp;
      student.emailVerificationExpires = expiresAt;
      await student.save();
      await emailService.sendVerificationOTP(student.email, student.name, otp);
      return res.status(200).json({
        success: true,
        message: `Verification code sent to student (${student.email})`,
      });
    } else {
      if (!student.parentEmail) {
        return res.status(400).json({ success: false, message: "Student has no guardian email address configured" });
      }
      student.parentEmailVerificationOTP = otp;
      student.parentEmailVerificationExpires = expiresAt;
      await student.save();
      await emailService.sendGuardianVerificationOTP(student.parentEmail, student.parentName, student.name, otp);
      return res.status(200).json({
        success: true,
        message: `Verification code sent to guardian (${student.parentEmail})`,
      });
    }
  } catch (error) {
    logger.error("Error resending verification email", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to dispatch verification email", error: error.message });
  }
};

module.exports = {
  createStudent,
  updateStudent,
  getStudentDetailed,
  overrideVerification,
  resendVerification,
};
