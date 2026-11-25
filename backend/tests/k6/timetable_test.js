import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import { BASE_URL, DEFAULT_SUBDOMAIN, thinkTime } from './utils.js';

// Custom Observability Metrics
const cacheHits = new Counter('cache_hits');
const cacheMisses = new Counter('cache_misses');
const hitDuration = new Trend('cache_hit_duration', true);
const missDuration = new Trend('cache_miss_duration', true);
const preCacheDuration = new Trend('pre_cache_ms');

// Per-step Timing Metrics (Non-production breakdowns)
const timingTenant = new Trend('step_tenant_lookup_ms');
const timingUser = new Trend('step_user_lookup_ms');
const timingPlan = new Trend('step_plan_lookup_ms');
const timingCacheRead = new Trend('step_cache_read_ms');
const timingDbFallback = new Trend('step_db_fallback_ms');

export const options = {
  stages: [
    { duration: '30s', target: 30 },   // Warm-up ramp
    { duration: '2m', target: 100 },   // High concurrency hitting cache
    { duration: '30s', target: 0 },    // Ramp-down
  ],
  thresholds: {
    // Development threshold: < 300ms (Production cluster SLA targets are unmeasured assumptions in this test environment)
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.001'],
    checks: ['rate>0.999'],
  },
};

export function setup() {
  const students = [];
  const N = 100;
  const rootUrl = BASE_URL.replace(/\/api$/, '');

  // 1. Ensure verified cache state prior to load execution
  const phase = __ENV.PHASE || 'warm';
  if (phase === 'cold') {
    http.post(`${rootUrl}/flush-cache`, JSON.stringify({ pattern: 'timetable:*' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 2. Pre-login 100 distinct seeded students across available sections (kept outside measured path)
  for (let i = 1; i <= N; i++) {
    const numStr = String(i).padStart(3, '0');
    const payload = JSON.stringify({
      email: `student${numStr}@apex.edu`,
      password: __ENV.STUDENT_PASSWORD || 'Student@12345',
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
    if (res.status === 200) {
      try {
        const json = res.json();
        if (json.token) {
          students.push({
            token: json.token,
            section: json.user?.section || (i % 2 === 0 ? 'B' : 'A'),
          });
        }
      } catch {}
    }
  }

  if (students.length === 0) {
    throw new Error('Unable to authenticate any student for timetable cache test');
  }

  // 3. Pre-prime cache if warm phase
  if (phase === 'warm' || __ENV.PRIME_CACHE === 'true') {
    ['A', 'B', 'AB', 'C'].forEach((sec) => {
      http.get(`${BASE_URL}/timetable/section/${sec}`, {
        headers: {
          'Authorization': `Bearer ${students[0].token}`,
          'X-Tenant-Subdomain': DEFAULT_SUBDOMAIN,
        },
      });
    });
  }

  return { students };
}

export default function (data) {
  const student = data.students[(__VU - 1) % data.students.length];
  const phase = __ENV.PHASE || 'warm';

  const params = {
    headers: {
      'Authorization': `Bearer ${student.token}`,
      'X-Tenant-Subdomain': DEFAULT_SUBDOMAIN,
      'x-k6-test': 'true',
    },
    tags: { phase },
  };

  const res = http.get(`${BASE_URL}/timetable/section/${student.section}`, params);

  // Extract cache observability headers
  const cacheHeader = res.headers['X-Cache'] || res.headers['x-cache'];
  if (cacheHeader === 'HIT') {
    cacheHits.add(1);
    hitDuration.add(res.timings.duration);
  } else if (cacheHeader === 'MISS') {
    cacheMisses.add(1);
    missDuration.add(res.timings.duration);
  }

  const preCacheHeader = res.headers['X-Pre-Cache-Ms'] || res.headers['x-pre-cache-ms'];
  if (preCacheHeader) {
    const val = parseFloat(preCacheHeader);
    if (!isNaN(val)) preCacheDuration.add(val);
  }

  // Record per-step breakdown headers
  const hTenant = res.headers['X-Timing-Tenant-Lookup-Ms'] || res.headers['x-timing-tenant-lookup-ms'];
  if (hTenant) timingTenant.add(parseFloat(hTenant));

  const hUser = res.headers['X-Timing-User-Lookup-Ms'] || res.headers['x-timing-user-lookup-ms'];
  if (hUser) timingUser.add(parseFloat(hUser));

  const hPlan = res.headers['X-Timing-Plan-Lookup-Ms'] || res.headers['x-timing-plan-lookup-ms'];
  if (hPlan) timingPlan.add(parseFloat(hPlan));

  const hCache = res.headers['X-Timing-Cache-Read-Ms'] || res.headers['x-timing-cache-read-ms'];
  if (hCache) timingCacheRead.add(parseFloat(hCache));

  const hDb = res.headers['X-Timing-Db-Fallback-Ms'] || res.headers['x-timing-db-fallback-ms'];
  if (hDb) timingDbFallback.add(parseFloat(hDb));

  const ok = check(res, {
    'timetable cache status is 200': (r) => r.status === 200,
    'timetable data received': (r) => {
      try {
        const json = r.json();
        return json.success === true && Array.isArray(json.data);
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    console.warn(`Timetable cache request failed [${res.status}]: ${res.body}`);
  }

  thinkTime(0.5, 1.5);
}
