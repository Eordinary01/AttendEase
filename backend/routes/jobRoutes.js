const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const jobRegistry = require('../services/jobRegistry');
const logger = require('../utils/logger');

// All job administration routes require admin or super_admin role
router.use(authenticateToken);
router.use(authorizeRoles(['admin', 'super_admin']));

/**
 * GET /api/admin/jobs/overview
 * Overview of all queues and job counts
 */
router.get('/overview', async (req, res) => {
  try {
    const overview = await jobRegistry.getAllQueuesOverview();
    return res.json({
      success: true,
      data: overview,
    });
  } catch (error) {
    logger.error('Error fetching queues overview', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch queue overview',
      error: error.message,
    });
  }
});

/**
 * GET /api/admin/jobs/:queueName
 * Paginated list of jobs for a given queue
 */
router.get('/:queueName', async (req, res) => {
  try {
    const { queueName } = req.params;
    const { status = 'all', page = 1, limit = 20 } = req.query;

    const result = await jobRegistry.getQueueJobs(queueName, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });

    return res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error(`Error fetching jobs for queue ${req.params.queueName}`, { error: error.message });
    const statusCode = error.message.includes('not registered') ? 404 : 400;
    return res.status(statusCode).json({
      success: false,
      message: error.message,
    });
  }
});

/**
 * POST /api/admin/jobs/:queueName/retry/:jobId
 * Retry a failed job
 */
router.post('/:queueName/retry/:jobId', async (req, res) => {
  try {
    const { queueName, jobId } = req.params;
    const result = await jobRegistry.retryJob(queueName, jobId);
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    logger.error(`Error retrying job in queue ${req.params.queueName}`, { error: error.message });
    const statusCode = error.message.includes('not found') ? 404 : 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message,
    });
  }
});

/**
 * POST /api/admin/jobs/:queueName/clean
 * Clean completed or failed jobs
 */
router.post('/:queueName/clean', async (req, res) => {
  try {
    const { queueName } = req.params;
    const { gracePeriodMs = 0, limit = 500, type = 'completed' } = req.body;

    const result = await jobRegistry.cleanQueue(queueName, {
      gracePeriodMs: Number(gracePeriodMs),
      limit: Number(limit),
      type,
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    logger.error(`Error cleaning queue ${req.params.queueName}`, { error: error.message });
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
