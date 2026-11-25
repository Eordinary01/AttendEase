import { check } from 'k6';
import { BASE_URL, DEFAULT_SUBDOMAIN, login, authRequest, thinkTime } from './utils.js';

export const options = {
  stages: [
    { duration: '30s', target: 15 },  // Warm-up ramp
    { duration: '2m', target: 40 },   // Peak concurrent attendance marking
    { duration: '30s', target: 0 },   // Cool-down
  ],
  thresholds: {
    // Post-optimization SLA: bulk writes + Bull bulk queue pipeline must be < 300ms
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  const teacherCreds = {
    email: __ENV.TEACHER_EMAIL || 'extraordinary2230@gmail.com',
    password: __ENV.TEACHER_PASSWORD || 'Teacher@12345',
    subdomain: DEFAULT_SUBDOMAIN,
  };

  const token = login(teacherCreds);
  if (!token) {
    throw new Error('Unable to authenticate teacher for attendance test');
  }

  // Pre-configured Section A Apex students
  const studentIds = [
    '6a8d6dc3cfc5a8ad5b31585b',
    '6a8d6dc3cfc5a8ad5b31585c',
    '6a8d6dc3cfc5a8ad5b31585d',
    '6a8d6dc3cfc5a8ad5b31585e',
    '6a8d6dc3cfc5a8ad5b31585f',
  ];

  return {
    token,
    subjectId: '6a8d6dbdcfc5a8ad5b3155fc', // Calculus & Linear Algebra
    section: 'A',
    timetableId: '6a8d6dc3cfc5a8ad5b315e3d', // Monday 09:00 slot
    studentIds,
  };
}

export default function (data) {
  const { token, subjectId, section, timetableId, studentIds } = data;

  // Build realistic attendanceData array conforming to validators/attendance.js schema
  const attendanceData = studentIds.map((id, idx) => ({
    studentId: id,
    status: idx === 2 ? 'absent' : 'present', // 1 student absent, rest present
  }));

  // Dynamic date per iteration to avoid timetable conflict lockouts
  const baseDate = new Date('2026-09-07T09:00:00.000Z'); // Monday slot
  const testDate = new Date(baseDate.getTime() + (__VU * 86400000 * 7)).toISOString();

  const payload = {
    subjectId,
    section,
    date: testDate,
    timetableId,
    attendanceData,
  };

  // x-offline-sync header allows idempotent re-marking without 409 conflict lock
  const customHeaders = {
    'x-offline-sync': 'true',
  };

  const res = authRequest('POST', '/attendance/mark', payload, token, customHeaders);

  const ok = check(res, {
    'attendance mark status is 200': (r) => r.status === 200,
    'attendance mark success': (r) => {
      try {
        return r.json('success') === true;
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    console.warn(`Attendance mark failed [${res.status}]: ${res.body}`);
  }

  thinkTime(1, 3);
}
