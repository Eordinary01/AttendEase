const crypto = require('crypto');
const BackgroundTask = require('../models/BackgroundTask');
const logger = require('./logger');

/**
 * Universal Background Job Tracker
 * Coordinates asynchronous execution, progress calculation, and real-time frontend syncing.
 */
class JobTracker {
  static generateJobId(prefix = 'job') {
    return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }

  static async createJob({ tenantId, userId, type = 'batch_operation', title, total = 0, metadata = {} }) {
    const jobId = this.generateJobId(type);
    try {
      const task = await BackgroundTask.create({
        jobId,
        tenantId,
        userId,
        type,
        title,
        status: 'processing',
        progress: {
          current: 0,
          total,
          percentage: total > 0 ? 0 : 100,
        },
        message: 'Job initialized...',
        metadata,
      });
      return task;
    } catch (err) {
      logger.error('Failed to create background task', { error: err.message, jobId });
      return { jobId, status: 'processing', progress: { current: 0, total, percentage: 0 } };
    }
  }

  static async updateJobProgress(jobId, { current = 0, total = null, message = '' }) {
    try {
      const update = { message, status: 'processing' };
      if (total !== null && total > 0) {
        const percentage = Math.min(100, Math.round((current / total) * 100));
        update['progress.current'] = current;
        update['progress.total'] = total;
        update['progress.percentage'] = percentage;
      } else {
        update['progress.current'] = current;
      }

      await BackgroundTask.findOneAndUpdate({ jobId }, { $set: update });
    } catch (err) {
      logger.warn('Failed to update job progress', { error: err.message, jobId });
    }
  }

  static async completeJob(jobId, { result = null, message = 'Completed successfully' } = {}) {
    try {
      await BackgroundTask.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: 'completed',
            'progress.percentage': 100,
            message,
            result,
          },
        }
      );
    } catch (err) {
      logger.warn('Failed to mark job as complete', { error: err.message, jobId });
    }
  }

  static async failJob(jobId, { error = 'Task failed', message = 'Task failed to complete' } = {}) {
    try {
      await BackgroundTask.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: 'failed',
            message,
            error: typeof error === 'object' ? error.message : String(error),
          },
        }
      );
    } catch (err) {
      logger.warn('Failed to mark job as failed', { error: err.message, jobId });
    }
  }

  static async getJob(jobId, tenantId) {
    try {
      const query = { jobId };
      if (tenantId) query.tenantId = tenantId;
      return await BackgroundTask.findOne(query).lean();
    } catch (err) {
      return null;
    }
  }

  static async getActiveJobs(tenantId, userId) {
    try {
      const query = {
        tenantId,
        $or: [
          { status: { $in: ['queued', 'processing'] } },
          // Include completed/failed jobs from the last 15 seconds so frontend receives the finished event
          {
            status: { $in: ['completed', 'failed'] },
            updatedAt: { $gte: new Date(Date.now() - 15 * 1000) },
          },
        ],
      };
      if (userId) {
        query.$and = [{ $or: [{ userId }, { userId: { $exists: false } }, { userId: null }] }];
      }

      return await BackgroundTask.find(query).sort({ updatedAt: -1 }).limit(10).lean();
    } catch (err) {
      logger.warn('Failed to fetch active jobs', { error: err.message });
      return [];
    }
  }
}

module.exports = JobTracker;
