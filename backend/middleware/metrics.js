const client = require('prom-client');
const { recordTiming, getAllStats, resetAll } = require('../utils/perfTracker');

// Initialize Prometheus Register
const register = new client.Registry();

// Enable collection of default process/runtime metrics
client.collectDefaultMetrics({
  register,
  prefix: 'attendease_',
});

// Custom HTTP Metrics
const httpRequestsTotal = new client.Counter({
  name: 'attendease_http_requests_total',
  help: 'Total number of HTTP requests processed by AttendEase',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: 'attendease_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5, 10],
  registers: [register],
});

// Granular sub-stage timing histogram for identifying bottlenecks in authentication
const authStageDurationSeconds = new client.Histogram({
  name: 'attendease_auth_stage_duration_seconds',
  help: 'Granular duration of individual authentication processing sub-stages in seconds',
  labelNames: ['stage'],
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [register],
});

// Exact percentiles summary (P50, P95, P99) for sub-stages
const authStageSummarySeconds = new client.Summary({
  name: 'attendease_auth_stage_summary_seconds',
  help: 'Exact percentiles (P50, P95, P99) for authentication sub-stages in seconds',
  labelNames: ['stage'],
  percentiles: [0.5, 0.95, 0.99],
  maxAgeSeconds: 600,
  ageBuckets: 5,
  registers: [register],
});

// Exact percentiles summary (P50, P95, P99) for HTTP routes
const httpRequestSummarySeconds = new client.Summary({
  name: 'attendease_http_request_summary_seconds',
  help: 'Exact percentiles (P50, P95, P99) for HTTP request duration in seconds',
  labelNames: ['method', 'route'],
  percentiles: [0.5, 0.95, 0.99],
  maxAgeSeconds: 600,
  ageBuckets: 5,
  registers: [register],
});

const sseActiveConnections = new client.Gauge({
  name: 'attendease_sse_active_connections',
  help: 'Current active Server-Sent Events (SSE) connections',
  registers: [register],
  collect() {
    try {
      const sseManager = require('../utils/sseManager');
      const stats = sseManager.getStats ? sseManager.getStats() : { totalClients: 0 };
      this.set(stats.totalClients || 0);
    } catch {
      this.set(0);
    }
  },
});

const queueJobsGauge = new client.Gauge({
  name: 'attendease_queue_jobs',
  help: 'Number of jobs in Bull queues by queue name and state',
  labelNames: ['queue', 'state'],
  registers: [register],
  async collect() {
    try {
      const { getAllQueuesOverview } = require('../services/jobRegistry');
      const overview = await getAllQueuesOverview();
      for (const q of overview) {
        if (q.counts) {
          this.set({ queue: q.name, state: 'waiting' }, q.counts.waiting || 0);
          this.set({ queue: q.name, state: 'active' }, q.counts.active || 0);
          this.set({ queue: q.name, state: 'completed' }, q.counts.completed || 0);
          this.set({ queue: q.name, state: 'failed' }, q.counts.failed || 0);
          this.set({ queue: q.name, state: 'delayed' }, q.counts.delayed || 0);
        }
      }
    } catch {
      // metric collection must be non-blocking
    }
  },
});

/**
 * Express middleware to record Prometheus HTTP metrics per request.
 */
function metricsMiddleware(req, res, next) {
  // Skip metrics scraping endpoint and static assets from skewing stats
  if (req.path === '/metrics' || req.path.startsWith('/uploads')) {
    return next();
  }

  const start = process.hrtime();
  req._startTime = performance.now();

  res.on('finish', () => {
    try {
      const diff = process.hrtime(start);
      const durationInSeconds = diff[0] + diff[1] / 1e9;

      // Normalize route pattern for metric cardinality protection
      const route = req.route?.path || req.baseUrl || (req.path ? req.path.split('/')[1] ? `/${req.path.split('/')[1]}` : req.path : 'unknown');
      const labels = {
        method: req.method,
        route: String(route),
        status_code: String(res.statusCode),
      };

      httpRequestsTotal.inc(labels);
      httpRequestDurationSeconds.observe(labels, durationInSeconds);
      httpRequestSummarySeconds.observe({ method: req.method, route: String(route) }, durationInSeconds);
      recordTiming(`http_${req.method}_${route}`, durationInSeconds * 1000);
    } catch {
      // Metric recording must never disrupt response
    }
  });

  next();
}

/**
 * Controller to output Prometheus scrape metrics.
 */
async function getMetrics(req, res) {
  try {
    res.setHeader('Content-Type', register.contentType);
    const metrics = await register.metrics();
    res.send(metrics);
  } catch (err) {
    res.status(500).send(err.message);
  }
}

/**
 * Output formatted SLA / Percentiles table or JSON (P50, P95, P99, MAX, RPS)
 */
function getMetricsSummary(req, res) {
  const stats = getAllStats();
  let poolMetrics = null;
  let mongoPool = null;
  try {
    const { getPoolMetrics } = require('../utils/passwordHasher');
    poolMetrics = getPoolMetrics();
  } catch {}
  try {
    const { getMongoPoolStats } = require('../utils/mongoPoolTracker');
    mongoPool = getMongoPoolStats();
  } catch {}
  let mongoCommandCount = 0;
  try {
    const { getMongoCommandCount } = require('../utils/traceContext');
    mongoCommandCount = getMongoCommandCount();
  } catch {}

  if (req.query.format === 'json' || req.headers.accept?.includes('application/json')) {
    return res.json({ success: true, timestamp: new Date().toISOString(), stats, poolMetrics, mongoPool, mongoCommandCount });
  }

  let table = "====================================================================================================\n";
  table += "                               AttendEase API & Sub-Stage Metrics                                    \n";
  table += "====================================================================================================\n";
  table += String("Operation / Component").padEnd(30) + 
           String("Count").padStart(8) + 
           String("RPS").padStart(8) + 
           String("Min (ms)").padStart(10) + 
           String("P50 (ms)").padStart(10) + 
           String("P95 (ms)").padStart(10) + 
           String("P99 (ms)").padStart(10) + 
           String("Max (ms)").padStart(10) + "\n";
  table += "----------------------------------------------------------------------------------------------------\n";

  for (const [name, s] of Object.entries(stats)) {
    table += String(name).padEnd(30) +
             String(s.count).padStart(8) +
             String(s.rps).padStart(8) +
             String(s.min_ms).padStart(10) +
             String(s.med_p50_ms).padStart(10) +
             String(s.p95_ms).padStart(10) +
             String(s.p99_ms).padStart(10) +
             String(s.max_ms).padStart(10) + "\n";
  }

  if (poolMetrics) {
    table += "----------------------------------------------------------------------------------------------------\n";
    table += `Bcrypt Pool (${poolMetrics.poolSize} Workers): Active=${poolMetrics.activeWorkers}, Idle=${poolMetrics.idleWorkers}, QueueDepth=${poolMetrics.queueDepth}/${poolMetrics.maxQueueSize}\n`;
    table += `Latency Breakdown: Queue-Wait P50=${poolMetrics.latency.queueWaitP50}ms, P95=${poolMetrics.latency.queueWaitP95}ms | Bcrypt-Exec P50=${poolMetrics.latency.bcryptExecP50}ms, P95=${poolMetrics.latency.bcryptExecP95}ms\n`;
    table += `Completed=${poolMetrics.completedJobs}, Failed=${poolMetrics.failedJobs}, Timeouts=${poolMetrics.timedOutJobs}, Dropped=${poolMetrics.rejectedQueueFullJobs}\n`;
  }
  table += "====================================================================================================\n";

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(table);
}

module.exports = {
  register,
  metricsMiddleware,
  getMetrics,
  getMetricsSummary,
  httpRequestsTotal,
  httpRequestDurationSeconds,
  httpRequestSummarySeconds,
  authStageDurationSeconds,
  authStageSummarySeconds,
  sseActiveConnections,
};
