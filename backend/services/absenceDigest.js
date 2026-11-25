const Attendance = require('../models/Attendance');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const { sendMail, renderTemplate } = require('../utils/emailService');
const logger = require('../utils/logger');

/**
 * Coalesce parent alerts into one daily email per parent for all absences recorded on a given date.
 * @param {Date|string} targetDate - Date to process absences for (defaults to today)
 * @param {object} options - Optional filters { tenantId, dryRun }
 * @returns {Promise<object>} Summary of digests dispatched
 */
async function runDailyAbsenceDigest(targetDate = new Date(), options = {}) {
  const queryDate = new Date(targetDate);
  const startOfDay = new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate(), 0, 0, 0, 0);
  const endOfDay = new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate(), 23, 59, 59, 999);

  const filter = {
    date: { $gte: startOfDay, $lte: endOfDay },
    status: 'absent',
  };

  if (options.tenantId) {
    filter.tenantId = options.tenantId;
  }

  logger.info(`[ABSENCE DIGEST] Scanning absences for date ${startOfDay.toISOString().slice(0, 10)}`, { filter });

  try {
    const records = await Attendance.find(filter)
      .populate('studentId', 'name rollNo section parentEmail emailPreferences')
      .populate('subjectId', 'subjectName subjectCode name code')
      .lean();

    if (!records || records.length === 0) {
      logger.info('[ABSENCE DIGEST] No absent records found for the date');
      return {
        date: startOfDay.toISOString().slice(0, 10),
        recordsCount: 0,
        parentsNotified: 0,
        tenantsProcessed: 0,
      };
    }

    // Group by tenantId, then by parentEmail
    const tenantGroups = new Map();

    for (const record of records) {
      const student = record.studentId;
      if (!student || !student.parentEmail) continue;

      const parentEmail = student.parentEmail.toLowerCase().trim();
      const tenantKey = String(record.tenantId);

      if (!tenantGroups.has(tenantKey)) {
        tenantGroups.set(tenantKey, new Map());
      }

      const parentMap = tenantGroups.get(tenantKey);
      if (!parentMap.has(parentEmail)) {
        parentMap.set(parentEmail, {
          parentEmail,
          student,
          absences: [],
        });
      }

      parentMap.get(parentEmail).absences.push({
        studentName: student.name || 'Student',
        rollNo: student.rollNo || '',
        section: student.section || '',
        subjectName: record.subjectId?.subjectName || record.subjectId?.name || record.subjectName || 'Scheduled Class',
        subjectCode: record.subjectId?.subjectCode || record.subjectId?.code || '',
        date: record.date,
      });
    }

    let parentsNotified = 0;
    const formattedDate = startOfDay.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    for (const [tenantIdStr, parentMap] of tenantGroups.entries()) {
      const tenant = await Tenant.findById(tenantIdStr).select('name settings.automatedNotifications').lean();
      const autoSettings = tenant?.settings?.automatedNotifications || {};

      if (autoSettings.enableParentEmailNotifications === false) {
        logger.info(`[ABSENCE DIGEST] Parent notifications disabled for tenant ${tenantIdStr}`);
        continue;
      }

      for (const [parentEmail, digestData] of parentMap.entries()) {
        const studentPrefs = digestData.student?.emailPreferences;
        if (studentPrefs?.unsubscribed || studentPrefs?.absenceAlerts === false) {
          logger.info(`[ABSENCE DIGEST] Skipping unsubscribed parent ${parentEmail}`);
          continue;
        }

        if (options.dryRun) {
          parentsNotified++;
          continue;
        }

        try {
          const subject = `Daily Attendance Summary - ${formattedDate}`;
          const html = renderTemplate('absence-digest', {
            date: formattedDate,
            tenantName: tenant?.name || 'AttendEase Academic System',
            absences: digestData.absences,
          });

          await sendMail({
            to: parentEmail,
            subject,
            html,
            tenantId: tenantIdStr,
            tenantName: tenant?.name,
            template: 'absence-digest',
            priority: 'normal',
            metadata: {
              digestDate: startOfDay,
              absenceCount: digestData.absences.length,
            },
          });

          parentsNotified++;
        } catch (sendErr) {
          logger.warn(`[ABSENCE DIGEST] Failed to send digest to ${parentEmail}`, { error: sendErr.message });
        }
      }
    }

    logger.info(`[ABSENCE DIGEST] Completed daily digest`, {
      date: startOfDay.toISOString().slice(0, 10),
      totalAbsences: records.length,
      parentsNotified,
      tenantsProcessed: tenantGroups.size,
    });

    return {
      date: startOfDay.toISOString().slice(0, 10),
      totalAbsences: records.length,
      parentsNotified,
      tenantsProcessed: tenantGroups.size,
    };
  } catch (error) {
    logger.error('[ABSENCE DIGEST] Failed executing absence digest', { error: error.message });
    throw error;
  }
}

module.exports = {
  runDailyAbsenceDigest,
};
