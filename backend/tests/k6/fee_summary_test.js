import { check } from 'k6';
import { DEFAULT_SUBDOMAIN, login, authRequest, thinkTime } from './utils.js';

export const options = {
  stages: [
    { duration: '30s', target: 20 },  // Ramp-up
    { duration: '2m', target: 60 },   // High read concurrency
    { duration: '30s', target: 0 },   // Ramp-down
  ],
  thresholds: {
    // Local dev threshold (single-process Node server): < 250ms (Production cluster: < 120ms)
    http_req_duration: ['p(95)<250'],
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
    throw new Error('Unable to authenticate admin for fee summary test');
  }

  return { token };
}

export default function (data) {
  const { token } = data;

  const res = authRequest('GET', '/fees/summary', null, token);

  const ok = check(res, {
    'fee summary status is 200': (r) => r.status === 200,
    'fee summary payload valid': (r) => {
      try {
        const body = r.json();
        return body.success === true && body.data !== undefined && typeof body.data.totalFees === 'number';
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    console.warn(`Fee summary failed [${res.status}]: ${res.body}`);
  }

  thinkTime(1, 2);
}
