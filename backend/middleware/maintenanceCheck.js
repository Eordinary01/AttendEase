const jwt = require('jsonwebtoken');
const MaintenanceSettings = require('../models/MaintenanceSettings');
const Tenant = require('../models/Tenant');
const logger = require('../utils/logger');

// Cache global maintenance settings in memory for 10 seconds to eliminate DB overhead on high-traffic routes
let cachedGlobalSettings = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 10000;

const getCachedMaintenanceSettings = async () => {
  const now = Date.now();
  if (cachedGlobalSettings && now - lastCacheTime < CACHE_TTL_MS) {
    return cachedGlobalSettings;
  }
  try {
    cachedGlobalSettings = await MaintenanceSettings.findOne().lean();
    lastCacheTime = now;
  } catch (err) {
    logger.warn('Failed to fetch MaintenanceSettings in middleware:', { error: err.message });
  }
  return cachedGlobalSettings;
};

// Invalidate cache immediately when settings are updated
const tenantMaintenanceCache = new Map();

const invalidateMaintenanceCache = (tenantId = null) => {
  if (tenantId) {
    tenantMaintenanceCache.delete(String(tenantId));
  } else {
    cachedGlobalSettings = null;
    lastCacheTime = 0;
    tenantMaintenanceCache.clear();
  }
};

/**
 * Global and Tenant-level Maintenance Guard Middleware
 */
const maintenanceCheck = async (req, res, next) => {
  const path = req.path || req.originalUrl || '';

  // 1. Whitelisted routes that must never be blocked by maintenance
  const isWhitelisted =
    path.startsWith('/api/maintenance') ||
    path.startsWith('/api/admin/maintenance') ||
    path.startsWith('/api/tenant/maintenance') ||
    path.startsWith('/api/status/public') ||
    path.startsWith('/api/status/incidents') ||
    path === '/health' ||
    path === '/api/health' ||
    path === '/metrics' ||
    path.includes('/auth/super-admin/login');

  if (isWhitelisted) {
    return next();
  }

  // 2. Allow administrative token bypass (e.g. for testing, support staff, or emergency access)
  const reqToken =
    req.headers['x-maintenance-token'] ||
    req.query.maintenance_bypass ||
    req.query['x-maintenance-token'];

  const adminEnvToken = process.env.MAINTENANCE_ADMIN_TOKEN || 'attendease_maintenance_bypass_key';

  if (reqToken && reqToken === adminEnvToken) {
    res.setHeader('X-Maintenance-Bypass', 'active');
    return next();
  }

  // 3. Extract and verify user authentication token if present
  let decodedUser = req.user || null;
  const authHeader = req.headers.authorization;
  let rawToken = authHeader && authHeader.split(' ')[1];
  if (!rawToken && req.cookies?.accessToken) {
    rawToken = req.cookies.accessToken;
  }
  if (!decodedUser && rawToken && process.env.JWT_SECRET) {
    try {
      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      decodedUser = {
        _id: decoded.userId || decoded.id,
        id: decoded.userId || decoded.id,
        userId: decoded.userId || decoded.id,
        role: decoded.role,
        tenantId: decoded.tenantId,
        isSuperAdmin: decoded.role === 'super_admin' || Boolean(decoded.isSuperAdmin),
      };
    } catch (tokenErr) {
      // Token invalid or expired - proceed to normal maintenance check
    }
  }

  const isSuperAdmin = decodedUser?.role === 'super_admin' || Boolean(decodedUser?.isSuperAdmin);
  if (isSuperAdmin) {
    req.user = req.user || decodedUser;
    return next();
  }

  const now = new Date();

  // 4. Global Maintenance Check (SuperAdmin controlled)
  const globalSettings = await getCachedMaintenanceSettings();

  if (globalSettings?.isEnabled) {
    const hasStarted = !globalSettings.startAt || new Date(globalSettings.startAt) <= now;
    const hasNotEnded = !globalSettings.endAt || new Date(globalSettings.endAt) > now;

    if (hasStarted && hasNotEnded) {
      // Check custom bypass token configured in database
      if (reqToken && globalSettings.bypassToken && reqToken === globalSettings.bypassToken) {
        res.setHeader('X-Maintenance-Bypass', 'active');
        return next();
      }

      // Check allowed IPs
      const clientIp =
        req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
        req.socket?.remoteAddress ||
        req.ip;

      if (globalSettings.allowedIPs && globalSettings.allowedIPs.includes(clientIp)) {
        return next();
      }

      return res.status(503).json({
        success: false,
        maintenance: true,
        scope: 'global',
        title: globalSettings.title || 'Scheduled System Maintenance',
        message:
          globalSettings.message ||
          'AttendEase is currently undergoing scheduled platform maintenance. Please try again shortly.',
        startAt: globalSettings.startAt,
        endAt: globalSettings.endAt,
      });
    }
  }

  // 5. Tenant-specific Maintenance Check
  // Dynamically resolve tenant context from req.tenant, decoded JWT, headers, or query
  let targetTenantId =
    req.tenant?._id ||
    req.tenantId ||
    decodedUser?.tenantId ||
    req.headers['x-tenant-id'];

  let targetSubdomain =
    req.headers['x-tenant-subdomain'] ||
    req.query.subdomain;

  if (!targetTenantId && !targetSubdomain && req.headers.host) {
    const hostParts = req.headers.host.split('.');
    if (hostParts.length > 2 && hostParts[0] !== 'www' && hostParts[0] !== 'localhost') {
      targetSubdomain = hostParts[0];
    }
  }

  if (targetTenantId || targetSubdomain) {
    let tenantRecord = null;
    const cacheKey = String(targetTenantId || targetSubdomain);
    const cached = tenantMaintenanceCache.get(cacheKey);

    if (cached && (now.getTime() - cached.time < CACHE_TTL_MS)) {
      tenantRecord = cached.data;
    } else {
      try {
        const query = targetTenantId ? { _id: targetTenantId } : { subdomain: targetSubdomain.toLowerCase() };
        tenantRecord = await Tenant.findOne(query).select('name branding.institutionName settings.maintenance').lean();
        tenantMaintenanceCache.set(cacheKey, { data: tenantRecord, time: now.getTime() });
        if (tenantRecord && tenantRecord._id) {
          tenantMaintenanceCache.set(String(tenantRecord._id), { data: tenantRecord, time: now.getTime() });
        }
      } catch (tErr) {
        logger.warn('Failed to resolve tenant in maintenanceCheck:', { error: tErr.message });
      }
    }

    if (tenantRecord?.settings?.maintenance?.isEnabled) {
      const tm = tenantRecord.settings.maintenance;
      const hasStarted = !tm.startAt || new Date(tm.startAt) <= now;
      const hasNotEnded = !tm.endAt || new Date(tm.endAt) > now;

      if (hasStarted && hasNotEnded) {
        // Allow campus admin of this tenant or super_admin to bypass
        const userRole = req.user?.role || decodedUser?.role;
        if (userRole === 'admin' || userRole === 'super_admin') {
          return next();
        }

        const institutionName = tenantRecord.branding?.institutionName || tenantRecord.name || 'Campus';
        return res.status(503).json({
          success: false,
          maintenance: true,
          scope: 'tenant',
          tenantId: tenantRecord._id,
          tenantName: institutionName,
          title: tm.title || `${institutionName} Scheduled Maintenance`,
          message:
            tm.message ||
            'This campus portal is currently undergoing scheduled maintenance. Please check back shortly.',
          startAt: tm.startAt,
          endAt: tm.endAt,
        });
      }
    }
  }

  next();
};

module.exports = {
  maintenanceCheck,
  invalidateMaintenanceCache,
};
