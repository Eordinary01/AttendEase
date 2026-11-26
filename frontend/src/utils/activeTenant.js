/**
 * Active Tenant & Campus Memory Manager
 * Remembers the user's institution so that if their token expires or they land
 * on the home page, AttendEase provides 1-click access to their dedicated login portal.
 */

const STORAGE_KEY = 'attendease:last_active_tenant';
const RECENT_KEY = 'attendease:recent_tenants';

const PLATFORM_DOMAINS = [
  'vercel.app',
  'onrender.com',
  'railway.app',
  'herokuapp.com',
  'netlify.app',
  'pages.dev',
  'render.com',
];

/**
 * Extract tenant subdomain from hostname, ignoring 3-level cloud platform
 * deployment hosts such as `attend-ease-kappa.vercel.app`.
 */
export const extractTenantSubdomainFromHost = (hostname) => {
  if (!hostname || typeof hostname !== 'string') return '';
  const cleanHost = hostname.split(':')[0].toLowerCase();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(cleanHost) || cleanHost === 'localhost') {
    return '';
  }

  const isPlatformHost = PLATFORM_DOMAINS.some((suffix) => cleanHost.endsWith(`.${suffix}`));
  const parts = cleanHost.split('.');
  const minParts = isPlatformHost ? 4 : 3;

  if (parts.length >= minParts && !['www', 'app', 'api', 'localhost'].includes(parts[0])) {
    return parts[0];
  }
  return '';
};

/**
 * Get the currently remembered / last active tenant
 */
export const getActiveTenant = () => {
  if (typeof window === 'undefined') return null;

  try {
    // 1. Stored object in localStorage
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.subdomain && parsed.subdomain !== 'demo') {
        return {
          ...parsed,
          loginUrl: parsed.loginUrl || `/login/${parsed.subdomain}`,
        };
      }
    }

    // 2. Legacy / fallback keys
    const fallbackSubdomain = localStorage.getItem('tenantSubdomain');
    const fallbackName = localStorage.getItem('tenantName');
    if (fallbackSubdomain && fallbackSubdomain !== 'demo') {
      return {
        subdomain: fallbackSubdomain,
        name: fallbackName || fallbackSubdomain.toUpperCase(),
        logo: null,
        loginUrl: `/login/${fallbackSubdomain}`,
        lastActiveAt: Date.now(),
      };
    }

    // 3. Query param override (?subdomain=... or ?tenant=...)
    if (window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const querySub = params.get('subdomain') || params.get('tenant');
      if (querySub && querySub !== 'demo') {
        return {
          subdomain: querySub,
          name: querySub.toUpperCase(),
          logo: null,
          loginUrl: `/login/${querySub}`,
          lastActiveAt: Date.now(),
        };
      }
    }

    // 4. Hostname subdomain detection (e.g. apex.attendease.com)
    if (window.location && window.location.hostname) {
      const hostSub = extractTenantSubdomainFromHost(window.location.hostname);
      if (hostSub) {
        return {
          subdomain: hostSub,
          name: hostSub.toUpperCase(),
          logo: null,
          loginUrl: `/login/${hostSub}`,
          lastActiveAt: Date.now(),
        };
      }
    }
  } catch (err) {
    console.warn('Error reading active tenant:', err);
  }

  return null;
};

/**
 * Set and persist the active tenant
 */
export const setActiveTenant = (tenant) => {
  if (typeof window === 'undefined' || !tenant || !tenant.subdomain) return;
  if (tenant.subdomain === 'demo') return;

  try {
    const payload = {
      subdomain: tenant.subdomain.toLowerCase().trim(),
      name: tenant.name || tenant.subdomain.toUpperCase(),
      logo: tenant.logo || null,
      primaryColor: tenant.primaryColor || '#6366f1',
      loginUrl: `/login/${tenant.subdomain.toLowerCase().trim()}`,
      lastActiveAt: Date.now(),
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    localStorage.setItem('tenantSubdomain', payload.subdomain);
    if (payload.name) {
      localStorage.setItem('tenantName', payload.name);
    }

    // Update recent tenants list (keep top 4)
    const recents = getRecentTenants();
    const filtered = recents.filter((t) => t.subdomain !== payload.subdomain);
    const updatedRecents = [payload, ...filtered].slice(0, 4);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updatedRecents));

    window.dispatchEvent(
      new CustomEvent('attendease:active-tenant-changed', { detail: payload })
    );
  } catch (err) {
    console.warn('Error storing active tenant:', err);
  }
};

/**
 * Get list of recently visited institutions
 */
export const getRecentTenants = () => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((t) => t?.subdomain && t.subdomain !== 'demo');
      }
    }
  } catch (err) {
    console.warn('Error reading recent tenants:', err);
  }
  return [];
};

/**
 * Clear the remembered active tenant
 */
export const clearActiveTenant = () => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem('tenantSubdomain');
  localStorage.removeItem('tenantName');
  window.dispatchEvent(new CustomEvent('attendease:active-tenant-changed', { detail: null }));
};

/**
 * Remove a specific tenant from recent tenants and active tenant if matching
 */
export const removeRecentTenant = (subdomain) => {
  if (typeof window === 'undefined' || !subdomain) return;
  try {
    const cleanSub = subdomain.trim().toLowerCase();
    const recents = getRecentTenants().filter(
      (t) => t?.subdomain && t.subdomain.toLowerCase().trim() !== cleanSub
    );
    localStorage.setItem(RECENT_KEY, JSON.stringify(recents));

    const active = getActiveTenant();
    if (active && active.subdomain?.toLowerCase().trim() === cleanSub) {
      clearActiveTenant();
    }
  } catch (err) {
    console.warn('Error removing recent tenant:', err);
  }
};

/**
 * Helper to construct dedicated login URL
 */
export const getTenantLoginUrl = (subdomain) => {
  if (!subdomain || subdomain === 'demo') return '/login';
  return `/login/${encodeURIComponent(subdomain.toLowerCase())}`;
};

/**
 * Helper to construct dedicated public portal URL
 */
export const getTenantPortalUrl = (subdomain) => {
  if (!subdomain || subdomain === 'demo') return '/';
  return `/portal/${encodeURIComponent(subdomain.toLowerCase())}`;
};

/**
 * Get full external URL for sharing/copying
 */
export const getFullTenantUrl = (subdomain) => {
  if (typeof window === 'undefined') return getTenantLoginUrl(subdomain);
  const origin = window.location.origin;
  return `${origin}${getTenantLoginUrl(subdomain)}`;
};
