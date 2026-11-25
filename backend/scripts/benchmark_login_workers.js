/**
 * Full Login Flow Load Test Harness across 8, 10, and 12 Bcrypt Workers
 *
 * Runs identical k6 workloads (50 VUs, 120s) against http://127.0.0.1:8011/api/auth/login.
 * Captures:
 *   - HTTP P50, P90, P95, P99, Max, Achieved RPS
 *   - Bcrypt Queue-Wait P95 & Bcrypt Execution P95
 *   - Mongo Tenant Lookup P95 & User Lookup P95
 *   - Mongo Refresh-Token Write P95
 *   - System Telemetry: Node CPU %, Process RSS Memory, Event Loop Lag P95
 *   - Errors, Timeouts, and Dropped jobs
 */

const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');
const mongoose = require('mongoose');

const envPath = path.join(__dirname, '..', '.env');
const backendUrl = 'http://127.0.0.1:8011';
const durationSec = parseInt(process.argv[2], 10) || 120; // Default 120s
const concurrency = parseInt(process.argv[3], 10) || 50;  // Default 50 VUs

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const http = require('http');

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

async function fetchText(url) {
  return httpGet(url);
}

/**
 * Dynamically resizes the Bcrypt worker pool via /metrics/workers/:count.
 */
async function configureWorkerCount(targetWorkers) {
  console.log(`\nConfiguring Bcrypt worker pool to ${targetWorkers} workers...`);
  const res = await fetchJson(`${backendUrl}/metrics/workers/${targetWorkers}`);
  if (!res.success || res.poolMetrics?.poolSize !== targetWorkers) {
    throw new Error(`Failed to dynamically resize worker pool: ${JSON.stringify(res)}`);
  }
  console.log(`Bcrypt worker pool dynamically configured: ${res.poolMetrics.poolSize} workers active.`);
}

/**
 * Runs k6 login load test and captures performance metrics.
 */
async function runK6Test(wCount) {
  const os = require('os');
  const summaryFile = path.join(os.tmpdir(), `k6_login_summary_${wCount}w.json`);
  if (fs.existsSync(summaryFile)) fs.unlinkSync(summaryFile);

  // Reset metrics
  await fetchJson(`${backendUrl}/metrics/reset`);
  await sleep(1000);

  console.log(`Starting k6 test for ${wCount} workers: Concurrency = ${concurrency} VUs, Duration = ${durationSec}s...`);

  const k6Path = 'C:\\Program Files\\k6\\k6.exe';
  const testScript = path.join(__dirname, '..', 'tests', 'k6', 'auth_test.js');

  const args = [
    'run',
    '--vus', String(concurrency),
    '--duration', `${durationSec}s`,
    '--summary-export', summaryFile,
    testScript,
  ];

  const exportHtmlPath = path.join(__dirname, '..', '..', 'docs', `k6_login_dashboard_${wCount}w.html`);
  const env = {
    ...process.env,
    K6_WEB_DASHBOARD: 'true',
    K6_WEB_DASHBOARD_PORT: '5665',
    K6_WEB_DASHBOARD_EXPORT: exportHtmlPath,
  };

  const startTime = Date.now();

  await new Promise((resolve, reject) => {
    const proc = spawn(k6Path, args, { env, stdio: 'inherit' });
    proc.on('close', (code) => {
      if (code === 0 || code === 99) resolve();
      else reject(new Error(`k6 exited with code ${code}`));
    });
    proc.on('error', reject);
  });

  const wallClockMs = Date.now() - startTime;
  console.log(`k6 test completed in ${(wallClockMs / 1000).toFixed(1)}s.`);

  // Parse k6 summary
  let k6Metrics = {};
  if (fs.existsSync(summaryFile)) {
    try {
      const raw = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
      k6Metrics = raw.metrics || {};
      fs.unlinkSync(summaryFile);
    } catch {}
  }

  // Fetch internal sub-stage breakdown
  const summary = await fetchJson(`${backendUrl}/metrics/summary?format=json`);
  const metricsText = await fetchText(`${backendUrl}/metrics`);

  // Parse Prometheus text metrics
  let nodeRssMb = '0 MB';
  let eventLoopLagMs = '0 ms';

  const rssMatch = metricsText.match(/attendease_process_resident_memory_bytes\s+([\d.e+-]+)/);
  if (rssMatch) {
    nodeRssMb = Math.round(parseFloat(rssMatch[1]) / (1024 * 1024)) + ' MB';
  }

  const lagMatch = metricsText.match(/attendease_nodejs_eventloop_lag_seconds\s+([\d.e+-]+)/);
  if (lagMatch) {
    eventLoopLagMs = (parseFloat(lagMatch[1]) * 1000).toFixed(1) + ' ms';
  }

  const httpReqs = k6Metrics.http_reqs?.values?.count || summary.stats?.['http_POST_/login']?.count || 0;
  const rps = (k6Metrics.http_reqs?.values?.rate || (httpReqs / (wallClockMs / 1000))).toFixed(2);

  const httpDuration = k6Metrics.http_req_duration?.values || {};
  const httpP50 = httpDuration['p(50)'] ? httpDuration['p(50)'].toFixed(1) : (summary.stats?.['http_POST_/login']?.med_p50_ms || '-');
  const httpP90 = httpDuration['p(90)'] ? httpDuration['p(90)'].toFixed(1) : '-';
  const httpP95 = httpDuration['p(95)'] ? httpDuration['p(95)'].toFixed(1) : (summary.stats?.['http_POST_/login']?.p95_ms || '-');
  const httpP99 = httpDuration['p(99)'] ? httpDuration['p(99)'].toFixed(1) : (summary.stats?.['http_POST_/login']?.p99_ms || '-');
  const httpMax = httpDuration.max ? httpDuration.max.toFixed(1) : (summary.stats?.['http_POST_/login']?.max_ms || '-');
  const httpFailed = k6Metrics.http_req_failed?.values?.passes || 0;

  const pool = summary.poolMetrics || {};
  const poolLatency = pool.latency || {};
  const stats = summary.stats || {};

  return {
    Workers: `${wCount} Workers`,
    RPS: rps,
    Requests: httpReqs,
    'HTTP P50 (ms)': httpP50,
    'HTTP P90 (ms)': httpP90,
    'HTTP P95 (ms)': httpP95,
    'HTTP P99 (ms)': httpP99,
    'HTTP Max (ms)': httpMax,
    'Q-Wait P95': (poolLatency.queueWaitP95 || 0) + ' ms',
    'Bcrypt-Exec P95': (poolLatency.bcryptExecP95 || 0) + ' ms',
    'Tenant P95': (stats.db_tenant_lookup?.p95_ms || '-') + ' ms',
    'User P95': (stats.db_user_lookup?.p95_ms || '-') + ' ms',
    'TokenWrite P95': (stats.refresh_token_write?.p95_ms || '-') + ' ms',
    'RSS Mem': nodeRssMb,
    'EL Lag': eventLoopLagMs,
    'Failures': httpFailed,
    'Timeouts': pool.timedOutJobs || 0,
    'Dropped': pool.rejectedQueueFullJobs || 0,
  };
}

async function cleanBenchmarkTokens() {
  try {
    const mongoUri = process.env.MONGO_URI || require('dotenv').config({ path: envPath }).parsed.MONGO_URI;
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(mongoUri);
    }
    const res = await mongoose.connection.db.collection('refreshtokens').deleteMany({
      $or: [
        { deviceFingerprint: { $regex: 'k6|bench', $options: 'i' } },
        { ipAddress: '127.0.0.1' },
      ],
    });
    console.log(`Cleaned ${res.deletedCount} test refresh tokens.`);
  } catch (err) {
    console.warn('Could not clean test refresh tokens:', err.message);
  }
}

async function run() {
  const candidateWorkers = [8, 10, 12];
  const results = [];

  console.log(`====================================================================================================`);
  console.log(`             FULL /LOGIN ENDPOINT LOAD TEST: 8 vs 10 vs 12 BCRYPT WORKERS                           `);
  console.log(`             Workload: ${concurrency} VUs | Duration: ${durationSec}s each | Endpoint: ${backendUrl}/api/auth/login `);
  console.log(`====================================================================================================`);

  for (const w of candidateWorkers) {
    try {
      await configureWorkerCount(w);
      const res = await runK6Test(w);
      results.push(res);
      await cleanBenchmarkTokens();

      console.log(`\n--- Completed Real Login Test for ${w} Workers ---`);
      console.table(results);
    } catch (err) {
      console.error(`Error during test for ${w} workers:`, err);
    }
  }

  console.log(`\n========================================================================================================================`);
  console.log(`                                 FULL LOGIN WORKLOAD FINAL COMPARISON REPORT                                            `);
  console.log(`========================================================================================================================`);
  console.table(results);
  console.log(`========================================================================================================================\n`);

  console.log(`Generated HTML Performance Dashboards:`);
  candidateWorkers.forEach((w) => {
    console.log(`  📊 ${w} Workers: docs/k6_login_dashboard_${w}w.html`);
  });
  console.log(`\n  📈 Live API Sub-Stage Dashboard: ${backendUrl}/metrics/summary\n`);

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  process.exit(0);
}

run().catch((err) => {
  console.error('Fatal load test error:', err);
  process.exit(1);
});
