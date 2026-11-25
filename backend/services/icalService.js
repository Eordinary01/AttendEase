/**
 * iCalendar (RFC 5545) Feed Generator
 * Generates valid iCal / .ics files for subscription by Google Calendar, Apple Calendar, and Outlook.
 * Exposes institutional events, academic timetable slots, holidays, and examination dates.
 */

const formatIcalDate = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  const year = d.getUTCFullYear();
  const month = pad(d.getUTCMonth() + 1);
  const day = pad(d.getUTCDate());
  const hours = pad(d.getUTCHours());
  const minutes = pad(d.getUTCMinutes());
  const seconds = pad(d.getUTCSeconds());
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
};

const formatIcalAllDayDate = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
};

const escapeIcalText = (str) => {
  if (!str) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
};

/**
 * Generate RFC 5545 iCalendar string from events
 *
 * @param {Array<Object>} events - Array of calendar events
 * @param {Object} [options]
 * @param {string} [options.calendarName='AttendEase Academic Calendar']
 * @returns {string} - iCal format string
 */
const generateIcalFeed = (events = [], options = {}) => {
  const calName = escapeIcalText(options.calendarName || 'AttendEase Academic Calendar');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AttendEase//Academic Calendar ERP//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${calName}`,
    'X-WR-TIMEZONE:Asia/Kolkata',
  ];

  const nowStamp = formatIcalDate(new Date());

  events.forEach((evt, idx) => {
    const uid = evt.uid || evt._id || `evt-${idx}-${Date.now()}@attendease.com`;
    const summary = escapeIcalText(evt.title || evt.name || evt.summary || 'Academic Event');
    const description = escapeIcalText(evt.description || evt.type || 'Institutional Academic Schedule');
    const location = escapeIcalText(evt.location || evt.room || 'Campus');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);

    if (evt.isAllDay || !evt.startTime) {
      const dtStart = formatIcalAllDayDate(evt.date || evt.startDate || new Date());
      const nextDay = new Date(evt.date || evt.endDate || evt.startDate || new Date());
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      const dtEnd = formatIcalAllDayDate(nextDay);
      lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
      lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    } else {
      const dtStart = formatIcalDate(evt.startDate || evt.date || new Date());
      const dtEnd = formatIcalDate(evt.endDate || new Date(new Date(evt.startDate || evt.date).getTime() + 60 * 60 * 1000));
      lines.push(`DTSTART:${dtStart}`);
      lines.push(`DTEND:${dtEnd}`);
    }

    lines.push(`SUMMARY:${summary}`);
    if (description) lines.push(`DESCRIPTION:${description}`);
    if (location) lines.push(`LOCATION:${location}`);
    lines.push('STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
};

module.exports = {
  generateIcalFeed,
};
