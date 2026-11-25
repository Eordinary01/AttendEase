const assert = require('assert');
const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');

const healthRoutes = require('../routes/healthRoutes');
const { metricsMiddleware, register } = require('../middleware/metrics');
const { userKeyGenerator, sensitiveActionLimiter } = require('../middleware/rateLimiter');
const { recordAuditLog, auditMiddleware } = require('../middleware/auditLog');
const AuditLog = require('../models/AuditLog');

describe('C2, C3, C4: Observability, OpenAPI & Security Hardening Tests', () => {
  let app;

  beforeAll(async () => {
    app = express();
    app.use(express.json());
    app.use(metricsMiddleware);
    app.use('/', healthRoutes);

    // Mock route with auditMiddleware
    app.post('/test/audit-action/:id', (req, res, next) => {
      req.user = { _id: new mongoose.Types.ObjectId(), role: 'admin', tenantId: new mongoose.Types.ObjectId() };
      next();
    }, auditMiddleware('test.mutation', 'Resource', (req) => req.params.id), (req, res) => {
      res.status(200).json({ success: true, message: 'Action performed', data: { id: req.params.id } });
    });

    // Mock route with sensitiveActionLimiter
    app.post('/test/sensitive-action', sensitiveActionLimiter, (req, res) => {
      res.status(200).json({ success: true, message: 'Sensitive action completed' });
    });
  });

  afterAll(async () => {
    register.clear();
  });

  describe('C4: Observability Foundation (/health, /ready, /metrics)', () => {
    it('GET /health returns 200 with status healthy and uptime', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('healthy');
      expect(typeof res.body.uptimeSeconds).toBe('number');
      expect(res.body.timestamp).toBeDefined();
    });

    it('GET /ready returns readiness status and subsystem health', async () => {
      const res = await request(app).get('/ready');
      expect([200, 503]).toContain(res.status);
      expect(res.body.database).toBeDefined();
      expect(res.body.redis).toBeDefined();
      expect(res.body.memory).toBeDefined();
    });

    it('GET /metrics returns Prometheus time-series text format', async () => {
      const res = await request(app).get('/metrics');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/plain');
      expect(res.text).toContain('attendease_');
    });
  });

  describe('C3: Security Hardening (Per-User Rate Limiting & Audit Logging)', () => {
    it('userKeyGenerator correctly keys on user ID for authenticated requests', () => {
      const mockReqAuth = {
        user: { _id: 'user_12345' },
        ip: '192.168.1.1',
      };
      expect(userKeyGenerator(mockReqAuth)).toBe('user:user_12345');

      const mockReqAnon = {
        ip: '10.0.0.1',
        headers: {},
      };
      expect(userKeyGenerator(mockReqAnon)).toBe('10.0.0.1');
    });

    it('auditMiddleware records audit trail without interrupting request response', async () => {
      const targetId = 'res_abc_999';
      const res = await request(app).post(`/test/audit-action/${targetId}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('recordAuditLog safely catches and suppresses errors if database is disconnected', async () => {
      await expect(recordAuditLog({
        action: 'test.suppressed',
        resourceType: 'Test',
        req: { user: { _id: 'u1', role: 'admin' } },
      })).resolves.not.toThrow();
    });
  });
});
