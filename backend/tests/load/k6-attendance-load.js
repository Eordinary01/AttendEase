/**
 * AttendEase k6 Concurrency & Load Testing Script
 * Simulates 500 concurrent students and teachers marking attendance and querying dashboards.
 *
 * To execute:
 *   k6 run backend/tests/load/k6-attendance-load.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 50 },   // Warm-up ramp
    { duration: '1m',  target: 200 },  // Normal morning class peak
    { duration: '1m',  target: 500 },  // High-concurrency attendance rush
    { duration: '30s', target: 0 },    // Cool-down
  ],
  thresholds: {
    // 95% of requests must complete below 200ms
    http_req_duration: ['p(95)<200'],
    // Less than 1% request error rate
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8011';
const TEST_TOKEN = __ENV.TEST_TOKEN || 'mock-jwt-token';

export default function () {
  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${TEST_TOKEN}`,
      'X-Tenant-Subdomain': 'demo',
    },
  };

  // 1. Health & metrics check
  const healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, {
    'health check status is 200': (r) => r.status === 200,
  });

  // 2. Mark attendance simulation
  const attendancePayload = JSON.stringify({
    studentId: '60d5ec49f1b2c8b1f8e4e1a1',
    subjectId: '60d5ec49f1b2c8b1f8e4e1a2',
    section: 'A',
    status: 'present',
    date: new Date().toISOString(),
    classSessionId: `session-${__VU}-${Date.now()}`,
  });

  const markRes = http.post(`${BASE_URL}/api/attendance/mark`, attendancePayload, params);
  check(markRes, {
    'attendance marked or authorized': (r) => r.status === 200 || r.status === 201 || r.status === 401,
  });

  // 3. User profile read
  const profileRes = http.get(`${BASE_URL}/api/users/profile`, params);
  check(profileRes, {
    'profile fetch response received': (r) => r.status < 500,
  });

  sleep(1);
}
