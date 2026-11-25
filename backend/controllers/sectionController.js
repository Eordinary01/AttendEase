const Section = require('../models/Section');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const User = require('../models/User');
const { invalidateTenantSectionsCache } = require('../utils/sectionHelper');
const logger = require('../utils/logger');

// 1. Get Sections
exports.getSections = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { courseId, branch, semester, academicYear, search } = req.query;

    const query = { tenantId, isActive: { $ne: false } };

    if (courseId && courseId !== 'all') {
      query.courseId = courseId;
    }
    if (branch && branch !== 'all') {
      query.branch = branch;
    }
    if (semester && semester !== 'all') {
      query.semester = parseInt(semester, 10);
    }
    if (academicYear && academicYear !== 'all') {
      query.academicYear = academicYear;
    }

    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ name: searchRegex }, { title: searchRegex }, { description: searchRegex }, { assignedRoom: searchRegex }];
    }

    const sections = await Section.find(query)
      .populate('courseId', 'name code durationYears branches')
      .populate('classAdvisorId', 'name email rollNo phone avatar')
      .sort({ courseId: 1, branch: 1, semester: 1, name: 1 })
      .lean();

    // Auto-sync live enrollment count from User model for accuracy
    const enriched = await Promise.all(
      sections.map(async (sec) => {
        const studentCount = await User.countDocuments({
          tenantId,
          role: 'student',
          courseId: sec.courseId?._id || sec.courseId,
          branch: sec.branch,
          semester: sec.semester,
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
      sections: enriched,
      total: enriched.length,
    });
  } catch (err) {
    logger.error('getSections error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve academic sections' });
  }
};

// 2. Create Section
exports.createSection = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const {
      courseId,
      branch,
      semester = 1,
      academicYear,
      name,
      title,
      description = '',
      maxCapacity = 60,
      classAdvisorId = null,
      assignedRoom = '',
    } = req.body;

    if (!courseId || !branch || !name || !title) {
      return res.status(400).json({
        success: false,
        message: 'Course, branch, section code (name), and title are required.',
      });
    }

    const course = await Course.findOne({ _id: courseId, tenantId, isActive: { $ne: false } });
    if (!course) {
      return res.status(404).json({ success: false, message: 'Selected course not found.' });
    }

    const cleanName = String(name).trim().toUpperCase();
    const cleanTitle = String(title).trim();
    const cleanYear = academicYear || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;

    const existing = await Section.findOne({
      tenantId,
      courseId,
      branch,
      semester: parseInt(semester, 10),
      name: cleanName,
      isActive: { $ne: false },
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Section "${cleanName}" already exists for ${course.name} (${branch}, Semester ${semester}).`,
      });
    }

    const newSection = new Section({
      tenantId,
      courseId,
      branch,
      semester: parseInt(semester, 10),
      academicYear: cleanYear,
      name: cleanName,
      title: cleanTitle,
      description: String(description || '').trim(),
      maxCapacity: Math.max(1, parseInt(maxCapacity, 10) || 60),
      classAdvisorId: classAdvisorId || null,
      assignedRoom: String(assignedRoom || '').trim(),
      createdBy: req.user._id,
      isActive: true,
    });

    await newSection.save();
    await invalidateTenantSectionsCache(tenantId);

    const populated = await Section.findById(newSection._id)
      .populate('courseId', 'name code')
      .populate('classAdvisorId', 'name email');

    return res.status(201).json({
      success: true,
      message: `Section ${cleanName} ("${cleanTitle}") created successfully!`,
      section: populated,
    });
  } catch (err) {
    logger.error('createSection error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to create academic section' });
  }
};

// 3. Update Section
exports.updateSection = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const {
      title,
      description,
      maxCapacity,
      classAdvisorId,
      assignedRoom,
      isActive,
    } = req.body;

    const section = await Section.findOne({ _id: id, tenantId });
    if (!section) {
      return res.status(404).json({ success: false, message: 'Section not found' });
    }

    if (title !== undefined) section.title = String(title).trim();
    if (description !== undefined) section.description = String(description).trim();
    if (maxCapacity !== undefined) section.maxCapacity = Math.max(1, parseInt(maxCapacity, 10) || 60);
    if (classAdvisorId !== undefined) section.classAdvisorId = classAdvisorId || null;
    if (assignedRoom !== undefined) section.assignedRoom = String(assignedRoom).trim();
    if (isActive !== undefined) section.isActive = !!isActive;

    await section.save();
    await invalidateTenantSectionsCache(tenantId);

    const updated = await Section.findById(section._id)
      .populate('courseId', 'name code')
      .populate('classAdvisorId', 'name email');

    return res.json({
      success: true,
      message: `Section ${section.name} updated successfully!`,
      section: updated,
    });
  } catch (err) {
    logger.error('updateSection error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to update academic section' });
  }
};

// 4. Delete / Deactivate Section
exports.deleteSection = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const section = await Section.findOne({ _id: id, tenantId });
    if (!section) {
      return res.status(404).json({ success: false, message: 'Section not found' });
    }

    // Check if students are actively assigned to this section
    const activeStudentCount = await User.countDocuments({
      tenantId,
      role: 'student',
      courseId: section.courseId,
      section: section.name,
      isActive: true,
    });

    if (activeStudentCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete Section ${section.name} because it currently contains ${activeStudentCount} active student(s). Reassign students first or deactivate the section.`,
      });
    }

    section.isActive = false;
    await section.save();
    await invalidateTenantSectionsCache(tenantId);

    return res.json({
      success: true,
      message: `Section ${section.name} deactivated successfully.`,
    });
  } catch (err) {
    logger.error('deleteSection error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to delete academic section' });
  }
};

// 5. 1-Click Discover & Formalize Existing Legacy Sections
exports.discoverLegacySections = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;

    // Discover distinct section strings in enrollments and users
    const [enrollmentSections, userSections, defaultCourse] = await Promise.all([
      Enrollment.distinct('section', { tenantId, section: { $exists: true, $ne: '' } }),
      User.distinct('section', { tenantId, role: 'student', section: { $exists: true, $ne: '' } }),
      Course.findOne({ tenantId, isActive: { $ne: false } }),
    ]);

    const distinctStrings = Array.from(new Set([...enrollmentSections, ...userSections]))
      .map((s) => String(s || '').trim().toUpperCase())
      .filter(Boolean);

    if (distinctStrings.length === 0) {
      return res.json({
        success: true,
        message: 'No legacy section strings found to migrate.',
        migratedCount: 0,
      });
    }

    let createdCount = 0;
    const currentYear = `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;

    for (const secName of distinctStrings) {
      const exists = await Section.findOne({
        tenantId,
        name: secName,
        isActive: { $ne: false },
      });

      if (!exists && defaultCourse) {
        await Section.create({
          tenantId,
          courseId: defaultCourse._id,
          branch: defaultCourse.branches?.[0]?.name || 'Core',
          semester: 1,
          academicYear: currentYear,
          name: secName,
          title: `Section ${secName}`,
          description: 'Migrated from legacy enrollment strings',
          maxCapacity: 60,
          isActive: true,
          createdBy: req.user._id,
        });
        createdCount += 1;
      }
    }

    await invalidateTenantSectionsCache(tenantId);

    return res.json({
      success: true,
      message: `Formalized ${createdCount} legacy section(s) into managed academic records.`,
      migratedCount: createdCount,
    });
  } catch (err) {
    logger.error('discoverLegacySections error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to discover legacy sections' });
  }
};

