const Redis = require('ioredis');
const logger = require('./logger');

let sharedClient = null;
let isConnecting = false;

function getRedisUrl() {
  const url = process.env.REDIS_URL;
  if (!url || typeof url !== 'string' || url.trim() === '' || url === 'undefined') {
    return null;
  }
  return url.trim();
}

function getRedisOptions() {
  const redisUrl = getRedisUrl();
  if (!redisUrl) return null;

  const isTls = redisUrl.startsWith('rediss://') || redisUrl.includes('upstash.io');
  const redisTlsCa = process.env.REDIS_TLS_CA;
  let tlsConfig = undefined;
  if (isTls) {
    tlsConfig = {
      rejectUnauthorized: !redisTlsCa ? false : true,
      ...(redisTlsCa ? { ca: require('fs').readFileSync(redisTlsCa) } : {})
    };
  }

  return {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    autoResubscribe: false,
    lazyConnect: true,
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 200, 1000);
    },
    ...(tlsConfig ? { tls: tlsConfig } : {})
  };
}

function getSharedRedisClient() {
  const redisUrl = getRedisUrl();
  if (!redisUrl) {
    return null;
  }

  if (sharedClient) {
    return sharedClient;
  }

  try {
    // Upstash strictly requires TLS (rediss://)
    let connectionUrl = redisUrl;
    if (connectionUrl.includes('upstash.io') && connectionUrl.startsWith('redis://')) {
      connectionUrl = connectionUrl.replace(/^redis:\/\//, 'rediss://');
    }

    const options = getRedisOptions();
    sharedClient = new Redis(connectionUrl, options);

    sharedClient.on('error', (err) => {
      logger.warn('Shared Redis connection error', { error: err.message });
    });

    sharedClient.on('connect', () => {
      logger.info('Shared Redis connected');
    });

    if (!isConnecting) {
      isConnecting = true;
      sharedClient.connect().catch((err) => {
        logger.warn('Shared Redis connection failed', { error: err.message });
      }).finally(() => {
        isConnecting = false;
      });
    }

    return sharedClient;
  } catch (error) {
    logger.warn('Failed to initialize shared Redis client', { error: error.message });
    return null;
  }
}

function createDedicatedRedisClient(overrides = {}) {
  const redisUrl = getRedisUrl();
  if (!redisUrl) return null;
  try {
    let connectionUrl = redisUrl;
    if (connectionUrl.includes('upstash.io') && connectionUrl.startsWith('redis://')) {
      connectionUrl = connectionUrl.replace(/^redis:\/\//, 'rediss://');
    }
    const baseOptions = getRedisOptions();
    const client = new Redis(connectionUrl, {
      ...baseOptions,
      ...overrides
    });
    client.on('error', (err) => {
      logger.warn('Dedicated Redis client connection error', { error: err.message });
    });
    return client;
  } catch (err) {
    logger.warn('Failed to create dedicated Redis client', { error: err.message });
    return null;
  }
}

function createBullRedisClient(type) {
  const redisUrl = getRedisUrl();
  if (!redisUrl) {
    throw new Error('REDIS_URL is not configured for Bull queue client creation');
  }

  // Bull requires dedicated connection instances for subscriber and bclient (blocking commands)
  // but can reuse the shared client for regular queue commands
  if (type === 'client') {
    const shared = getSharedRedisClient();
    if (shared) return shared;
  }
  const client = createDedicatedRedisClient({
    maxRetriesPerRequest: null,
    enableReadyCheck: false
  });
  if (!client) {
    throw new Error('Failed to create dedicated Redis client for Bull queue');
  }
  return client;
}

module.exports = {
  getRedisUrl,
  getSharedRedisClient,
  getRedisOptions,
  createDedicatedRedisClient,
  createBullRedisClient
};
