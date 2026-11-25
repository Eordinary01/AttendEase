const QRCode = require('qrcode');
const mongoose = require('mongoose');
const Event = require('../models/Event');
const EventRoleAssignment = require('../models/EventRoleAssignment');
const EventAttendance = require('../models/EventAttendance');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const Alert = require('../models/Alert');
const Timetable = require('../models/Timetable');
const { publishAlertCreated, publishAlertUpdated } = require('../events/publishers');
const logger = require('../utils/logger');

// Helper to check dynamic event permissions
async function hasEventPermission(user, eventId, requiredPermission) {
  if (!user) return false;
  // Tenant Admins and Super Admins hold global clearance
  if (['admin', 'super_admin'].includes(user.role)) return true;

  const event = await Event.findById(eventId).select('createdBy').lean();
  if (event && event.createdBy?.toString() === user._id.toString()) return true;

  const assignment = await EventRoleAssignment.findOne({
    eventId,
    userId: user._id,
    permissions: requiredPermission,
  }).lean();

  return Boolean(assignment);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Checks for student class schedule overlap and notifies assigned teachers with an aggregated alert.
 */
async function notifyTeachersOfEventAttendance({ tenantId, event, studentUser, checkType = 'check-in', checkTime = new Date() }) {
  try {
    if (!studentUser || !studentUser.section) return;

    // 1. Determine day of the week
    const dayOfWeek = WEEKDAYS[checkTime.getDay()];

    // 2. Determine student's active role in the event (Lead / Organizer / Gatekeeper / Volunteer / Participant)
    const roleAssignment = await EventRoleAssignment.findOne({
      eventId: event._id,
      userId: studentUser._id,
    }).lean();

    const roleInfo = roleAssignment?.roleName || 'Attendee / Participant';

    // 3. Find scheduled classes for this student's section on today's weekday
    const timetableQuery = {
      tenantId,
      day: dayOfWeek,
      isNoClass: false,
      section: studentUser.section.trim().toUpperCase(),
    };

    if (studentUser.branch) {
      timetableQuery.$or = [
        { branch: studentUser.branch },
        { branch: '' },
        { branch: { $exists: false } },
      ];
    }

    const scheduledSlots = await Timetable.find(timetableQuery)
      .populate('teacherId', 'name email')
      .lean();

    if (!scheduledSlots || scheduledSlots.length === 0) return;

    // 4. Calculate event time window for today in minutes from midnight
    const eventStartMin = event.startDate.getHours() * 60 + event.startDate.getMinutes();
    const eventEndMin = event.endDate.getHours() * 60 + event.endDate.getMinutes();

    // 5. Check each slot for overlap
    for (const slot of scheduledSlots) {
      if (!slot.teacherId || !slot.startTime || !slot.endTime) continue;

      const [sh, sm] = slot.startTime.split(':').map(Number);
      const [eh, em] = slot.endTime.split(':').map(Number);
      const slotStartMin = sh * 60 + (sm || 0);
      const slotEndMin = eh * 60 + (em || 0);

      // Overlap condition: slot begins before event ends, and slot ends after event begins
      const hasOverlap = slotStartMin < eventEndMin && slotEndMin > eventStartMin;
      if (!hasOverlap) continue;

      const teacher = slot.teacherId;
      const todayDateStr = checkTime.toISOString().slice(0, 10);
      const timeStr = checkTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // Check if an existing aggregated alert for this teacher + timetable slot + event exists today
      const alertQuery = {
        tenantId,
        targetUsers: teacher._id,
        'metadata.eventId': event._id,
        'metadata.timetableId': slot._id,
        'metadata.dateStr': todayDateStr,
        isActive: true,
      };

      let existingAlert = await Alert.findOne(alertQuery);

      if (existingAlert) {
        let studentsList = existingAlert.metadata?.students || [];
        const existingStudentIdx = studentsList.findIndex(
          (s) => s.studentId?.toString() === studentUser._id.toString()
        );

        if (existingStudentIdx >= 0) {
          studentsList[existingStudentIdx].checkType = checkType;
          studentsList[existingStudentIdx].time = timeStr;
          studentsList[existingStudentIdx].roleInfo = roleInfo;
        } else {
          studentsList.push({
            studentId: studentUser._id,
            name: studentUser.name,
            rollNo: studentUser.rollNo,
            section: studentUser.section,
            checkType,
            time: timeStr,
            roleInfo,
          });
        }

        const studentLines = studentsList.map(
          (s) => `• ${s.name} (${s.rollNo}, Sec ${s.section}) — ${s.roleInfo} [${s.checkType === 'check-in' ? 'Checked In' : 'Checked Out'} at ${s.time}]`
        ).join('\n');

        existingAlert.message = `Event Attendance Duty Notice:\nThe following student(s) from Section ${slot.section} are attending/managing "${event.title}" during your scheduled class ${slot.subjectName || slot.subjectCode} (${slot.startTime} - ${slot.endTime}) today:\n\n${studentLines}\n\nPlease mark attendance accordingly (e.g. Present / Event Duty).`;
        existingAlert.metadata.students = studentsList;
        existingAlert.markModified('metadata');
        await existingAlert.save();

        publishAlertUpdated(tenantId, existingAlert);
      } else {
        const studentsList = [
          {
            studentId: studentUser._id,
            name: studentUser.name,
            rollNo: studentUser.rollNo,
            section: studentUser.section,
            checkType,
            time: timeStr,
            roleInfo,
          },
        ];

        const studentLine = `• ${studentUser.name} (${studentUser.rollNo}, Sec ${studentUser.section}) — ${roleInfo} [${checkType === 'check-in' ? 'Checked In' : 'Checked Out'} at ${timeStr}]`;

        const newAlert = new Alert({
          tenantId,
          title: `Event Duty: ${event.title} (${slot.subjectName || slot.subjectCode} - Sec ${slot.section})`,
          message: `Event Attendance Duty Notice:\nThe following student(s) from Section ${slot.section} are attending/managing "${event.title}" during your scheduled class ${slot.subjectName || slot.subjectCode} (${slot.startTime} - ${slot.endTime}) today:\n\n${studentLine}\n\nPlease mark attendance accordingly (e.g. Present / Event Duty).`,
          type: 'attendance_warning',
          priority: 'high',
          isActive: true,
          isPlatformAlert: false,
          createdBy: event.createdBy || null,
          targetRoles: [],
          targetUsers: [teacher._id],
          targetSections: [],
          expiryDate: new Date(new Date().setHours(23, 59, 59, 999)),
          metadata: {
            isEventDutyAlert: true,
            eventId: event._id,
            eventTitle: event.title,
            timetableId: slot._id,
            subjectId: slot.subjectId,
            subjectName: slot.subjectName || slot.subjectCode,
            timeSlot: `${slot.startTime} - ${slot.endTime}`,
            section: slot.section,
            dateStr: todayDateStr,
            students: studentsList,
          },
        });

        await newAlert.save();

        publishAlertCreated(tenantId, newAlert);
      }
    }
  } catch (err) {
    logger.error('Error notifying teacher of event attendance overlap', { error: err.message });
  }
}

/**
 * GET INSTITUTION USERS (PAGINATED & SEARCHABLE)
 * GET /api/events/users/paginated
 */
const getPaginatedUsers = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { page = 1, limit = 10, q = '', role = 'all' } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));

    const filter = {
      tenantId,
      status: { $ne: 'deleted' },
    };

    if (role && role !== 'all') {
      filter.role = role;
    }

    if (q && q.trim()) {
      const searchRegex = new RegExp(q.trim(), 'i');
      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { rollNo: searchRegex },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('name email role rollNo section department course branch')
        .sort({ role: 1, name: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: users,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum) || 1,
      },
    });
  } catch (error) {
    logger.error('Error fetching paginated users for event roles', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch users' });
  }
};

/**
 * CREATE EVENT
 * POST /api/events
 */
const createEvent = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const userId = req.user._id;

    const {
      title,
      heading = '',
      subHeading = '',
      description = '',
      registrationDeadline = null,
      category,
      venue,
      startDate,
      endDate,
      minStayMinutes = 45,
      lateEntryCutoffMinutes = 30,
      capacity = null,
      eligibility = { targetAudience: 'all' },
      scannerSettings = { allowedMethods: ['Face', 'QR'], dynamicQRRefreshSec: 15 },
      certificatesEnabled = false,
      certificateTemplate = 'standard_participation',
      status = 'Published',
    } = req.body;

    if (!title || !venue || !startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Title, venue, start date, and end date are required',
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const now = new Date(Date.now() - 5 * 60 * 1000); // 5 min grace window for network & drafting

    if (start < now) {
      return res.status(400).json({
        success: false,
        message: 'Event start date cannot be in the past',
      });
    }

    if (end <= start) {
      return res.status(400).json({
        success: false,
        message: 'End date must be strictly after start date',
      });
    }

    const parsedDeadline = registrationDeadline ? new Date(registrationDeadline) : null;
    if (parsedDeadline) {
      if (parsedDeadline < now) {
        return res.status(400).json({
          success: false,
          message: 'Registration deadline cannot be in the past',
        });
      }
      if (parsedDeadline > start) {
        return res.status(400).json({
          success: false,
          message: 'Registration deadline cannot be after the event start date',
        });
      }
    }

    const event = new Event({
      tenantId,
      title: title.trim(),
      heading: heading?.trim() || '',
      subHeading: subHeading?.trim() || '',
      description: description?.trim() || '',
      registrationDeadline: parsedDeadline,
      category: category || 'Academic',
      venue: venue.trim(),
      startDate: start,
      endDate: end,
      minStayMinutes: Number(minStayMinutes) || 0,
      lateEntryCutoffMinutes: Number(lateEntryCutoffMinutes) || 0,
      capacity: capacity ? Number(capacity) : null,
      eligibility,
      scannerSettings,
      certificatesEnabled: Boolean(certificatesEnabled),
      certificateTemplate,
      status,
      createdBy: userId,
    });

    await event.save();

    // Automatically assign the creator the "Event Lead" role with full permissions
    const allPermissions = [
      'events:manage',
      'events:manage_roles',
      'events:scan_entry',
      'events:scan_exit',
      'events:view_roster',
      'events:waive',
    ];

    await EventRoleAssignment.create({
      tenantId,
      eventId: event._id,
      userId,
      roleName: 'Event Lead',
      permissions: allPermissions,
      assignedBy: userId,
    });

    // Automatically generate institutional Alert / Notice / Circular
    try {
      const isUnlimited = !event.capacity;
      const deadlineText = parsedDeadline
        ? `${parsedDeadline.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${parsedDeadline.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : 'Open until event start';

      const startText = `${start.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      const endText = `${end.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

      const noticeMessage = [
        event.heading ? `📢 ${event.heading}` : `📢 Campus Event: ${event.title}`,
        event.subHeading ? `✨ ${event.subHeading}` : null,
        `\n📅 Schedule: ${startText} — ${endText}`,
        `📍 Venue: ${event.venue}`,
        `⏳ Last Date to Apply: ${deadlineText}`,
        `👥 Availability: Registered: 0 | Seats Left: ${isUnlimited ? 'Unlimited' : event.capacity} ${isUnlimited ? '' : `(Capacity: ${event.capacity})`}`,
        event.description ? `\n📝 Overview: ${event.description}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const noticeAlert = new Alert({
        message: noticeMessage.trim(),
        title: event.heading || event.title || 'Campus Event Announcement',
        type: 'announcement',
        priority: 'normal',
        isActive: true,
        isPlatformAlert: false,
        tenantId,
        createdBy: userId,
        readBy: [userId],
        targetRoles: ['student', 'teacher', 'admin'],
        expiryDate: parsedDeadline || end,
        metadata: {
          eventId: event._id,
          isEventNotice: true,
          heading: event.heading,
          subHeading: event.subHeading,
          eventTitle: event.title,
          venue: event.venue,
          startDate: start,
          endDate: end,
          registrationDeadline: parsedDeadline,
          capacity: event.capacity,
          registeredCount: 0,
          seatsLeft: isUnlimited ? 'Unlimited' : event.capacity,
          createdAt: new Date(),
          createdByName: req.user.name,
          createdByRole: req.user.role,
        },
      });

      await noticeAlert.save();

      event.metadata = { ...(event.metadata || {}), noticeAlertId: noticeAlert._id };
      await event.save();

      publishAlertCreated(tenantId, noticeAlert, String(userId));
    } catch (alertError) {
      logger.warn('Failed to publish automated event announcement alert', { error: alertError.message });
    }

    logger.info('Event created successfully', { eventId: event._id, tenantId, createdBy: userId });

    return res.status(201).json({
      success: true,
      message: 'Event created successfully and broadcast to institutional notices',
      data: event,
    });
  } catch (error) {
    logger.error('Error creating event', { error: error.message });
    return res.status(500).json({ success: false, message: error.message || 'Failed to create event' });
  }
};

/**
 * GET EVENTS LIST
 * GET /api/events
 */
const getEvents = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const userId = req.user._id;
    const isStudent = req.user.role === 'student';

    const { status, category, timeframe, search } = req.query;

    const query = { tenantId };
    if (status) query.status = status;
    if (category) query.category = category;

    const now = new Date();
    if (timeframe === 'upcoming') {
      query.endDate = { $gte: now };
    } else if (timeframe === 'past') {
      query.endDate = { $lt: now };
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { venue: { $regex: search, $options: 'i' } },
      ];
    }

    // Auto mark events whose endDate has passed as Completed
    await Event.updateMany(
      {
        tenantId,
        endDate: { $lt: now },
        status: { $nin: ['Cancelled', 'Completed', 'Draft'] },
      },
      { $set: { status: 'Completed' } }
    );

    const events = await Event.find(query).sort({ startDate: 1 }).lean();

    // If student, attach their personal attendance/registration status
    let userAttendanceMap = new Map();
    if (isStudent && events.length > 0) {
      const eventIds = events.map((e) => e._id);
      const attendances = await EventAttendance.find({
        eventId: { $in: eventIds },
        studentId: userId,
      }).lean();

      attendances.forEach((a) => userAttendanceMap.set(a.eventId.toString(), a));
    }

    // Attach dynamic role permissions if user holds assignments for these events
    const assignments = await EventRoleAssignment.find({
      tenantId,
      userId,
      eventId: { $in: events.map((e) => e._id) },
    }).lean();

    const roleMap = new Map();
    assignments.forEach((a) => roleMap.set(a.eventId.toString(), a));

    const enriched = events.map((event) => {
      const idStr = event._id.toString();
      const myAtt = userAttendanceMap.get(idStr);
      const myRole = roleMap.get(idStr);

      const isPast = new Date() > new Date(event.endDate);
      const computedStatus = event.status === 'Cancelled' ? 'Cancelled' : isPast ? 'Completed' : event.status;
      const isCreator = Boolean(
        (event.createdBy?._id && event.createdBy._id.toString() === userId.toString()) ||
        (event.createdBy && event.createdBy.toString() === userId.toString())
      );
      const isAdmin = ['admin', 'super_admin'].includes(req.user.role);

      return {
        ...event,
        status: computedStatus,
        myAttendance: myAtt
          ? {
              status: myAtt.status,
              checkIn: myAtt.checkIn,
              checkOut: myAtt.checkOut,
              durationMinutes: myAtt.durationMinutes,
              proofHash: myAtt.proofHash,
              certificateIssued: myAtt.certificateIssued,
            }
          : null,
        myRole: myRole
          ? {
              roleName: myRole.roleName,
              permissions: myRole.permissions,
            }
          : (isAdmin || isCreator)
          ? { roleName: isCreator ? 'Event Lead (Creator)' : 'Administrator', permissions: ['events:manage', 'events:manage_roles', 'events:scan_entry', 'events:scan_exit', 'events:view_roster', 'events:waive'] }
          : null,
      };
    });

    return res.status(200).json({
      success: true,
      data: enriched,
    });
  } catch (error) {
    logger.error('Error fetching events', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch events' });
  }
};

/**
 * GET EVENT BY ID
 * GET /api/events/:id
 */
const getEventById = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;

    const event = await Event.findOne({ _id: id, tenantId }).populate('createdBy', 'name email').lean();
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const myRole = await EventRoleAssignment.findOne({
      eventId: id,
      userId: req.user._id,
    }).lean();

    let myAttendance = null;
    if (req.user.role === 'student') {
      myAttendance = await EventAttendance.findOne({
        eventId: id,
        studentId: req.user._id,
      }).lean();
    }

    const now = new Date();
    if (now > new Date(event.endDate) && !['Cancelled', 'Draft', 'Completed'].includes(event.status)) {
      await Event.updateOne({ _id: id }, { $set: { status: 'Completed' } });
      event.status = 'Completed';
    }

    const isCreator = Boolean(
      (event.createdBy?._id && event.createdBy._id.toString() === req.user._id.toString()) ||
      (event.createdBy && event.createdBy.toString() === req.user._id.toString())
    );
    const isAdmin = ['admin', 'super_admin'].includes(req.user.role);

    const roleInfo = myRole
      ? { roleName: myRole.roleName, permissions: myRole.permissions }
      : (isAdmin || isCreator)
      ? { roleName: isCreator ? 'Event Lead (Creator)' : 'Admin', permissions: ['events:manage', 'events:manage_roles', 'events:scan_entry', 'events:scan_exit', 'events:view_roster', 'events:waive'] }
      : null;

    return res.status(200).json({
      success: true,
      data: {
        ...event,
        myRole: roleInfo,
        myAttendance,
      },
    });
  } catch (error) {
    logger.error('Error fetching event details', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch event' });
  }
};

/**
 * UPDATE EVENT
 * PUT /api/events/:id
 */
const updateEvent = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;

    const allowed = await hasEventPermission(req.user, id, 'events:manage');
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied: events:manage required' });
    }

    const event = await Event.findOne({ _id: id, tenantId });
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    // Restriction: Completed, live in-progress, or cancelled events cannot be edited
    const now = new Date();
    const isCancelled = event.status === 'Cancelled';
    const isCompleted = event.status === 'Completed' || now > event.endDate;
    const isLive = (event.status === 'Ongoing') || (now >= event.startDate && now <= event.endDate);

    if (isCancelled) {
      return res.status(400).json({ success: false, message: 'Cancelled events cannot be modified.' });
    }
    if (isCompleted) {
      return res.status(400).json({ success: false, message: 'Completed events cannot be modified.' });
    }
    if (isLive) {
      const isOnlyCancelling = req.body.status === 'Cancelled' && Object.keys(req.body).filter(k => k !== 'status').length === 0;
      if (!isOnlyCancelling) {
        return res.status(400).json({ success: false, message: 'Live in-progress events cannot be edited while in session.' });
      }
    }

    const updateFields = [
      'title',
      'heading',
      'subHeading',
      'registrationDeadline',
      'description',
      'category',
      'venue',
      'startDate',
      'endDate',
      'minStayMinutes',
      'lateEntryCutoffMinutes',
      'capacity',
      'eligibility',
      'scannerSettings',
      'certificatesEnabled',
      'certificateTemplate',
      'status',
    ];

    updateFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        if (field === 'registrationDeadline') {
          event[field] = req.body[field] ? new Date(req.body[field]) : null;
        } else if (field === 'startDate' || field === 'endDate') {
          event[field] = req.body[field] ? new Date(req.body[field]) : event[field];
        } else if (field === 'capacity') {
          event[field] = req.body[field] !== null && req.body[field] !== '' && !isNaN(req.body[field]) ? Number(req.body[field]) : null;
        } else if (field === 'minStayMinutes' || field === 'lateEntryCutoffMinutes') {
          event[field] = Number(req.body[field]) || 0;
        } else if (field === 'certificatesEnabled') {
          event[field] = Boolean(req.body[field]);
        } else {
          event[field] = req.body[field];
        }
      }
    });

    if (event.endDate <= event.startDate) {
      return res.status(400).json({ success: false, message: 'End date must be after start date' });
    }

    if (event.registrationDeadline && event.registrationDeadline > event.startDate) {
      return res.status(400).json({ success: false, message: 'Registration deadline cannot be after event start date' });
    }

    await event.save();

    // Synchronize or generate linked Alert announcement
    try {
      const idQuery = [event._id, event._id.toString()];
      let alert = await Alert.findOne({
        tenantId,
        $or: [
          { 'metadata.eventId': { $in: idQuery } },
          { _id: event.metadata?.noticeAlertId },
        ],
      });

      const isCancelled = event.status === 'Cancelled';
      const isUnlimited = !event.capacity;
      const seatsRemaining = isUnlimited ? 'Unlimited' : Math.max(0, event.capacity - (event.registeredCount || 0));
      const deadlineText = event.registrationDeadline
        ? `${new Date(event.registrationDeadline).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(event.registrationDeadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : 'Open until event start';

      const startText = `${new Date(event.startDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(event.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      const endText = `${new Date(event.endDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(event.endDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

      if (isCancelled) {
        const cancelTitle = `🚨 CANCELLED: ${event.heading || event.title}`;
        const cancelMessage = `⚠️ OFFICIAL NOTICE: The campus event "${event.title}" scheduled for ${startText} at ${event.venue} has been CANCELLED. All registrations, attendance tracking, and check-ins have been suspended.`;

        if (alert) {
          alert.title = cancelTitle;
          alert.message = cancelMessage;
          alert.priority = 'urgent';
          alert.metadata = {
            ...alert.metadata,
            status: 'Cancelled',
            cancelledAt: new Date(),
            cancelledBy: req.user.name,
          };
          await alert.save();
          publishAlertUpdated(tenantId, alert);
        } else {
          alert = new Alert({
            title: cancelTitle,
            message: cancelMessage,
            type: 'announcement',
            priority: 'urgent',
            isActive: true,
            isPlatformAlert: false,
            tenantId,
            createdBy: req.user._id,
            targetRoles: ['student', 'teacher', 'admin'],
            metadata: {
              eventId: event._id,
              isEventNotice: true,
              status: 'Cancelled',
              eventTitle: event.title,
              venue: event.venue,
              cancelledAt: new Date(),
              cancelledBy: req.user.name,
            },
          });
          await alert.save();
          publishAlertCreated(tenantId, alert);
        }
      } else {
        const updateTitle = event.heading ? `📢 [UPDATED] ${event.heading}` : `📢 [UPDATED] ${event.title}`;
        const updateMessage = [
          event.heading ? `📢 [UPDATE] ${event.heading}` : `📢 [UPDATE] Event: ${event.title}`,
          event.subHeading ? `✨ ${event.subHeading}` : null,
          `\n📅 Schedule: ${startText} — ${endText}`,
          `📍 Venue: ${event.venue}`,
          `⏳ Last Date to Apply: ${deadlineText}`,
          `👥 Availability: Registered: ${event.registeredCount || 0} | Seats Left: ${seatsRemaining} ${isUnlimited ? '' : `(Capacity: ${event.capacity})`}`,
          event.description ? `\n📝 Overview: ${event.description}` : null,
        ]
          .filter(Boolean)
          .join('\n');

        if (alert) {
          alert.title = updateTitle;
          alert.message = updateMessage;
          alert.expiryDate = event.registrationDeadline || event.endDate;
          alert.metadata = {
            ...alert.metadata,
            heading: event.heading,
            subHeading: event.subHeading,
            eventTitle: event.title,
            venue: event.venue,
            startDate: event.startDate,
            endDate: event.endDate,
            registrationDeadline: event.registrationDeadline,
            capacity: event.capacity,
            seatsLeft: seatsRemaining,
            updatedAt: new Date(),
          };
          await alert.save();
          publishAlertUpdated(tenantId, alert);
        } else {
          alert = new Alert({
            title: updateTitle,
            message: updateMessage,
            type: 'announcement',
            priority: 'normal',
            isActive: true,
            isPlatformAlert: false,
            tenantId,
            createdBy: req.user._id,
            targetRoles: ['student', 'teacher', 'admin'],
            expiryDate: event.registrationDeadline || event.endDate,
            metadata: {
              eventId: event._id,
              isEventNotice: true,
              heading: event.heading,
              subHeading: event.subHeading,
              eventTitle: event.title,
              venue: event.venue,
              startDate: event.startDate,
              endDate: event.endDate,
              registrationDeadline: event.registrationDeadline,
              capacity: event.capacity,
              registeredCount: event.registeredCount || 0,
              seatsLeft: seatsRemaining,
              createdAt: new Date(),
            },
          });
          await alert.save();
          publishAlertCreated(tenantId, alert);
        }
      }
    } catch (syncErr) {
      logger.warn('Failed to sync event update to alert', { error: syncErr.message });
    }
    return res.status(200).json({ success: true, message: 'Event updated successfully', data: event });
  } catch (error) {
    logger.error('Error updating event', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to update event' });
  }
};

/**
 * DELETE / CANCEL EVENT
 * DELETE /api/events/:id
 */
const deleteEvent = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;

    const allowed = req.user.role === 'admin' || (await hasEventPermission(req.user, id, 'events:manage'));
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied to delete event' });
    }

    const event = await Event.findOne({ _id: id, tenantId });
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    event.status = 'Cancelled';
    await event.save();

    // Broadcast urgent cancellation notice
    try {
      const startText = `${new Date(event.startDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(event.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      const cancelTitle = `🚨 CANCELLED: ${event.heading || event.title}`;
      const cancelMessage = `⚠️ OFFICIAL NOTICE: The campus event "${event.title}" scheduled for ${startText} at ${event.venue} has been CANCELLED. All registrations, attendance tracking, and check-ins have been suspended.`;

      const idQuery = [event._id, event._id.toString()];
      let alert = await Alert.findOne({
        tenantId,
        $or: [
          { 'metadata.eventId': { $in: idQuery } },
          { _id: event.metadata?.noticeAlertId },
        ],
      });

      if (alert) {
        alert.title = cancelTitle;
        alert.message = cancelMessage;
        alert.priority = 'urgent';
        alert.metadata = {
          ...alert.metadata,
          status: 'Cancelled',
          cancelledAt: new Date(),
          cancelledBy: req.user.name,
        };
        await alert.save();
        publishAlertUpdated(tenantId, alert);
      } else {
        alert = new Alert({
          title: cancelTitle,
          message: cancelMessage,
          type: 'announcement',
          priority: 'urgent',
          isActive: true,
          isPlatformAlert: false,
          tenantId,
          createdBy: req.user._id,
          targetRoles: ['student', 'teacher', 'admin'],
          metadata: {
            eventId: event._id,
            isEventNotice: true,
            status: 'Cancelled',
            eventTitle: event.title,
            venue: event.venue,
            cancelledAt: new Date(),
            cancelledBy: req.user.name,
          },
        });
        await alert.save();
        publishAlertCreated(tenantId, alert);
      }
    } catch (cancelAlertErr) {
      logger.warn('Failed to dispatch event cancellation alert', { error: cancelAlertErr.message });
    }

    return res.status(200).json({ success: true, message: 'Event marked as cancelled and urgent cancellation broadcast sent' });
  } catch (error) {
    logger.error('Error cancelling event', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to cancel event' });
  }
};

/**
 * ASSIGN DYNAMIC EVENT ROLE (Non-Hardcoded Roles)
 * POST /api/events/:id/roles
 */
const assignEventRole = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;
    const { userId, roleName, permissions } = req.body;

    const allowed = await hasEventPermission(req.user, id, 'events:manage_roles');
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied: events:manage_roles required' });
    }

    if (!userId || !roleName || !Array.isArray(permissions) || permissions.length === 0) {
      return res.status(400).json({ success: false, message: 'userId, roleName, and at least one permission are required' });
    }

    const targetUser = await User.findOne({ _id: userId, tenantId }).select('name email role rollNo section branch courseId semester');
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found in this institution' });
    }

    const assignment = await EventRoleAssignment.findOneAndUpdate(
      { eventId: id, userId },
      {
        tenantId,
        eventId: id,
        userId,
        roleName: roleName.trim(),
        permissions,
        assignedBy: req.user._id,
      },
      { upsert: true, new: true }
    );

    logger.info('Assigned dynamic event role', { eventId: id, targetUserId: userId, roleName });

    const eventDoc = await Event.findOne({ _id: id, tenantId });
    if (eventDoc && targetUser.role === 'student') {
      const isToday = eventDoc.startDate.toDateString() === new Date().toDateString();
      if (isToday) {
        await notifyTeachersOfEventAttendance({
          tenantId,
          event: eventDoc,
          studentUser: targetUser,
          checkType: 'role-assigned',
          checkTime: new Date(),
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: `Assigned role "${roleName}" to ${targetUser.name}`,
      data: assignment,
    });
  } catch (error) {
    logger.error('Error assigning event role', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to assign role' });
  }
};

/**
 * GET EVENT ROLES
 * GET /api/events/:id/roles
 */
const getEventRoles = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;

    const roles = await EventRoleAssignment.find({ eventId: id, tenantId })
      .populate('userId', 'name email role rollNo department')
      .populate('assignedBy', 'name email')
      .lean();

    return res.status(200).json({ success: true, data: roles });
  } catch (error) {
    logger.error('Error fetching event roles', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch roles' });
  }
};

/**
 * REMOVE EVENT ROLE
 * DELETE /api/events/:id/roles/:userId
 */
const removeEventRole = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id, userId } = req.params;

    const allowed = await hasEventPermission(req.user, id, 'events:manage_roles');
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied: events:manage_roles required' });
    }

    await EventRoleAssignment.findOneAndDelete({ eventId: id, userId, tenantId });
    return res.status(200).json({ success: true, message: 'Event role removed' });
  } catch (error) {
    logger.error('Error removing event role', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to remove role' });
  }
};

/**
 * REGISTER FOR EVENT (Student)
 * POST /api/events/:id/register
 */
const registerForEvent = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const studentId = req.user._id;
    const { id } = req.params;

    const event = await Event.findOne({ _id: id, tenantId });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    if (['Cancelled', 'Completed'].includes(event.status)) {
      return res.status(400).json({ success: false, message: `Cannot register for a ${event.status.toLowerCase()} event` });
    }

    // Registration deadline check
    if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
      const deadlineStr = `${new Date(event.registrationDeadline).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(event.registrationDeadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      return res.status(400).json({
        success: false,
        message: `Registration has closed for this event (Deadline: ${deadlineStr})`,
      });
    }

    // Capacity check
    if (event.capacity && event.registeredCount >= event.capacity) {
      return res.status(400).json({ success: false, message: 'Event has reached maximum participant capacity' });
    }

    // Eligibility check
    const user = await User.findById(studentId).lean();
    if (event.eligibility?.targetAudience === 'specific_courses') {
      if (event.eligibility.allowedCourses?.length && !event.eligibility.allowedCourses.includes(user.course)) {
        return res.status(403).json({ success: false, message: 'Event is restricted to specific academic courses' });
      }
    }

    let attendance = await EventAttendance.findOne({ eventId: id, studentId });
    if (attendance) {
      return res.status(200).json({ success: true, message: 'Already registered for this event', data: attendance });
    }

    attendance = new EventAttendance({
      tenantId,
      eventId: id,
      studentId,
      status: 'Registered',
    });
    attendance.generateProofHash();
    await attendance.save();

    const updatedEvent = await Event.findByIdAndUpdate(id, { $inc: { registeredCount: 1 } }, { new: true });

    // Synchronize linked Alert announcement with updated live registered count and seats left
    try {
      const alert = await Alert.findOne({
        tenantId,
        'metadata.eventId': event._id,
      });

      if (alert) {
        const isUnlimited = !updatedEvent.capacity;
        const seatsRemaining = isUnlimited ? 'Unlimited' : Math.max(0, updatedEvent.capacity - updatedEvent.registeredCount);

        const deadlineText = updatedEvent.registrationDeadline
          ? `${new Date(updatedEvent.registrationDeadline).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(updatedEvent.registrationDeadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : 'Open until event start';

        const startText = `${new Date(updatedEvent.startDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(updatedEvent.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const endText = `${new Date(updatedEvent.endDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(updatedEvent.endDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

        alert.metadata = {
          ...alert.metadata,
          registeredCount: updatedEvent.registeredCount,
          seatsLeft: seatsRemaining,
        };

        alert.message = [
          updatedEvent.heading ? `📢 ${updatedEvent.heading}` : `📢 Campus Event: ${updatedEvent.title}`,
          updatedEvent.subHeading ? `✨ ${updatedEvent.subHeading}` : null,
          `\n📅 Schedule: ${startText} — ${endText}`,
          `📍 Venue: ${updatedEvent.venue}`,
          `⏳ Last Date to Apply: ${deadlineText}`,
          `👥 Availability: Registered: ${updatedEvent.registeredCount} | Seats Left: ${seatsRemaining} ${isUnlimited ? '' : `(Capacity: ${updatedEvent.capacity})`}`,
          updatedEvent.description ? `\n📝 Overview: ${updatedEvent.description.length > 250 ? updatedEvent.description.substring(0, 247) + '...' : updatedEvent.description}` : null,
        ]
          .filter(Boolean)
          .join('\n');

        await alert.save();
        publishAlertUpdated(tenantId, alert);
      }
    } catch (alertSyncErr) {
      logger.warn('Failed to update live seat count in event alert', { error: alertSyncErr.message });
    }

    return res.status(201).json({
      success: true,
      message: 'Successfully registered for event',
      data: attendance,
    });
  } catch (error) {
    logger.error('Error registering for event', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to register for event' });
  }
};

/**
 * GET EVENT ATTENDANCE ROSTER
 * GET /api/events/:id/roster
 */
const getEventRoster = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;

    const allowed = await hasEventPermission(req.user, id, 'events:view_roster');
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied: events:view_roster required' });
    }

    const roster = await EventAttendance.find({ eventId: id, tenantId })
      .populate('studentId', 'name email rollNo section course branch')
      .populate('scannedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: roster });
  } catch (error) {
    logger.error('Error fetching event roster', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch event roster' });
  }
};

/**
 * RECORD CHECK-IN (Entry Scanner)
 * POST /api/events/:id/check-in
 */
const recordCheckIn = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;
    const { studentId, checkInMethod = 'QR', telemetry } = req.body;

    const allowed = await hasEventPermission(req.user, id, 'events:scan_entry');
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied: events:scan_entry required' });
    }

    const event = await Event.findOne({ _id: id, tenantId });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // 1. Event status validation
    if (event.status === 'Cancelled') {
      return res.status(400).json({ success: false, message: 'Event has been cancelled by administration. Gate entry is disabled.' });
    }
    if (event.status === 'Completed') {
      return res.status(400).json({ success: false, message: 'Event has already concluded. Gate entry is closed.' });
    }
    if (event.status === 'Draft') {
      return res.status(400).json({ success: false, message: 'Event is in draft status and not yet open for attendance.' });
    }

    // 2. Start timing check: Gates open 15 minutes before event commencement
    const now = new Date();
    const GATE_OPEN_BUFFER_MINUTES = 15;
    const gateOpenTime = new Date(event.startDate.getTime() - GATE_OPEN_BUFFER_MINUTES * 60000);

    if (now < gateOpenTime) {
      const formattedStart = event.startDate.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      return res.status(400).json({
        success: false,
        message: `Gate entry is closed: Event has not started yet. Gates open 15 minutes prior to commencement (${formattedStart}).`,
      });
    }

    // 3. Late entry check & cutoff verification
    let isLateEntry = false;
    let minutesLate = 0;
    if (now > event.startDate) {
      isLateEntry = true;
      minutesLate = Math.max(1, Math.round((now.getTime() - event.startDate.getTime()) / 60000));
      if (event.lateEntryCutoffMinutes > 0 && minutesLate > event.lateEntryCutoffMinutes) {
        return res.status(400).json({
          success: false,
          message: `Late entry cutoff exceeded (${minutesLate}m after start; cutoff is ${event.lateEntryCutoffMinutes}m). Entry rejected unless authorized with a staff waiver.`,
          lateDetails: {
            minutesLate,
            cutoffMinutes: event.lateEntryCutoffMinutes,
          },
        });
      }
    }

    // 4. Resolve student (handles ObjectId, roll number string, or QR decoded text)
    let studentUser = null;
    let resolvedStudentId = studentId;

    if (mongoose.Types.ObjectId.isValid(studentId)) {
      studentUser = await User.findOne({ _id: studentId, tenantId }).select('name rollNo section courseId branch semester');
    }
    if (!studentUser && typeof studentId === 'string' && studentId.trim()) {
      studentUser = await User.findOne({
        rollNo: studentId.trim().toUpperCase(),
        tenantId,
      }).select('name rollNo section courseId branch semester');
      if (studentUser) {
        resolvedStudentId = studentUser._id;
      }
    }

    if (!studentUser) {
      return res.status(404).json({ success: false, message: `Student not found with ID or Roll Number: ${studentId}` });
    }
    // Telemetry check if biometric Face method was used
    if (checkInMethod === 'Face' && telemetry) {
      if (telemetry.bezelClear === false || telemetry.spoofRisk === 'SUSPECTED_SCREEN') {
        return res.status(400).json({ success: false, message: 'Anti-spoofing rejection: screen presentation detected' });
      }
    }

    let attendance = await EventAttendance.findOne({ eventId: id, studentId: resolvedStudentId, tenantId });
    if (!attendance) {
      // Auto-register walk-in attendee
      attendance = new EventAttendance({
        tenantId,
        eventId: id,
        studentId: resolvedStudentId,
        status: 'Registered',
      });
      await Event.findByIdAndUpdate(id, { $inc: { registeredCount: 1 } });
    }

    if (attendance.checkIn && attendance.status !== 'Registered') {
      return res.status(200).json({
        success: true,
        message: `${studentUser.name} is already checked in (${attendance.status})`,
        data: attendance,
      });
    }

    attendance.checkIn = now;
    attendance.status = 'Checked-In';
    attendance.checkInMethod = checkInMethod;
    attendance.scannedBy = req.user._id;
    if (isLateEntry) {
      const lateNote = `Late entry: ${minutesLate}m`;
      attendance.remarks = attendance.remarks ? `${attendance.remarks} | ${lateNote}` : lateNote;
    }
    attendance.generateProofHash();
    await attendance.save();

    logger.info('Event entry check-in recorded', {
      eventId: id,
      studentId: resolvedStudentId,
      method: checkInMethod,
      isLateEntry,
      minutesLate,
    });

    // Notify teachers of scheduled class overlap
    await notifyTeachersOfEventAttendance({
      tenantId,
      event,
      studentUser,
      checkType: 'check-in',
      checkTime: now,
    });

    const statusNote = isLateEntry ? ` (Late entry by ${minutesLate}m)` : '';

    return res.status(200).json({
      success: true,
      message: `Checked in: ${studentUser.name}${statusNote}`,
      data: attendance,
      lateDetails: isLateEntry ? { isLate: true, minutesLate } : null,
    });
  } catch (error) {
    logger.error('Error recording event check-in', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to record check-in' });
  }
};

/**
 * RECORD CHECK-OUT (Exit Scanner)
 * POST /api/events/:id/check-out
 */
const recordCheckOut = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;
    const { studentId, checkOutMethod = 'QR' } = req.body;

    const allowed = await hasEventPermission(req.user, id, 'events:scan_exit');
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied: events:scan_exit required' });
    }

    const event = await Event.findOne({ _id: id, tenantId });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // 1. Event status check
    if (event.status === 'Cancelled') {
      return res.status(400).json({ success: false, message: 'Event has been cancelled. Exit check-out is disabled.' });
    }

    // 2. Start timing check
    const now = new Date();
    if (now < event.startDate) {
      const formattedStart = event.startDate.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      return res.status(400).json({
        success: false,
        message: `Event has not started yet. Exit check-out cannot be recorded before event start (${formattedStart}).`,
      });
    }

    // 3. Resolve student (handles ObjectId, roll number string, or QR decoded text)
    let studentUser = null;
    let resolvedStudentId = studentId;

    if (mongoose.Types.ObjectId.isValid(studentId)) {
      studentUser = await User.findOne({ _id: studentId, tenantId }).select('name rollNo section courseId branch semester');
    }
    if (!studentUser && typeof studentId === 'string' && studentId.trim()) {
      studentUser = await User.findOne({
        rollNo: studentId.trim().toUpperCase(),
        tenantId,
      }).select('name rollNo section courseId branch semester');
      if (studentUser) {
        resolvedStudentId = studentUser._id;
      }
    }

    if (!studentUser) {
      return res.status(404).json({ success: false, message: `Student not found with ID or Roll Number: ${studentId}` });
    }

    const attendance = await EventAttendance.findOne({ eventId: id, studentId: resolvedStudentId, tenantId });
    if (!attendance || !attendance.checkIn) {
      return res.status(400).json({ success: false, message: `${studentUser.name} has not checked in for this event` });
    }

    const checkOut = new Date();
    const durationMinutes = Math.max(1, Math.round((checkOut.getTime() - attendance.checkIn.getTime()) / 60000));

    attendance.checkOut = checkOut;
    attendance.durationMinutes = durationMinutes;
    attendance.checkOutMethod = checkOutMethod;

    // Minimum stay evaluation
    if (durationMinutes >= event.minStayMinutes) {
      attendance.status = 'Present';
    } else {
      attendance.status = 'Early-Exit';
      attendance.remarks = `Departed after ${durationMinutes}m (Minimum required: ${event.minStayMinutes}m)`;
    }

    attendance.generateProofHash();
    await attendance.save();

    logger.info('Event exit check-out recorded', {
      eventId: id,
      studentId: resolvedStudentId,
      durationMinutes,
      status: attendance.status,
    });

    // Notify teachers of scheduled class overlap
    await notifyTeachersOfEventAttendance({
      tenantId,
      event,
      studentUser,
      checkType: 'check-out',
      checkTime: checkOut,
    });

    return res.status(200).json({
      success: true,
      message: `Exit logged for ${studentUser.name}: ${attendance.status} (${durationMinutes} mins)`,
      data: attendance,
    });
  } catch (error) {
    logger.error('Error recording event check-out', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to record check-out' });
  }
};

/**
 * WAIVE STAY REQUIREMENT / MANUAL OVERRIDE
 * POST /api/events/:id/waive
 */
const waiveStayRequirement = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const { id } = req.params;
    const { studentId, reason = 'Authorized manual waiver' } = req.body;

    const allowed = await hasEventPermission(req.user, id, 'events:waive');
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Permission denied: events:waive required' });
    }

    const event = await Event.findOne({ _id: id, tenantId });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    let attendance = await EventAttendance.findOne({ eventId: id, studentId, tenantId });
    if (!attendance) {
      // Auto-register walk-in attendee if not yet registered
      attendance = new EventAttendance({
        tenantId,
        eventId: id,
        studentId,
        status: 'Registered',
      });
      await Event.findByIdAndUpdate(id, { $inc: { registeredCount: 1 } });
    }

    const now = new Date();
    const isInitialCheckIn = !attendance.checkIn;

    if (isInitialCheckIn) {
      // When staff allows late entry, check-in starts counting from this exact moment
      attendance.checkIn = now;
      attendance.status = 'Checked-In';
      attendance.checkInMethod = 'Manual';
      attendance.scannedBy = req.user._id;
      attendance.remarks = `Late entry waiver authorized by ${req.user.name}: ${reason}`;
    } else {
      // Student already checked in; waiving remaining stay requirement
      attendance.status = 'Present';
      attendance.remarks = `Stay requirement waived by ${req.user.name}: ${reason}`;
    }

    attendance.generateProofHash();
    await attendance.save();

    const studentUser = await User.findById(studentId).select('name rollNo section courseId branch semester');

    // Notify teachers of scheduled class overlap
    if (studentUser) {
      await notifyTeachersOfEventAttendance({
        tenantId,
        event,
        studentUser,
        checkType: isInitialCheckIn ? 'check-in' : 'waived',
        checkTime: now,
      });
    }

    return res.status(200).json({
      success: true,
      message: isInitialCheckIn
        ? `Late check-in authorized for ${studentUser?.name || 'student'}. Check-in recorded at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
        : `Stay duration requirement waived to Present for ${studentUser?.name || 'student'}.`,
      data: attendance,
    });
  } catch (error) {
    logger.error('Error waiving event stay requirement', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to waive stay requirement' });
  }
};

/**
 * DOWNLOAD CERTIFICATE (Conditional per User Decision #3)
 * GET /api/events/:id/certificate
 */
const downloadCertificate = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const studentId = req.user._id;
    const { id } = req.params;

    const event = await Event.findOne({ _id: id, tenantId }).lean();
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Strict condition 1: Event must have certificates enabled
    if (!event.certificatesEnabled) {
      return res.status(403).json({
        success: false,
        message: 'Participation certificates are not enabled for this event',
      });
    }

    const attendance = await EventAttendance.findOne({ eventId: id, studentId, tenantId });
    if (!attendance) {
      return res.status(404).json({ success: false, message: 'No attendance record found' });
    }

    // Strict condition 2: Must satisfy minimum stay / Present status
    if (attendance.status !== 'Present') {
      return res.status(400).json({
        success: false,
        message: `Attendance requirement not satisfied. Current status: ${attendance.status} (${attendance.durationMinutes}m / ${event.minStayMinutes}m required)`,
      });
    }

    const student = await User.findById(studentId).select('name rollNo course branch email').lean();
    const tenant = await Tenant.findById(tenantId).select('name branding').lean();

    // Generate cryptographic QR code for certificate authenticity verification
    const verificationUrl = `${process.env.APP_URL || 'http://localhost:3000'}/verify-certificate/${attendance.proofHash || attendance._id}`;
    const qrDataUri = await QRCode.toDataURL(verificationUrl, { width: 140, margin: 1 });

    // Mark certificate as issued
    if (!attendance.certificateIssued) {
      attendance.certificateIssued = true;
      attendance.certificateIssuedAt = new Date();
      await attendance.save();
    }

    const certificatePayload = {
      institutionName: tenant?.branding?.institutionName || tenant?.name || 'AttendEase Academic Institution',
      institutionLogo: tenant?.branding?.logo || null,
      studentName: student?.name || 'Student',
      studentRollNo: student?.rollNo || '',
      studentCourse: `${student?.course || ''} ${student?.branch || ''}`.trim(),
      eventTitle: event.title,
      eventCategory: event.category,
      eventVenue: event.venue,
      startDate: event.startDate,
      endDate: event.endDate,
      durationMinutes: attendance.durationMinutes,
      proofHash: attendance.proofHash,
      issuedAt: attendance.certificateIssuedAt || new Date(),
      verificationQr: qrDataUri,
      verificationUrl,
    };

    return res.status(200).json({
      success: true,
      message: 'Certificate unlocked',
      data: certificatePayload,
    });
  } catch (error) {
    logger.error('Error generating certificate', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to generate certificate' });
  }
};

/**
 * PUBLIC CERTIFICATE VERIFICATION
 * GET /api/events/verify/:proofHash
 */
const verifyCertificatePublic = async (req, res) => {
  try {
    const { proofHash } = req.params;

    const attendance = await EventAttendance.findOne({
      $or: [{ proofHash }, { _id: proofHash.match(/^[0-9a-fA-F]{24}$/) ? proofHash : null }],
    })
      .populate('eventId', 'title venue startDate endDate certificatesEnabled category')
      .populate('studentId', 'name rollNo course')
      .populate('tenantId', 'name branding')
      .lean();

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: 'Invalid certificate seal or record not found in institutional ledger',
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        verified: true,
        institutionName: attendance.tenantId?.branding?.institutionName || attendance.tenantId?.name,
        institutionLogo: attendance.tenantId?.branding?.logo,
        studentName: attendance.studentId?.name,
        studentRollNo: attendance.studentId?.rollNo,
        eventTitle: attendance.eventId?.title,
        eventCategory: attendance.eventId?.category,
        eventVenue: attendance.eventId?.venue,
        dates: `${new Date(attendance.eventId?.startDate).toLocaleDateString()} - ${new Date(attendance.eventId?.endDate).toLocaleDateString()}`,
        durationMinutes: attendance.durationMinutes,
        status: attendance.status,
        proofHash: attendance.proofHash,
        issuedAt: attendance.certificateIssuedAt || attendance.updatedAt,
      },
    });
  } catch (error) {
    logger.error('Error verifying certificate', { error: error.message });
    return res.status(500).json({ success: false, message: 'Verification lookup failed' });
  }
};


/**
 * GET MY EVENT ASSIGNMENTS
 * GET /api/events/my-assignments
 */
const getMyEventAssignments = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    const userId = req.user._id;

    const assignments = await EventRoleAssignment.find({ tenantId, userId })
      .populate({
        path: 'eventId',
        select: 'title heading subHeading venue startDate endDate status category minStayMinutes lateEntryCutoffMinutes capacity registeredCount certificatesEnabled',
      })
      .sort({ createdAt: -1 })
      .lean();

    const valid = assignments
      .filter((a) => a.eventId)
      .map((a) => {
        const ev = a.eventId;
        const isPast = new Date() > new Date(ev.endDate);
        const status = ev.status === 'Cancelled' ? 'Cancelled' : isPast ? 'Completed' : ev.status;
        return {
          ...a,
          eventId: {
            ...ev,
            status,
          },
        };
      });

    return res.status(200).json({
      success: true,
      data: valid,
    });
  } catch (error) {
    logger.error('Error fetching my event assignments', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch assignments' });
  }
};

module.exports = {
  getPaginatedUsers,
  getMyEventAssignments,
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  assignEventRole,
  getEventRoles,
  removeEventRole,
  registerForEvent,
  getEventRoster,
  recordCheckIn,
  recordCheckOut,
  waiveStayRequirement,
  downloadCertificate,
  verifyCertificatePublic,
};

