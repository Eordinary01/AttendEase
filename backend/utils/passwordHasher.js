/**
 * Multi-Threaded Password Hashing Worker Pool
 *
 * Architecture:
 * - Central Pull-Based FIFO Work Queue (workers never receive multiple in-flight jobs)
 * - Strict Bounded Queue with Backpressure (fast-fails when saturated, preventing OOM)
 * - No Duplicate CPU Work on Timeout (deadlines discard stale queued jobs without executing bcrypt)
 * - Self-Healing Worker Lifecycle (full listener attachment on replacement workers, no orphaned jobs)
 * - Granular Observability (decouples queue wait time from pure bcrypt Blowfish computation time)
 * - 100% Cryptographic Security (bcrypt Blowfish standard compliant, no plaintext fallback)
 */

const { Worker, isMainThread, parentPort } = require('worker_threads');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');
const logger = require('./logger');

const { performance } = require('perf_hooks');

// ============================================================================
// 1. WORKER THREAD LOGIC (Executed in child isolates)
// ============================================================================
if (!isMainThread) {
  parentPort.on('message', async ({ id, action, password, hash, saltRounds }) => {
    const tStart = performance.now();
    try {
      if (action === 'compare') {
        const match = await bcrypt.compare(password, hash);
        const tFinish = performance.now();
        parentPort.postMessage({
          id,
          success: true,
          result: match,
          executionMs: Math.max(0, Math.round((tFinish - tStart) * 100) / 100),
        });
      } else if (action === 'hash') {
        const salt = await bcrypt.genSalt(saltRounds || 10);
        const hashed = await bcrypt.hash(password, salt);
        const tFinish = performance.now();
        parentPort.postMessage({
          id,
          success: true,
          result: hashed,
          executionMs: Math.max(0, Math.round((tFinish - tStart) * 100) / 100),
        });
      } else {
        const tFinish = performance.now();
        parentPort.postMessage({
          id,
          success: false,
          error: 'Unknown action',
          executionMs: Math.max(0, Math.round((tFinish - tStart) * 100) / 100),
        });
      }
    } catch (err) {
      const tFinish = performance.now();
      parentPort.postMessage({
        id,
        success: false,
        error: err.message,
        executionMs: Math.max(0, Math.round((tFinish - tStart) * 100) / 100),
      });
    }
  });
}

// ============================================================================
// 2. MAIN THREAD POOL SUPERVISOR
// ============================================================================

// Configuration
const DEFAULT_WORKERS = Math.max(2, Math.min(10, Math.floor(os.cpus().length * 0.5) || 4));
const envWorkers = parseInt(process.env.BCRYPT_WORKERS, 10);
const POOL_SIZE = !isNaN(envWorkers) && envWorkers > 0 ? envWorkers : DEFAULT_WORKERS;

const TIMEOUT_MS = parseInt(process.env.BCRYPT_TIMEOUT_MS, 10) || 10000;
const MAX_QUEUE_SIZE = parseInt(process.env.BCRYPT_MAX_QUEUE, 10) || (POOL_SIZE * 20);

// Pool State
let workers = [];
let nextJobId = 1;
let isShuttingDown = false;
let peakQueueDepth = 0;
const workQueue = []; // FIFO Queue: Array<{ id, action, password, hash, saltRounds, queuedAt, deadline, resolve, reject, timer }>
const inFlightJobs = new Map(); // Map<jobId, { job, workerInstance, startedAt }>

// Telemetry Counters
const metrics = {
  totalJobs: 0,
  completedJobs: 0,
  failedJobs: 0,
  timedOutJobs: 0,
  rejectedQueueFullJobs: 0,
  workerCrashes: 0,
  workerRestarts: 0,
  recentQueueWaits: [],
  recentExecutions: [],
};

function recordMetricSample(array, value, maxSamples = 20000) {
  array.push(value);
  if (array.length > maxSamples) array.shift();
}

/**
 * Creates and registers a worker instance with complete event listeners.
 */
function createWorker(workerIndex) {
  const worker = new Worker(__filename);
  const workerInstance = {
    id: workerIndex,
    worker,
    isBusy: false,
    currentJobId: null,
  };

  worker.on('message', ({ id, success, result, error, executionMs }) => {
    const inFlight = inFlightJobs.get(id);
    if (!inFlight) {
      // Job might have already timed out; worker is now free
      workerInstance.isBusy = false;
      workerInstance.currentJobId = null;
      dispatchNext();
      return;
    }

    // Clean up in-flight record and timer
    inFlightJobs.delete(id);
    clearTimeout(inFlight.job.timer);

    // Record metrics (queue wait = worker start - job enqueue)
    const queueWaitMs = Math.max(0, Math.round((inFlight.startedAt - inFlight.job.queuedAt) * 100) / 100);
    recordMetricSample(metrics.recentQueueWaits, queueWaitMs);
    if (typeof executionMs === 'number') {
      recordMetricSample(metrics.recentExecutions, executionMs);
    }

    // Mark worker idle & pull next job
    workerInstance.isBusy = false;
    workerInstance.currentJobId = null;

    if (success) {
      metrics.completedJobs++;
      inFlight.job.resolve(result);
    } else {
      metrics.failedJobs++;
      inFlight.job.reject(new Error(error || 'Password hashing operation failed'));
    }

    dispatchNext();
  });

  worker.on('error', (err) => {
    logger.error(`Password worker thread [${workerIndex}] encountered an error`, { error: err.message });
  });

  worker.on('exit', (code) => {
    if (isShuttingDown) return;
    if (code !== 0) {
      metrics.workerCrashes++;
      logger.warn(`Password worker thread [${workerIndex}] exited with code ${code}, self-healing...`);

      // If a job was running on this worker, reject it cleanly
      if (workerInstance.currentJobId && inFlightJobs.has(workerInstance.currentJobId)) {
        const crashed = inFlightJobs.get(workerInstance.currentJobId);
        inFlightJobs.delete(workerInstance.currentJobId);
        clearTimeout(crashed.job.timer);
        metrics.failedJobs++;
        crashed.job.reject(new Error(`Password worker terminated unexpectedly (exit code ${code})`));
      }

      // Remove from active workers list
      workers = workers.filter((w) => w !== workerInstance);

      // Re-spawn replacement worker with full listeners
      try {
        const replacement = createWorker(workerIndex);
        workers.push(replacement);
        metrics.workerRestarts++;
        dispatchNext();
      } catch (err) {
        logger.error(`Failed to restart replacement password worker thread [${workerIndex}]`, { error: err.message });
      }
    }
  });

  return workerInstance;
}

/**
 * Dispatches queued jobs to available idle workers (Pull-Scheduling).
 */
function dispatchNext() {
  if (workQueue.length === 0) return;

  // Find first available idle worker
  const idleWorker = workers.find((w) => !w.isBusy);
  if (!idleWorker) return;

  const job = workQueue.shift();
  if (!job) return;

  // Deadline check before dispatching: if job already timed out in queue, skip CPU work entirely!
  if (Date.now() >= job.deadline) {
    clearTimeout(job.timer);
    metrics.timedOutJobs++;
    job.reject(new Error('Password hashing queue deadline exceeded before worker dispatch'));
    return dispatchNext(); // Keep pulling for other valid jobs
  }

  // Mark worker busy
  idleWorker.isBusy = true;
  idleWorker.currentJobId = job.id;

  const startedAt = performance.now();
  inFlightJobs.set(job.id, { job, workerInstance: idleWorker, startedAt });

  // Send single task to worker
  idleWorker.worker.postMessage({
    id: job.id,
    action: job.action,
    password: job.password,
    hash: job.hash,
    saltRounds: job.saltRounds,
  });
}

/**
 * Initializes the worker pool on application bootstrap.
 */
function initWorkerPool(targetPoolSize = POOL_SIZE) {
  if (!isMainThread || workers.length > 0) return;
  isShuttingDown = false;

  for (let i = 0; i < targetPoolSize; i++) {
    try {
      const worker = createWorker(i + 1);
      workers.push(worker);
    } catch (err) {
      logger.warn(`Failed to spawn password worker thread [${i + 1}], falling back gracefully`, { error: err.message });
      break;
    }
  }

  logger.info(`Initialized multi-threaded password hasher pool with ${workers.length} workers (Max Queue: ${MAX_QUEUE_SIZE})`);
}

// Auto-initialize when loaded in main thread
if (isMainThread) {
  initWorkerPool();
}

/**
 * Internal enqueue handler supporting pull dispatch, bounded backpressure, and safe deadlines.
 */
function enqueueJob(action, { password, hash, saltRounds }) {
  // If pool failed to initialize or was terminated, fall back to main thread async bcrypt
  if (workers.length === 0) {
    if (action === 'compare') return bcrypt.compare(password, hash);
    return bcrypt.genSalt(saltRounds || 10).then((salt) => bcrypt.hash(password, salt));
  }

  metrics.totalJobs++;

  // Strict Backpressure: Reject fast if queue depth is exceeded
  if (workQueue.length >= MAX_QUEUE_SIZE) {
    metrics.rejectedQueueFullJobs++;
    return Promise.reject(new Error(`Password hasher queue saturated (depth ${workQueue.length}/${MAX_QUEUE_SIZE}). Server is busy.`));
  }

  const id = nextJobId++;
  const queuedAt = performance.now();
  const deadline = Date.now() + TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    // Safety deadline timer
    const timer = setTimeout(() => {
      // 1. If still in queue, remove it so it never runs
      const queueIdx = workQueue.findIndex((j) => j.id === id);
      if (queueIdx !== -1) {
        workQueue.splice(queueIdx, 1);
        metrics.timedOutJobs++;
        return reject(new Error(`Password hashing operation timed out in queue after ${TIMEOUT_MS}ms`));
      }

      // 2. If currently executing on a worker, reject caller immediately
      // CRITICAL: We do NOT re-run bcrypt on main thread! We cleanly reject without duplicating CPU load.
      if (inFlightJobs.has(id)) {
        inFlightJobs.delete(id);
        metrics.timedOutJobs++;
        return reject(new Error(`Password hashing execution timed out after ${TIMEOUT_MS}ms`));
      }
    }, TIMEOUT_MS);

    const job = {
      id,
      action,
      password,
      hash,
      saltRounds,
      queuedAt,
      deadline,
      resolve,
      reject,
      timer,
    };

    workQueue.push(job);
    if (workQueue.length > peakQueueDepth) peakQueueDepth = workQueue.length;
    dispatchNext();
  });
}

/**
 * Compare password against bcrypt hash
 * Uses worker thread pool to eliminate event loop blocking.
 * @param {string} password - Plaintext password
 * @param {string} hash - Bcrypt hash
 * @returns {Promise<boolean>}
 */
async function comparePassword(password, hash) {
  return enqueueJob('compare', { password, hash });
}

/**
 * Hash password with bcrypt
 * @param {string} password
 * @param {number} saltRounds
 * @returns {Promise<string>}
 */
async function hashPassword(password, saltRounds = 10) {
  return enqueueJob('hash', { password, saltRounds });
}

/**
 * Retrieve live health, concurrency, and latency metrics for the worker pool.
 */
function getPoolMetrics() {
  const activeWorkers = workers.filter((w) => w.isBusy).length;
  const idleWorkers = workers.length - activeWorkers;

  const calcPercentile = (arr, p) => {
    if (arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.min(Math.floor((p / 100) * sorted.length), sorted.length - 1)];
  };

  return {
    poolSize: workers.length,
    activeWorkers,
    idleWorkers,
    queueDepth: workQueue.length,
    peakQueueDepth,
    maxQueueSize: MAX_QUEUE_SIZE,
    inFlightCount: inFlightJobs.size,
    totalJobs: metrics.totalJobs,
    completedJobs: metrics.completedJobs,
    failedJobs: metrics.failedJobs,
    timedOutJobs: metrics.timedOutJobs,
    rejectedQueueFullJobs: metrics.rejectedQueueFullJobs,
    workerCrashes: metrics.workerCrashes,
    workerRestarts: metrics.workerRestarts,
    latency: {
      queueWaitP50: calcPercentile(metrics.recentQueueWaits, 50),
      queueWaitP90: calcPercentile(metrics.recentQueueWaits, 90),
      queueWaitP95: calcPercentile(metrics.recentQueueWaits, 95),
      queueWaitP99: calcPercentile(metrics.recentQueueWaits, 99),
      bcryptExecP50: calcPercentile(metrics.recentExecutions, 50),
      bcryptExecP90: calcPercentile(metrics.recentExecutions, 90),
      bcryptExecP95: calcPercentile(metrics.recentExecutions, 95),
      bcryptExecP99: calcPercentile(metrics.recentExecutions, 99),
    },
  };
}

/**
 * Resets pool telemetry metrics.
 */
function resetPoolMetrics() {
  peakQueueDepth = 0;
  metrics.totalJobs = 0;
  metrics.completedJobs = 0;
  metrics.failedJobs = 0;
  metrics.timedOutJobs = 0;
  metrics.rejectedQueueFullJobs = 0;
  metrics.workerCrashes = 0;
  metrics.workerRestarts = 0;
  metrics.recentQueueWaits.length = 0;
  metrics.recentExecutions.length = 0;
}

/**
 * Gracefully terminates all active worker threads in the pool.
 */
async function terminatePool() {
  isShuttingDown = true;
  const activeWorkers = [...workers];
  workers = [];
  workQueue.length = 0;
  inFlightJobs.clear();

  await Promise.all(
    activeWorkers.map((w) => {
      return w.worker.terminate().catch(() => {});
    })
  );
}

module.exports = {
  comparePassword,
  hashPassword,
  getPoolMetrics,
  resetPoolMetrics,
  terminatePool,
  initWorkerPool,
  get poolSize() {
    return workers.length;
  },
};
