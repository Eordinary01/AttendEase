/**
 * AttendEase Super-Admin Impersonation Audit Middleware & Service
 * Records an immutable audit log whenever super-admins access or mutate
 * tenant data under impersonation mode.
 */

const ImpersonationLog = require('../models/ImpersonationLog');
const logger = require('../utils/logger');

/**
 * Explicit logger function for impersonation lifecycle events
 */
async function recordImpersonationEvent({
  superAdmin,
  targetTenant,
  targetUserId,
  action,
  path = '',
  method = '',
  ipAddress = '',
  userAgent = '',
  details = {}
}) {
  try {
    const logDoc = await ImpersonationLog.create({
      superAdminId: superAdmin._id || superAdmin.id,
      superAdminEmail: superAdmin.email,
      targetTenantId: targetTenant._id || targetTenant.id || targetTenant,
      targetTenantName: targetTenant.name || '',
      targetUserId: targetUserId || null,
      action,
      path,
      method,
      ipAddress,
      userAgent,
      details
    });
    return logDoc;
  } catch (err) {
    logger.error('Failed to write impersonation audit log', { error: err.message });
    return null;
  }
}

/**
 * Express middleware that checks for active impersonation header
 * and logs mutating operations (POST, PUT, PATCH, DELETE)
 */
function impersonationAuditMiddleware(req, res, next) {
  const impersonatedTenantId = req.headers['x-impersonate-tenant-id'] || req.impersonatedTenantId;
  const isSuperAdmin = req.user && (req.user.role === 'super_admin' || req.user.role === 'superadmin');

  if (isSuperAdmin && impersonatedTenantId) {
    req.isImpersonating = true;
    req.impersonatedTenantId = impersonatedTenantId;

    // Log mutating requests asynchronously without blocking response
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const originalEnd = res.end;
      res.end = function (...args) {
        originalEnd.apply(res, args);
        if (res.statusCode < 400) {
          recordImpersonationEvent({
            superAdmin: req.user,
            targetTenant: impersonatedTenantId,
            targetUserId: req.params.userId || req.body?.userId || null,
            action: 'MUTATION',
            path: req.originalUrl || req.url,
            method: req.method,
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: req.get('user-agent'),
            details: {
              statusCode: res.statusCode,
              bodySnippet: JSON.stringify(req.body).slice(0, 500)
            }
          }).catch((err) => logger.warn('Async impersonation log failed', { error: err.message }));
        }
      };
    }
  }

  next();
}

module.exports = {
  recordImpersonationEvent,
  impersonationAuditMiddleware
};
