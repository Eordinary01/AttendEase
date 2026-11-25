const express = require('express');
const router = express.Router();
const slaService = require('../services/slaService');
const SLAIncident = require('../models/SLAIncident');
const { applyMonthlyCredits } = require('../services/slaCreditApplier');
const { authenticateToken, superAdminAuth, adminAuth } = require('../middleware/auth');
const { tenantResolver } = require('../middleware/tenantResolver');
const { featureGuard } = require('../middleware/featureGuard');
const logger = require('../utils/logger');

// All SLA routes require authentication
router.use(authenticateToken);

// ==========================================
// 1. SLA CREDIT LEDGER & CLAIMS ENDPOINTS
// ==========================================

/**
 * GET /api/sla/ledger
 * SuperAdmin: List all SLA credit ledger entries across tenants
 */
router.get('/ledger', superAdminAuth, async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;
    const filter = {};
    if (req.query.tenantId) filter.tenantId = req.query.tenantId;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.type) filter.type = req.query.type;

    const data = await slaService.getLedgerEntries(filter, page, limit);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    logger.error('Error in GET /api/sla/ledger:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/sla/ledger/adjust
 * SuperAdmin: Direct credit adjustment / goodwill credit issue
 */
router.post('/ledger/adjust', superAdminAuth, async (req, res) => {
  try {
    const entry = await slaService.adjustCredit(req.body, req.user._id);
    return res.status(201).json({
      success: true,
      message: 'SLA credit adjustment successfully recorded',
      data: entry,
    });
  } catch (error) {
    logger.error('Error in POST /api/sla/ledger/adjust:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /api/sla/ledger/:id/status
 * SuperAdmin: Approve, reject, or mark applied for an SLA credit claim
 */
router.patch('/ledger/:id/status', superAdminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reviewNotes } = req.body;
    const entry = await slaService.updateClaimStatus(id, status, reviewNotes, req.user._id);
    return res.status(200).json({
      success: true,
      message: `SLA credit status updated to ${status}`,
      data: entry,
    });
  } catch (error) {
    logger.error('Error in PATCH /api/sla/ledger/:id/status:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/sla/my-credits
 * Tenant Admin / User: Get the institution's SLA credit ledger and balance
 */
router.get('/my-credits', tenantResolver, async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context required' });
    }

    const data = await slaService.getTenantLedger(tenantId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    logger.error('Error in GET /api/sla/my-credits:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/sla/claim
 * Tenant Admin: Submit an SLA credit claim for a billing cycle
 */
router.post('/claim', adminAuth, tenantResolver, async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context required' });
    }

    const claim = await slaService.submitClaim(tenantId, req.body, req.user._id);
    return res.status(201).json({
      success: true,
      message: 'SLA credit claim submitted for review',
      data: claim,
    });
  } catch (error) {
    logger.error('Error in POST /api/sla/claim:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

// ==========================================
// 2. SLA STATUS & SUMMARY ENDPOINTS
// ==========================================

/**
 * GET /api/sla/my-sla
 * Convenience endpoint for the currently logged in tenant admin
 */
router.get('/my-sla', tenantResolver, async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user.tenantId;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context required' });
    }

    const isSuperAdmin = req.user.role === 'super_admin';
    const summary = await slaService.getTenantSLASummary(tenantId, isSuperAdmin);
    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    logger.error('Error in GET /api/sla/my-sla:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/sla/status/:tenantId
 * Contractual SLA summary, 90-day uptime history, and service credit ledger
 */
router.get('/status/:tenantId', featureGuard('sla_monitoring'), async (req, res) => {
  try {
    const { tenantId } = req.params;
    const isSuperAdmin = req.user.role === 'super_admin';
    const isOwnTenant = req.user.tenantId && req.user.tenantId.toString() === tenantId;

    if (!isSuperAdmin && !isOwnTenant) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You do not have permission to view this tenant SLA ledger.',
      });
    }

    const summary = await slaService.getTenantSLASummary(tenantId, isSuperAdmin);
    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    logger.error('Error in GET /api/sla/status/:tenantId:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/sla/incidents/:tenantId
 * Incidents impacting a tenant in the last 90 days
 */
router.get('/incidents/:tenantId', featureGuard('sla_monitoring'), async (req, res) => {
  try {
    const { tenantId } = req.params;
    const isSuperAdmin = req.user.role === 'super_admin';
    const isOwnTenant = req.user.tenantId && req.user.tenantId.toString() === tenantId;

    if (!isSuperAdmin && !isOwnTenant) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const incidents = await SLAIncident.find({
      $or: [{ tenantId: null }, { tenantId }],
    })
      .sort({ startedAt: -1 })
      .limit(25)
      .lean();

    return res.status(200).json({
      success: true,
      data: incidents,
    });
  } catch (error) {
    logger.error('Error in GET /api/sla/incidents/:tenantId:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/sla/incidents
 * SuperAdmin: Log a platform or tenant-specific downtime incident
 */
router.post('/incidents', superAdminAuth, async (req, res) => {
  try {
    const {
      tenantId = null,
      title,
      description,
      status = 'investigating',
      impact = 'minor',
      affectedComponents = ['api'],
      startedAt = new Date(),
      isMaintenance = false,
    } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: 'Incident title is required' });
    }

    const incident = await slaService.logIncident(
      {
        tenantId,
        title,
        description,
        status,
        impact,
        affectedComponents,
        startedAt,
        isMaintenance,
      },
      req.user._id
    );

    return res.status(201).json({
      success: true,
      message: 'SLA incident logged successfully',
      data: incident,
    });
  } catch (error) {
    logger.error('Error in POST /api/sla/incidents:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /api/sla/incidents/:id
 * SuperAdmin: Update or resolve an SLA incident
 */
router.patch('/incidents/:id', superAdminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, message, impact } = req.body;

    const incident = await SLAIncident.findById(id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found' });
    }

    if (status === 'resolved') {
      const resolved = await slaService.resolveIncident(id, { message }, req.user._id);
      return res.status(200).json({
        success: true,
        message: 'Incident resolved and SLA credits calculated successfully',
        data: resolved,
      });
    }

    if (status) incident.status = status;
    if (impact) incident.impact = impact;

    if (message) {
      incident.updates.push({
        message,
        status: status || incident.status,
        timestamp: new Date(),
        updatedBy: req.user._id,
      });
    }

    await incident.save();

    return res.status(200).json({
      success: true,
      message: 'Incident updated successfully',
      data: incident,
    });
  } catch (error) {
    logger.error('Error in PATCH /api/sla/incidents/:id:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/sla/simulate-outage
 * SuperAdmin: Simulate an outage for sandbox testing and trigger automatic credit resolution
 */
router.post('/simulate-outage', superAdminAuth, async (req, res) => {
  try {
    const {
      tenantId = null,
      title = 'Simulated Outage & Latency Spike',
      description = 'Simulated incident to test automatic SLA breach calculation',
      impact = 'critical',
      downtimeMinutes = 50,
      isMaintenance = false,
      affectedComponents = ['api', 'database'],
    } = req.body;

    const startedAt = new Date(Date.now() - (Number(downtimeMinutes) || 0) * 60000);

    // 1. Log incident (triggers escalation notifications if critical/major)
    const incident = await slaService.logIncident(
      {
        tenantId: tenantId || null,
        title,
        description,
        impact,
        status: 'investigating',
        startedAt,
        isMaintenance: !!isMaintenance,
        affectedComponents: Array.isArray(affectedComponents) ? affectedComponents : ['api'],
      },
      req.user._id
    );

    // 2. Immediately resolve the incident (triggers automatic SLA credit calculation)
    const resolved = await slaService.resolveIncident(
      incident._id,
      { message: `Simulated outage resolved after ${downtimeMinutes} minutes downtime.` },
      req.user._id
    );

    return res.status(201).json({
      success: true,
      message: 'Outage simulation completed with automatic SLA credit generation',
      data: {
        incident: resolved,
        downtimeMinutes: resolved.downtimeMinutes,
        creditsCalculated: resolved.creditsCalculated,
      },
    });
  } catch (error) {
    logger.error('Error in POST /api/sla/simulate-outage:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/sla/apply-monthly-credits
 * SuperAdmin: Manually trigger the monthly credit application sweep
 */
router.post('/apply-monthly-credits', superAdminAuth, async (req, res) => {
  try {
    const { billingCycle } = req.body;
    const result = await applyMonthlyCredits({ billingCycle });
    return res.status(200).json({
      success: true,
      message: `Monthly SLA credits applied: ${result.applied} credit(s) totaling ₹${result.totalCredit}`,
      data: result,
    });
  } catch (error) {
    logger.error('Error in POST /api/sla/apply-monthly-credits:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
