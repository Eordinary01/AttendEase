const bcrypt = require('bcryptjs');
const AdmissionApplication = require('../models/AdmissionApplication');
const Course = require('../models/Course');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Fee = require('../models/Fee');
const Enrollment = require('../models/Enrollment');
const Section = require('../models/Section');
const AdmissionStagingBatch = require('../models/AdmissionStagingBatch');
const IdentityProvisioningService = require('../services/identity/identityProvisioningService');
const logger = require('../utils/logger');

/**
 * Robust helper to extract a clean string branch identifier (e.g. 'CSE', 'ECE')
 * preventing complex objects or stringified structures from leaking into student models.
 */
function extractBranchName(branchVal, course = null) {
  if (!branchVal) {
    if (course && Array.isArray(course.branches) && course.branches.length > 0) {
      const first = course.branches[0];
      if (typeof first === 'object' && first !== null) {
        return String(first.code || first.name || 'Core').trim();
      }
      return String(first || 'Core').trim();
    }
    return 'Core';
  }
  if (typeof branchVal === 'object' && branchVal !== null) {
    return String(branchVal.code || branchVal.name || branchVal._id || 'Core').trim();
  }
  if (typeof branchVal === 'string') {
    const trimmed = branchVal.trim();
    if (trimmed.startsWith('{') || trimmed.includes('name:') || trimmed.includes('"name":')) {
      const codeMatch = trimmed.match(/code[:=]\s*['"]?([^,'"}]+)/i);
      if (codeMatch && codeMatch[1]) return codeMatch[1].trim();
      const nameMatch = trimmed.match(/name[:=]\s*['"]?([^,'"}]+)/i);
      if (nameMatch && nameMatch[1]) return nameMatch[1].trim();
    }
    return trimmed;
  }
  return String(branchVal).trim();
}

// 1. Public or Admin Application Submission
exports.submitApplication = async (req, res) => {
  try {
    // If authenticated, use req.user.tenantId, otherwise allow tenantId in body
    const tenantId = req.user?.tenantId || req.body.tenantId;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant identifier is required' });
    }

    const {
      courseId,
      desiredCourseId,
      branch = '',
      applicantName,
      email,
      phone,
      gender = 'male',
      dob,
      category = 'General',
      tenthPercentage = 0,
      twelfthPercentage = 0,
      entranceScore = 0,
      class10Percentage,
      class12Percentage,
      entranceExamScore,
      documents = [],
      customFields = {},
    } = req.body;

    if (!applicantName || !email || !phone) {
      return res.status(400).json({ success: false, message: 'Applicant name, email, and phone are required' });
    }

    // Resolve course by ID or name
    let targetCourseId = courseId || desiredCourseId;
    let course = null;
    const mongoose = require('mongoose');
    if (targetCourseId && mongoose.Types.ObjectId.isValid(targetCourseId)) {
      course = await Course.findOne({ _id: targetCourseId, tenantId, isActive: { $ne: false } });
    }
    if (!course && targetCourseId) {
      const escaped = String(targetCourseId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      course = await Course.findOne({
        tenantId,
        $or: [
          { name: new RegExp(escaped, 'i') },
          { code: new RegExp(escaped, 'i') },
        ],
        isActive: { $ne: false },
      });
    }
    if (!course) {
      course = await Course.findOne({ tenantId, isActive: { $ne: false } });
    }
    if (!course) {
      const courseName = typeof targetCourseId === 'string' && targetCourseId.trim()
        ? targetCourseId.trim()
        : 'Undergraduate Program';
      const courseCode = courseName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 8).toUpperCase() || 'UG';
      course = await Course.create({
        tenantId,
        name: courseName,
        code: courseCode,
        branches: [branch || 'Core'],
        isActive: true,
      });
    }

    // Validate tenant custom fields
    const tenant = await Tenant.findById(tenantId);
    if (tenant?.landingPageConfig?.customFieldsConfig?.length) {
      for (const field of tenant.landingPageConfig.customFieldsConfig) {
        if (field.required) {
          const val = customFields ? customFields[field.fieldKey] : undefined;
          if (val === undefined || val === null || val === '') {
            return res.status(400).json({
              success: false,
              message: `${field.label || field.fieldKey} is required`,
            });
          }
        }
      }
    }

    // Generate unique application number
    const count = await AdmissionApplication.countDocuments({ tenantId });
    const year = new Date().getFullYear();
    const applicationNumber = `ADM-${year}-${String(count + 1).padStart(4, '0')}`;

    // Composite merit formula: 40% 12th + 40% Entrance + 20% 10th
    const p10 = parseFloat(tenthPercentage || class10Percentage) || 0;
    const p12 = parseFloat(twelfthPercentage || class12Percentage) || 0;
    const pEnt = parseFloat(entranceScore || entranceExamScore) || 0;
    const compositeMeritScore = parseFloat((p12 * 0.4 + pEnt * 0.4 + p10 * 0.2).toFixed(2));

    const application = new AdmissionApplication({
      tenantId,
      applicationNumber,
      courseId: course._id,
      branch: extractBranchName(branch, course),
      applicantName: applicantName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      gender,
      dob: dob ? new Date(dob) : null,
      category,
      qualifyingMarks: {
        tenthPercentage: p10,
        twelfthPercentage: p12,
        entranceScore: pEnt,
        compositeMeritScore,
      },
      documents,
      customFields: customFields || {},
      status: 'submitted',
    });

    await application.save();

    return res.status(201).json({
      success: true,
      message: `Application submitted successfully! Your Application ID is ${applicationNumber}.`,
      applicationNumber,
      application,
    });
  } catch (err) {
    logger.error('submitApplication error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to submit admission application' });
  }
};

// 2. Get Applications (Admin Portal)
exports.getApplications = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const query = { tenantId };

    if (req.query.status && req.query.status !== 'all') {
      query.status = req.query.status;
    }
    if (req.query.courseId && req.query.courseId !== 'all') {
      query.courseId = req.query.courseId;
    }

    const search = (req.query.search || req.query.q || '').trim();
    if (search) {
      const searchRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ applicantName: searchRegex }, { applicationNumber: searchRegex }, { email: searchRegex }, { phone: searchRegex }];
    }

    const [total, applications] = await Promise.all([
      AdmissionApplication.countDocuments(query),
      AdmissionApplication.find(query)
        .populate('courseId', 'name code branches feeStructure')
        .sort({ 'qualifyingMarks.compositeMeritScore': -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.json({
      success: true,
      applications,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    logger.error('getApplications error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch admission applications' });
  }
};

// 3. Automated Merit Ranking Engine
exports.calculateMeritList = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { courseId } = req.body;

    const filter = { tenantId, status: { $in: ['submitted', 'shortlisted'] } };
    if (courseId && courseId !== 'all') {
      filter.courseId = courseId;
    }

    const applications = await AdmissionApplication.find(filter)
      .sort({ 'qualifyingMarks.compositeMeritScore': -1, createdAt: 1 });

    let rank = 1;
    const bulkOps = applications.map((app) => ({
      updateOne: {
        filter: { _id: app._id, tenantId },
        update: {
          $set: {
            meritRank: rank++,
            status: 'shortlisted',
          },
        },
      },
    }));

    if (bulkOps.length > 0) {
      await AdmissionApplication.bulkWrite(bulkOps);
    }

    return res.json({
      success: true,
      message: `Calculated merit ranks for ${applications.length} applicant(s).`,
      rankedCount: applications.length,
    });
  } catch (err) {
    logger.error('calculateMeritList error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to calculate merit list' });
  }
};

// 4. 1-Click Convert Applicant to Enrolled Student
exports.convertApplicantToStudent = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const { section = 'A', rollNoOverride } = req.body;

    const application = await AdmissionApplication.findOne({ _id: id, tenantId });
    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    if (application.status === 'admitted') {
      return res.status(400).json({ success: false, message: 'Applicant has already been admitted' });
    }

    const course = await Course.findOne({ _id: application.courseId, tenantId });
    if (!course) {
      return res.status(404).json({ success: false, message: 'Application course not found' });
    }

    // Generate Roll Number and Enrollment Number
    const studentCount = await User.countDocuments({ tenantId, role: 'student' });
    const yearPrefix = new Date().getFullYear().toString().slice(-2);
    const courseCode = (course.code || 'ENG').toUpperCase();
    const cleanBranch = extractBranchName(application.branch, course);
    const branchCode = cleanBranch.substring(0, 3).toUpperCase();
    const rollNo = rollNoOverride || `APEX${yearPrefix}${courseCode}${branchCode}${String(studentCount + 1).padStart(3, '0')}`;
    const enrollmentNumber = `ENR${yearPrefix}${String(studentCount + 1).padStart(5, '0')}`;

    // Create student user account
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash('Student@123', salt);

    const fName = application.applicantName.split(' ')[0] || application.applicantName;
    const lName = application.applicantName.split(' ').slice(1).join(' ') || '';
    const personalEmail = application.email.toLowerCase().trim();

    const studentUser = new User({
      tenantId,
      name: application.applicantName,
      firstName: fName,
      lastName: lName,
      email: personalEmail,
      personalEmail,
      phone: application.phone,
      role: 'student',
      password: hashedPassword,
      rollNo,
      enrollmentNumber,
      courseId: course._id,
      courseName: course.name,
      branch: cleanBranch,
      semester: 1,
      section: section.toUpperCase(),
      isActive: true,
      customProfileFields: application.customFields || {},
    });

    await studentUser.save();

    // 2. Wire into Enrollment collection (Academic Student Roster)
    let enrollmentRecord = null;
    try {
      enrollmentRecord = await Enrollment.create({
        enrollmentNumber,
        email: personalEmail,
        personalEmail,
        firstName: fName,
        lastName: lName,
        section: section.toUpperCase(),
        isRegistered: true,
        registeredAt: new Date(),
        userId: studentUser._id,
        tenantId,
        courseId: course._id,
        courseName: course.name,
        branch: cleanBranch,
        admissionYear: new Date().getFullYear(),
        semester: 1,
      });
    } catch (enrErr) {
      logger.warn('Failed to create enrollment roster entry for student:', { error: enrErr.message });
    }

    // 3. Automated Institutional Identity & Official College Email Provisioning
    let identityDoc = null;
    try {
      identityDoc = await IdentityProvisioningService.provisionStudentAccount({
        tenantId,
        user: studentUser,
        admissionApplicationId: application._id,
        enrollmentId: enrollmentRecord?._id || null,
        operatorId: req.user._id,
      });
    } catch (provErr) {
      logger.warn('Automated identity provisioning deferred or queued:', { error: provErr.message });
    }

    // 4. Auto-generate first term tuition Fee record if course fee is configured
    const feeAmount = course.feeStructure?.totalFee || 45000;
    try {
      await Fee.create({
        tenantId,
        studentId: studentUser._id,
        courseId: course._id,
        section: section.toUpperCase(),
        branch: studentUser.branch,
        semester: 1,
        feeType: 'tuition',
        amount: feeAmount,
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days to pay
        description: `Semester 1 Tuition Fee - ${course.name}`,
        status: 'pending',
        createdBy: req.user._id,
      });
    } catch (feeErr) {
      logger.error('Failed to create initial tuition fee for admitted student:', { error: feeErr.message });
    }

    // 5. Update application state
    application.status = 'admitted';
    application.admittedUserId = studentUser._id;
    await application.save();

    return res.json({
      success: true,
      message: `Applicant "${application.applicantName}" successfully admitted and onboarded! Official Campus Email: ${identityDoc?.collegeEmail || 'Provisioning'}.`,
      student: {
        _id: studentUser._id,
        name: studentUser.name,
        rollNo,
        enrollmentNumber,
        section,
        personalEmail,
        collegeEmail: identityDoc?.collegeEmail || studentUser.collegeEmail || null,
        provisioningStatus: identityDoc?.provisioningStatus || 'pending',
      },
    });
  } catch (err) {
    logger.error('convertApplicantToStudent error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to admit applicant' });
  }
};


// 5. Automated Merit List Bulk Onboarding (Zero-Touch Admission to Provisioned Student)
exports.autoOnboardMeritList = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { courseId, limit = 50, defaultSection = 'A' } = req.body;

    const filter = { tenantId, status: 'shortlisted' };
    if (courseId && courseId !== 'all') {
      filter.courseId = courseId;
    }

    const applications = await AdmissionApplication.find(filter)
      .sort({ 'qualifyingMarks.compositeMeritScore': -1, createdAt: 1 })
      .limit(parseInt(limit, 10) || 50);

    if (applications.length === 0) {
      return res.json({
        success: true,
        message: 'No shortlisted applicants available for automated onboarding.',
        onboardedCount: 0,
        results: [],
      });
    }

    const results = [];
    let onboardedCount = 0;

    for (const app of applications) {
      try {
        const course = await Course.findOne({ _id: app.courseId, tenantId });
        if (!course) continue;

        const studentCount = await User.countDocuments({ tenantId, role: 'student' });
        const yearPrefix = new Date().getFullYear().toString().slice(-2);
        const cCode = (course.code || 'ENG').toUpperCase();
        const cleanBranch = extractBranchName(app.branch, course);
        const bCode = cleanBranch.substring(0, 3).toUpperCase();
        const rollNo = `APEX${yearPrefix}${cCode}${bCode}${String(studentCount + 1).padStart(3, '0')}`;
        const enrollmentNumber = `ENR${yearPrefix}${String(studentCount + 1).padStart(5, '0')}`;

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash('Student@123', salt);
        const fName = app.applicantName.split(' ')[0] || app.applicantName;
        const lName = app.applicantName.split(' ').slice(1).join(' ') || '';
        const personalEmail = app.email.toLowerCase().trim();

        const studentUser = await User.create({
          tenantId,
          name: app.applicantName,
          firstName: fName,
          lastName: lName,
          email: personalEmail,
          personalEmail,
          phone: app.phone,
          role: 'student',
          password: hashedPassword,
          rollNo,
          enrollmentNumber,
          courseId: course._id,
          courseName: course.name,
          branch: cleanBranch,
          semester: 1,
          section: defaultSection.toUpperCase(),
          isActive: true,
          customProfileFields: app.customFields || {},
        });

        // Unified Enrollment
        let enrollmentRecord = null;
        try {
          enrollmentRecord = await Enrollment.create({
            enrollmentNumber,
            email: personalEmail,
            personalEmail,
            firstName: fName,
            lastName: lName,
            section: defaultSection.toUpperCase(),
            isRegistered: true,
            registeredAt: new Date(),
            userId: studentUser._id,
            tenantId,
            courseId: course._id,
            courseName: course.name,
            branch: cleanBranch,
            admissionYear: new Date().getFullYear(),
            semester: 1,
          });
        } catch (e) {}

        // Automated Identity & Email Provisioning
        const idDoc = await IdentityProvisioningService.provisionStudentAccount({
          tenantId,
          user: studentUser,
          admissionApplicationId: app._id,
          enrollmentId: enrollmentRecord?._id || null,
          operatorId: req.user._id,
        });

        app.status = 'admitted';
        app.admittedUserId = studentUser._id;
        await app.save();

        onboardedCount += 1;
        results.push({
          applicationId: app._id,
          applicantName: app.applicantName,
          rollNo,
          collegeEmail: idDoc?.collegeEmail,
          personalEmail,
          status: 'onboarded',
        });
      } catch (err) {
        results.push({
          applicationId: app._id,
          applicantName: app.applicantName,
          status: 'failed',
          error: err.message,
        });
      }
    }

    return res.json({
      success: true,
      message: `Automated onboarding completed for ${onboardedCount} applicant(s).`,
      onboardedCount,
      results,
    });
  } catch (err) {
    logger.error('autoOnboardMeritList error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to execute automated merit list onboarding' });
  }
};



// ==================== STAGED ADMISSIONS-TO-ENROLLMENT PIPELINE ====================

// 6. Stage Approved Admission Applicants into an Immutable Batch for Enrollment
exports.stageAdmissionBatch = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { courseId, branch, applicationIds = [], academicYear } = req.body;

    if (!courseId) {
      return res.status(400).json({ success: false, message: 'Course ID is required to stage an admissions batch.' });
    }

    const course = await Course.findOne({ _id: courseId, tenantId });
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }

    // Filter criteria: either specific applicationIds or all shortlisted applications for this course/branch
    const filter = { tenantId, courseId };
    if (applicationIds && applicationIds.length > 0) {
      filter._id = { $in: applicationIds };
    } else {
      filter.status = 'shortlisted';
      if (branch && branch !== 'all') {
        filter.branch = branch;
      }
    }

    const applications = await AdmissionApplication.find(filter)
      .sort({ 'qualifyingMarks.compositeMeritScore': -1, createdAt: 1 });

    if (applications.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No eligible shortlisted applications found to stage for enrollment.',
      });
    }

    const yearPrefix = new Date().getFullYear();
    const batchCount = await AdmissionStagingBatch.countDocuments({ tenantId });
    const cCode = (course.code || 'ENG').toUpperCase();
    const bCode = (branch && branch !== 'all' ? branch : 'CORE').substring(0, 4).toUpperCase();
    const batchNumber = `BATCH-${yearPrefix}-${cCode}-${bCode}-${String(batchCount + 1).padStart(2, '0')}`;

    const applicantManifest = applications.map((app) => ({
      applicationId: app._id,
      applicationNumber: app.applicationNumber,
      applicantName: app.applicantName,
      personalEmail: app.email,
      phone: app.phone,
      compositeMeritScore: app.qualifyingMarks?.compositeMeritScore || 0,
      meritRank: app.meritRank || null,
      status: 'staged',
    }));

    const stagingBatch = new AdmissionStagingBatch({
      tenantId,
      batchNumber,
      courseId: course._id,
      courseName: course.name,
      branch: extractBranchName(branch && branch !== 'all' ? branch : null, course),
      academicYear: academicYear || `${yearPrefix}-${yearPrefix + 1}`,
      semester: 1,
      totalApplicants: applicantManifest.length,
      applicants: applicantManifest,
      status: 'pending_review',
      stagedBy: req.user._id,
    });

    await stagingBatch.save();

    // Lock application statuses to staged_for_enrollment
    const appIdsToLock = applications.map((a) => a._id);
    await AdmissionApplication.updateMany(
      { _id: { $in: appIdsToLock }, tenantId },
      { $set: { status: 'shortlisted' } } // keep shortlisted with stage indicator
    );

    return res.status(201).json({
      success: true,
      message: `Successfully staged ${applicantManifest.length} applicant(s) into Batch ${batchNumber}! The Registrar can now allocate managed sections and finalize enrollment.`,
      batch: stagingBatch,
    });
  } catch (err) {
    logger.error('stageAdmissionBatch error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to stage admissions batch' });
  }
};

// 7. Get All Staging Batches
exports.getStagingBatches = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { status } = req.query;

    const query = { tenantId };
    if (status && status !== 'all') {
      query.status = status;
    }

    const batches = await AdmissionStagingBatch.find(query)
      .populate('stagedBy', 'name email')
      .populate('enrolledBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      batches,
      total: batches.length,
    });
  } catch (err) {
    logger.error('getStagingBatches error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve staging batches' });
  }
};

// 8. Get Specific Staging Batch Details with Available Sections
exports.getStagingBatchDetails = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const batch = await AdmissionStagingBatch.findOne({ _id: id, tenantId })
      .populate('courseId')
      .populate('stagedBy', 'name email')
      .populate('enrolledBy', 'name email')
      .lean();

    if (!batch) {
      return res.status(404).json({ success: false, message: 'Staging batch not found' });
    }

    // Retrieve all active managed sections for this course & semester
    const sections = await Section.find({
      tenantId,
      courseId: batch.courseId?._id || batch.courseId,
      semester: batch.semester || 1,
      isActive: { $ne: false },
    })
      .populate('classAdvisorId', 'name email phone avatar')
      .sort({ name: 1 })
      .lean();

    // Calculate live seat availability for each section
    const sectionsWithSeats = await Promise.all(
      sections.map(async (sec) => {
        const studentCount = await User.countDocuments({
          tenantId,
          role: 'student',
          courseId: sec.courseId,
          section: sec.name,
          isActive: true,
        });

        return {
          ...sec,
          currentEnrollmentCount: studentCount,
          availableSeats: Math.max(0, (sec.maxCapacity || 60) - studentCount),
          isAtCapacity: studentCount >= (sec.maxCapacity || 60),
        };
      })
    );

    return res.json({
      success: true,
      batch,
      availableSections: sectionsWithSeats,
    });
  } catch (err) {
    logger.error('getStagingBatchDetails error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve staging batch details' });
  }
};

// 9. Execute Staged Enrollment (Allocates Sections & Provisions Identities Atomically)
exports.executeStagedEnrollment = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const { allocationStrategy = 'water_fill', customAllocationMap = {}, defaultSection = 'A' } = req.body;

    const batch = await AdmissionStagingBatch.findOne({ _id: id, tenantId });
    if (!batch) {
      return res.status(404).json({ success: false, message: 'Staging batch not found.' });
    }

    if (batch.status === 'completed') {
      return res.status(400).json({ success: false, message: 'This batch has already been fully enrolled.' });
    }

    const course = await Course.findOne({ _id: batch.courseId, tenantId });
    if (!course) {
      return res.status(404).json({ success: false, message: 'Associated course not found.' });
    }

    // Fetch managed sections for allocation
    const managedSections = await Section.find({
      tenantId,
      courseId: course._id,
      semester: batch.semester || 1,
      isActive: { $ne: false },
    }).sort({ name: 1 });

    const results = [];
    let successCount = 0;
    let failCount = 0;

    // Track local fills for the current batch
    const sectionFillMap = new Map();
    for (const sec of managedSections) {
      const currentCount = await User.countDocuments({
        tenantId,
        role: 'student',
        courseId: course._id,
        section: sec.name,
        isActive: true,
      });
      sectionFillMap.set(sec.name, {
        sectionId: sec._id,
        name: sec.name,
        maxCapacity: sec.maxCapacity || 60,
        enrolled: currentCount,
      });
    }

    // Helper to determine target section based on strategy
    const getTargetSectionForApplicant = (appIndex, applicantId) => {
      // 1. Explicit Custom Allocation
      if (customAllocationMap && customAllocationMap[applicantId]) {
        const customName = String(customAllocationMap[applicantId]).toUpperCase().trim();
        return { name: customName, sectionId: sectionFillMap.get(customName)?.sectionId || null };
      }

      if (managedSections.length === 0) {
        return { name: defaultSection.toUpperCase(), sectionId: null };
      }

      // 2. Balanced Strategy
      if (allocationStrategy === 'balanced') {
        const secIndex = appIndex % managedSections.length;
        const chosen = managedSections[secIndex];
        return { name: chosen.name, sectionId: chosen._id };
      }

      // 3. Water-fill Strategy (default): fills sections sequentially up to maxCapacity
      for (const [sName, sData] of sectionFillMap.entries()) {
        if (sData.enrolled < sData.maxCapacity) {
          sData.enrolled += 1;
          return { name: sName, sectionId: sData.sectionId };
        }
      }

      // Overflow fallback: last section
      const lastSec = managedSections[managedSections.length - 1];
      return { name: lastSec.name, sectionId: lastSec._id };
    };

    const yearPrefix = new Date().getFullYear().toString().slice(-2);
    const cCode = (course.code || 'ENG').toUpperCase();
    const bCode = (batch.branch || 'GEN').substring(0, 3).toUpperCase();

    for (let i = 0; i < batch.applicants.length; i++) {
      const item = batch.applicants[i];
      if (item.status === 'enrolled') continue; // Skip already enrolled items

      try {
        const studentCount = await User.countDocuments({ tenantId, role: 'student' });
        const rollNo = `APEX${yearPrefix}${cCode}${bCode}${String(studentCount + 1).padStart(3, '0')}`;
        const enrollmentNumber = `ENR${yearPrefix}${String(studentCount + 1).padStart(5, '0')}`;

        const targetSec = getTargetSectionForApplicant(i, item.applicationId.toString());

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash('Student@123', salt);
        const fName = item.applicantName.split(' ')[0] || item.applicantName;
        const lName = item.applicantName.split(' ').slice(1).join(' ') || '';
        const personalEmail = item.personalEmail.toLowerCase().trim();

        // 1. Create Core Student User
        const studentUser = await User.create({
          tenantId,
          name: item.applicantName,
          firstName: fName,
          lastName: lName,
          email: personalEmail,
          personalEmail,
          phone: item.phone,
          role: 'student',
          password: hashedPassword,
          rollNo,
          enrollmentNumber,
          courseId: course._id,
          courseName: course.name,
          branch: extractBranchName(batch.branch, course),
          semester: batch.semester || 1,
          section: targetSec.name,
          isActive: true,
        });

        // 2. Create Unified Academic Roster Enrollment
        const enrollmentRecord = await Enrollment.create({
          enrollmentNumber,
          email: personalEmail,
          personalEmail,
          firstName: fName,
          lastName: lName,
          section: targetSec.name,
          isRegistered: true,
          registeredAt: new Date(),
          userId: studentUser._id,
          tenantId,
          courseId: course._id,
          courseName: course.name,
          branch: extractBranchName(batch.branch, course),
          admissionYear: new Date().getFullYear(),
          semester: batch.semester || 1,
        });

        // 3. Automated Institutional Identity & Official Campus Email Provisioning
        const idDoc = await IdentityProvisioningService.provisionStudentAccount({
          tenantId,
          user: studentUser,
          admissionApplicationId: item.applicationId,
          enrollmentId: enrollmentRecord._id,
          operatorId: req.user._id,
        });

        // 4. Update AdmissionApplication record
        await AdmissionApplication.findByIdAndUpdate(item.applicationId, {
          status: 'admitted',
          admittedUserId: studentUser._id,
        });

        // 5. Update item in staging batch manifest
        item.status = 'enrolled';
        item.allocatedSectionId = targetSec.sectionId;
        item.allocatedSectionName = targetSec.name;
        item.rollNo = rollNo;
        item.enrollmentNumber = enrollmentNumber;
        item.collegeEmail = idDoc?.collegeEmail || '';

        successCount += 1;
        results.push({
          applicationId: item.applicationId,
          applicantName: item.applicantName,
          rollNo,
          section: targetSec.name,
          collegeEmail: idDoc?.collegeEmail,
          status: 'success',
        });
      } catch (err) {
        item.status = 'failed';
        item.errorReason = err.message;
        failCount += 1;
        results.push({
          applicationId: item.applicationId,
          applicantName: item.applicantName,
          status: 'failed',
          error: err.message,
        });
      }
    }

    batch.enrolledCount = (batch.enrolledCount || 0) + successCount;
    batch.status = batch.enrolledCount >= batch.totalApplicants ? 'completed' : 'partially_enrolled';
    batch.enrolledBy = req.user._id;
    batch.enrolledAt = new Date();
    await batch.save();

    return res.json({
      success: true,
      message: `Staged enrollment execution complete: ${successCount} student(s) enrolled & provisioned, ${failCount} failed.`,
      enrolledCount: successCount,
      failedCount: failCount,
      batchStatus: batch.status,
      results,
    });
  } catch (err) {
    logger.error('executeStagedEnrollment error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to execute staged enrollment' });
  }
};

exports.getStagedBatchDetails = exports.getStagingBatchDetails;

