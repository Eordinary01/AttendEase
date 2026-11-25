import { check } from 'k6';
import { BASE_URL, DEFAULT_SUBDOMAIN, thinkTime } from './utils.js';
import http from 'k6/http';

export const options = {
  stages: [
    { duration: '30s', target: 25 },  // Ramp to 25
    { duration: '2m', target: 25 },   // Stabilize at 25

    { duration: '30s', target: 50 },  // Ramp to 50
    { duration: '2m', target: 50 },   // Stabilize at 50

    { duration: '30s', target: 75 },  // Ramp to 75
    { duration: '2m', target: 75 },   // Stabilize at 75

    { duration: '30s', target: 100 },  // Ramp to 100
    { duration: '2m', target: 100 },   // Stabilize at 100

    { duration: '30s', target: 0 },   // Ramp down
  ],
  thresholds: {

    http_req_duration: ['p(95)<2500', 'p(99)<4000'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

// Pre-generate 500 distinct seeded student accounts (student001@apex.edu to student500@apex.edu)
const accounts = [];
for (let i = 1; i <= 500; i++) {
  const numStr = String(i).padStart(3, '0');
  accounts.push({
    email: `student${numStr}@apex.edu`,
    password: 'Student@12345',
    role: 'student',
  });
}

export default function () {
  // Cycle across all 500 accounts: each VU starts at its offset and increments per iteration
  const userIndex = ((__VU - 1) * 10 + __ITER) % accounts.length;
  const creds = accounts[userIndex];

  const payload = JSON.stringify({
    email: creds.email,
    password: creds.password,
    subdomain: DEFAULT_SUBDOMAIN,
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-Subdomain': DEFAULT_SUBDOMAIN,
      'x-k6-test': 'true',
    },
    timeout: '30s',
  };

  const res = http.post(`${BASE_URL}/auth/login`, payload, params);

  const ok = check(res, {
    'login status is 200': (r) => r.status === 200,
    'login token received': (r) => {
      try {
        return Boolean(r.json('token'));
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    console.warn(`Auth failed for ${creds.email}: [${res.status}] ${res.body}`);
  }

  const minThink = typeof __ENV.THINK_MIN !== 'undefined' ? parseFloat(__ENV.THINK_MIN) : 0.05;
  const maxThink = typeof __ENV.THINK_MAX !== 'undefined' ? parseFloat(__ENV.THINK_MAX) : 0.2;
  if (maxThink > 0) {
    thinkTime(minThink, maxThink);
  }
}
