/**
 * AttendEase Comprehensive Component Isolation & Concurrency Matrix Benchmark
 *
 * Supported Targets:
 *   node scripts/isolate_benchmarks.js bcrypt [durationSec] [concurrency] [workers]
 *       -> Tests Bcrypt with specified Worker Threads (default current pool size)
 *   node scripts/isolate_benchmarks.js bcrypt-matrix [durationSec] [concurrency]
 *       -> Systematically benchmarks [4, 6, 8, 10] Worker Threads for durationSec each
 *   node scripts/isolate_benchmarks.js mongo-read [durationSec] [concurrency]
 *       -> Tests Mongo Read (User.findOne().lean())
 *   node scripts/isolate_benchmarks.js mongo-token [durationSec] [concurrency]
 *       -> Tests Mongo Write (RefreshToken Only)
 *   node scripts/isolate_benchmarks.js mongo-matrix [durationSec]
 *       -> Runs the stepped concurrency matrix [10, 25, 50, 75, 100] for durationSec each
 *   node scripts/isolate_benchmarks.js all [durationSec] [concurrency]
 *       -> Runs all components sequentially
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const crypto = require('crypto');
const os = require('os');
const { performance, monitorEventLoopDelay } = require('perf_hooks');
const {
  comparePassword,
  getPoolMetrics,
  terminatePool,
  initWorkerPool,
  poolSize,
} = require('../utils/passwordHasher');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const APILog = require('../models/APILog');
const Tenant = require('../models/Tenant');

const args = process.argv.slice(2);
const target = args[0] || 'all';
const durationSec = parseInt(args[1], 10) || 120; // Default 120s
const concurrency = parseInt(args[2], 10) || 50;  // Default 50
const targetWorkers = parseInt(args[3], 10);      // Optional specific worker count

// Active System Resource Monitor
class ResourceMonitor {
  constructor() {
    this.samples = [];
    this.intervalId = null;
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTime = performance.now();
    this.numCpus = os.cpus().length || 1;
    this.eld = monitorEventLoopDelay({ resolution: 20 });
  }

  start() {
    this.eld.enable();
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTime = performance.now();
    this.samples = [];

    this.intervalId = setInterval(() => {
      const currentCpuUsage = process.cpuUsage(this.lastCpuUsage);
      const now = performance.now();
      const elapsedMs = now - this.lastCpuTime;

      const totalCpuTimeMicros = currentCpuUsage.user + currentCpuUsage.system;
      const cpuPercent = Math.min(100, Number(((totalCpuTimeMicros / (elapsedMs * 1000 * this.numCpus)) * 100).toFixed(1)));

      const mem = process.memoryUsage();
      const heapUsedMb = Math.round(mem.heapUsed / 1024 / 1024);
      const rssMb = Math.round(mem.rss / 1024 / 1024);

      const elLagP50 = Number((this.eld.percentile(50) / 1e6).toFixed(2));
      const elLagP95 = Number((this.eld.percentile(95) / 1e6).toFixed(2));
      const elLagMax = Number((this.eld.max / 1e6).toFixed(2));

      this.samples.push({ cpuPercent, heapUsedMb, rssMb, elLagP50, elLagP95, elLagMax });
      this.lastCpuUsage = process.cpuUsage();
      this.lastCpuTime = now;
    }, 1000);
  }

  stop() {
    if (this.intervalId) clearInterval(this.intervalId);
    this.eld.disable();

    if (this.samples.length === 0) {
      return { avgCpu: '0%', maxCpu: '0%', avgHeap: '0 MB', maxRss: '0 MB', elP95: '0 ms' };
    }

    const avgCpu = (this.samples.reduce((a, b) => a + b.cpuPercent, 0) / this.samples.length).toFixed(1) + '%';
    const maxCpu = Math.max(...this.samples.map((s) => s.cpuPercent)).toFixed(1) + '%';
    const avgHeap = Math.round(this.samples.reduce((a, b) => a + b.heapUsedMb, 0) / this.samples.length) + ' MB';
    const maxRss = Math.max(...this.samples.map((s) => s.rssMb)) + ' MB';
    const elP95 = Math.max(...this.samples.map((s) => s.elLagP95)).toFixed(1) + ' ms';

    return { avgCpu, maxCpu, avgHeap, maxRss, elP95 };
  }
}

function computeStats(name, durationsMs, totalTimeMs, resourceStats, concurrencyLevel = concurrency, poolMetrics = null) {
  if (durationsMs.length === 0) return null;
  const sorted = [...durationsMs].sort((a, b) => a - b);
  const n = sorted.length;
  const getP = (p) => sorted[Math.min(Math.floor((p / 100) * n), n - 1)].toFixed(2);

  const stats = {
    Component: name,
    Concurrency: concurrencyLevel,
    Requests: n,
    RPS: ((n / totalTimeMs) * 1000).toFixed(2),
    'P50 (ms)': getP(50),
    'P90 (ms)': getP(90),
    'P95 (ms)': getP(95),
    'P99 (ms)': getP(99),
    'Max (ms)': sorted[n - 1].toFixed(2),
    'Avg CPU': resourceStats.avgCpu,
    'Peak CPU': resourceStats.maxCpu,
    'Max RSS': resourceStats.maxRss,
    'EL Lag P95': resourceStats.elP95,
  };

  if (poolMetrics && poolMetrics.latency) {
    stats['Q-Wait P50'] = poolMetrics.latency.queueWaitP50 + ' ms';
    stats['Q-Wait P95'] = poolMetrics.latency.queueWaitP95 + ' ms';
    stats['Exec P50'] = poolMetrics.latency.bcryptExecP50 + ' ms';
    stats['Exec P95'] = poolMetrics.latency.bcryptExecP95 + ' ms';
    stats['Timeouts'] = poolMetrics.timedOutJobs || 0;
    stats['Dropped'] = poolMetrics.rejectedQueueFullJobs || 0;
  }

  return stats;
}

async function runForDuration(durationSeconds, concurrencyLimit, taskFn, onProgress) {
  const durations = [];
  const stopTime = Date.now() + durationSeconds * 1000;
  const startTime = Date.now();
  let completed = 0;

  const progressInterval = setInterval(() => {
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    const remaining = Math.max(0, durationSeconds - elapsed);
    if (onProgress) onProgress(elapsed, remaining, completed);
  }, 2000);

  const worker = async () => {
    while (Date.now() < stopTime) {
      const t0 = process.hrtime();
      await taskFn();
      const diff = process.hrtime(t0);
      durations.push(diff[0] * 1000 + diff[1] / 1e6);
      completed++;
      await new Promise((resolve) => setImmediate(resolve));
    }
  };

  const pool = [];
  for (let i = 0; i < concurrencyLimit; i++) {
    pool.push(worker());
  }
  await Promise.all(pool);
  clearInterval(progressInterval);

  const totalTimeMs = Date.now() - startTime;
  return { durations, totalTimeMs };
}

// 1. ISOLATED BCRYPT BENCHMARK (With Granular Queue vs Exec Observability)
async function benchmarkBcrypt(realUsers, dur = durationSec, conc = concurrency, wCount = null) {
  if (wCount && typeof wCount === 'number') {
    await terminatePool();
    initWorkerPool(wCount);
  }

  const currentPoolSize = getPoolMetrics().poolSize;
  console.log(`\n========================================================================`);
  console.log(`[TEST 1] Isolated Bcrypt (${currentPoolSize} Workers Pull-Queue | Real Hashes)`);
  console.log(`Duration: ${dur}s | Concurrency: ${conc} | Real Hashes Loaded: ${realUsers.length}`);
  console.log(`========================================================================`);

  const monitor = new ResourceMonitor();
  monitor.start();

  let userIdx = 0;
  const { durations, totalTimeMs } = await runForDuration(
    dur,
    conc,
    async () => {
      const u = realUsers[userIdx++ % realUsers.length];
      await comparePassword(u.rawPassword, u.passwordHash);
    },
    (elapsed, remaining, count) => {
      process.stdout.write(`\r[Bcrypt-${currentPoolSize}W] Elapsed: ${elapsed}s | Remaining: ${remaining}s | Completed Hashes: ${count}       `);
    }
  );

  const resourceStats = monitor.stop();
  const poolMetrics = getPoolMetrics();
  console.log(`\n[Bcrypt-${currentPoolSize}W] Finished Run. Verified completed hashes: ${durations.length}`);
  return computeStats(
    `Bcrypt (${currentPoolSize} Workers)`,
    durations,
    totalTimeMs,
    resourceStats,
    conc,
    poolMetrics
  );
}

// 2. BCRYPT WORKER MATRIX (4, 6, 8, 10 Workers)
async function runBcryptMatrix(realUsers, dur = durationSec, conc = concurrency) {
  const workerSteps = [4, 6, 8, 10];
  const matrixResults = [];

  console.log(`\n====================================================================================================`);
  console.log(`                      STARTING BCRYPT WORKER THREAD MATRIX                                             `);
  console.log(`                      Steps: [4, 6, 8, 10] Workers | Concurrency: ${conc} | Duration: ${dur}s each    `);
  console.log(`====================================================================================================`);

  for (const wCount of workerSteps) {
    console.log(`\n>>> STARTING STEP: WORKER POOL SIZE = ${wCount} (${dur} seconds) <<<`);
    const res = await benchmarkBcrypt(realUsers, dur, conc, wCount);
    matrixResults.push(res);

    console.log(`\n--- Completed ${wCount} Workers ---`);
    console.table(matrixResults);
  }

  return matrixResults;
}

// 2B. BCRYPT 8 vs 10 vs 12 WORKERS REPEATED TWICE (VARIANCE & STABILITY TEST)
async function runBcryptVarianceMatrix(realUsers, dur = durationSec, conc = concurrency) {
  const workerSteps = [8, 10, 12];
  const matrixResults = [];

  console.log(`\n====================================================================================================`);
  console.log(`             STARTING BCRYPT 8 vs 10 vs 12 WORKER VARIANCE MATRIX (2 RUNS EACH)                    `);
  console.log(`             Workers: [8, 10, 12] | Concurrency: ${conc} | Duration: ${dur}s per run                  `);
  console.log(`====================================================================================================`);

  for (const wCount of workerSteps) {
    for (let pass = 1; pass <= 2; pass++) {
      console.log(`\n>>> STARTING STEP: WORKER POOL SIZE = ${wCount} (PASS #${pass} / 2) [${dur}s] <<<`);
      const res = await benchmarkBcrypt(realUsers, dur, conc, wCount);
      res.Component = `Bcrypt (${wCount}W - Pass ${pass})`;
      matrixResults.push(res);

      console.log(`\n--- Intermediate Table (${matrixResults.length}/6 Runs Completed) ---`);
      console.table(matrixResults);
    }
  }

  return matrixResults;
}

// 3. ISOLATED MONGO READ TEST
async function benchmarkMongoRead(realUsers, dur = durationSec, conc = concurrency) {
  console.log(`\n========================================================================`);
  console.log(`[TEST 2] Isolated MongoDB Atlas Read (User.findOne().lean())`);
  console.log(`Duration: ${dur}s | Concurrency: ${conc} | Real Users: ${realUsers.length}`);
  console.log(`========================================================================`);

  const monitor = new ResourceMonitor();
  monitor.start();

  let userIdx = 0;
  const { durations, totalTimeMs } = await runForDuration(
    dur,
    conc,
    async () => {
      const u = realUsers[userIdx++ % realUsers.length];
      await User.findOne({ email: u.email, tenantId: u.tenantId }).lean();
    },
    (elapsed, remaining, count) => {
      process.stdout.write(`\r[Mongo Read] Elapsed: ${elapsed}s | Remaining: ${remaining}s | Queries: ${count}`);
    }
  );

  const resourceStats = monitor.stop();
  console.log(`\n[Mongo Read] Completed: ${durations.length} queries`);
  return computeStats('Mongo Read (User.findOne)', durations, totalTimeMs, resourceStats, conc);
}

// 4. ISOLATED MONGO TOKEN WRITE TEST
async function benchmarkMongoTokenWrite(sampleTenant, sampleUser, dur = durationSec, conc = concurrency) {
  console.log(`\n========================================================================`);
  console.log(`[TEST 3] Isolated MongoDB Atlas Write (RefreshToken Only)`);
  console.log(`Duration: ${dur}s | Concurrency: ${conc}`);
  console.log(`========================================================================`);

  const monitor = new ResourceMonitor();
  monitor.start();

  const benchmarkRunId = `bench-${Date.now()}`;

  const { durations, totalTimeMs } = await runForDuration(
    dur,
    conc,
    async () => {
      const rawToken = crypto.randomBytes(40).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      await RefreshToken.collection.insertOne({
        tokenHash,
        userId: sampleUser._id,
        tenantId: sampleTenant._id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: '127.0.0.1',
        deviceFingerprint: benchmarkRunId,
        revoked: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    },
    (elapsed, remaining, count) => {
      process.stdout.write(`\r[Token Write] Elapsed: ${elapsed}s | Remaining: ${remaining}s | Inserts: ${count}`);
    }
  );

  const resourceStats = monitor.stop();
  console.log(`\n[Token Write] Completed: ${durations.length} inserts`);
  // Clean up benchmark tokens safely using unique benchmarkRunId
  await RefreshToken.deleteMany({ deviceFingerprint: benchmarkRunId }).catch(() => {});
  return computeStats('Mongo Write (RefreshToken Only)', durations, totalTimeMs, resourceStats, conc);
}

// 5. MONGO STEPPED CONCURRENCY MATRIX (10, 25, 50, 75, 100 Concurrency)
async function runMongoMatrix(realUsers, sampleTenant, sampleUser, dur = durationSec) {
  const steps = [10, 25, 50, 75, 100];
  const matrixResults = [];

  console.log(`\n====================================================================================================`);
  console.log(`                      STARTING MONGO STEPPED CONCURRENCY MATRIX                                       `);
  console.log(`                      Steps: [10, 25, 50, 75, 100] Concurrency | Duration: ${dur}s each               `);
  console.log(`====================================================================================================`);

  for (const stepConc of steps) {
    console.log(`\n>>> STARTING STEP: CONCURRENCY = ${stepConc} (${dur} seconds) <<<`);

    const readRes = await benchmarkMongoRead(realUsers, dur, stepConc);
    matrixResults.push(readRes);

    const tokenRes = await benchmarkMongoTokenWrite(sampleTenant, sampleUser, dur, stepConc);
    matrixResults.push(tokenRes);

    console.log(`\n--- Completed Concurrency ${stepConc} ---`);
    console.table(matrixResults.filter((r) => r.Concurrency === stepConc));
  }

  return matrixResults;
}

async function run() {
  console.log(`Connecting to MongoDB Atlas...`);
  await mongoose.connect(process.env.MONGO_URI, {
    maxPoolSize: parseInt(process.env.MONGO_POOL_SIZE, 10) || 50,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 30000,
  });
  console.log(`Connected to MongoDB Atlas (${mongoose.connection.host})`);

  const sampleTenant = await Tenant.findOne({ isActive: true }).lean();
  const dbUsers = await User.find({ tenantId: sampleTenant._id, isActive: true })
    .select('_id email password role tenantId')
    .limit(50)
    .lean();

  const realUsers = dbUsers.map((u) => {
    let rawPassword = 'Student@12345';
    if (u.role === 'admin' || u.role === 'super_admin') rawPassword = 'admin123';
    else if (u.role === 'teacher') rawPassword = 'Teacher@12345';
    return { _id: u._id, email: u.email, tenantId: u.tenantId, rawPassword, passwordHash: u.password };
  });

  const sampleUser = realUsers[0];
  console.log(`Loaded ${realUsers.length} real user accounts under tenant "${sampleTenant.name || sampleTenant.subdomain}".`);
  console.log(`Active Hardware: ${os.cpus().length} Logical Cores, ${(os.totalmem() / 1e9).toFixed(1)} GB RAM\n`);

  let results = [];

  if (target === 'bcrypt') {
    results.push(await benchmarkBcrypt(realUsers, durationSec, concurrency, targetWorkers));
  } else if (target === 'bcrypt-matrix') {
    results = await runBcryptMatrix(realUsers, durationSec, concurrency);
  } else if (target === 'bcrypt-variance' || target === 'bcrypt-compare') {
    results = await runBcryptVarianceMatrix(realUsers, durationSec, concurrency);
  } else if (target === 'mongo-read') {
    results.push(await benchmarkMongoRead(realUsers, durationSec, concurrency));
  } else if (target === 'mongo-token') {
    results.push(await benchmarkMongoTokenWrite(sampleTenant, sampleUser, durationSec, concurrency));
  } else if (target === 'mongo-matrix') {
    results = await runMongoMatrix(realUsers, sampleTenant, sampleUser, durationSec);
  } else if (target === 'all') {
    results.push(await benchmarkBcrypt(realUsers, durationSec, concurrency));
    results.push(await benchmarkMongoRead(realUsers, durationSec, concurrency));
    results.push(await benchmarkMongoTokenWrite(sampleTenant, sampleUser, durationSec, concurrency));
  }

  console.log(`\n========================================================================================================================`);
  console.log(`                                            FINAL BENCHMARK REPORT                                                      `);
  console.log(`========================================================================================================================`);
  console.table(results);
  console.log(`========================================================================================================================\n`);

  await mongoose.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('Benchmark error:', err);
  process.exit(1);
});
