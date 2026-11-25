let Bull = null;
try {
  Bull = require('bull');
} catch (e) {
  Bull = null;
}

const { applyMonthlyCredits } = require('../services/slaCreditApplier');
const logger = require('../utils/logger');
const { createBullRedisClient } = require('../utils/redisClient');

const REDIS_URL = process.env.REDIS_URL;
let slaCreditQueue = null;

if (Bull && REDIS_URL) {
  try {
    slaCreditQueue = new Bull('sla-credit-applier', {
      createClient: createBullRedisClient,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 60000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    });

    slaCreditQueue.on('error', (err) => {
      logger.warn('[SLA Credit Queue] Connection warning (fallback to direct invocation)', {
        error: err.message,
      });
    });

    slaCreditQueue.on('failed', (job, err) => {
      logger.error('[SLA Credit Queue] Job failed', {
        jobId: job.id,
        error: err.message,
      });
    });

    // Process monthly credit distribution
    slaCreditQueue.process(async (job) => {
      logger.info('[SLA Credit Queue] Executing monthly SLA credit distribution job', {
        jobId: job.id,
        data: job.data,
      });
      const result = await applyMonthlyCredits(job.data || {});
      logger.info('[SLA Credit Queue] Job completed successfully', { jobId: job.id, result });
      return result;
    });

    // Schedule monthly recurring cron: Midnight on 1st of every month
    slaCreditQueue.add(
      { type: 'apply_monthly_credits' },
      {
        jobId: 'sla-monthly-credit-recurring',
        repeat: { cron: '0 0 1 * *' },
      }
    ).catch((err) => {
      logger.warn('[SLA Credit Queue] Could not register recurring repeat job', { error: err.message });
    });

    logger.info('[SLA Credit Queue] Initialized Bull queue with monthly cron schedule (0 0 1 * *)');
  } catch (initErr) {
    logger.warn('[SLA Credit Queue] Initialization skipped due to error', { error: initErr.message });
    slaCreditQueue = null;
  }
} else {
  logger.info('[SLA Credit Queue] Inactive (no Redis URL or bull package) — runs directly via service');
}

/**
 * Manually or programmatically trigger the credit distribution job
 */
async function triggerMonthlyCreditJob(options = {}) {
  if (slaCreditQueue) {
    return await slaCreditQueue.add(options, { attempts: 3 });
  }
  // Run directly in-process if Bull queue is not available
  return await applyMonthlyCredits(options);
}

module.exports = {
  slaCreditQueue,
  triggerMonthlyCreditJob,
};
