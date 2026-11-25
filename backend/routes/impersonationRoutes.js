/**
 * Super-Admin Impersonation Routes
 */

const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { recordImpersonationEvent } = require('../middleware/impersonationAudit');
const ImpersonationLog = require('../models/ImpersonationLog');
const Tenant = require('../models/Tenant');

const superAdminOnly = [authenticateToken, authorizeRoles(['super_admin', 'superadmin'])];

/**
 * POST /api/superadmin/impersonate/start
 * Initiate an impersonation session into a target tenant
 */
router.post('/start', ...superAdminOnly, async (req, res) => {
  try {
    const { targetTenantId, reason } = req.body;
    if (!targetTenantId) {
      return res.status(400).json({ success: false, message: 'targetTenantId is required' });
    }

    const tenant = await Tenant.findById(targetTenantId).select('name subdomain subscription limits');
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Target tenant not found' });
    }

    const log = await recordImpersonationEvent({
      superAdmin: req.user,
      targetTenant: tenant,
      action: 'START_IMPERSONATION',
      path: req.originalUrl,
      method: req.method,
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.get('user-agent'),
      details: { reason: reason || 'Superadmin diagnostic investigation' }
    });

    return res.status(200).json({
      success: true,
      message: `Impersonation session established for tenant ${tenant.name}`,
      data: {
        targetTenant: {
          id: tenant._id,
          name: tenant.name,
          subdomain: tenant.subdomain,
          plan: tenant.subscription?.plan
        },
        logId: log?._id,
        startedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/superadmin/impersonate/end
 * End an impersonation session
 */
router.post('/end', ...superAdminOnly, async (req, res) => {
  try {
    const { targetTenantId } = req.body;
    if (!targetTenantId) {
      return res.status(400).json({ success: false, message: 'targetTenantId is required' });
    }

    const tenant = await Tenant.findById(targetTenantId).select('name subdomain');
    const log = await recordImpersonationEvent({
      superAdmin: req.user,
      targetTenant: tenant || { _id: targetTenantId, name: 'Unknown' },
      action: 'END_IMPERSONATION',
      path: req.originalUrl,
      method: req.method,
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.get('user-agent'),
      details: { endedAt: new Date().toISOString() }
    });

    return res.status(200).json({
      success: true,
      message: 'Impersonation session successfully concluded',
      logId: log?._id
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/superadmin/impersonate/logs
 * Retrieve paginated audit trail of all impersonations
 */
router.get('/logs', ...superAdminOnly, async (req, res) => {
  try {
    const { tenantId, limit = 50, page = 1 } = req.query;
    const filter = {};
    if (tenantId) filter.targetTenantId = tenantId;

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (safePage - 1) * safeLimit;

    const [logs, total] = await Promise.all([
      ImpersonationLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      ImpersonationLog.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      data: logs,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        pages: Math.ceil(total / safeLimit)
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
