const request = require('supertest');
const express = require('express');
const jobRegistry = require('../services/jobRegistry');
const { getMetrics } = require('../middleware/metrics');

describe('H4: Background Jobs Visibility & Reliability', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Mock authenticated admin
    app.use((req, res, next) => {
      req.user = { _id: 'admin1', role: 'admin', tenantId: 'tenant1' };
      next();
    });

    app.use('/api/admin/jobs', require('../routes/jobRoutes'));
    app.get('/metrics', getMetrics);
  });

  test('1. getAllQueuesOverview returns status and counts for registered queues', async () => {
    const overview = await jobRegistry.getAllQueuesOverview();
    expect(Array.isArray(overview)).toBe(true);
    expect(overview.length).toBeGreaterThanOrEqual(4);

    const queueNames = overview.map((q) => q.name);
    expect(queueNames).toContain('promotions');
    expect(queueNames).toContain('email');
    expect(queueNames).toContain('stats');

    overview.forEach((q) => {
      expect(q).toHaveProperty('name');
      expect(q).toHaveProperty('available');
      expect(q).toHaveProperty('status');
      expect(q).toHaveProperty('counts');
    });
  });

  test('2. GET /api/admin/jobs/overview returns 200 with queue metadata', async () => {
    const res = await request(app).get('/api/admin/jobs/overview');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('3. Prometheus /metrics exposes attendease_queue_jobs metrics', async () => {
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('attendease_queue_jobs');
  });
});
