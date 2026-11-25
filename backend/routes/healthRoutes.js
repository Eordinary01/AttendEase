const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const cache = require('../middleware/cache');
const { getMetrics, getMetricsSummary } = require('../middleware/metrics');
const { getSharedRedisClient } = require('../utils/redisClient');

/**
 * GET /health (Liveness Probe)
 * Indicates whether the application container/process is running.
 */
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
    cache: typeof cache.getStats === 'function' ? cache.getStats() : undefined,
  });
});

/**
 * GET /ready (Readiness Probe)
 * Validates external dependencies (MongoDB, Redis) to verify traffic acceptance readiness.
 * Returns 200 OK if ready, 503 Service Unavailable if critical subsystems are degraded.
 */
router.get('/ready', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const isDbConnected = dbState === 1; // 1 = connected

  const redis = getSharedRedisClient();
  let isRedisReady = true;
  if (redis && process.env.REDIS_URL) {
    isRedisReady = redis.status === 'ready' || redis.status === 'connect';
  }

  const dbStateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const isReady = isDbConnected;
  const statusCode = isReady ? 200 : 503;

  return res.status(statusCode).json({
    status: isReady ? 'ready' : 'degraded',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      status: dbStateMap[dbState] || 'unknown',
      connected: isDbConnected,
    },
    redis: {
      status: redis ? redis.status : 'in-memory-fallback',
      ready: isRedisReady,
    },
    memory: {
      heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      rssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    },
  });
});

/**
 * GET /metrics (Prometheus Metrics Scrape Endpoint)
 */
router.get('/metrics', getMetrics);

/**
 * GET /metrics/summary (Formatted SLA & Percentiles Table: RPS, P50, P95, P99, MAX)
 */
router.get('/metrics/summary', getMetricsSummary);

/**
 * GET /metrics/reset (Reset sliding performance window)
 */
router.get('/metrics/reset', (req, res) => {
  const { resetAll } = require('../utils/perfTracker');
  resetAll();
  try {
    const { resetPoolMetrics } = require('../utils/passwordHasher');
    resetPoolMetrics();
  } catch {}
  try {
    const { resetMongoPoolStats } = require('../utils/mongoPoolTracker');
    resetMongoPoolStats();
  } catch {}
  try {
    const { resetMongoCommandCount } = require('../utils/traceContext');
    resetMongoCommandCount();
  } catch {}
  res.json({ success: true, message: 'Performance counters reset successfully.' });
});

if (process.env.NODE_ENV !== 'production') {
  router.post('/flush-cache', async (req, res) => {
    try {
      const pattern = req.body?.pattern || 'timetable:*';
      await cache.delPattern(pattern);
      return res.status(200).json({
        success: true,
        flushedPattern: pattern,
        backend: typeof cache.getStats === 'function' ? cache.getStats().backend : 'unknown',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });
}

module.exports = router;
