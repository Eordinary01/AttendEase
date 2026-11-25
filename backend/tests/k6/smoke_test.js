import { check } from 'k6';
import http from 'k6/http';
import { BASE_URL, DEFAULT_SUBDOMAIN, login, authRequest } from './utils.js';

export const options = {
  vus: 1,
  duration: '15s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export function setup() {
  const token = login({
    email: __ENV.ADMIN_EMAIL || 'admin@apex.edu',
    password: __ENV.ADMIN_PASSWORD || 'admin123',
    subdomain: DEFAULT_SUBDOMAIN,
  });

  if (!token) {
    throw new Error('Smoke test setup failed: could not authenticate admin@apex.edu');
  }

  return { token };
}

export default function (data) {
  const { token } = data;

  // 1. Health check
  const healthRes = http.get(`${BASE_URL.replace('/api', '')}/health`);
  check(healthRes, {
    'health check returns 200': (r) => r.status === 200,
  });

  // 2. Admin dashboard stats
  const dashRes = authRequest('GET', '/admin/dashboard-stats', null, token);
  check(dashRes, {
    'dashboard-stats returns 200': (r) => r.status === 200,
    'dashboard-stats has data': (r) => {
      try {
        return r.json('success') === true;
      } catch {
        return false;
      }
    },
  });

  // 3. Fee summary
  const feeRes = authRequest('GET', '/fees/summary', null, token);
  check(feeRes, {
    'fee summary returns 200': (r) => r.status === 200,
    'fee summary has totalFees': (r) => {
      try {
        return r.json('data.totalFees') !== undefined;
      } catch {
        return false;
      }
    },
  });

  // 4. Timetable section lookup (exercises cache)
  const ttRes = authRequest('GET', '/timetable/section/A', null, token);
  check(ttRes, {
    'timetable section returns 200': (r) => r.status === 200,
  });

  // 5. User Profile check
  const meRes = authRequest('GET', '/users/profile', null, token);
  check(meRes, {
    'users/profile returns 200': (r) => r.status === 200,
  });
}
