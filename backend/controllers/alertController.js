// controllers/alertController.js
const Alert = require('../models/Alert');
const User = require('../models/User');
const Timetable = require('../models/Timetable');
const LeaveRequest = require('../models/LeaveRequest');
const mongoose = require('mongoose');
const logger = require('../utils/logger');
const {
  publishAlertCreated,
  publishAlertUpdated,
  publishAlertExpired,
} = require('../events/publishers');

/**
 * CREATE ANNOUNCEMENT/ALERT
 * Admin can create alerts for their tenant
 * Super Admin can create platform-wide alerts
 */
const SHORT_TERM_HOURS = 6;
const ANNOUNCEMENT_DAYS = 7;

const createAlert = async (req, res) => {
  try {
    const { message, isGlobal, targetRoles, expiryDate, priority, title, type, targetSections, targetCourseIds, targetBranches, targetSubjectIds } = req.body;
    const userId = req.user._id;
    const tenantId = req.user.tenantId;
    const userRole = req.user.role;

    if (!message || message.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Alert message is required' });
    }
    if (message.length > 1000) {
      return res.status(400).json({ success: false, message: 'Alert message cannot exceed 1000 characters' });
    }

    let isPlatformAlert = false;
    let targetTenantId = tenantId;

    if (userRole === 'super_admin' && isGlobal === true) {
      isPlatformAlert = true;
      targetTenantId = null;
    } else if (userRole !== 'admin' && userRole !== 'super_admin' && userRole !== 'teacher') {
      return res.status(403).json({ success: false, message: 'Only admins and teachers can create alerts' });
    }

    let resolvedSections = Array.isArray(targetSections) ? targetSections.map(s => s.trim().toUpperCase()) : [];
    let resolvedCourseIds = Array.isArray(targetCourseIds) ? targetCourseIds.filter(Boolean) : [];
    let resolvedBranches = Array.isArray(targetBranches) ? targetBranches.map(b => b.trim()) : [];
    let resolvedSubjectIds = Array.isArray(targetSubjectIds) ? targetSubjectIds.filter(Boolean) : [];

    // If creator is a teacher, auto-derive courseId, branch & subjectId from assigned subjects for target sections
    if (userRole === 'teacher') {
      const teacher = await User.findById(userId).populate("assignedSubjects.subjectId").lean();
      const assigned = teacher?.assignedSubjects || [];

      const secSet = new Set(resolvedSections);
      const matchingAssigned = assigned.filter(a => secSet.size === 0 || secSet.has((a.section || "").trim().toUpperCase()));

      matchingAssigned.forEach(a => {
        const sub = a.subjectId;
        if (sub) {
          if (sub._id && !resolvedSubjectIds.some(id => id.toString() === sub._id.toString())) {
            resolvedSubjectIds.push(sub._id);
          }
          if (sub.courseId && !resolvedCourseIds.some(id => id.toString() === sub.courseId.toString())) {
            resolvedCourseIds.push(sub.courseId);
          }
          if (sub.branch && !resolvedBranches.includes(sub.branch)) {
            resolvedBranches.push(sub.branch);
          }
        }
      });
    }

    const alertType = type || 'announcement';
    let computedExpiry = expiryDate ? new Date(expiryDate) : null;
    if (!computedExpiry) {
      const now = new Date();
      if (alertType === 'short_term') {
        now.setHours(now.getHours() + SHORT_TERM_HOURS);
        computedExpiry = now;
      } else {
        now.setDate(now.getDate() + ANNOUNCEMENT_DAYS);
        computedExpiry = now;
      }
    }

    const newAlert = new Alert({
      message: message.trim(),
      title: title || 'Announcement',
      type: alertType,
      priority: priority || 'normal',
      isActive: true,
      isPlatformAlert,
      tenantId: targetTenantId,
      createdBy: userId,
      readBy: [userId],
      targetRoles: targetRoles || ['student', 'teacher', 'admin'],
      targetSections: resolvedSections,
      targetCourseIds: resolvedCourseIds,
      targetBranches: resolvedBranches,
      targetSubjectIds: resolvedSubjectIds,
      expiryDate: computedExpiry,
      metadata: {
        createdAt: new Date(),
        createdByRole: userRole,
        createdByName: req.user.name
      }
    });

    await newAlert.save();

    // Emit real-time event (excluding sender from live push)
    publishAlertCreated(targetTenantId, newAlert, userId ? String(userId) : null);

    return res.status(201).json({
      success: true,
      message: 'Alert created successfully',
      data: {
        id: newAlert._id,
        message: newAlert.message,
        title: newAlert.title,
        type: newAlert.type,
        priority: newAlert.priority,
        targetSections: newAlert.targetSections,
        targetCourseIds: newAlert.targetCourseIds,
        targetBranches: newAlert.targetBranches,
        targetSubjectIds: newAlert.targetSubjectIds,
        isPlatformAlert: newAlert.isPlatformAlert,
        createdAt: newAlert.createdAt,
        expiryDate: newAlert.expiryDate
      }
    });
  } catch (error) {
    logger.error('Error creating alert', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to create alert' });
  }
};

const getAlerts = async (req, res) => {
  try {
    const userId = req.user._id;
    const tenantId = req.user.tenantId;
    const userRole = req.user.role;
    const { includeExpired = false, limit = 50, priority, type } = req.query;

    if (userRole === 'parent' || req.user.accessMode === 'parent') {
      return res.status(200).json({ success: true, count: 0, alerts: [], data: [] });
    }

    // Automatically wipe out expired alerts permanently
    const now = new Date();
    await Alert.deleteMany({
      expiryDate: { $ne: null, $lt: now },
      ...(tenantId ? { tenantId } : {}),
    });

    const notExpiredCondition = {
      $or: [
        { expiryDate: null },
        { expiryDate: { $exists: false } },
        { expiryDate: { $gte: now } },
      ],
    };

    let allAlerts = [];

    if (userRole === 'super_admin') {
      const superAdminOr = req.query.tenantId
        ? [{ tenantId: req.query.tenantId }]
        : [{ isPlatformAlert: true }, { targetRoles: 'super_admin' }];

      const query = {
        isActive: true,
        $and: [
          { $or: superAdminOr },
          ...(includeExpired !== 'true' ? [notExpiredCondition] : []),
        ],
      };
      allAlerts = await Alert.find(query)
        .sort({ createdAt: -1 })
        .limit(parseInt(limit, 10))
        .populate('createdBy', 'name email role')
        .lean();
    } else if (userRole === 'teacher' || userRole === 'admin') {
      const query = {
        isActive: true,
        $and: [
          {
            $or: [
              // 1. Direct alert explicitly targeted to this specific user (e.g. assigned teacher)
              { tenantId, targetUsers: userId },
              // 2. Platform-wide broadcast alert
              { isPlatformAlert: true },
              // 3. General broadcast alert (must NOT have specific targetUsers)
              {
                tenantId,
                $and: [
                  { $or: [{ targetUsers: { $exists: false } }, { targetUsers: { $size: 0 } }] },
                  {
                    $or: [
                      { createdBy: userId },
                      { targetRoles: userRole },
                    ],
                  },
                ],
              },
            ],
          },
          ...(includeExpired !== 'true' ? [notExpiredCondition] : []),
        ],
      };
      allAlerts = await Alert.find(query)
        .sort({ createdAt: -1 })
        .limit(parseInt(limit, 10))
        .populate('createdBy', 'name email role')
        .lean();
    } else {
      // Student role: fetch user & enrollment profile for strict targeting
      const user = await User.findById(userId).select('section courseId branch semester email rollNo').lean();
      const Enrollment = mongoose.model('Enrollment');
      const enrollment = await Enrollment.findOne({
        $or: [
          { userId },
          ...(user?.email ? [{ email: user.email.toLowerCase() }] : []),
        ],
        tenantId,
      }).lean();

      const studentSection = (user?.section || enrollment?.section || "").trim().toUpperCase();
      const studentCourseId = user?.courseId || enrollment?.courseId || null;
      const studentBranch = (user?.branch || enrollment?.branch || "").trim().toUpperCase();

      const branchCodeMap = {
        "CSE": ["CSE", "COMPUTER SCIENCE", "COMPUTER SCIENCE & ENGINEERING"],
        "COMPUTER SCIENCE": ["CSE", "COMPUTER SCIENCE", "COMPUTER SCIENCE & ENGINEERING"],
        "CHEM": ["CHEM", "CHEMISTRY"],
        "CHEMISTRY": ["CHEM", "CHEMISTRY"],
        "ME": ["ME", "MECHANICAL", "MECHANICAL ENGINEERING"],
        "ECE": ["ECE", "ELECTRONICS"],
        "CIVIL": ["CIVIL", "CIVIL ENGINEERING"]
      };

      const validBranches = branchCodeMap[studentBranch] || (studentBranch ? [studentBranch] : []);

      const rawAlerts = await Alert.find({
        isActive: true,
        $and: [
          {
            $or: [
              { tenantId, targetUsers: userId },
              {
                tenantId,
                $and: [
                  { $or: [{ targetUsers: { $exists: false } }, { targetUsers: { $size: 0 } }] },
                  { targetRoles: { $in: ['student'] } },
                ],
              },
              { isPlatformAlert: true },
            ],
          },
          ...(includeExpired !== 'true' ? [notExpiredCondition] : []),
        ],
      })
        .sort({ createdAt: -1 })
        .limit(parseInt(limit, 10))
        .populate('createdBy', 'name email role')
        .lean();

      // Filter alerts strictly against student's section, courseId, and branch
      allAlerts = rawAlerts.filter((alert) => {
        if (alert.isPlatformAlert) return true;

        const hasSec = Array.isArray(alert.targetSections) && alert.targetSections.length > 0;
        const hasCourse = Array.isArray(alert.targetCourseIds) && alert.targetCourseIds.length > 0;
        const hasBranch = Array.isArray(alert.targetBranches) && alert.targetBranches.length > 0;

        // Global tenant alert (no target specified)
        if (!hasSec && !hasCourse && !hasBranch) return true;

        if (hasSec) {
          const matchSec = alert.targetSections.some((s) => String(s).trim().toUpperCase() === studentSection);
          if (!matchSec) return false;
        }

        if (hasCourse && studentCourseId) {
          const matchCourse = alert.targetCourseIds.some((cid) => cid.toString() === studentCourseId.toString());
          if (!matchCourse) return false;
        }

        if (hasBranch && validBranches.length > 0) {
          const matchBranch = alert.targetBranches.some((b) =>
            validBranches.includes(String(b).trim().toUpperCase())
          );
          if (!matchBranch) return false;
        }

        return true;
      });
    }

    return res.status(200).json({
      success: true,
      count: allAlerts.length,
      data: allAlerts.map(alert => ({
        _id: alert._id,
        id: alert._id,
        title: alert.title,
        message: alert.message,
        type: alert.type,
        priority: alert.priority,
        actionUrl: alert.actionUrl || null,
        actionLabel: alert.actionLabel || null,
        targetRoles: alert.targetRoles || [],
        targetUsers: alert.targetUsers || [],
        targetSections: alert.targetSections,
        targetCourseIds: alert.targetCourseIds,
        targetBranches: alert.targetBranches,
        isPlatformAlert: alert.isPlatformAlert,
        isRead: Boolean(
          alert.readBy &&
          alert.readBy.some(uid => uid.toString() === req.user._id.toString())
        ),
        createdAt: alert.createdAt,
        expiryDate: alert.expiryDate,
        metadata: alert.metadata || null,
        createdBy: alert.createdBy ? {
          id: alert.createdBy._id,
          name: alert.createdBy.name,
          role: alert.createdBy.role
        } : null
      }))
    });
  } catch (error) {
    logger.error('Error fetching alerts', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch alerts' });
  }
};

/**
 * UPDATE ALERT
 * Admin can update their own alerts
 */
const updateAlert = async (req, res) => {
  try {
    const { alertId } = req.params;
    const { message, title, priority, expiryDate, isActive } = req.body;
    const userId = req.user._id;
    const tenantId = req.user.tenantId;
    const userRole = req.user.role;

    // Find alert
    const alert = userRole === 'super_admin'
      ? await Alert.findById(alertId)
      : await Alert.findOne({ _id: alertId, tenantId });
    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    // Update fields
    if (message) alert.message = message.trim();
    if (title) alert.title = title;
    if (priority) alert.priority = priority;
    if (expiryDate) alert.expiryDate = new Date(expiryDate);
    if (isActive !== undefined) alert.isActive = isActive;

    alert.updatedAt = new Date();
    alert.metadata.updatedBy = userId;
    alert.metadata.updatedAt = new Date();

    await alert.save();

    // Emit real-time event (excluding sender from live push)
    publishAlertUpdated(alert.tenantId, alert, userId);

    return res.status(200).json({
      success: true,
      message: 'Alert updated successfully',
      data: alert
    });

  } catch (error) {
    logger.error('Error updating alert', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to update alert',
      error: error.message
    });
  }
};

/**
 * DELETE ALERT
 * Admin can delete their own alerts
 */
const deleteAlert = async (req, res) => {
  try {
    const { alertId } = req.params;
    const tenantId = req.user.tenantId;
    const userRole = req.user.role;

    const alert = userRole === 'super_admin'
      ? await Alert.findById(alertId)
      : await Alert.findOne({ _id: alertId, tenantId });
    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    // Soft delete or hard delete? Let's do soft delete
    alert.isActive = false;
    alert.deletedAt = new Date();
    alert.deletedBy = req.user._id;
    await alert.save();

    // Emit real-time event (excluding sender from live push)
    publishAlertExpired(alert.tenantId, alert._id, req.user._id);

    return res.status(200).json({
      success: true,
      message: 'Alert deleted successfully'
    });

  } catch (error) {
    logger.error('Error deleting alert', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to delete alert',
      error: error.message
    });
  }
};

/**
 * GET ALERT STATISTICS
 * Admin can see alert statistics for their tenant
 */
const getAlertStats = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const userRole = req.user.role;
    const { fromDate, toDate } = req.query;

    let query = { isActive: true };

    if (userRole === 'super_admin') {
      // Super admin sees all
    } else {
      query.$or = [
        { tenantId: tenantId },
        { isPlatformAlert: true }
      ];
    }

    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) query.createdAt.$lte = new Date(toDate);
    }

    const stats = await Alert.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          activeNow: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { expiryDate: null },
                    { expiryDate: { $gte: new Date() } }
                  ]
                },
                1,
                0
              ]
            }
          },
          byPriority: {
            $push: "$priority"
          },
          platformWide: {
            $sum: { $cond: [{ $eq: ["$isPlatformAlert", true] }, 1, 0] }
          }
        }
      },
      {
        $project: {
          total: 1,
          activeNow: 1,
          platformWide: 1,
          lowPriority: {
            $size: {
              $filter: { input: "$byPriority", as: "p", cond: { $eq: ["$$p", "low"] } }
            }
          },
          normalPriority: {
            $size: {
              $filter: { input: "$byPriority", as: "p", cond: { $eq: ["$$p", "normal"] } }
            }
          },
          highPriority: {
            $size: {
              $filter: { input: "$byPriority", as: "p", cond: { $eq: ["$$p", "high"] } }
            }
          },
          urgentPriority: {
            $size: {
              $filter: { input: "$byPriority", as: "p", cond: { $eq: ["$$p", "urgent"] } }
            }
          }
        }
      }
    ]);

    return res.status(200).json({
      success: true,
      message: 'Alert statistics retrieved',
      data: stats.length > 0 ? stats[0] : {
        total: 0,
        activeNow: 0,
        platformWide: 0,
        lowPriority: 0,
        normalPriority: 0,
        highPriority: 0,
        urgentPriority: 0
      }
    });

  } catch (error) {
    logger.error('Error fetching alert stats', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch statistics',
      error: error.message
    });
  }
};

/**
 * MARK ALERT AS READ (for user-specific read tracking)
 */
const markAlertAsRead = async (req, res) => {
  try {
    const { alertId } = req.params;
    const userId = req.user._id;

    await Alert.findByIdAndUpdate(alertId, {
      $addToSet: { readBy: userId }
    });

    return res.status(200).json({
      success: true,
      message: 'Alert marked as read'
    });

  } catch (error) {
    logger.error('Error marking alert as read', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to mark alert as read',
      error: error.message
    });
  }
};

/**
 * MARK ALL ALERTS AS READ (for current user)
 */
const markAllAlertsAsRead = async (req, res) => {
  try {
    const userId = req.user._id;
    const tenantId = req.user.tenantId;

    await Alert.updateMany(
      {
        isActive: true,
        $or: [{ tenantId }, { isPlatformAlert: true }],
        readBy: { $ne: userId }
      },
      { $addToSet: { readBy: userId } }
    );

    return res.status(200).json({
      success: true,
      message: 'All alerts marked as read'
    });

  } catch (error) {
    logger.error('Error marking all alerts as read', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to mark all alerts as read',
      error: error.message
    });
  }
};

/**
 * GET AUTOMATED ALERTS (Tenant Admin dedicated section)
 * Full ledger of automated system notifications for the tenant
 */
const getAutomatedAlerts = async (req, res) => {
  try {
    let tenantId = req.user.tenantId || req.query.tenantId;
    const { status = 'all', priority, type, search, page = 1, limit = 20 } = req.query;

    const automatedTypes = [
      'absence_escalation',
      'attendance_warning',
      'system',
      'proxy_warning',
      'promotion_notice',
      'fee_reminder'
    ];

    const query = {
      type: type && automatedTypes.includes(type) ? type : { $in: automatedTypes },
      isActive: true,
    };

    if (tenantId) {
      query.tenantId = tenantId;
    }

    if (priority && priority !== 'all') {
      query.priority = priority;
    }

    if (status === 'unresolved') {
      query['metadata.resolved'] = { $ne: true };
    } else if (status === 'resolved') {
      query['metadata.resolved'] = true;
    }

    if (search && search.trim()) {
      const s = search.trim();
      query.$or = [
        { title: { $regex: s, $options: 'i' } },
        { message: { $regex: s, $options: 'i' } },
        { 'metadata.studentName': { $regex: s, $options: 'i' } },
        { 'metadata.rollNo': { $regex: s, $options: 'i' } },
        { 'metadata.section': { $regex: s, $options: 'i' } },
      ];
    }

    const skip = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const take = parseInt(limit, 10);

    const tenantFilter = tenantId ? { tenantId } : {};

    const [alerts, total, unresolvedCount, absenceCount, proxyCount] = await Promise.all([
      Alert.find(query)
        .sort({ 'metadata.resolved': 1, priority: -1, createdAt: -1 })
        .skip(skip)
        .limit(take)
        .populate('createdBy', 'name email')
        .lean(),
      Alert.countDocuments(query),
      Alert.countDocuments({
        ...tenantFilter,
        type: { $in: automatedTypes },
        isActive: true,
        'metadata.resolved': { $ne: true },
      }),
      Alert.countDocuments({
        ...tenantFilter,
        type: 'absence_escalation',
        isActive: true,
      }),
      Alert.countDocuments({
        ...tenantFilter,
        type: { $in: ['system', 'proxy_warning'] },
        isActive: true,
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        alerts,
        pagination: {
          total,
          page: parseInt(page, 10),
          pages: Math.ceil(total / take) || 1,
          limit: take,
        },
        stats: {
          total,
          unresolved: unresolvedCount,
          unresolvedCount,
          absenceEscalations: absenceCount,
          absenceCount,
          systemProxyAlerts: proxyCount,
          proxyCount,
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching automated alerts', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch automated alerts' });
  }
};

/**
 * RESOLVE / ACKNOWLEDGE ALERT
 */
const resolveAlert = async (req, res) => {
  try {
    const alertId = req.params.alertId || req.params.id;
    if (!alertId || !mongoose.Types.ObjectId.isValid(alertId)) {
      return res.status(400).json({ success: false, message: 'Invalid or missing alert ID' });
    }

    const { note } = req.body || {};
    const query = { _id: alertId };
    if (req.user.role !== 'super_admin' && req.user.tenantId) {
      query.tenantId = req.user.tenantId;
    }

    const alert = await Alert.findOne(query);
    if (!alert) {
      return res.status(404).json({ success: false, message: 'Alert not found' });
    }

    const currentResolved = Boolean(alert.metadata?.resolved);
    const nextResolved = !currentResolved;

    alert.metadata = {
      ...(alert.metadata || {}),
      resolved: nextResolved,
      resolvedAt: nextResolved ? new Date() : null,
      resolvedBy: nextResolved ? req.user.name : null,
      resolvedByName: nextResolved ? req.user.name : null,
      resolvedById: nextResolved ? req.user._id : null,
      resolutionNote: nextResolved && note ? String(note).trim() : (nextResolved ? (alert.metadata?.resolutionNote || '') : null),
    };

    alert.markModified('metadata');
    await alert.save();

    return res.status(200).json({
      success: true,
      message: nextResolved ? 'Alert acknowledged and marked as resolved' : 'Alert marked as action required',
      data: alert,
    });
  } catch (error) {
    logger.error('Error resolving alert', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to update alert resolution' });
  }
};

/**
 * TEST TRIGGER AUTOMATED ALERT (Simulation for Tenant Admins)
 */
const testTriggerAutomatedAlert = async (req, res) => {
  try {
    let tenantId = req.user.tenantId || req.body.tenantId || req.query.tenantId;
    if (!tenantId && req.user.role === 'super_admin') {
      const Tenant = require('../models/Tenant');
      const firstTenant = await Tenant.findOne().select('_id');
      tenantId = firstTenant?._id || null;
    }

    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'No target tenant found for simulation' });
    }

    const { type = 'absence_escalation', severity = 'high' } = req.body;

    const titleMap = {
      absence_escalation: 'Test Escalation: 3 Consecutive Absences Simulation',
      attendance_warning: 'Test Notice: Low Attendance Defaulter Warning (<75%)',
      proxy_warning: 'Test Security: Unusual IP Attendance Pattern Detected',
      promotion_notice: 'Test Academic: Semester Promotion Readiness Notice',
      fee_reminder: 'Test Finance: Tuition Fee Payment Due Notice',
    };

    const messageMap = {
      absence_escalation: 'Sample Student (Roll No: TEST-101) in Section A has missed 3 consecutive scheduled classes. Automated early warning test execution.',
      attendance_warning: 'Sample Student attendance is currently 68.5% (below institutional threshold of 75%). Academic intervention advised.',
      proxy_warning: 'Simulated 45 attendance marks from single IP address 192.168.1.100 flagged for biometric review.',
      promotion_notice: 'Promotion scanner simulated audit: 24 students ready for Semester 4 rollover.',
      fee_reminder: 'Tuition fee installment due in 7 days for Semester 3 cohort.',
    };

    const testAlert = await Alert.create({
      tenantId,
      title: titleMap[type] || 'Automated System Test Notification',
      message: messageMap[type] || 'This is an automated system notification simulation for validation.',
      type: type === 'proxy_warning' ? 'system' : type,
      priority: severity,
      isActive: true,
      targetRoles: ['admin'],
      expiryDate: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      metadata: {
        isTestSimulation: true,
        studentName: 'Sample Student',
        rollNo: 'TEST-101',
        section: 'A',
        streakLength: 3,
        triggeredBy: req.user.name,
        triggeredAt: new Date(),
        resolved: false,
      },
    });

    publishAlertCreated(tenantId, testAlert, null);

    return res.status(201).json({
      success: true,
      message: 'Test automated notification generated and published to your campus stream',
      data: testAlert,
    });
  } catch (error) {
    logger.error('Error triggering test automated alert', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to test-trigger alert' });
  }
};


/**
 * Mark Attendance Directly from Event Duty Alert (Teacher / Admin)
 * POST /api/alerts/:alertId/mark-present
 */
const markAttendanceFromAlert = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { alertId } = req.params;

    const alert = await Alert.findOne({ _id: alertId, tenantId });
    if (!alert) {
      return res.status(404).json({ success: false, message: 'Alert not found' });
    }

    if (!alert.metadata || !alert.metadata.isEventDutyAlert) {
      return res.status(400).json({ success: false, message: 'This alert is not an event duty attendance alert' });
    }

    const { timetableId, students = [], dateStr, eventTitle = 'Campus Event' } = alert.metadata;

    if (!timetableId) {
      return res.status(400).json({ success: false, message: 'No timetable slot associated with this alert' });
    }

    if (!students || students.length === 0) {
      return res.status(400).json({ success: false, message: 'No students found in this alert notice' });
    }

    const Timetable = require('../models/Timetable');
    const Attendance = require('../models/Attendance');
    const Subject = require('../models/Subject');
    const { toISODateString } = require('../utils/dateFormatter');

    const slot = await Timetable.findOne({ _id: timetableId, tenantId }).lean();
    if (!slot) {
      return res.status(404).json({ success: false, message: 'Scheduled timetable class slot not found' });
    }

    // Teacher authorization: User must be teacher of slot, or targeted user, or admin
    if (req.user.role === 'teacher') {
      const isTeacherOfSlot = slot.teacherId?.toString() === req.user._id.toString();
      const isTargetedUser = alert.targetUsers?.some(uid => uid.toString() === req.user._id.toString());
      if (!isTeacherOfSlot && !isTargetedUser) {
        return res.status(403).json({
          success: false,
          message: 'You are not assigned as the teacher for this timetable class',
        });
      }
    }

    const attendanceDate = new Date(dateStr ? `${dateStr}T12:00:00.000Z` : (alert.createdAt || new Date()));
    const sessionDateStr = toISODateString(attendanceDate);
    const classSessionId = `${slot.subjectId}_${slot.section}_${sessionDateStr}_${slot._id}`;

    let subject = null;
    if (slot.subjectId) {
      subject = await Subject.findById(slot.subjectId).lean();
    }

    let markedCount = 0;
    const updatedStudentNames = [];

    for (const st of students) {
      const studentId = st.studentId || st._id || st.id;
      if (!studentId) continue;

      let attRecord = await Attendance.findOne({
        tenantId,
        studentId,
        timetableId: slot._id,
        date: {
          $gte: new Date(`${sessionDateStr}T00:00:00.000Z`),
          $lte: new Date(`${sessionDateStr}T23:59:59.999Z`),
        },
      });

      if (attRecord) {
        attRecord.status = 'present';
        attRecord.remarks = `Event Duty Approved: ${eventTitle}`;
        attRecord.teacherId = req.user._id;
        await attRecord.save();
      } else {
        attRecord = new Attendance({
          tenantId,
          studentId,
          subjectId: slot.subjectId,
          subject: {
            subjectCode: slot.subjectCode || subject?.subjectCode || '',
            subjectName: slot.subjectName || subject?.subjectName || '',
          },
          teacherId: req.user._id,
          section: slot.section,
          date: attendanceDate,
          status: 'present',
          semester: slot.semester || subject?.semester || 1,
          createdBy: req.user._id,
          classSessionId,
          timetableId: slot._id,
          day: slot.day,
          startTime: slot.startTime,
          endTime: slot.endTime,
          room: slot.room || '',
          remarks: `Event Duty Approved: ${eventTitle}`,
          studentStats: {
            totalClasses: 0,
            presentCount: 0,
            absentCount: 0,
            currentPercentage: 100,
          },
        });
        await attRecord.save();
      }
      markedCount++;
      if (st.name) updatedStudentNames.push(st.name);
    }

    // Flag alert metadata
    alert.metadata.attendanceMarked = true;
    alert.metadata.attendanceMarkedAt = new Date();
    alert.metadata.attendanceMarkedBy = req.user.name;
    alert.markModified('metadata');
    await alert.save();

    return res.status(200).json({
      success: true,
      message: `Attendance marked as Present for ${updatedStudentNames.join(', ') || `${markedCount} student(s)`} in ${slot.subjectName || slot.subjectCode} (${slot.section}).`,
      data: {
        alertId: alert._id,
        attendanceMarked: true,
        attendanceMarkedAt: alert.metadata.attendanceMarkedAt,
        markedCount,
        subjectName: slot.subjectName || slot.subjectCode,
        section: slot.section,
      },
    });
  } catch (error) {
    logger.error('Error marking attendance from alert', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to mark attendance from alert' });
  }
};

/**
 * GET REAL-TIME ACTION COUNTS FOR USER SIDEBAR BADGES
 * Aggregates pending items, classes, exams, events, and dues across all roles
 */
const getActionCounts = async (req, res) => {
  try {
    const user = req.user;
    const tenantId = user.tenantId;
    const role = user.role;
    const userId = user._id;

    const counts = {
      leaves: 0,
      timetable: 0,
      attendanceAlerts: 0,
      events: 0,
      exams: 0,
      admissions: 0,
      fees: 0,
      library: 0,
      lms: 0,
      alerts: 0,
    };

    // 1. Unread Alerts
    try {
      counts.alerts = await Alert.countDocuments({
        tenantId,
        isActive: true,
        readBy: { $ne: userId },
        $or: [
          { targetUsers: userId },
          { targetRoles: role },
          { isPlatformAlert: true },
        ],
      });
    } catch {}

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const todayDayName = dayNames[now.getDay()];

    // 2. Timetable / Classes Today (Routine schedules do not generate unread alert badges)
    counts.timetable = 0;

    // 2b. Attendance History / Fidelity Badges
    try {
      const Attendance = mongoose.model('Attendance');
      if (role === 'teacher') {
        // Unsubmitted attendance registers for teacher's classes today
        const scheduledToday = await Timetable.find({
          tenantId,
          teacherId: userId,
          day: todayDayName,
          isActive: true,
        }).select('_id').lean();

        if (scheduledToday.length > 0) {
          const markedSlotIds = await Attendance.distinct('timetableId', {
            tenantId,
            timetableId: { $in: scheduledToday.map(s => s._id) },
            date: { $gte: startOfToday, $lte: endOfToday },
          });
          counts.attendanceAlerts = Math.max(0, scheduledToday.length - markedSlotIds.length);
        }
      } else if (role === 'student') {
        // Count subjects where attendance percentage is below statutory 75%
        const records = await Attendance.aggregate([
          { $match: { tenantId: new mongoose.Types.ObjectId(tenantId), studentId: new mongoose.Types.ObjectId(userId) } },
          {
            $group: {
              _id: "$subjectId",
              total: { $sum: 1 },
              present: { $sum: { $cond: [{ $in: ["$status", ["present", "late"]] }, 1, 0] } },
            },
          },
        ]);
        counts.attendanceAlerts = records.filter(r => r.total > 0 && ((r.present / r.total) * 100) < 75).length;
      } else if (role === 'admin' || role === 'super_admin') {
        // Attendance warnings / escalations
        counts.attendanceAlerts = await Alert.countDocuments({
          tenantId,
          isActive: true,
          type: { $in: ['attendance_warning', 'absence_escalation'] },
          readBy: { $ne: userId },
        });
      }
    } catch {}

    // 3. Leaves
    try {
      if (role === 'admin' || role === 'super_admin') {
        counts.leaves = await LeaveRequest.countDocuments({
          tenantId,
          status: 'pending',
        });
      } else if (role === 'teacher') {
        const studentPending = await LeaveRequest.countDocuments({
          tenantId,
          applicantRole: { $ne: 'teacher' },
          status: 'pending',
          $or: [{ assignedTeacherId: userId }, { mentorId: userId }],
        });

        // Check if teacher holds custom role with faculty leave governance permissions
        let facultyPending = 0;
        try {
          const freshUser = await User.findById(userId).select('customRoles').lean();
          const userRoleIds = (freshUser?.customRoles || []).map(cr => cr.roleId || cr).filter(Boolean);
          if (userRoleIds.length > 0) {
            const CustomRole = mongoose.model('CustomRole');
            const heldRoles = await CustomRole.find({ _id: { $in: userRoleIds }, isActive: true }).lean();
            const hasFacultyLeavePerm = heldRoles.some(r =>
              (r.permissions || []).some(p => ['leaves:faculty_manage', 'leaves:faculty_approve', 'leaves:manage'].includes(p))
            );
            if (hasFacultyLeavePerm) {
              facultyPending = await LeaveRequest.countDocuments({
                tenantId,
                applicantRole: 'teacher',
                status: 'pending',
              });
            }
          }
        } catch {}

        counts.leaves = studentPending + facultyPending;
      } else if (role === 'student') {
        counts.leaves = await LeaveRequest.countDocuments({
          tenantId,
          studentId: userId,
          status: { $in: ['approved', 'rejected'] },
          updatedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        });
      }
    } catch {}

    // 4. Events (Happening today or within 48h)
    const in48Hours = new Date(Date.now() + 48 * 60 * 60 * 1000);
    try {
      const Event = mongoose.model('Event');
      counts.events = await Event.countDocuments({
        tenantId,
        status: { $in: ['published', 'ongoing', 'upcoming'] },
        startDate: { $lte: in48Hours },
        endDate: { $gte: startOfToday },
      });
    } catch {}

    // 5. Exams (Upcoming in 7 days or pending grading)
    const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    try {
      const Exam = mongoose.model('Exam');
      if (role === 'teacher') {
        counts.exams = await Exam.countDocuments({
          tenantId,
          $or: [
            { createdBy: userId, date: { $gte: startOfToday, $lte: in7Days } },
            { createdBy: userId, isResultsPublished: false, date: { $lte: endOfToday } },
          ],
        });
      } else if (role === 'student' || role === 'admin' || role === 'super_admin') {
        counts.exams = await Exam.countDocuments({
          tenantId,
          date: { $gte: startOfToday, $lte: in7Days },
        });
      }
    } catch {}

    // 6. Admissions (Admin only)
    if (role === 'admin' || role === 'super_admin') {
      try {
        const Admission = mongoose.model('AdmissionApplication');
        counts.admissions = await Admission.countDocuments({
          tenantId,
          status: { $in: ['submitted', 'under_review', 'pending'] },
        });
      } catch {}
    }

    // 7. Library (Overdue books or due within 3 days)
    try {
      const BookTransaction = mongoose.model('BookTransaction');
      if (role === 'admin' || role === 'super_admin') {
        counts.library = await BookTransaction.countDocuments({
          tenantId,
          status: 'issued',
          dueDate: { $lt: now },
        });
      } else {
        counts.library = await BookTransaction.countDocuments({
          tenantId,
          userId: userId,
          status: 'issued',
          dueDate: { $lt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) },
        });
      }
    } catch {}

    // 8. Fees (Pending or overdue)
    try {
      const Fee = mongoose.model('Fee');
      if (role === 'student') {
        counts.fees = await Fee.countDocuments({
          tenantId,
          studentId: userId,
          status: { $in: ['pending', 'overdue', 'partially_paid'] },
        });
      } else if (role === 'admin' || role === 'super_admin') {
        counts.fees = await Fee.countDocuments({
          tenantId,
          status: 'overdue',
        });
      }
    } catch {}

    // 9. LMS Course Hub (Due assignments or submissions needing grading)
    try {
      const Assignment = mongoose.model('Assignment');
      if (role === 'student') {
        counts.lms = await Assignment.countDocuments({
          tenantId,
          dueDate: { $gte: now, $lte: in48Hours },
          status: 'published',
        });
      } else if (role === 'teacher') {
        counts.lms = await Assignment.countDocuments({
          tenantId,
          teacherId: userId,
          'submissions.status': 'submitted',
        });
      }
    } catch {}

    return res.status(200).json({
      success: true,
      data: counts,
    });
  } catch (err) {
    logger.error('Error computing action counts', { error: err.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to calculate action counts',
      error: err.message,
    });
  }
};

module.exports = {
  getActionCounts,
  markAttendanceFromAlert,
  createAlert,
  getAlerts,
  updateAlert,
  deleteAlert,
  getAlertStats,
  markAlertAsRead,
  markAllAlertsAsRead,
  getAutomatedAlerts,
  resolveAlert,
  testTriggerAutomatedAlert,
};