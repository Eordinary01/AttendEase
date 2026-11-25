/**
 * Controlled 4-Condition Full Login Experiment (Decoupled Stage Timing & Correlation)
 *
 * Requirements & Audited Fixes:
 * 1. Decoupled Mongo Timings:
 *    - User Read Total = wall clock around User.findOne
 *    - User Read Cmd = exact MongoDB Atlas server wire duration from driver command event
 *    - User Read Checkout = connection checkout wait duration (Total - Cmd)
 *    - Token Write Total = wall clock around RefreshToken.collection.insertOne
 *    - Token Write Cmd = exact MongoDB Atlas server wire duration from driver command event
 *    - Token Write Checkout = connection checkout wait duration (Total - Cmd)
 * 2. Bcrypt Queue Telemetry:
 *    - Tracks queueWait P50/P90/P95/P99 (worker start - enqueue)
 *    - Tracks bcryptExec P50/P90/P95/P99 (finish - start)
 *    - Reports peak queue depth and active worker count
 * 3. Correct P99 collection:
 *    - Passes `--summary-trend-stats "min,med,avg,max,p(90),p(95),p(99)"` to k6
 *    - Parses `httpDuration['p(99)']` directly
 * 4. Automated Validation:
 *    - Rejects any run if P50, P90, P95, or P99 are zero or missing
 * 5. Randomized Condition Order:
 *    - Uses Fisher-Yates shuffle for every repeat round to eliminate sequential cache bias
 * 6. Correctness:
 *    - Synchronous RefreshToken persistence strictly preserved across all conditions
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');
const mongoose = require('mongoose');

const backendUrl = 'http://127.0.0.1:8011';
const durationSec = parseInt(process.argv[2], 10) || 60; // Duration per condition (default 60s)
const concurrency = parseInt(process.argv[3], 10) || 50;  // VUs (default 50)
const totalRounds = parseInt(process.argv[4], 10) || 3;   // Repetitions (default 3 repeats per condition)

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function fetchJson(url) {
  const text = await httpGet(url);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Failed to parse JSON from ${url}: ${text.slice(0, 100)}`);
  }
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function cleanBenchmarkTokens() {
  try {
    const envPath = path.join(__dirname, '..', '.env');
    const mongoUri = process.env.MONGO_URI || require('dotenv').config({ path: envPath }).parsed?.MONGO_URI;
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(mongoUri);
    }
    const res = await mongoose.connection.db.collection('refreshtokens').deleteMany({
      $or: [
        { deviceFingerprint: { $regex: 'k6|bench', $options: 'i' } },
        { ipAddress: '127.0.0.1' },
      ],
    });
    const userRes = await mongoose.connection.db.collection('users').updateMany(
      { email: /^student.*@apex\.edu$/ },
      { $set: { lastLoginAt: new Date(Date.now() - 10 * 60 * 1000) } }
    );
    console.log(`Cleaned ${res.deletedCount} test refresh tokens and reset ${userRes.modifiedCount} test users.`);
  } catch (err) {
    console.warn('Could not clean test refresh tokens / users:', err.message);
  }
}

function calcMedian(numbers) {
  if (!numbers.length) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function validateRunResult(r, label) {
  const mandatoryMetrics = ['HTTP_P50', 'HTTP_P90', 'HTTP_P95', 'HTTP_P99', 'RPS', 'Requests'];
  for (const m of mandatoryMetrics) {
    if (typeof r[m] !== 'number' || isNaN(r[m]) || r[m] <= 0) {
      throw new Error(`[VALIDATION REJECTED] Metric '${m}' is invalid or zero (${r[m]}) for condition "${label}". Aborting.`);
    }
  }
  if (r.BcryptExec_P95 <= 0) {
    throw new Error(`[VALIDATION REJECTED] Bcrypt execution percentile is non-positive (${r.BcryptExec_P95}) for condition "${label}". Aborting.`);
  }
}

async function runWarmup() {
  console.log('\n====================================================================================================');
  console.log('PHASE 0: WARMING UP SERVER & ATLAS CONNECTION POOL (10s | 10 VUs)...');
  console.log('====================================================================================================');
  await fetchJson(`${backendUrl}/metrics/diag-mode/baseline`);
  await fetchJson(`${backendUrl}/metrics/reset`);

  const k6Path = 'C:\\Program Files\\k6\\k6.exe';
  const testScript = path.join(__dirname, '..', 'tests', 'k6', 'auth_test.js');

  await new Promise((resolve) => {
    const proc = spawn(k6Path, [
      'run',
      '--vus', '10',
      '--duration', '10s',
      '--summary-trend-stats', 'min,med,avg,max,p(90),p(95),p(99)',
      testScript,
    ], { stdio: 'ignore' });
    proc.on('close', resolve);
    proc.on('error', resolve);
  });

  await cleanBenchmarkTokens();
  await fetchJson(`${backendUrl}/metrics/reset`);
  await sleep(2000);
  console.log('Warmup complete. Sockets, V8 JIT, and worker pools are hot.\n');
}

async function executeK6Run(testLabel, modeName, roundIndex, vus, duration) {
  console.log(`\n----------------------------------------------------------------------------------------------------`);
  console.log(`[Round ${roundIndex}/${totalRounds}] RUNNING: ${testLabel}`);
  console.log(`Mode: ${modeName} | VUs: ${vus} | Duration: ${duration}s | Workers: 8 Bcrypt Workers`);
  console.log(`----------------------------------------------------------------------------------------------------`);

  // Set diagnostic mode and reset metrics
  await fetchJson(`${backendUrl}/metrics/diag-mode/${modeName}`);
  await fetchJson(`${backendUrl}/metrics/reset`);
  await sleep(1000);

  const summaryFile = path.join(os.tmpdir(), `k6_exp_summary_${modeName}_r${roundIndex}.json`);
  if (fs.existsSync(summaryFile)) fs.unlinkSync(summaryFile);

  const k6Path = 'C:\\Program Files\\k6\\k6.exe';
  const testScript = path.join(__dirname, '..', 'tests', 'k6', 'auth_test.js');

  const args = [
    'run',
    '--vus', String(vus),
    '--duration', `${duration}s`,
    '--summary-trend-stats', 'min,med,avg,max,p(90),p(95),p(99)',
    '--summary-export', summaryFile,
    testScript,
  ];

  const startTime = Date.now();

  await new Promise((resolve, reject) => {
    const proc = spawn(k6Path, args, { stdio: 'inherit' });
    proc.on('close', (code) => {
      if (code === 0 || code === 99) resolve();
      else reject(new Error(`k6 exited with code ${code}`));
    });
    proc.on('error', reject);
  });

  const wallClockSec = (Date.now() - startTime) / 1000;

  // Parse k6 metrics export
  let k6Metrics = {};
  if (fs.existsSync(summaryFile)) {
    try {
      const raw = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
      k6Metrics = raw.metrics || {};
      fs.unlinkSync(summaryFile);
    } catch {}
  }

  // Fetch AttendEase Sub-Stage Metrics, Bcrypt Pool Stats & Mongo Pool Stats
  const summary = await fetchJson(`${backendUrl}/metrics/summary?format=json`);
  const metricsText = await httpGet(`${backendUrl}/metrics`);

  let nodeRssMb = 0;
  let eventLoopLagMs = 0;

  const rssMatch = metricsText.match(/attendease_process_resident_memory_bytes\s+([\d.e+-]+)/);
  if (rssMatch) {
    nodeRssMb = Math.round(parseFloat(rssMatch[1]) / (1024 * 1024));
  }

  const lagMatch = metricsText.match(/attendease_nodejs_eventloop_lag_seconds\s+([\d.e+-]+)/);
  if (lagMatch) {
    eventLoopLagMs = parseFloat((parseFloat(lagMatch[1]) * 1000).toFixed(1));
  }

  const httpReqs = k6Metrics.http_reqs?.count || k6Metrics.http_reqs?.values?.count || 0;
  const rps = parseFloat((k6Metrics.http_reqs?.rate || k6Metrics.http_reqs?.values?.rate || (httpReqs / wallClockSec)).toFixed(2));
  const httpDuration = k6Metrics.http_req_duration?.values || k6Metrics.http_req_duration || {};

  const httpP50 = parseFloat((httpDuration.med || httpDuration['p(50)'] || 0).toFixed(1));
  const httpP90 = parseFloat((httpDuration['p(90)'] || 0).toFixed(1));
  const httpP95 = parseFloat((httpDuration['p(95)'] || 0).toFixed(1));
  const httpP99 = parseFloat((httpDuration['p(99)'] || 0).toFixed(1));
  const httpMax = parseFloat((httpDuration.max || 0).toFixed(1));
  const httpFailed = k6Metrics.http_req_failed?.passes || k6Metrics.http_req_failed?.values?.passes || 0;

  const pool = summary.poolMetrics || {};
  const poolLatency = pool.latency || {};
  const stats = summary.stats || {};
  const mongoPool = summary.mongoPool || {};

  // Decoupled DB Metrics
  const userReadP95 = parseFloat(stats.db_user_lookup?.p95_ms || 0);
  const userReadP99 = parseFloat(stats.db_user_lookup?.p99_ms || 0);
  const userReadCmdP95 = parseFloat(stats.db_user_lookup_cmd?.p95_ms || 0);
  const userReadCheckoutP95 = parseFloat(stats.db_user_lookup_checkout?.p95_ms || 0);

  const tokenWriteP95 = parseFloat(stats.refresh_token_write?.p95_ms || 0);
  const tokenWriteP99 = parseFloat(stats.refresh_token_write?.p99_ms || 0);
  const tokenWriteCmdP95 = parseFloat(stats.refresh_token_write_cmd?.p95_ms || 0);
  const tokenWriteCheckoutP95 = parseFloat(stats.refresh_token_write_checkout?.p95_ms || 0);

  const bcryptExecP95 = parseFloat(poolLatency.bcryptExecP95 || 0);
  const bcryptExecP99 = parseFloat(poolLatency.bcryptExecP99 || 0);
  const bcryptQueueP95 = parseFloat(poolLatency.queueWaitP95 || 0);
  const bcryptQueueP99 = parseFloat(poolLatency.queueWaitP99 || 0);
  const poolWaitP95 = parseFloat(mongoPool.waitP95 || 0);
  const poolWaitP99 = parseFloat(mongoPool.waitP99 || 0);

  const totalDbOps = summary.mongoCommandCount || 0;
  const dbOpsPerSec = parseFloat((totalDbOps / wallClockSec).toFixed(1));

  const runResult = {
    Round: roundIndex,
    Condition: testLabel,
    Mode: modeName,
    RPS: rps,
    DB_Ops_Sec: dbOpsPerSec,
    Requests: httpReqs,
    HTTP_P50: httpP50,
    HTTP_P90: httpP90,
    HTTP_P95: httpP95,
    HTTP_P99: httpP99,
    HTTP_Max: httpMax,
    UserRead_P95: userReadP95,
    UserRead_P99: userReadP99,
    UserRead_Cmd_P95: userReadCmdP95,
    UserRead_Checkout_P95: userReadCheckoutP95,
    TokenWrite_P95: tokenWriteP95,
    TokenWrite_P99: tokenWriteP99,
    TokenWrite_Cmd_P95: tokenWriteCmdP95,
    TokenWrite_Checkout_P95: tokenWriteCheckoutP95,
    BcryptExec_P95: bcryptExecP95,
    BcryptExec_P99: bcryptExecP99,
    BcryptQueue_P95: bcryptQueueP95,
    BcryptQueue_P99: bcryptQueueP99,
    PeakQueueDepth: pool.peakQueueDepth || 0,
    PoolWait_P95: poolWaitP95,
    PoolWait_P99: poolWaitP99,
    PoolSockets: mongoPool.totalCreatedConnections || 0,
    ELLag_ms: eventLoopLagMs,
    RSS_MB: nodeRssMb,
    Failures: httpFailed,
    RejectedJobs: pool.rejectedQueueFullJobs || 0,
  };

  // Automated validation rejecting missing/zero percentiles
  validateRunResult(runResult, `${testLabel} (Round ${roundIndex})`);

  await cleanBenchmarkTokens();

  return runResult;
}

async function main() {
  console.log('====================================================================================================');
  console.log('       ATTENDEASE 4-CONDITION CONTROLLED EXPERIMENT (ISOLATING BACKGROUND WRITES)                   ');
  console.log('====================================================================================================');
  console.log(`Config: ${concurrency} VUs | ${durationSec}s per run | ${totalRounds} Rounds per Condition | 8 Bcrypt Workers`);

  // Confirm Bcrypt Worker Pool is 8 workers
  const poolRes = await fetchJson(`${backendUrl}/metrics/workers/8`);
  console.log(`Bcrypt Worker Pool confirmed: ${poolRes.poolMetrics?.poolSize} workers active.`);

  // Warm-up run
  await runWarmup();

  // The 4 test conditions
  const conditions = [
    {
      id: 'both',
      label: 'Both Enabled (Baseline)',
      mode: 'baseline',
      desc: 'User.updateOne: ON | logActivity: ON | RefreshToken: ON (Sync)',
    },
    {
      id: 'user_update_only',
      label: 'User.updateOne Alone',
      mode: 'user_update_only',
      desc: 'User.updateOne: ON | logActivity: OFF | RefreshToken: ON (Sync)',
    },
    {
      id: 'activity_log_only',
      label: 'logActivity Alone',
      mode: 'activity_log_only',
      desc: 'User.updateOne: OFF | logActivity: ON | RefreshToken: ON (Sync)',
    },
    {
      id: 'neither',
      label: 'Neither (Both OFF)',
      mode: 'neither',
      desc: 'User.updateOne: OFF | logActivity: OFF | RefreshToken: ON (Sync)',
    },
  ];

  const allRunResults = [];

  for (let r = 1; r <= totalRounds; r++) {
    // True randomized condition order for each round
    const randomizedConditions = shuffle(conditions);
    console.log(`\n====================================================================================================`);
    console.log(`                             STARTING ROUND ${r} OF ${totalRounds} (RANDOMIZED ORDER)                `);
    console.log(`====================================================================================================`);

    for (const cond of randomizedConditions) {
      const runResult = await executeK6Run(cond.label, cond.mode, r, concurrency, durationSec);
      allRunResults.push(runResult);
      await sleep(2000);
    }
  }

  // Restore baseline mode
  await fetchJson(`${backendUrl}/metrics/diag-mode/baseline`);

  // -----------------------------------------------------------------------------------
  // AGGREGATE SUMMARY (Median Across All Repetitions)
  // -----------------------------------------------------------------------------------
  console.log(`\n========================================================================================================================`);
  console.log(`                                RAW RUN-BY-RUN EXPERIMENT DATA                                                         `);
  console.log(`========================================================================================================================`);
  console.table(allRunResults.map((r) => ({
    Round: r.Round,
    Condition: r.Condition,
    RPS: r.RPS,
    'DB Ops/s': r.DB_Ops_Sec,
    'HTTP P50': `${r.HTTP_P50} ms`,
    'HTTP P95': `${r.HTTP_P95} ms`,
    'HTTP P99': `${r.HTTP_P99} ms`,
    'Read Tot P95': `${r.UserRead_P95} ms`,
    'Read Cmd P95': `${r.UserRead_Cmd_P95} ms`,
    'Read Wait P95': `${r.UserRead_Checkout_P95} ms`,
    'Write Tot P95': `${r.TokenWrite_P95} ms`,
    'Write Cmd P95': `${r.TokenWrite_Cmd_P95} ms`,
    'Write Wait P95': `${r.TokenWrite_Checkout_P95} ms`,
    'Bcrypt Exec': `${r.BcryptExec_P95} ms`,
    'Bcrypt Queue': `${r.BcryptQueue_P95} ms`,
    'Peak Q': r.PeakQueueDepth,
    'Pool Wait P95': `${r.PoolWait_P95} ms`,
    Failures: r.Failures,
  })));

  console.log(`\n========================================================================================================================`);
  console.log(`                FINAL AGGREGATED SUMMARY (MEDIANS ACROSS ${totalRounds} REPEATS PER CONDITION)                          `);
  console.log(`========================================================================================================================`);

  const aggregatedSummary = conditions.map((cond) => {
    const runs = allRunResults.filter((r) => r.Condition === cond.label);
    return {
      Condition: cond.label,
      Description: cond.desc,
      'RPS (Med)': calcMedian(runs.map((r) => r.RPS)).toFixed(2),
      'DB Ops/s (Med)': calcMedian(runs.map((r) => r.DB_Ops_Sec)).toFixed(1),
      'HTTP P50': `${calcMedian(runs.map((r) => r.HTTP_P50)).toFixed(1)} ms`,
      'HTTP P90': `${calcMedian(runs.map((r) => r.HTTP_P90)).toFixed(1)} ms`,
      'HTTP P95': `${calcMedian(runs.map((r) => r.HTTP_P95)).toFixed(1)} ms`,
      'HTTP P99': `${calcMedian(runs.map((r) => r.HTTP_P99)).toFixed(1)} ms`,
      'Read Tot P95': `${calcMedian(runs.map((r) => r.UserRead_P95)).toFixed(1)} ms`,
      'Read Cmd P95 (Wire)': `${calcMedian(runs.map((r) => r.UserRead_Cmd_P95)).toFixed(1)} ms`,
      'Read Wait P95 (Pool)': `${calcMedian(runs.map((r) => r.UserRead_Checkout_P95)).toFixed(1)} ms`,
      'Write Tot P95': `${calcMedian(runs.map((r) => r.TokenWrite_P95)).toFixed(1)} ms`,
      'Write Cmd P95 (Wire)': `${calcMedian(runs.map((r) => r.TokenWrite_Cmd_P95)).toFixed(1)} ms`,
      'Write Wait P95 (Pool)': `${calcMedian(runs.map((r) => r.TokenWrite_Checkout_P95)).toFixed(1)} ms`,
      'Bcrypt Exec P95': `${calcMedian(runs.map((r) => r.BcryptExec_P95)).toFixed(1)} ms`,
      'Bcrypt Queue P95': `${calcMedian(runs.map((r) => r.BcryptQueue_P95)).toFixed(1)} ms`,
      'Peak Queue Depth': calcMedian(runs.map((r) => r.PeakQueueDepth)),
      'Pool Wait P95': `${calcMedian(runs.map((r) => r.PoolWait_P95)).toFixed(1)} ms`,
      'EL Lag P95': `${calcMedian(runs.map((r) => r.ELLag_ms)).toFixed(1)} ms`,
      'RSS (Med)': `${Math.round(calcMedian(runs.map((r) => r.RSS_MB)))} MB`,
      'Total Failures': runs.reduce((acc, r) => acc + r.Failures, 0),
    };
  });

  console.table(aggregatedSummary);
  console.log(`========================================================================================================================\n`);

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

main().catch(async (err) => {
  console.error('Experiment failed:', err.message);
  try {
    await fetchJson(`${backendUrl}/metrics/diag-mode/baseline`);
  } catch {}
  process.exit(1);
});
