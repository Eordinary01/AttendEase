const express = require('express');
const router = express.Router();
const whiteLabelService = require('../services/whiteLabelService');
const { authenticateToken } = require('../middleware/auth');
const { resellerAuth } = require('../middleware/resellerAuth');
const logger = require('../utils/logger');

router.use(authenticateToken);
router.use(resellerAuth);

/**
 * POST /api/reseller/create-tenant
 * Provision new institution campus under reseller account
 */
router.post('/create-tenant', async (req, res) => {
  try {
    const result = await whiteLabelService.createTenant(req.resellerId, req.body);
    return res.status(201).json({
      success: true,
      message: `Campus "${result.tenant.name}" provisioned successfully!`,
      data: result,
    });
  } catch (error) {
    logger.error('Error in /api/reseller/create-tenant:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/reseller/tenants
 * List all institutions managed by the authenticated reseller
 */
router.get('/tenants', async (req, res) => {
  try {
    const tenants = await whiteLabelService.getTenants(req.resellerId);
    return res.status(200).json({
      success: true,
      data: tenants,
    });
  } catch (error) {
    logger.error('Error in /api/reseller/tenants:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/reseller/tenant/:id/branding
 * Update branding, brand colors, logo, and custom domain
 */
router.put('/tenant/:id/branding', async (req, res) => {
  try {
    const isSuperAdmin = req.user.role === 'super_admin';
    const updatedTenant = await whiteLabelService.updateTenantBranding(
      req.resellerId,
      req.params.id,
      req.body,
      isSuperAdmin
    );

    return res.status(200).json({
      success: true,
      message: 'Campus branding and domain settings updated successfully',
      data: updatedTenant,
    });
  } catch (error) {
    logger.error('Error in /api/reseller/tenant/:id/branding:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/reseller/metrics
 * Aggregated analytics for reseller fleet
 */
router.get('/metrics', async (req, res) => {
  try {
    const metrics = await whiteLabelService.getResellerMetrics(req.resellerId);
    return res.status(200).json({
      success: true,
      data: metrics,
    });
  } catch (error) {
    logger.error('Error in /api/reseller/metrics:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
