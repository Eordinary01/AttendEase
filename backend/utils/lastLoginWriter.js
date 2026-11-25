/**
 * Buffered lastLoginAt Writer
 *
 * Collapses duplicate logins per user (Map<userId, Date> with last write wins),
 * and flushes every 1000ms or at 200 distinct users using bulkWrite(ordered: false).
 * Completely removes User.updateOne from the per-login critical path.
 */

const mongoose = require('mongoose');
const logger = require('./logger');

const FLUSH_INTERVAL_MS = 1000;
const BATCH_SIZE = 200;
const MAX_BUFFER_CAP = parseInt(process.env.LAST_LOGIN_BUFFER_CAP, 10) || 5000;

// Map<userIdString, Date>
const buffer = new Map();
let isFlushing = false;
let flushTimer = null;
let totalDroppedCount = 0;
let totalFailedCount = 0;
let totalWrittenCount = 0;

async function flushBuffer() {
  if (isFlushing || buffer.size === 0) return;
  isFlushing = true;

  try {
    while (buffer.size > 0) {
      const entries = [];
      for (const [userId, date] of buffer.entries()) {
        entries.push({ userId, date });
        buffer.delete(userId);
        if (entries.length >= BATCH_SIZE) break;
      }

      if (entries.length === 0) break;

      const operations = entries
        .filter(({ userId }) => mongoose.isValidObjectId(userId))
        .map(({ userId, date }) => ({
          updateOne: {
            filter: { _id: new mongoose.Types.ObjectId(userId) },
            update: { $set: { lastLoginAt: date } },
          },
        }));

      if (operations.length === 0) {
        if (buffer.size < BATCH_SIZE) break;
        continue;
      }

      const User = require('../models/User');

      try {
        await User.bulkWrite(operations, { ordered: false });
        totalWrittenCount += operations.length;
      } catch (err) {
        logger.warn('lastLoginAt bulkWrite failed, retrying once...', {
          error: err.message,
          count: operations.length,
        });

        // Retry once
        try {
          await User.bulkWrite(operations, { ordered: false });
          totalWrittenCount += operations.length;
        } catch (retryErr) {
          totalFailedCount += operations.length;
          logger.error('lastLoginAt bulkWrite failed after retry. Dropping batch.', {
            error: retryErr.message,
            count: operations.length,
            totalFailedEntries: totalFailedCount,
          });
        }
      }

      if (buffer.size < BATCH_SIZE) break;
    }
  } finally {
    isFlushing = false;
  }
}

function startTimer() {
  if (!flushTimer) {
    flushTimer = setInterval(() => {
      flushBuffer().catch((err) => {
        logger.error('Scheduled lastLoginAt flush error', { error: err.message });
      });
    }, FLUSH_INTERVAL_MS);
    if (flushTimer.unref) flushTimer.unref();
  }
}

startTimer();

/**
 * Enqueue a user's lastLoginAt update into the in-memory buffer.
 * Last write wins per user.
 */
function recordLastLogin(userId, date = new Date()) {
  try {
    if (!userId) return;
    const key = String(userId);

    if (buffer.size >= MAX_BUFFER_CAP && !buffer.has(key)) {
      // Drop oldest 10% of entries (first keys in Map iteration order)
      const dropCount = Math.max(1, Math.floor(MAX_BUFFER_CAP * 0.1));
      let count = 0;
      for (const oldKey of buffer.keys()) {
        buffer.delete(oldKey);
        count++;
        if (count >= dropCount) break;
      }
      totalDroppedCount += count;
      logger.warn(`lastLoginAt buffer reached cap (${MAX_BUFFER_CAP}). Dropped ${count} oldest entries.`, {
        droppedInBatch: count,
        totalDropped: totalDroppedCount,
        currentBufferSize: buffer.size,
      });
    }

    buffer.set(key, date);

    if (buffer.size >= BATCH_SIZE) {
      setImmediate(() => {
        flushBuffer().catch((err) => {
          logger.error('Immediate lastLoginAt flush error', { error: err.message });
        });
      });
    }
  } catch (error) {
    logger.error('Error queuing lastLoginAt', { error: error.message });
  }
}

async function flushOnShutdown() {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  while (buffer.size > 0) {
    const entries = [];
    for (const [userId, date] of buffer.entries()) {
      entries.push({ userId, date });
      buffer.delete(userId);
      if (entries.length >= BATCH_SIZE) break;
    }

    if (entries.length === 0) break;

    const operations = entries
      .filter(({ userId }) => mongoose.isValidObjectId(userId))
      .map(({ userId, date }) => ({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(userId) },
          update: { $set: { lastLoginAt: date } },
        },
      }));

    if (operations.length === 0) continue;

    const User = require('../models/User');
    try {
      await User.bulkWrite(operations, { ordered: false });
      totalWrittenCount += operations.length;
    } catch (err) {
      logger.error('Error flushing lastLoginAt during shutdown', { error: err.message });
    }
  }
}

function getLastLoginWriterStats() {
  return {
    bufferSize: buffer.size,
    totalDropped: totalDroppedCount,
    totalFailed: totalFailedCount,
    totalWritten: totalWrittenCount,
    maxCap: MAX_BUFFER_CAP,
    batchSize: BATCH_SIZE,
    flushIntervalMs: FLUSH_INTERVAL_MS,
  };
}

process.once('SIGTERM', () => {
  flushOnShutdown().catch((err) => logger.error('SIGTERM lastLoginAt flush error', { error: err.message }));
});
process.once('SIGINT', () => {
  flushOnShutdown().catch((err) => logger.error('SIGINT lastLoginAt flush error', { error: err.message }));
});

module.exports = {
  recordLastLogin,
  flushLastLogins: flushOnShutdown,
  getLastLoginWriterStats,
};
