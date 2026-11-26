const CourseMaterial = require('../models/CourseMaterial');
const Assignment = require('../models/Assignment');
const User = require('../models/User');
const Subject = require('../models/Subject');
const Alert = require('../models/Alert');
const Tenant = require('../models/Tenant');
const sseManager = require('../utils/sseManager');
const storageService = require('../utils/storageService');
const logger = require('../utils/logger');
const path = require('path');

/**
 * Helper to verify teacher authorization on subject/section
 */
async function verifyTeacherSubjectScope(user, subjectId, section = null) {
  if (user.role === 'admin' || user.role === 'super_admin') return true;

  const CustomRole = require('../models/CustomRole');
  const teacher = await User.findById(user._id)
    .populate('customRoles.roleId')
    .select('assignedSubjects customRoles role');
  if (!teacher || teacher.role !== 'teacher') return false;

  // Check if teacher has org-wide LMS manage authority via any active custom role
  const hasLmsAdmin = (teacher.customRoles || []).some((cr) => {
    const roleDoc = cr.roleId;
    return (
      roleDoc &&
      roleDoc.isActive !== false &&
      Array.isArray(roleDoc.permissions) &&
      roleDoc.permissions.includes('lms:manage_all')
    );
  });
  if (hasLmsAdmin) return true;

  const assignments = teacher.assignedSubjects || [];
  return assignments.some((a) => {
    const matchesSubject = a.subjectId && a.subjectId.toString() === subjectId.toString();
    if (!matchesSubject) return false;
    if (!section || section === 'ALL' || !a.section) return true;
    return String(a.section).trim().toUpperCase() === String(section).trim().toUpperCase();
  });
}

// 1. Upload Syllabus / Lecture Material
exports.uploadMaterial = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { courseId, subjectId, semester = 1, title, description, fileType = 'pdf' } = req.body;

    let fileUrl = req.body.fileUrl;
    if (req.file) {
      fileUrl = await storageService.storeFile(req.file, tenantId);
    } else if (fileUrl && !/^(https?:\/\/|\/uploads\/)/i.test(String(fileUrl).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid fileUrl protocol. Only http(s) or /uploads/ URLs are allowed.',
      });
    }

    if (!courseId || !subjectId || !title || !fileUrl) {
      return res.status(400).json({
        success: false,
        message: 'Course, subject, title, and a valid file are required',
      });
    }

    // Teacher subject-scoping check
    if (req.user.role === 'teacher') {
      const allowed = await verifyTeacherSubjectScope(req.user, subjectId);
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: 'Access restricted: You may only upload materials for your assigned subjects.',
        });
      }
    }

    const material = new CourseMaterial({
      tenantId,
      courseId,
      subjectId,
      semester: parseInt(semester, 10) || 1,
      title: title.trim(),
      description: (description || '').trim(),
      fileUrl: fileUrl.trim(),
      fileType: req.file ? req.file.mimetype : fileType,
      uploadedBy: req.user._id,
    });

    await material.save();

    // Generate automated broadcast alert for students enrolled in this course & subject (honoring tenant automation rules)
    try {
      const tenantDoc = await Tenant.findById(tenantId).select('settings').lean();
      const autoSettings = tenantDoc?.settings?.automatedNotifications || {};
      if (autoSettings.enableMaterialBroadcasts !== false) {
        const subjDoc = await Subject.findById(subjectId).select('subjectName subjectCode').lean();
        const subjLabel = subjDoc ? (subjDoc.subjectName || subjDoc.subjectCode) : 'Course';
        const newAlert = await Alert.create({
          tenantId,
          title: `Course Material: ${title.trim()}`,
          message: `${req.user.name || 'Faculty'} uploaded new study material for ${subjLabel}. Check the Course Hub to download handouts.`,
          type: 'announcement',
          priority: 'normal',
          createdBy: req.user._id,
          targetRoles: ['student'],
          targetCourseIds: courseId ? [courseId] : [],
          targetSubjectIds: subjectId ? [subjectId] : [],
          metadata: {
            materialId: material._id,
            category: 'material_uploaded',
          },
        });
        sseManager.publish(tenantId, 'alert.created', { alert: newAlert }, { excludeUserId: req.user._id });
      }
    } catch (alertErr) {
      logger.warn('Failed to dispatch alert for course material', { error: alertErr.message });
    }

    return res.status(201).json({ success: true, message: 'Material published successfully', material });
  } catch (err) {
    logger.error('uploadMaterial error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to upload material', error: err.message });
  }
};

// 2. Get Materials for a Subject or Course
exports.getMaterials = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const query = { tenantId };

    if (req.query.subjectId) query.subjectId = req.query.subjectId;
    if (req.query.courseId) query.courseId = req.query.courseId;
    if (req.query.semester) query.semester = parseInt(req.query.semester, 10);

    // Default student scoping to current semester
    if (req.user.role === 'student' && req.query.allSemesters !== 'true' && !req.query.semester) {
      if (req.user.semester) query.semester = parseInt(req.user.semester, 10);
      if (req.user.courseId && !req.query.courseId) query.courseId = req.user.courseId;
    }

    const materials = await CourseMaterial.find(query)
      .populate('uploadedBy', 'name role')
      .populate('subjectId', 'subjectName subjectCode name code')
      .populate('courseId', 'name code')
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, materials });
  } catch (err) {
    logger.error('getMaterials error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch course materials' });
  }
};

// 3. Create Assignment
exports.createAssignment = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const {
      courseId,
      subjectId,
      semester = 1,
      section = 'ALL',
      title,
      description,
      instructions = '',
      dueDate,
      maxMarks = 20,
      passingMarks = 8,
      minFileSizeMB = 0,
      maxFileSizeMB = 25,
      allowedFormats = ['.pdf', '.docx', '.zip'],
    } = req.body;

    if (!courseId || !subjectId || !title || !dueDate) {
      return res.status(400).json({ success: false, message: 'Course, subject, title, and due date are required' });
    }

    const parsedMinSize = Math.max(0, parseFloat(minFileSizeMB) || 0);
    const parsedMaxSize = Math.max(0.1, parseFloat(maxFileSizeMB) || 25);
    if (parsedMinSize > 0 && parsedMinSize > parsedMaxSize) {
      return res.status(400).json({
        success: false,
        message: `Minimum document size (${parsedMinSize} MB) cannot exceed maximum size (${parsedMaxSize} MB).`,
      });
    }

    let normalizedFormats = ['.pdf', '.docx', '.zip'];
    if (Array.isArray(allowedFormats) && allowedFormats.length > 0) {
      normalizedFormats = allowedFormats
        .map((f) => String(f).trim().toLowerCase())
        .map((f) => (f.startsWith('.') ? f : `.${f}`))
        .filter(Boolean);
    } else if (typeof allowedFormats === 'string' && allowedFormats.trim()) {
      try {
        const parsed = JSON.parse(allowedFormats);
        if (Array.isArray(parsed) && parsed.length > 0) {
          normalizedFormats = parsed
            .map((f) => String(f).trim().toLowerCase())
            .map((f) => (f.startsWith('.') ? f : `.${f}`))
            .filter(Boolean);
        }
      } catch {
        normalizedFormats = allowedFormats
          .split(',')
          .map((f) => String(f).trim().toLowerCase())
          .map((f) => (f.startsWith('.') ? f : `.${f}`))
          .filter(Boolean);
      }
    }

    // Teacher subject-scoping check
    if (req.user.role === 'teacher') {
      const allowed = await verifyTeacherSubjectScope(req.user, subjectId, section);
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: 'Access restricted: You may only post assignments for your assigned subjects and sections.',
        });
      }
    }

    let attachmentUrl = req.body.attachmentUrl || '';
    let attachmentName = '';
    if (req.file) {
      attachmentUrl = await storageService.storeFile(req.file, tenantId);
      attachmentName = req.file.originalname;
    } else if (attachmentUrl && !/^(https?:\/\/|\/uploads\/)/i.test(String(attachmentUrl).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid attachmentUrl protocol. Only http(s) or /uploads/ URLs are allowed.',
      });
    }

    const targetSection = (section || 'ALL').toUpperCase().trim();

    const assignment = new Assignment({
      tenantId,
      courseId,
      subjectId,
      semester: parseInt(semester, 10) || 1,
      section: targetSection,
      title: title.trim(),
      description: (description || '').trim(),
      instructions: (instructions || '').trim(),
      dueDate: new Date(dueDate),
      maxMarks: parseFloat(maxMarks) || 20,
      passingMarks: parseFloat(passingMarks) || 8,
      minFileSizeMB: parsedMinSize,
      maxFileSizeMB: parsedMaxSize,
      allowedFormats: normalizedFormats,
      attachmentUrl,
      attachmentName,
      createdBy: req.user._id,
      submissions: [],
    });

    await assignment.save();

    // Generate automated broadcast alert for targeted students (honoring tenant automation rules)
    try {
      const tenantDoc = await Tenant.findById(tenantId).select('settings').lean();
      const autoSettings = tenantDoc?.settings?.automatedNotifications || {};
      if (autoSettings.enableAssignmentBroadcasts !== false) {
        const subjDoc = await Subject.findById(subjectId).select('subjectName subjectCode').lean();
        const subjLabel = subjDoc ? (subjDoc.subjectName || subjDoc.subjectCode) : 'Course';
        const newAlert = await Alert.create({
          tenantId,
          title: `New Assignment: ${title.trim()}`,
          message: `${req.user.name || 'Faculty'} posted an assignment for ${subjLabel}${targetSection !== 'ALL' ? ` (Section ${targetSection})` : ''}. Due: ${new Date(dueDate).toLocaleDateString()}.`,
          type: 'announcement',
          priority: 'normal',
          createdBy: req.user._id,
          targetRoles: ['student'],
          targetCourseIds: courseId ? [courseId] : [],
          targetSubjectIds: subjectId ? [subjectId] : [],
          targetSections: targetSection !== 'ALL' ? [targetSection] : [],
          metadata: {
            assignmentId: assignment._id,
            semester: parseInt(semester, 10) || 1,
            category: 'assignment_created',
          },
        });
        sseManager.publish(tenantId, 'alert.created', { alert: newAlert }, { excludeUserId: req.user._id });
      }
    } catch (alertErr) {
      logger.warn('Failed to dispatch alert for new assignment', { error: alertErr.message });
    }

    return res.status(201).json({ success: true, message: 'Assignment created successfully', assignment });
  } catch (err) {
    logger.error('createAssignment error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to create assignment', error: err.message });
  }
};

// 4. Get Assignments
exports.getAssignments = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const query = { tenantId };

    if (req.query.subjectId) query.subjectId = req.query.subjectId;
    if (req.query.courseId) query.courseId = req.query.courseId;
    if (req.query.semester) query.semester = parseInt(req.query.semester, 10);
    if (req.query.section && req.query.section !== 'ALL') {
      query.$or = [{ section: 'ALL' }, { section: req.query.section.toUpperCase() }];
    }

    // Default student scoping to their active semester, course and assigned section
    if (req.user.role === 'student') {
      const studentSemester = req.query.semester
        ? parseInt(req.query.semester, 10)
        : (req.user.semester ? parseInt(req.user.semester, 10) : null);

      if (studentSemester && req.query.allSemesters !== 'true') {
        query.semester = studentSemester;
      }
      if (req.user.courseId && !req.query.courseId) {
        query.courseId = req.user.courseId;
      }
      const studentSec = (req.user.section || '').trim().toUpperCase();
      if (req.query.section && req.query.section !== 'ALL') {
        query.$or = [{ section: 'ALL' }, { section: req.query.section.toUpperCase() }];
      } else if (req.query.allSections !== 'true' && studentSec && !req.query.section) {
        query.$or = [
          { section: 'ALL' },
          { section: studentSec },
          { section: '' },
          { section: null },
          { section: { $exists: false } },
        ];
      }
    }

    const assignments = await Assignment.find(query)
      .populate('subjectId', 'subjectName subjectCode name code')
      .populate('courseId', 'name code')
      .populate('createdBy', 'name email')
      .populate('submissions.studentId', 'name email rollNo section')
      .populate('submissions.gradedBy', 'name email')
      .sort({ dueDate: 1 })
      .lean();

    return res.json({ success: true, assignments });
  } catch (err) {
    logger.error('getAssignments error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch assignments' });
  }
};

// 5. Submit Assignment
exports.submitAssignment = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const studentId = req.user._id;

    const assignment = await Assignment.findOne({ _id: id, tenantId });
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    let fileUrl = req.body.fileUrl;
    let fileName = '';
    let fileSizeMB = 0;

    if (req.file) {
      fileName = req.file.originalname;
      const fileExt = path.extname(fileName).toLowerCase();

      // 1. Suggested / Allowed Formats Validation
      const rawFormats = Array.isArray(assignment.allowedFormats) && assignment.allowedFormats.length > 0
        ? assignment.allowedFormats
        : ['.pdf', '.docx', '.zip'];
      const normalizedAllowed = rawFormats.map((f) => (f.startsWith('.') ? f.toLowerCase() : `.${f.toLowerCase()}`));

      if (!normalizedAllowed.includes(fileExt)) {
        return res.status(400).json({
          success: false,
          message: `Invalid file format "${fileExt}". Allowed format(s) for this assignment: ${normalizedAllowed.join(', ')}`,
        });
      }

      // 2. Minimum & Maximum Document Size Validation
      fileSizeMB = parseFloat((req.file.size / (1024 * 1024)).toFixed(2));
      const minLimit = assignment.minFileSizeMB || 0;
      const maxLimit = assignment.maxFileSizeMB || 25;

      if (minLimit > 0 && fileSizeMB < minLimit) {
        return res.status(400).json({
          success: false,
          message: `Uploaded document size (${fileSizeMB} MB) is below the required minimum of ${minLimit} MB.`,
        });
      }

      if (maxLimit > 0 && fileSizeMB > maxLimit) {
        return res.status(400).json({
          success: false,
          message: `Uploaded document size (${fileSizeMB} MB) exceeds the maximum allowed limit of ${maxLimit} MB.`,
        });
      }

      fileUrl = await storageService.storeFile(req.file, tenantId);
    } else if (fileUrl && !/^(https?:\/\/|\/uploads\/)/i.test(String(fileUrl).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid submission fileUrl protocol. Only http(s) or /uploads/ URLs are allowed.',
      });
    }

    if (!fileUrl) {
      return res.status(400).json({ success: false, message: 'Submission file is required' });
    }

    const now = new Date();
    const isLate = now > assignment.dueDate;

    // Check if student already submitted
    const existingIndex = assignment.submissions.findIndex(
      (s) => s.studentId.toString() === studentId.toString()
    );

    if (existingIndex !== -1) {
      assignment.submissions[existingIndex].fileUrl = fileUrl.trim();
      assignment.submissions[existingIndex].fileName = fileName || assignment.submissions[existingIndex].fileName;
      assignment.submissions[existingIndex].fileSizeMB = fileSizeMB || assignment.submissions[existingIndex].fileSizeMB;
      assignment.submissions[existingIndex].submittedAt = now;
      assignment.submissions[existingIndex].isLate = isLate;
    } else {
      assignment.submissions.push({
        studentId,
        fileUrl: fileUrl.trim(),
        fileName,
        fileSizeMB,
        submittedAt: now,
        isLate,
      });
    }

    await assignment.save();

    return res.json({
      success: true,
      message: `Assignment submitted successfully!${isLate ? ' (Submitted after deadline - marked Late)' : ''}`,
      isLate,
      submission: assignment.submissions.find((s) => s.studentId.toString() === studentId.toString()),
      assignment,
    });
  } catch (err) {
    logger.error('submitAssignment error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to submit assignment' });
  }
};

// 6. Grade Assignment Submission
exports.gradeSubmission = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id, submissionId } = req.params;
    const { marksObtained, feedback } = req.body;

    const assignment = await Assignment.findOne({ _id: id, tenantId });
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    // Teacher authorization check
    if (req.user.role === 'teacher') {
      const allowed = await verifyTeacherSubjectScope(req.user, assignment.subjectId, assignment.section);
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: 'Access restricted: You may only grade submissions for your assigned subjects/sections.',
        });
      }
    }

    const submission = assignment.submissions.id(submissionId);
    if (!submission) {
      return res.status(404).json({ success: false, message: 'Submission not found' });
    }

    if (marksObtained !== undefined && marksObtained !== null && marksObtained !== '') {
      submission.marksObtained = Math.min(assignment.maxMarks, Math.max(0, parseFloat(marksObtained)));
    }
    if (feedback !== undefined) {
      submission.feedback = String(feedback).trim();
    }
    submission.gradedBy = req.user._id;
    submission.gradedAt = new Date();

    await assignment.save();

    // Notify student via Alert and SSE
    try {
      if (submission.studentId) {
        const studentUserId = submission.studentId._id || submission.studentId;
        await Alert.create({
          tenantId,
          userId: studentUserId,
          type: 'lms',
          title: `Assignment Graded: ${assignment.title}`,
          message: `Your submission for "${assignment.title}" has been evaluated: ${submission.marksObtained ?? '—'}/${assignment.maxMarks} marks.${submission.feedback ? ` Faculty remark: "${submission.feedback}"` : ''}`,
          priority: 'normal',
          read: false,
        });

        sseManager.broadcastToTenant(tenantId, 'alert_created', {
          userId: studentUserId.toString(),
          title: `Assignment Graded: ${assignment.title}`,
        });
      }
    } catch (alertErr) {
      logger.warn('Failed to dispatch alert for graded submission', { error: alertErr.message });
    }

    return res.json({ success: true, message: 'Submission graded successfully', submission });
  } catch (err) {
    logger.error('gradeSubmission error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to grade submission' });
  }
};

/**
 * Update Course Material
 * PUT /api/lms/materials/:id
 */
exports.updateMaterial = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const { title, description, semester, fileType } = req.body;

    const material = await CourseMaterial.findOne({ _id: id, tenantId });
    if (!material) {
      return res.status(404).json({ success: false, message: 'Material not found' });
    }

    // Authorization: Admin or creator or scoped teacher
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      const isCreator = material.uploadedBy && material.uploadedBy.toString() === req.user._id.toString();
      const hasScope = await verifyTeacherSubjectScope(req.user, material.subjectId);
      if (!isCreator && !hasScope) {
        return res.status(403).json({ success: false, message: 'Unauthorized to edit this material' });
      }
    }

    if (title) material.title = String(title).trim();
    if (description !== undefined) material.description = String(description).trim();
    if (semester) material.semester = parseInt(semester, 10) || material.semester;
    if (fileType) material.fileType = fileType;

    if (req.file) {
      if (material.fileUrl) {
        await storageService.deleteFile(material.fileUrl);
      }
      material.fileUrl = await storageService.storeFile(req.file, tenantId);
      material.fileType = req.file.mimetype;
    } else if (req.body.fileUrl) {
      const nextUrl = String(req.body.fileUrl).trim();
      if (!/^(https?:\/\/|\/uploads\/)/i.test(nextUrl)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid fileUrl protocol. Only http(s) or /uploads/ URLs are allowed.',
        });
      }
      material.fileUrl = nextUrl;
    }

    await material.save();
    return res.json({ success: true, message: 'Course material updated successfully', material });
  } catch (err) {
    logger.error('updateMaterial error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to update course material' });
  }
};

/**
 * Delete Course Material
 * DELETE /api/lms/materials/:id
 */
exports.deleteMaterial = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const material = await CourseMaterial.findOne({ _id: id, tenantId });
    if (!material) {
      return res.status(404).json({ success: false, message: 'Material not found' });
    }

    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      const isCreator = material.uploadedBy && material.uploadedBy.toString() === req.user._id.toString();
      const hasScope = await verifyTeacherSubjectScope(req.user, material.subjectId);
      if (!isCreator && !hasScope) {
        return res.status(403).json({ success: false, message: 'Unauthorized to delete this material' });
      }
    }

    if (material.fileUrl) {
      await storageService.deleteFile(material.fileUrl);
    }
    await CourseMaterial.deleteOne({ _id: id, tenantId });

    return res.json({ success: true, message: 'Course material deleted successfully' });
  } catch (err) {
    logger.error('deleteMaterial error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to delete course material' });
  }
};

/**
 * Update Assignment
 * PUT /api/lms/assignments/:id
 */
exports.updateAssignment = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const {
      title,
      description,
      instructions,
      dueDate,
      maxMarks,
      passingMarks,
      minFileSizeMB,
      maxFileSizeMB,
      section,
      semester,
      allowedFormats,
    } = req.body;

    const assignment = await Assignment.findOne({ _id: id, tenantId });
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    // Authorization: Admin or creator or scoped teacher
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      const isCreator = assignment.createdBy && assignment.createdBy.toString() === req.user._id.toString();
      const hasScope = await verifyTeacherSubjectScope(req.user, assignment.subjectId, assignment.section);
      if (!isCreator && !hasScope) {
        return res.status(403).json({ success: false, message: 'Unauthorized to edit this assignment' });
      }
    }

    if (title) assignment.title = String(title).trim();
    if (description !== undefined) assignment.description = String(description).trim();
    if (instructions !== undefined) assignment.instructions = String(instructions).trim();
    if (dueDate) assignment.dueDate = new Date(dueDate);
    if (maxMarks !== undefined) assignment.maxMarks = parseFloat(maxMarks) || assignment.maxMarks;
    if (passingMarks !== undefined) assignment.passingMarks = parseFloat(passingMarks) || assignment.passingMarks;

    const nextMinSize = minFileSizeMB !== undefined ? Math.max(0, parseFloat(minFileSizeMB) || 0) : assignment.minFileSizeMB;
    const nextMaxSize = maxFileSizeMB !== undefined ? Math.max(0.1, parseFloat(maxFileSizeMB) || 25) : assignment.maxFileSizeMB;
    if (nextMinSize > 0 && nextMinSize > nextMaxSize) {
      return res.status(400).json({
        success: false,
        message: `Minimum document size (${nextMinSize} MB) cannot exceed maximum size (${nextMaxSize} MB).`,
      });
    }
    if (minFileSizeMB !== undefined) assignment.minFileSizeMB = nextMinSize;
    if (maxFileSizeMB !== undefined) assignment.maxFileSizeMB = nextMaxSize;

    if (section !== undefined) assignment.section = String(section || 'ALL').toUpperCase().trim();
    if (semester !== undefined) assignment.semester = parseInt(semester, 10) || assignment.semester;

    if (allowedFormats !== undefined) {
      let normalized = ['.pdf', '.docx', '.zip'];
      if (Array.isArray(allowedFormats) && allowedFormats.length > 0) {
        normalized = allowedFormats
          .map((f) => String(f).trim().toLowerCase())
          .map((f) => (f.startsWith('.') ? f : `.${f}`))
          .filter(Boolean);
      } else if (typeof allowedFormats === 'string' && allowedFormats.trim()) {
        try {
          const parsed = JSON.parse(allowedFormats);
          if (Array.isArray(parsed) && parsed.length > 0) {
            normalized = parsed
              .map((f) => String(f).trim().toLowerCase())
              .map((f) => (f.startsWith('.') ? f : `.${f}`))
              .filter(Boolean);
          }
        } catch {
          normalized = allowedFormats
            .split(',')
            .map((f) => String(f).trim().toLowerCase())
            .map((f) => (f.startsWith('.') ? f : `.${f}`))
            .filter(Boolean);
        }
      }
      assignment.allowedFormats = normalized;
    }

    if (req.file) {
      if (assignment.attachmentUrl) {
        await storageService.deleteFile(assignment.attachmentUrl);
      }
      assignment.attachmentUrl = await storageService.storeFile(req.file, tenantId);
      assignment.attachmentName = req.file.originalname;
    } else if (req.body.attachmentUrl !== undefined) {
      const nextUrl = String(req.body.attachmentUrl).trim();
      if (nextUrl && !/^(https?:\/\/|\/uploads\/)/i.test(nextUrl)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid attachmentUrl protocol. Only http(s) or /uploads/ URLs are allowed.',
        });
      }
      assignment.attachmentUrl = nextUrl;
    }

    await assignment.save();
    return res.json({ success: true, message: 'Assignment updated successfully', assignment });
  } catch (err) {
    logger.error('updateAssignment error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to update assignment' });
  }
};

/**
 * Delete Assignment
 * DELETE /api/lms/assignments/:id
 */
exports.deleteAssignment = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const assignment = await Assignment.findOne({ _id: id, tenantId });
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      const isCreator = assignment.createdBy && assignment.createdBy.toString() === req.user._id.toString();
      const hasScope = await verifyTeacherSubjectScope(req.user, assignment.subjectId, assignment.section);
      if (!isCreator && !hasScope) {
        return res.status(403).json({ success: false, message: 'Unauthorized to delete this assignment' });
      }
    }

    if (assignment.attachmentUrl) {
      await storageService.deleteFile(assignment.attachmentUrl);
    }
    await Assignment.deleteOne({ _id: id, tenantId });

    return res.json({ success: true, message: 'Assignment deleted successfully' });
  } catch (err) {
    logger.error('deleteAssignment error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to delete assignment' });
  }
};
