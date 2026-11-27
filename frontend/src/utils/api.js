import axios from "axios";
import { isDemoActive, clearDemoSession, addSimulatedItem, mergeWithSimulated } from "./demoSandbox";

export function getApiBaseUrl() {
  if (process.env.REACT_APP_API_URL) {
    let url = process.env.REACT_APP_API_URL;
    if (typeof window !== "undefined" && window.location && window.location.hostname) {
      const { hostname } = window.location;
      if (hostname !== "localhost" && hostname !== "127.0.0.1") {
        url = url.replace(/localhost|127\.0\.0\.1/, hostname);
      }
    }
    return url;
  }
  if (typeof window !== "undefined" && window.location && window.location.hostname) {
    const { protocol, hostname } = window.location;
    return `${protocol}//${hostname}:8011/api`;
  }
  return "http://localhost:8011/api";
}

const API_URL = getApiBaseUrl();

const XSRF_STORAGE_KEY = "attendease:xsrf_token";

export function getStoredXsrfToken() {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage.getItem(XSRF_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function setStoredXsrfToken(token) {
  try {
    if (typeof sessionStorage !== "undefined") {
      if (token) sessionStorage.setItem(XSRF_STORAGE_KEY, token);
      else sessionStorage.removeItem(XSRF_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getCookie(name) {
  if (typeof document === "undefined") return null;
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) {
    return parts.pop().split(";").shift() || null;
  }
  return null;
}

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 15000,
});

/**
 * Dual-Mode Authentication Architecture:
 * 1. Bearer Token (Header-First): The frontend stores `token` in localStorage and attaches
 *    `Authorization: Bearer <token>` on all outgoing API calls. This preserves compatibility
 *    with mobile clients and existing role/state logic across 30+ components.
 * 2. httpOnly Cookies + XSRF Token: The backend concurrently sets secure, httpOnly cookies
 *    (accessToken, refreshToken) and a readable XSRF-TOKEN cookie. For state-changing mutations,
 *    `X-XSRF-TOKEN` is transmitted via custom header to safeguard cookie-authenticated requests.
 */
api.interceptors.request.use((config) => {
  // Dynamically align baseURL if running in browser (e.g. mobile access via LAN IP)
  const dynamicBase = getApiBaseUrl();
  if (!config.baseURL || config.baseURL.includes("localhost") || config.baseURL.includes("127.0.0.1")) {
    config.baseURL = dynamicBase;
  }

  // Prevent duplicate /api/api/ if baseURL already contains /api
  const currentBase = config.baseURL || API_URL || '';
  if (config.url && config.url.startsWith('/api/') && currentBase.endsWith('/api')) {
    config.url = config.url.replace(/^\/api/, '');
  }

  const method = (config.method || "").toLowerCase();
  if (["post", "put", "patch", "delete"].includes(method)) {
    const xsrf = getCookie("XSRF-TOKEN") || getStoredXsrfToken();
    if (xsrf) {
      config.headers["X-XSRF-TOKEN"] = xsrf;
    }
  }

  // Phase 10: In demo mode, suppress Authorization header (strictly cookie-based auth)
  const token = localStorage.getItem("token");
  if (token && !isDemoActive()) {
    config.headers.Authorization = `Bearer ${token}`;
  } else if (isDemoActive() && config.headers) {
    delete config.headers.Authorization;
  }

  // Maintenance mode support bypass token
  const maintenanceToken =
    sessionStorage.getItem("attendease:maintenance_bypass_token") ||
    localStorage.getItem("attendease:maintenance_bypass_token");
  if (maintenanceToken) {
    config.headers["x-maintenance-token"] = maintenanceToken;
  }

  // Demo Sandbox Interception (UI responds, database stays pristine)
  if (isDemoActive()) {
    const url = config.url || '';
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
      if (url.includes('/billing') || url.includes('/tenant/plan') || url.includes('/tenant/delete')) {
        config.adapter = async () => {
          const error = new Error('This action is disabled in Demo Mode.');
          error.response = {
            status: 403,
            data: { success: false, message: 'Billing and plan modifications are disabled in the Demo Sandbox.' },
          };
          throw error;
        };
        return config;
      }

      let parsedBody = {};
      try {
        parsedBody = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data || {});
      } catch {
        parsedBody = {};
      }

      if (url.includes('/leaves')) {
        const newItem = addSimulatedItem('leaves', {
          ...parsedBody,
          status: 'Pending',
          appliedOn: new Date().toISOString(),
        });
        config.adapter = async () => ({
          data: { success: true, message: 'Leave application submitted successfully (Demo Sandbox)', data: newItem },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        });
        return config;
      }

      if (url.includes('/tickets')) {
        const newItem = addSimulatedItem('tickets', {
          ...parsedBody,
          status: 'Open',
          ticketId: `DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
        });
        config.adapter = async () => ({
          data: { success: true, message: 'Support ticket submitted successfully (Demo Sandbox)', data: newItem },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        });
        return config;
      }

      if (url.includes('/alerts')) {
        const newItem = addSimulatedItem('alerts', {
          ...parsedBody,
          priority: parsedBody.priority || 'medium',
        });
        config.adapter = async () => ({
          data: { success: true, message: 'Announcement created successfully (Demo Sandbox)', alert: newItem },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        });
        return config;
      }

      if (url.includes('/attendance')) {
        config.adapter = async () => ({
          data: { success: true, message: 'Attendance marked successfully (Demo Sandbox - Database preserved)', recordCount: 1 },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        });
        return config;
      }

      if (url.includes('/tenant/settings')) {
        config.adapter = async () => ({
          data: {
            success: true,
            message: 'Settings saved in Demo Sandbox (database unchanged).',
            data: parsedBody,
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        });
        return config;
      }
    }
  }

  return config;
});

const upgradeHandlers = [];
const authHandlers = [];

export const onUpgradeError = (handler) => {
  upgradeHandlers.push(handler);
  return () => {
    const idx = upgradeHandlers.indexOf(handler);
    if (idx !== -1) upgradeHandlers.splice(idx, 1);
  };
};

export const onAuthError = (handler) => {
  authHandlers.push(handler);
  return () => {
    const idx = authHandlers.indexOf(handler);
    if (idx !== -1) authHandlers.splice(idx, 1);
  };
};

api.interceptors.response.use(
  (response) => {
    const headerXsrf = response?.headers?.['x-xsrf-token'] || response?.data?.xsrfToken;
    if (headerXsrf) {
      setStoredXsrfToken(headerXsrf);
    }

    const method = (response.config?.method || "").toLowerCase();
    const url = response.config?.url || '';

    // Merge simulated sandbox records into GET responses when in Demo mode
    if (isDemoActive() && method === 'get' && response.data) {
      if (url.includes('/leaves') && Array.isArray(response.data?.data)) {
        response.data.data = mergeWithSimulated('leaves', response.data.data);
      } else if (url.includes('/tickets') && Array.isArray(response.data?.data)) {
        response.data.data = mergeWithSimulated('tickets', response.data.data);
      } else if (url.includes('/alerts')) {
        if (Array.isArray(response.data?.alerts)) {
          response.data.alerts = mergeWithSimulated('alerts', response.data.alerts);
        } else if (Array.isArray(response.data?.data)) {
          response.data.data = mergeWithSimulated('alerts', response.data.data);
        }
      }
    }

    if (["post", "put", "patch", "delete"].includes(method) && response.data?.message) {
      if (typeof window !== "undefined" && window.notifyToast) {
        window.notifyToast(response.data.message, "success", 4000);
      }
    }
    return response;
  },
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const data = error?.response?.data;

    // Retry idempotent GET requests once on transient gateway timeout / cold start before surfacing errors
    const reqMethod = (originalRequest?.method || "").toLowerCase();
    const isTransientTimeout =
      error?.code === "ECONNABORTED" ||
      status === 502 ||
      status === 503 ||
      status === 504;
    if (
      reqMethod === "get" &&
      isTransientTimeout &&
      originalRequest &&
      !originalRequest._getRetry &&
      !(status === 503 && (data?.maintenance || data?.code === "MAINTENANCE_MODE" || data?.offline)) &&
      (typeof navigator === "undefined" || navigator.onLine !== false)
    ) {
      originalRequest._getRetry = true;
      await new Promise((r) => setTimeout(r, 700));
      return api(originalRequest);
    }

    // Auto-recover cross-origin CSRF token mismatch once by bootstrapping from /auth/csrf-token
    if (
      status === 403 &&
      data?.code === "CSRF_INVALID" &&
      originalRequest &&
      !originalRequest._csrfRetry
    ) {
      originalRequest._csrfRetry = true;
      try {
        const csrfRes = await axios.get(`${API_URL}/auth/csrf-token`, { withCredentials: true });
        const freshXsrf = csrfRes?.headers?.["x-xsrf-token"] || getCookie("XSRF-TOKEN");
        if (freshXsrf) {
          setStoredXsrfToken(freshXsrf);
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers["X-XSRF-TOKEN"] = freshXsrf;
          return api(originalRequest);
        }
      } catch {
        // Fall through to normal error handling
      }
    }

    let displayMessage = data?.message;

    // Transform generic "Validation failed" or "Validation error" into specific field descriptions
    if ((displayMessage === "Validation failed" || displayMessage === "Validation error" || !displayMessage) && data?.errors) {
      if (Array.isArray(data.errors) && data.errors.length > 0) {
        const fieldMsgs = data.errors.map(e => e.message || e.msg || (e.field ? `${e.field} is required` : "")).filter(Boolean);
        if (fieldMsgs.length > 0) {
          displayMessage = fieldMsgs.length === 1 ? fieldMsgs[0] : `Please fill in the required field(s): ${fieldMsgs.join("; ")}`;
        }
      } else if (typeof data.errors === "object") {
        const fieldMsgs = Object.values(data.errors).map(e => e.message || (e.path ? `${e.path} is required` : "")).filter(Boolean);
        if (fieldMsgs.length > 0) {
          displayMessage = fieldMsgs.length === 1 ? fieldMsgs[0] : `Please fill in the required field(s): ${fieldMsgs.join("; ")}`;
        }
      }
    }

    const isAuthError =
      status === 401 ||
      data?.code === "TOKEN_EXPIRED" ||
      data?.code === "TOKEN_INVALID" ||
      data?.code === "INVALID_TENANT_SESSION" ||
      data?.message === "Token expired";

    if (status === 503 && (data?.maintenance === true || data?.code === 'MAINTENANCE_MODE')) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('attendease:maintenance-triggered', { detail: data })
        );
      }
    }

    if (
      displayMessage &&
      !data?.upgradeRequired &&
      !isAuthError &&
      !error.config?.skipToast &&
      !error.config?.silent &&
      !(status === 503 && (data?.maintenance || data?.code === 'MAINTENANCE_MODE'))
    ) {
      if (typeof window !== "undefined" && window.notifyToast) {
        window.notifyToast(displayMessage, "error", 6000);
      }
    }

    if (isAuthError) {
      // In Demo Mode: clean up demo session immediately and exit to landing page.
      // NEVER attempt refresh token and NEVER redirect to /login or /login/demo!
      if (isDemoActive()) {
        clearDemoSession();
        setStoredXsrfToken(null);
        localStorage.removeItem("token");
        setStoredXsrfToken(null);
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("role");
        localStorage.removeItem("userId");
        localStorage.removeItem("userName");
        localStorage.removeItem("userEmail");
        localStorage.removeItem("tenantSubdomain");
        localStorage.removeItem("tenantName");
        localStorage.removeItem("studentName");
        authHandlers.forEach((fn) => fn());
        window.dispatchEvent(new CustomEvent("attendease:auth-changed"));
        if (typeof window !== "undefined" && window.location && window.location.pathname !== "/") {
          window.location.href = "/";
        }
        return Promise.reject(error);
      }

      const hasStoredToken = typeof localStorage !== 'undefined' && Boolean(localStorage.getItem("token"));
      const hadAuthHeader = Boolean(originalRequest?.headers?.Authorization);

      if (!originalRequest._retry && !originalRequest.url?.includes('/auth/refresh')) {
        originalRequest._retry = true;

        // Only attempt refresh if the user had an active session token
        if (hasStoredToken || hadAuthHeader) {
          try {
            // Refresh token is maintained as an httpOnly cookie and sent automatically with withCredentials: true
            const refreshRes = await axios.post(
              `${API_URL}/auth/refresh`,
              {},
              { withCredentials: true }
            );

            if (refreshRes.data?.success) {
              if (refreshRes.data.token) {
                localStorage.setItem("token", refreshRes.data.token);
                originalRequest.headers = originalRequest.headers || {};
                originalRequest.headers.Authorization = `Bearer ${refreshRes.data.token}`;
              }
              localStorage.removeItem("refreshToken");
              return api(originalRequest);
            }
          } catch (refreshErr) {
            // Refresh failed -> clear session
          }
        }

        const role = localStorage.getItem("role");
        const subdomain = localStorage.getItem("tenantSubdomain");
        const tenantName = localStorage.getItem("tenantName");

        // Preserve active tenant memory for 1-click return on landing page
        if (subdomain && subdomain !== "demo") {
          try {
            const lastActive = {
              subdomain: subdomain.toLowerCase().trim(),
              name: tenantName || subdomain.toUpperCase(),
              loginUrl: `/login/${subdomain.toLowerCase().trim()}`,
              lastActiveAt: Date.now()
            };
            localStorage.setItem("attendease:last_active_tenant", JSON.stringify(lastActive));
          } catch (e) {}
        }

        localStorage.removeItem("token");
        setStoredXsrfToken(null);
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("role");
        localStorage.removeItem("userId");
        localStorage.removeItem("userName");
        localStorage.removeItem("userEmail");
        localStorage.removeItem("studentName");
        authHandlers.forEach((fn) => fn());
        window.dispatchEvent(new CustomEvent("attendease:auth-changed"));
        
        // Prevent infinite page reloads if already on landing page, login page, or public route
        const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
        const isPublicPage =
          currentPath === '/' ||
          currentPath.startsWith('/login') ||
          currentPath.startsWith('/portal') ||
          currentPath.startsWith('/status');

        if (!isPublicPage) {
          const destination =
            role === "super_admin"
              ? "/login"
              : (subdomain && subdomain !== "demo")
                ? `/login/${subdomain}`
                : "/";
          if (currentPath !== destination) {
            window.location.href = destination;
          }
        }
      }
    }

    if (
      (data?.upgradeRequired === true || data?.subscriptionStatus === "expired") &&
      !originalRequest?.skipUpgradeModal &&
      !originalRequest?.headers?.["X-Skip-Upgrade-Modal"]
    ) {
      upgradeHandlers.forEach((fn) => fn(data));
    }
    return Promise.reject(error);
  }
);

export default api;
