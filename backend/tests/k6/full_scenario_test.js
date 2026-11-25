import { check } from 'k6';
import { BASE_URL, DEFAULT_SUBDOMAIN, login, authRequest, thinkTime } from './utils.js';

export const options = {
  stages: [
    { duration: '30s', target: 20 },  // Morning arrival
    { duration: '3m', target: 75 },   // Full campus morning peak (classes start)
    { duration: '30s', target: 0 },   // Transition down
  ],
  thresholds: {
    http_req_duration: ['p(95)<250'],
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  const adminToken = login({
    email: __ENV.ADMIN_EMAIL || 'admin@apex.edu',
    password: __ENV.ADMIN_PASSWORD || 'admin123',
    subdomain: DEFAULT_SUBDOMAIN,
  });

  const teacherToken = login({
    email: __ENV.TEACHER_EMAIL || 'extraordinary2230@gmail.com',
    password: __ENV.TEACHER_PASSWORD || 'Teacher@12345',
    subdomain: DEFAULT_SUBDOMAIN,
  });

  const studentToken = login({
    email: __ENV.STUDENT_EMAIL || 'student001@apex.edu',
    password: __ENV.STUDENT_PASSWORD || 'Student@12345',
    subdomain: DEFAULT_SUBDOMAIN,
  });

  if (!adminToken || !teacherToken || !studentToken) {
    throw new Error('Full scenario setup failed: could not authenticate all 3 campus roles');
  }

  return {
    adminToken,
    teacherToken,
    studentToken,
    subjectId: '6a8d6dbdcfc5a8ad5b3155fc',
    section: 'A',
    timetableId: '6a8d6dc3cfc5a8ad5b315e3d',
    studentIds: [
      '6a8d6dc3cfc5a8ad5b31585b',
      '6a8d6dc3cfc5a8ad5b31585c',
      '6a8d6dc3cfc5a8ad5b31585d',
      '6a8d6dc3cfc5a8ad5b31585e',
      '6a8d6dc3cfc5a8ad5b31585f',
    ],
  };
}

export default function (data) {
  const { adminToken, teacherToken, studentToken, subjectId, section, timetableId, studentIds } = data;
  const rand = Math.random();

  // Traffic weight 1: 60% Student/Teacher reads (Timetable, Profile)
  if (rand < 0.60) {
    const res = authRequest('GET', '/timetable/section/A', null, studentToken);
    check(res, { 'read timetable 200': (r) => r.status === 200 });
    thinkTime(0.5, 2);
  }
  // Traffic weight 2: 20% Teacher attendance marking
  else if (rand < 0.80) {
    const attendanceData = studentIds.map((id, idx) => ({
      studentId: id,
      status: idx === 1 ? 'absent' : 'present',
    }));

    const payload = {
      subjectId,
      section,
      date: new Date('2026-09-07T09:00:00.000Z').toISOString(),
      timetableId,
      attendanceData,
    };

    const res = authRequest('POST', '/attendance/mark', payload, teacherToken, {
      'x-offline-sync': 'true',
    });
    check(res, { 'write attendance 200': (r) => r.status === 200 });
    thinkTime(1, 3);
  }
  // Traffic weight 3: 15% Admin dashboard & fee analytics
  else if (rand < 0.95) {
    if (Math.random() < 0.5) {
      const res = authRequest('GET', '/admin/dashboard-stats', null, adminToken);
      check(res, { 'admin dashboard 200': (r) => r.status === 200 });
    } else {
      const res = authRequest('GET', '/fees/summary', null, adminToken);
      check(res, { 'fee summary 200': (r) => r.status === 200 });
    }
    thinkTime(1, 2);
  }
  // Traffic weight 4: 5% Periodic authentication logins
  else {
    login({
      email: 'student001@apex.edu',
      password: 'Student@12345',
      subdomain: DEFAULT_SUBDOMAIN,
    });
    thinkTime(2, 4);
  }
}
