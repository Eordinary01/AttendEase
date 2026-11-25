import http from 'k6/http';
import { check, sleep } from 'k6';

export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8011/api';
export const DEFAULT_SUBDOMAIN = __ENV.TENANT_SUBDOMAIN || 'apex';

// Shared token cache across VU iterations
const tokenCache = {};

/**
 * Robust login helper supporting institutional subdomain resolution
 * @param {Object} creds - { email, password, subdomain }
 * @returns {string|null} - JWT Bearer Token
 */
export function login(creds = {}) {
  const email = creds.email || __ENV.ADMIN_EMAIL || 'admin@apex.edu';
  const password = creds.password || __ENV.ADMIN_PASSWORD || 'admin123';
  const subdomain = creds.subdomain || DEFAULT_SUBDOMAIN;

  const cacheKey = `${email}:${subdomain}`;
  if (tokenCache[cacheKey]) {
    return tokenCache[cacheKey];
  }

  const payload = JSON.stringify({ email, password, subdomain });
  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-Subdomain': subdomain,
      'x-k6-test': 'true',
    },
    timeout: '30s',
  };

  const res = http.post(`${BASE_URL}/auth/login`, payload, params);

  const success = check(res, {
    'login status is 200': (r) => r.status === 200,
    'login returned token': (r) => {
      try {
        return Boolean(r.json('token'));
      } catch {
        return false;
      }
    },
  });

  if (!success) {
    console.error(`Login failed for ${email} on ${subdomain}: [${res.status}] ${res.body}`);
    return null;
  }

  const token = res.json('token');
  tokenCache[cacheKey] = token;
  return token;
}

/**
 * Authenticated HTTP request wrapper
 * @param {string} method - 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
 * @param {string} endpoint - Path relative to BASE_URL (e.g. '/fees/summary')
 * @param {Object|null} payload - JSON payload
 * @param {string} token - JWT token
 * @param {Object} [customHeaders] - Optional additional headers
 */
export function authRequest(method, endpoint, payload = null, token = null, customHeaders = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    'X-Tenant-Subdomain': DEFAULT_SUBDOMAIN,
    'x-k6-test': 'true',
    ...customHeaders,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const params = {
    headers,
    timeout: '30s',
  };

  const body = payload && typeof payload === 'object' ? JSON.stringify(payload) : payload;

  switch (method.toUpperCase()) {
    case 'GET':
      return http.get(url, params);
    case 'POST':
      return http.post(url, body, params);
    case 'PUT':
      return http.put(url, body, params);
    case 'PATCH':
      return http.patch(url, body, params);
    case 'DELETE':
      return http.del(url, body, params);
    default:
      throw new Error(`Unsupported method: ${method}`);
  }
}

/**
 * Realistic user think-time pause
 * @param {number} min - Minimum seconds
 * @param {number} max - Maximum seconds
 */
export function thinkTime(min = 1, max = 3) {
  const duration = Math.random() * (max - min) + min;
  sleep(duration);
}
