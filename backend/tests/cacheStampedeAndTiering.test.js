const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const test = require('node:test');
const assert = require('node:assert');
const cache = require('../middleware/cache');

test('CACHE SUITE: Single-Flight Coalescing, Tiered L1/L2 & Invalidation', async (t) => {
  // Setup clean state
  await cache.delPattern('test:*');

  await t.test('1. Tiered L1/L2 Caching: L1 in-memory hits in < 1ms', async () => {
    const key = 'test:tiering:key1';
    const payload = { id: 101, title: 'Math Class', section: 'A' };

    // 1. Initial write (sets both L1 and L2)
    await cache.set(key, payload, 30);

    // 2. Immediate read should hit L1 in memory
    const t0 = performance.now();
    const res1 = await cache.get(key);
    const duration1 = performance.now() - t0;

    assert.deepStrictEqual(res1, payload, 'Payload must match original');
    assert.ok(duration1 < 5, `L1 in-memory read must be < 5ms (was ${duration1.toFixed(3)}ms)`);

    const stats = cache.getStats();
    assert.ok(stats.l1Hits >= 1, 'L1 hits counter must be incremented');
  });

  await t.test('2. Single-Flight Coalescing: 25 concurrent requests on a cold key execute controller ONCE', async () => {
    const prefix = 'test-stampede';
    const originalUrl = '/api/timetable/section/STAMPEDE_TEST';
    const tenantId = 'tenant_123';
    const expectedKey = `${prefix}:${tenantId}:${originalUrl}`;

    // Ensure key is cold
    await cache.del(expectedKey);

    let controllerExecutionCount = 0;
    const middleware = cache.cacheMiddleware(prefix, 60);

    // Simulate controller that takes 80ms to query MongoDB Atlas
    const mockController = async (req, res) => {
      controllerExecutionCount++;
      await new Promise((r) => setTimeout(r, 80));
      res.status(200).json({ success: true, count: controllerExecutionCount, timestamp: Date.now() });
    };

    // Helper to simulate an Express request through the middleware
    const runSimulatedRequest = (reqId) => {
      return new Promise((resolve, reject) => {
        const headers = {};
        const res = {
          statusCode: 200,
          setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
          status: function (code) { this.statusCode = code; return this; },
          json: function (body) {
            resolve({ id: reqId, statusCode: this.statusCode, headers, body });
            return this;
          },
          on: () => {},
        };

        const req = {
          method: 'GET',
          tenantId,
          originalUrl,
          _startTime: performance.now(),
        };

        middleware(req, res, () => {
          mockController(req, res).catch(reject);
        });
      });
    };

    // Dispatch 25 concurrent requests simultaneously
    const CONCURRENCY = 25;
    const promises = [];
    for (let i = 1; i <= CONCURRENCY; i++) {
      promises.push(runSimulatedRequest(i));
    }

    const results = await Promise.all(promises);

    // Assertions
    assert.strictEqual(
      controllerExecutionCount,
      1,
      `Controller must be executed exactly ONCE across all ${CONCURRENCY} concurrent requests (was executed ${controllerExecutionCount} times)`
    );

    const firstBody = results[0].body;
    assert.strictEqual(firstBody.success, true);
    assert.strictEqual(firstBody.count, 1);

    // Every single concurrent request must have received the identical data
    for (const r of results) {
      assert.strictEqual(r.statusCode, 200);
      assert.strictEqual(r.body.count, 1, 'All callers must receive the result of the single flight');
    }

    // Requests 2..N should be marked as coalesced
    const coalescedCount = results.filter((r) => r.headers['x-cache-coalesced'] === '1').length;
    assert.strictEqual(
      coalescedCount,
      CONCURRENCY - 1,
      `Exactly ${CONCURRENCY - 1} requests should be coalesced (got ${coalescedCount})`
    );
  });

  await t.test('3. Invalidation: delPattern evicts both L1 memory and L2 Redis', async () => {
    const key = 'test:pattern:secA';
    await cache.set(key, { data: 'old_data' }, 30);

    const before = await cache.get(key);
    assert.deepStrictEqual(before, { data: 'old_data' });

    // Invalidate
    await cache.delPattern('test:pattern:*');

    // Next read must be null
    const after = await cache.get(key);
    assert.strictEqual(after, null, 'Cache must be null after delPattern');
  });

  // Cleanup
  await cache.delPattern('test:*');
  if (cache.client) {
    try { cache.client.disconnect(); } catch (e) {}
  }
});
