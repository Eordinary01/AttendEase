// backend/routes/emailSequenceRoutes.js
// REST endpoints for multi-step automated email/SMS sequences
const express = require('express');
const router = express.Router();
const emailSequenceService = require('../services/emailSequenceService');
const { authenticateToken, adminAuth } = require('../middleware/auth');
const logger = require('../utils/logger');

router.use(authenticateToken);
router.use(adminAuth);

const getTenantId = (req) => {
  return req.tenantId || req.user?.tenantId || (req.tenant && req.tenant._id);
};

/**
 * GET /api/email-sequences
 * List all automated sequences for the tenant
 */
router.get('/', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant identifier missing' });
    }

    const sequences = await emailSequenceService.listSequences(tenantId);
    return res.status(200).json({
      success: true,
      data: sequences,
    });
  } catch (error) {
    logger.error('Error in GET /api/email-sequences:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/email-sequences/:id
 * Retrieve sequence details and funnel conversion metrics
 */
router.get('/:id', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const sequence = await emailSequenceService.getSequenceById(tenantId, req.params.id);
    return res.status(200).json({
      success: true,
      data: sequence,
    });
  } catch (error) {
    logger.error('Error in GET /api/email-sequences/:id:', { error: error.message });
    return res.status(404).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/email-sequences
 * Create a new drip sequence
 */
router.post('/', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant identifier missing' });
    }

    const sequence = await emailSequenceService.createSequence(tenantId, req.user._id, req.body);
    return res.status(201).json({
      success: true,
      message: 'Sequence created successfully',
      data: sequence,
    });
  } catch (error) {
    logger.error('Error in POST /api/email-sequences:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/email-sequences/:id
 * Update sequence configuration
 */
router.put('/:id', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const sequence = await emailSequenceService.updateSequence(tenantId, req.params.id, req.body);
    return res.status(200).json({
      success: true,
      message: 'Sequence updated successfully',
      data: sequence,
    });
  } catch (error) {
    logger.error('Error in PUT /api/email-sequences/:id:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/email-sequences/:id
 * Delete sequence
 */
router.delete('/:id', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    await emailSequenceService.deleteSequence(tenantId, req.params.id);
    return res.status(200).json({
      success: true,
      message: 'Sequence deleted successfully',
    });
  } catch (error) {
    logger.error('Error in DELETE /api/email-sequences/:id:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/email-sequences/:id/enroll
 * Manually enroll a contact
 */
router.post('/:id/enroll', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const result = await emailSequenceService.enrollRecipient(tenantId, req.params.id, req.body);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error('Error in POST /api/email-sequences/:id/enroll:', { error: error.message });
    return res.status(400).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/email-sequences/dispatch
 * Dispatch all due sequence steps
 */
router.post('/dispatch', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const result = await emailSequenceService.dispatchDueSteps(tenantId, req.body?.sequenceId);
    return res.status(200).json({
      success: true,
      message: `Dispatched ${result.totalDispatched} communications`,
      data: result,
    });
  } catch (error) {
    logger.error('Error in POST /api/email-sequences/dispatch:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/email-sequences/evaluate-triggers
 * Scan attendance / fee databases and enroll matching cohorts
 */
router.post('/evaluate-triggers', async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const result = await emailSequenceService.evaluateTriggers(tenantId, req.body?.triggerType);
    return res.status(200).json({
      success: true,
      message: `Enrolled ${result.newlyEnrolledCount} recipients and dispatched ${result.totalDispatched} messages`,
      data: result,
    });
  } catch (error) {
    logger.error('Error in POST /api/email-sequences/evaluate-triggers:', { error: error.message });
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
