/**
 * AttendEase Cache Warming & Hot-Path Acceleration Service
 * Pre-populates Redis (with in-memory fallback) for high-frequency tenant,
 * role, and timetable metadata.
 */

const { getSharedRedisClient } = require('../utils/redisClient');
const Tenant = require('../models/Tenant');
const Timetable = require('../models/Timetable');
const logger = require('../utils/logger');

// Local in-memory cache fallback with TTL
const localMemoryCache = new Map();
const DEFAULT_TTL_SECONDS = 3600; // 1 hour

function getActiveRedis() {
  const redis = getSharedRedisClient();
  if (redis && (redis.status === 'ready' || redis.status === 'connect')) {
    return redis;
  }
  return null;
}

/**
 * Cache getter
 */
async function getCached(key) {
  const redis = getActiveRedis();
  if (redis) {
    try {
      const data = await redis.get(key);
      return data ? JSON.parse(data) : null;
    } catch (err) {
      logger.warn('Redis getCached error, falling back to memory', { error: err.message, key });
    }
  }

  const memoryEntry = localMemoryCache.get(key);
  if (memoryEntry) {
    if (Date.now() < memoryEntry.expiresAt) {
      return memoryEntry.val;
    }
    localMemoryCache.delete(key);
  }
  return null;
}

/**
 * Cache setter
 */
async function setCached(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
  const serialized = JSON.stringify(value);
  const redis = getActiveRedis();
  if (redis) {
    try {
      await redis.set(key, serialized, 'EX', ttlSeconds);
    } catch (err) {
      logger.warn('Redis setCached error', { error: err.message, key });
    }
  }

  // Always keep in memory store as immediate hot cache
  localMemoryCache.set(key, {
    val: value,
    expiresAt: Date.now() + ttlSeconds * 1000
  });
}

/**
 * Invalidate cache key
 */
async function invalidateKey(key) {
  const redis = getActiveRedis();
  if (redis) {
    try {
      await redis.del(key);
    } catch (err) {
      logger.warn('Redis invalidate error', { error: err.message, key });
    }
  }
  localMemoryCache.delete(key);
}

/**
 * Warm specific tenant configuration
 */
async function warmTenant(tenantId) {
  if (!tenantId) return null;
  try {
    const tenant = await Tenant.findById(tenantId)
      .select('name subdomain subscription limits branding settings collegeMetadata')
      .lean();

    if (!tenant) return null;

    const cacheKey = `attendease:cache:tenant:${tenantId}`;
    await setCached(cacheKey, tenant, DEFAULT_TTL_SECONDS);

    // Warm tenant timetable slots
    const timetables = await Timetable.find({ tenantId, isActive: true })
      .select('day section subjectId teacherId room timeSlots')
      .lean();

    const timetableKey = `attendease:cache:timetable:${tenantId}`;
    await setCached(timetableKey, timetables, DEFAULT_TTL_SECONDS);

    return { tenant, timetablesCount: timetables.length };
  } catch (err) {
    logger.error('Failed to warm tenant cache', { error: err.message, tenantId });
    return null;
  }
}

/**
 * Warm all active tenants across the platform
 */
async function warmAllActiveTenants() {
  try {
    const activeTenants = await Tenant.find({
      'subscription.status': { $in: ['active', 'trial'] }
    }).select('_id name');

    let warmedCount = 0;
    for (const tenant of activeTenants) {
      const res = await warmTenant(tenant._id);
      if (res) warmedCount++;
    }

    logger.info(`Cache warming completed: ${warmedCount}/${activeTenants.length} tenants preloaded`);
    return { total: activeTenants.length, warmed: warmedCount };
  } catch (err) {
    logger.error('Failed warming all active tenants', { error: err.message });
    return { total: 0, warmed: 0, error: err.message };
  }
}

/**
 * Get tenant metadata from hot cache or DB
 */
async function getCachedTenant(tenantId) {
  if (!tenantId) return null;
  const cacheKey = `attendease:cache:tenant:${tenantId}`;
  let cached = await getCached(cacheKey);
  if (!cached) {
    const warmed = await warmTenant(tenantId);
    cached = warmed ? warmed.tenant : null;
  }
  return cached;
}

/**
 * Invalidate tenant cache on updates
 */
async function invalidateTenantCache(tenantId) {
  await invalidateKey(`attendease:cache:tenant:${tenantId}`);
  await invalidateKey(`attendease:cache:timetable:${tenantId}`);
}

/**
 * Cache statistics
 */
function getCacheStats() {
  const redis = getActiveRedis();
  return {
    redisConnected: !!redis,
    memoryCacheKeys: localMemoryCache.size,
    timestamp: new Date().toISOString()
  };
}

module.exports = {
  warmTenant,
  warmAllActiveTenants,
  getCachedTenant,
  invalidateTenantCache,
  getCacheStats,
  getCached,
  setCached,
  invalidateKey
};
