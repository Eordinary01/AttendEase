/**
 * High-Precision In-Memory Performance Profiler
 * Computes exact RPS, P50, P95, P99, and MAX latencies for:
 * - Overall HTTP Requests
 * - Bcrypt Password Hashing
 * - DB User & Tenant Lookups
 * - Refresh Token Writes
 */

class MetricBucket {
  constructor(name) {
    this.name = name;
    this.samples = []; // Durations in milliseconds
    this.timestamps = []; // Request timestamps for RPS
    this.max = 0;
    this.min = Infinity;
    this.count = 0;
    this.sum = 0;
    this.maxSamples = 20000; // Keep last 20,000 samples for high-resolution percentiles
  }

  record(durationMs) {
    const now = Date.now();
    this.count++;
    this.sum += durationMs;
    if (durationMs > this.max) this.max = durationMs;
    if (durationMs < this.min) this.min = durationMs;

    this.samples.push(durationMs);
    this.timestamps.push(now);

    // Evict oldest if exceeding max capacity
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
      this.timestamps.shift();
    }
  }

  getStats() {
    if (this.samples.length === 0) {
      return {
        count: 0,
        rps: 0,
        avg_ms: 0,
        min_ms: 0,
        med_p50_ms: 0,
        p90_ms: 0,
        p95_ms: 0,
        p99_ms: 0,
        max_ms: 0,
      };
    }

    // Sort a shallow copy for exact percentile calculation
    const sorted = [...this.samples].sort((a, b) => a - b);
    const n = sorted.length;

    const getPercentile = (p) => {
      if (n === 0) return 0;
      const idx = Math.min(Math.floor((p / 100) * n), n - 1);
      return Number(sorted[idx].toFixed(2));
    };

    // Calculate RPS over active window
    const now = Date.now();
    const windowStart = this.timestamps[0];
    const durationSec = Math.max(1, (now - windowStart) / 1000);
    const rps = Number((this.timestamps.length / durationSec).toFixed(2));

    return {
      count: this.count,
      rps,
      avg_ms: Number((this.sum / this.count).toFixed(2)),
      min_ms: Number(this.min.toFixed(2)),
      med_p50_ms: getPercentile(50),
      p90_ms: getPercentile(90),
      p95_ms: getPercentile(95),
      p99_ms: getPercentile(99),
      max_ms: Number(this.max.toFixed(2)),
    };
  }

  reset() {
    this.samples = [];
    this.timestamps = [];
    this.max = 0;
    this.min = Infinity;
    this.count = 0;
    this.sum = 0;
  }
}

const buckets = new Map();

function getBucket(name) {
  if (!buckets.has(name)) {
    buckets.set(name, new MetricBucket(name));
  }
  return buckets.get(name);
}

function recordTiming(name, durationMs) {
  getBucket(name).record(durationMs);
}

function getAllStats() {
  const result = {};
  for (const [name, bucket] of buckets.entries()) {
    result[name] = bucket.getStats();
  }
  return result;
}

function resetAll() {
  for (const bucket of buckets.values()) {
    bucket.reset();
  }
}

module.exports = {
  recordTiming,
  getAllStats,
  resetAll,
};
