const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

/**
 * Record an audit log entry for compliance, security tracking, and administrative actions.
 * Fire-and-forget: will never throw or disrupt the calling request lifecycle.
 *
 * @param {object} params
 * @param {string} params.action - e.g. 'auth.login', 'auth.password_change', 'role.update', 'tenant.update_settings'
 * @param {string} params.resourceType - e.g. 'User', 'Role', 'Tenant', 'Auth'
 * @param {string} [params.resourceId] - ID of the target resource
 * @param {object} [params.before] - Snapshot before modification
 * @param {object} [params.after] - Snapshot after modification
 * @param {import('express').Request} req - Active Express request for context extraction
 */
async function recordAuditLog({
  action,
  resourceType,
  resourceId = null,
  before = null,
  after = null,
  req,
}) {
  try {
    const actorUserId = req?.user?._id || req?.user?.id || null;
    const actorRole = req?.user?.role || 'anonymous';
    const tenantId = req?.tenantId || req?.user?.tenantId || null;
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || null;
    const userAgent = req?.headers?.['user-agent'] || null;
    const requestId = req?.requestId || req?.headers?.['x-request-id'] || null;
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) {
      return;
    }

    await AuditLog.create({
      actorUserId,
      actorRole,
      tenantId,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      before,
      after,
      ip,
      userAgent,
      requestId,
    });
  } catch (err) {
    logger.warn('Failed to record audit log entry (suppressed)', {
      action,
      error: err.message,
    });
  }
}

/**
 * Express middleware that intercepts successful mutating responses (2xx) and logs an audit trail.
 *
 * @param {string} action - e.g. 'user.role_change', 'password.update'
 * @param {string} resourceType - e.g. 'User', 'Role'
 * @param {Function} [resourceIdExtractor] - Optional function to extract target ID: (req, body) => string
 */
function auditMiddleware(
  action,
  resourceType,
  resourceIdExtractor = (req) => req.params?.id || req.params?.userId || req.body?.userId || null
) {
  return (req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = function (body) {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const resourceId = typeof resourceIdExtractor === 'function'
          ? resourceIdExtractor(req, body)
          : null;

        recordAuditLog({
          action,
          resourceType,
          resourceId,
          req,
        }).catch(() => {});
      }
      return originalJson(body);
    };
    next();
  };
}

module.exports = {
  recordAuditLog,
  auditMiddleware,
};
