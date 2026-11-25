const { getSharedRedisClient } = require('../utils/redisClient');
const logger = require('../utils/logger');

const CACHE_TTL = parseInt(process.env.CACHE_TTL, 10) || 60;

let client = getSharedRedisClient();
let useRedis = false;
const memoryCache = new Map();
const memoryTTL = new Map();

const MEMORY_CACHE_MAX_SIZE = 10000;

if (client) {
  if (client.status === 'ready') {
    useRedis = true;
  }
  client.on('ready', () => {
    useRedis = true;
  });
  client.on('error', (err) => {
    if (useRedis) {
      logger.warn('Redis connection error in cache, falling back to in-memory', { error: err.message });
      useRedis = false;
    }
  });
  client.on('close', () => {
    useRedis = false;
  });
} else {
  logger.info('No REDIS_URL set, using in-memory cache');
}

// Periodic cleanup of expired in-memory cache items
setInterval(() => {
  const now = Date.now();
  for (const [key, expiry] of memoryTTL.entries()) {
    if (expiry <= now) {
      memoryCache.delete(key);
      memoryTTL.delete(key);
    }
  }
}, 30000);


let hits = 0;
let misses = 0;
let l1Hits = 0;
let l2Hits = 0;

// In-Flight single-flight promise map for cache stampede / dogpiling defense
const inFlightRequests = new Map();

async function get(key) {
  // 1. Check L1 in-memory cache first (ultrafast < 1ms hit)
  if (memoryCache.has(key)) {
    const expiry = memoryTTL.get(key);
    if (expiry !== undefined && expiry <= Date.now()) {
      memoryCache.delete(key);
      memoryTTL.delete(key);
    } else {
      const val = memoryCache.get(key);
      if (val !== undefined && val !== null) {
        l1Hits++;
        hits++;
        return val;
      }
    }
  }

  // 2. Check L2 Redis cache if L1 misses and Redis is available
  if (useRedis && client) {
    try {
      const raw = await client.get(key);
      if (raw) {
        const val = JSON.parse(raw);
        l2Hits++;
        hits++;
        // Backfill L1 memory cache so subsequent reads hit L1 in memory
        if (memoryCache.size >= MEMORY_CACHE_MAX_SIZE) {
          const oldestKey = memoryCache.keys().next().value;
          if (oldestKey) {
            memoryCache.delete(oldestKey);
            memoryTTL.delete(oldestKey);
          }
        }
        memoryCache.set(key, val);
        memoryTTL.set(key, Date.now() + 60000); // 60s L1 backfill
        return val;
      }
    } catch (err) {
      logger.warn('Redis GET failed, falling back to memory', { key, error: err.message });
    }
  }

  misses++;
  return null;
}

function getStats() {
  const total = hits + misses;
  const hitRate = total > 0 ? ((hits / total) * 100).toFixed(2) : "0.00";
  return {
    hits,
    misses,
    l1Hits,
    l2Hits,
    totalRequests: total,
    hitRatePercentage: parseFloat(hitRate),
    backend: useRedis ? "tiered (l1:memory + l2:redis)" : "memory",
  };
}

async function set(key, value, ttl = CACHE_TTL) {
  // Write to L1 In-Memory Cache
  if (memoryCache.size >= MEMORY_CACHE_MAX_SIZE) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) {
      memoryCache.delete(oldestKey);
      memoryTTL.delete(oldestKey);
    }
  }
  memoryCache.set(key, value);
  memoryTTL.set(key, Date.now() + ttl * 1000);

  // Write to L2 Redis Cache
  if (useRedis && client) {
    try {
      const data = JSON.stringify(value);
      await client.setex(key, ttl, data);
      return;
    } catch (err) {
      logger.warn('Redis SET failed, falling back to memory', { key, error: err.message });
    }
  }
}

async function del(key) {
  // Invalidate L1 memory
  memoryCache.delete(key);
  memoryTTL.delete(key);

  // Invalidate L2 Redis
  if (useRedis && client) {
    try {
      await client.del(key);
    } catch (err) {
      logger.warn('Redis DEL failed', { key, error: err.message });
    }
  }
}

async function delPattern(pattern) {
  // Invalidate L1 memory via regex
  const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
  for (const key of memoryCache.keys()) {
    if (regex.test(key)) {
      memoryCache.delete(key);
      memoryTTL.delete(key);
    }
  }

  // Invalidate L2 Redis
  if (useRedis && client) {
    try {
      const stream = client.scanStream({ match: pattern, count: 100 });
      for await (const keys of stream) {
        if (keys.length) await client.del(keys);
      }
    } catch (err) {
      logger.warn('Redis DELPATTERN failed', { pattern, error: err.message });
    }
  }
}

function cacheMiddleware(prefix, ttl = CACHE_TTL) {
  return async (req, res, next) => {
    if (req.method !== 'GET') return next();

    const userScope = req.user ? `:${req.user.role || 'user'}:${req.user._id || req.user.id || req.user.userId || 'anon'}` : '';
    const key = `${prefix}:${req.tenantId || 'public'}${userScope}:${req.originalUrl}`;

    // 1. Fast Cache Read (L1 memory -> L2 Redis)
    const cached = await get(key);
    if (cached) {
      return res.status(200).json(cached);
    }

    // 2. Single-Flight Coalescing (Cache Stampede & Dogpiling Defense)
    if (inFlightRequests.has(key)) {
      if (typeof res.setHeader === 'function') {
        res.setHeader('x-cache-coalesced', '1');
      }
      try {
        const shared = await inFlightRequests.get(key);
        return res.status(shared.statusCode || 200).json(shared.body);
      } catch (err) {
        return next(err);
      }
    }

    // 3. Leader Request: Register single-flight promise for concurrent callers
    let resolveLeader, rejectLeader;
    const leaderPromise = new Promise((resolve, reject) => {
      resolveLeader = resolve;
      rejectLeader = reject;
    });
    inFlightRequests.set(key, leaderPromise);

    const originalJson = res.json.bind(res);
    let flightHandled = false;

    const completeFlight = (statusCode, body, err) => {
      if (flightHandled) return;
      flightHandled = true;
      inFlightRequests.delete(key);
      if (err) {
        rejectLeader(err);
      } else {
        resolveLeader({ statusCode, body });
      }
    };

    res.json = function (body) {
      if (res.statusCode === 200) {
        set(key, body, ttl).catch(() => {});
      }
      completeFlight(res.statusCode, body, null);
      return originalJson(body);
    };

    if (typeof res.on === 'function') {
      res.on('finish', () => {
        completeFlight(res.statusCode, null, null);
      });
      res.on('error', (err) => {
        completeFlight(res.statusCode || 500, null, err);
      });
      res.on('close', () => {
        completeFlight(res.statusCode || 500, null, new Error('Client connection closed'));
      });
    }

    next();
  };
}

async function close() {
  if (client && useRedis) {
    try {
      await client.quit();
    } catch (e) {
      try { client.disconnect(); } catch (err) {}
    }
  }
}

module.exports = { get, set, del, delPattern, cacheMiddleware, getStats, close, client };

