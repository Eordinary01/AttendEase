import { check } from 'k6';
import { DEFAULT_SUBDOMAIN, login, authRequest, thinkTime } from './utils.js';

export const options = {
  stages: [
    { duration: '30s', target: 15 },  // Ramp-up
    { duration: '2m', target: 40 },   // Sustained admin dashboard lookups
    { duration: '30s', target: 0 },   // Ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<200'],
    http_req_failed: ['rate<0.005'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  const token = login({
    email: __ENV.ADMIN_EMAIL || 'admin@apex.edu',
    password: __ENV.ADMIN_PASSWORD || 'admin123',
    subdomain: DEFAULT_SUBDOMAIN,
  });

  if (!token) {
    throw new Error('Unable to authenticate admin for dashboard test');
  }

  return { token };
}

export default function (data) {
  const { token } = data;

  const res = authRequest('GET', '/admin/dashboard-stats', null, token);

  const ok = check(res, {
    'dashboard stats status is 200': (r) => r.status === 200,
    'dashboard stats valid': (r) => {
      try {
        const json = r.json();
        return json.success === true && json.data !== undefined;
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    console.warn(`Dashboard stats failed [${res.status}]: ${res.body}`);
  }

  thinkTime(1, 3);
}
