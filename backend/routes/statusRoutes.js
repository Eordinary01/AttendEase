const express = require('express');
const router = express.Router();
const statusService = require('../services/statusService');
const Incident = require('../models/Incident');
const { authenticateToken, superAdminAuth } = require('../middleware/auth');
const { tenantResolver } = require('../middleware/tenantResolver');
const logger = require('../utils/logger');

/**
 * GET /api/status/public
 * Public system status, component health, and 90-day uptime history
 * Ultra-lightweight, no authentication required, cached for 60 seconds
 */
router.get('/public', async (req, res) => {
  try {
    const statusData = await statusService.getPublicStatus();
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.status(200).json({
      success: true,
      data: statusData,
    });
  } catch (error) {
    logger.error('Error fetching public status:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve system status',
      error: error.message,
    });
  }
});

/**
 * GET /api/status/incidents
 * Public list of incidents and maintenance logs
 */
router.get('/incidents', async (req, res) => {
  try {
    const { status, limit = 20 } = req.query;
    const query = {};
    if (status) {
      query.status = status;
    }

    const incidents = await Incident.find(query)
      .sort({ startedAt: -1 })
      .limit(parseInt(limit, 10))
      .lean();

    return res.status(200).json({
      success: true,
      data: incidents,
    });
  } catch (error) {
    logger.error('Error fetching incidents:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch incident log',
    });
  }
});

/**
 * GET /api/status/sla-metrics
 * Private Enterprise SLA metrics for the authenticated tenant admin
 */
router.get('/sla-metrics', authenticateToken, tenantResolver, async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant context required',
      });
    }

    const isSuperAdmin = req.user.role === 'super_admin';
    const isOwnTenant = req.user.tenantId && req.user.tenantId.toString() === tenantId.toString();

    if (!isSuperAdmin && !isOwnTenant) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this tenant SLA metrics',
      });
    }

    const metrics = await statusService.getTenantSLAMetrics(tenantId, isSuperAdmin);
    return res.status(200).json({
      success: true,
      data: metrics,
    });
  } catch (error) {
    logger.error('Error fetching tenant SLA metrics:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch SLA metrics',
      error: error.message,
    });
  }
});

/**
 * GET /api/status/sla/:tenantId
 * Private Enterprise SLA metrics for a specific tenant ID
 */
router.get('/sla/:tenantId', authenticateToken, async (req, res) => {
  try {
    const { tenantId } = req.params;

    // Check authorization: must be super_admin OR admin of this tenant
    const isSuperAdmin = req.user.role === 'super_admin';
    const isOwnTenant = req.user.tenantId && req.user.tenantId.toString() === tenantId.toString();

    if (!isSuperAdmin && !isOwnTenant) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this tenant SLA metrics',
      });
    }

    const metrics = await statusService.getTenantSLAMetrics(tenantId, isSuperAdmin);
    return res.status(200).json({
      success: true,
      data: metrics,
    });
  } catch (error) {
    logger.error('Error fetching SLA by tenant ID:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch SLA metrics',
      error: error.message,
    });
  }
});

/**
 * POST /api/status/incidents
 * Create new incident (super_admin only)
 */
router.post('/incidents', authenticateToken, superAdminAuth, async (req, res) => {
  try {
    const {
      title,
      description,
      status = 'investigating',
      impact = 'minor',
      components = [],
      initialMessage,
      isScheduledMaintenance = false,
      scheduledStartTime,
      scheduledEndTime,
    } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }

    const updates = [];
    if (initialMessage) {
      updates.push({
        message: initialMessage,
        status,
        timestamp: new Date(),
        updatedBy: req.user._id,
      });
    }

    const incident = await Incident.create({
      title,
      description,
      status,
      impact,
      components,
      updates,
      isScheduledMaintenance,
      scheduledStartTime: scheduledStartTime ? new Date(scheduledStartTime) : null,
      scheduledEndTime: scheduledEndTime ? new Date(scheduledEndTime) : null,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      data: incident,
    });
  } catch (error) {
    logger.error('Error creating incident:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to create incident',
      error: error.message,
    });
  }
});

/**
 * PATCH /api/status/incidents/:id
 * Add update or resolve incident (super_admin only)
 */
router.patch('/incidents/:id', authenticateToken, superAdminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, message, impact } = req.body;

    const incident = await Incident.findById(id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found' });
    }

    if (status) incident.status = status;
    if (impact) incident.impact = impact;

    if (status === 'resolved' && !incident.resolvedAt) {
      incident.resolvedAt = new Date();
    }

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
      data: incident,
    });
  } catch (error) {
    logger.error('Error updating incident:', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to update incident',
      error: error.message,
    });
  }
});

module.exports = router;
