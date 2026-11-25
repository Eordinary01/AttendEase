/**
 * AttendEase Multi-Tenancy (M2) & Advanced Security (M3) Test Suite
 */

const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const ImpersonationLog = require('../models/ImpersonationLog');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const { recordImpersonationEvent, impersonationAuditMiddleware } = require('../middleware/impersonationAudit');
const { cspNonceMiddleware } = require('../middleware/cspNonce');
const { isValidDomain, verifyCustomDomain } = require('../services/domainService');
const { generateDeviceFingerprint, evaluateLoginAttempt } = require('../services/suspiciousLoginService');
const { exportLimiter } = require('../middleware/endpointRateLimiter');

let mongoServer;
let app;
let superAdminUser;
let testTenant;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  testTenant = await Tenant.create({
    name: 'Apex Institute of Technology',
    subdomain: `apex-${Date.now()}`,
    contact: { email: 'admin@apex.edu' },
    subscription: { plan: 'enterprise', status: 'active' },
    settings: {
      featureFlags: new Map([
        ['biometricAttendance', true],
        ['parentPortal', false]
      ])
    }
  });

  superAdminUser = await User.create({
    tenantId: testTenant._id,
    name: 'Platform SuperAdmin',
    email: 'superadmin@attendease.app',
    role: 'super_admin',
    password: 'securePassword123',
    rollNo: 'SA-001'
  });

  app = express();
  app.use(express.json());
  app.use(cspNonceMiddleware);

  // Mock authenticated user for test routes
  app.use((req, res, next) => {
    req.user = superAdminUser;
    next();
  });
  app.use(impersonationAuditMiddleware);

  // Mount test route using exportLimiter
  app.get('/test/export', exportLimiter, (req, res) => {
    res.json({ success: true, message: 'Export generated' });
  });

  // Mount impersonation test route
  const impersonationRoutes = require('../routes/impersonationRoutes');
  app.use('/api/superadmin/impersonate', impersonationRoutes);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('M2: Multi-Tenant Enhancements', () => {
  it('records an impersonation start event and creates ImpersonationLog', async () => {
    const res = await request(app)
      .post('/api/superadmin/impersonate/start')
      .send({
        targetTenantId: testTenant._id.toString(),
        reason: 'Investigating billing inquiry'
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.targetTenant.name).toBe('Apex Institute of Technology');

    const logEntry = await ImpersonationLog.findOne({
      superAdminId: superAdminUser._id,
      action: 'START_IMPERSONATION'
    });
    expect(logEntry).toBeDefined();
    expect(logEntry.targetTenantName).toBe('Apex Institute of Technology');
  });

  it('records an impersonation end event', async () => {
    const res = await request(app)
      .post('/api/superadmin/impersonate/end')
      .send({
        targetTenantId: testTenant._id.toString()
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const logEntry = await ImpersonationLog.findOne({
      superAdminId: superAdminUser._id,
      action: 'END_IMPERSONATION'
    });
    expect(logEntry).toBeDefined();
  });

  it('retrieves paginated impersonation audit logs', async () => {
    const res = await request(app)
      .get('/api/superadmin/impersonate/logs')
      .query({ tenantId: testTenant._id.toString(), limit: 10 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(2);
  });

  describe('Custom Domain Verification', () => {
    it('validates domain format accurately', () => {
      expect(isValidDomain('portal.apex-tech.edu')).toBe(true);
      expect(isValidDomain('apex.college.ac.in')).toBe(true);
      expect(isValidDomain('invalid-domain')).toBe(false);
      expect(isValidDomain('http://hasprotocol.com')).toBe(false);
    });

    it('verifies custom domain and updates tenant', async () => {
      const result = await verifyCustomDomain(testTenant._id, 'portal.apex-tech.edu');
      expect(result.verified).toBe(true);
      expect(result.domain).toBe('portal.apex-tech.edu');

      const updated = await Tenant.findById(testTenant._id);
      expect(updated.domain).toBe('portal.apex-tech.edu');
      expect(updated.settings.domainVerified).toBe(true);
    });

    it('rejects duplicate domain already claimed by another tenant', async () => {
      const otherTenant = await Tenant.create({
        name: 'Other College',
        subdomain: `other-${Date.now()}`,
        contact: { email: 'admin@other.edu' }
      });

      const result = await verifyCustomDomain(otherTenant._id, 'portal.apex-tech.edu');
      expect(result.verified).toBe(false);
      expect(result.error).toContain('already registered');
    });
  });
});

describe('M3: Advanced Security & Device Fingerprinting', () => {
  it('injects cryptographic CSP nonce and headers on every request', async () => {
    const res = await request(app).get('/test/export');
    expect(res.headers['x-csp-nonce']).toBeDefined();
    expect(res.headers['x-csp-nonce'].length).toBeGreaterThan(10);
    expect(res.headers['content-security-policy']).toContain('nonce-');
  });

  it('generates deterministic device fingerprint', () => {
    const fp1 = generateDeviceFingerprint('192.168.1.10', 'Mozilla/5.0 Chrome/120');
    const fp2 = generateDeviceFingerprint('192.168.1.10', 'Mozilla/5.0 Chrome/120');
    const fpDiff = generateDeviceFingerprint('10.0.0.1', 'Mozilla/5.0 Chrome/120');

    expect(fp1).toBe(fp2);
    expect(fp1).not.toBe(fpDiff);
    expect(fp1.length).toBe(64); // SHA-256 hex string
  });

  it('detects suspicious login when device and IP are unrecognized', async () => {
    const AuditLog = require('../models/AuditLog');
    // Pre-seed known login in AuditLog
    await AuditLog.create({
      tenantId: testTenant._id,
      actorUserId: superAdminUser._id,
      actorRole: 'super_admin',
      action: 'LOGIN',
      resourceType: 'User',
      resourceId: superAdminUser._id.toString(),
      ip: '192.168.1.50',
      userAgent: 'Known-Browser/1.0',
      after: {
        deviceFingerprint: generateDeviceFingerprint('192.168.1.50', 'Known-Browser/1.0')
      }
    });

    // Login with brand new IP and new device
    const evaluation = await evaluateLoginAttempt({
      user: superAdminUser,
      ip: '203.0.113.199',
      userAgent: 'Suspicious-Agent/9.9'
    });

    expect(evaluation.isSuspicious).toBe(true);
    expect(evaluation.suspicionLevel).toBe('high');
    expect(evaluation.reasons.length).toBeGreaterThanOrEqual(2);
  });

  it('allows safe requests within rate limits and sets rate limit headers', async () => {
    const res = await request(app).get('/test/export');
    expect(res.status).toBe(200);
    expect(res.headers['ratelimit-limit']).toBeDefined();
  });
});
