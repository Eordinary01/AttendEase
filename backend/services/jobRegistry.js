const logger = require('../utils/logger');

/**
 * Returns a map of all initialized background Bull queues
 */
function getRegisteredQueues() {
  const queues = {};

  try {
    const { getPromotionQueue } = require('../queue');
    const pq = getPromotionQueue();
    if (pq) queues.promotions = pq;
  } catch (e) {}

  try {
    const { emailQueue, statsQueue } = require('../utils/queue');
    if (emailQueue) queues.email = emailQueue;
    if (statsQueue) queues.stats = statsQueue;
  } catch (e) {}

  try {
    const { attendanceStatsQueue, absenceEscalationQueue } = require('../queues/attendanceQueue');
    if (attendanceStatsQueue) queues.attendanceStats = attendanceStatsQueue;
    if (absenceEscalationQueue) queues.absenceEscalation = absenceEscalationQueue;
  } catch (e) {}

  try {
    const { slaCreditQueue } = require('../jobs/slaCreditApplierJob');
    if (slaCreditQueue) queues.slaCredits = slaCreditQueue;
  } catch (e) {}

  return queues;
}

/**
 * Get aggregate overview and counts for all queues
 */
async function getAllQueuesOverview() {
  const queues = getRegisteredQueues();
  const names = ['promotions', 'email', 'stats', 'attendanceStats', 'absenceEscalation', 'slaCredits'];
  const overview = [];

  for (const name of names) {
    const q = queues[name];
    if (!q) {
      overview.push({
        name,
        available: false,
        status: 'disabled',
        counts: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, paused: 0 },
      });
      continue;
    }

    try {
      const isReady = q.client ? q.client.status === 'ready' : true;
      const counts = await q.getJobCounts();
      const isPaused = typeof q.isPaused === 'function' ? await q.isPaused() : false;

      overview.push({
        name,
        available: true,
        status: isPaused ? 'paused' : (isReady ? 'active' : 'disconnected'),
        counts,
      });
    } catch (err) {
      overview.push({
        name,
        available: true,
        status: 'error',
        error: err.message,
        counts: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, paused: 0 },
      });
    }
  }

  return overview;
}

/**
 * Get paginated list of jobs for a specific queue
 */
async function getQueueJobs(queueName, { status = 'all', page = 1, limit = 20 }) {
  const queues = getRegisteredQueues();
  const queue = queues[queueName];

  if (!queue) {
    throw new Error(`Queue '${queueName}' is not registered or unavailable`);
  }

  const validTypes = ['waiting', 'active', 'completed', 'failed', 'delayed', 'paused'];
  let types = validTypes;
  if (status && status !== 'all') {
    if (!validTypes.includes(status)) {
      throw new Error(`Invalid status '${status}'. Must be one of: ${validTypes.join(', ')}`);
    }
    types = [status];
  }

  const startIndex = (Math.max(1, page) - 1) * limit;
  const endIndex = startIndex + limit - 1;

  const [jobs, counts] = await Promise.all([
    queue.getJobs(types, startIndex, endIndex),
    queue.getJobCounts(),
  ]);

  const formattedJobs = await Promise.all(
    jobs.map(async (job) => {
      const state = await job.getState();
      return {
        id: job.id,
        name: job.name,
        data: job.data,
        progress: typeof job.progress === 'function' ? job.progress() : (job.progress || 0),
        attemptsMade: job.attemptsMade || 0,
        failedReason: job.failedReason || null,
        stacktrace: job.stacktrace || [],
        timestamp: job.timestamp ? new Date(job.timestamp).toISOString() : null,
        processedOn: job.processedOn ? new Date(job.processedOn).toISOString() : null,
        finishedOn: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
        state,
      };
    })
  );

  const totalForStatus = status === 'all'
    ? Object.values(counts).reduce((acc, c) => acc + c, 0)
    : (counts[status] || 0);

  return {
    queue: queueName,
    statusFilter: status,
    jobs: formattedJobs,
    counts,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total: totalForStatus,
      totalPages: Math.ceil(totalForStatus / limit),
    },
  };
}

/**
 * Retry a failed job in a queue
 */
async function retryJob(queueName, jobId) {
  const queues = getRegisteredQueues();
  const queue = queues[queueName];

  if (!queue) {
    throw new Error(`Queue '${queueName}' not found`);
  }

  const job = await queue.getJob(jobId);
  if (!job) {
    throw new Error(`Job '${jobId}' not found in queue '${queueName}'`);
  }

  await job.retry();
  logger.info(`Retried job ${jobId} in queue ${queueName}`);

  return {
    success: true,
    message: `Job ${jobId} scheduled for retry`,
    jobId,
    queue: queueName,
  };
}

/**
 * Clean jobs from a queue
 */
async function cleanQueue(queueName, { gracePeriodMs = 0, limit = 500, type = 'completed' }) {
  const queues = getRegisteredQueues();
  const queue = queues[queueName];

  if (!queue) {
    throw new Error(`Queue '${queueName}' not found`);
  }

  const cleanedJobs = await queue.clean(gracePeriodMs, type, limit);
  logger.info(`Cleaned ${cleanedJobs.length} ${type} jobs from queue ${queueName}`);

  return {
    success: true,
    cleanedCount: cleanedJobs.length,
    type,
    queue: queueName,
  };
}

module.exports = {
  getRegisteredQueues,
  getAllQueuesOverview,
  getQueueJobs,
  retryJob,
  cleanQueue,
};
