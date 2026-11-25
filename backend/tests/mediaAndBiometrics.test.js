/**
 * Unit & Integration Test Suite for H5 (Media/File Pipeline) and H6 (Biometric Face Enhancements)
 */

const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const fs = require('fs');
const path = require('path');

const transformPresets = require('../utils/transformPresets');
const uploadService = require('../services/uploadService');
const uploadRoutes = require('../routes/uploadRoutes');
const faceRoutes = require('../routes/faceRoutes');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const Plan = require('../models/Plan');
const AuditLog = require('../models/AuditLog');

describe('H5: File & Media Pipeline & H6: Biometric Enhancements', () => {
  let mongoServer;
  let app;
  let testTenantId;
  let testAdminUser;
  let testTeacherUser;
  let testStudentUser;
  let tenant;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    // Create Plan
    await Plan.create({
      name: 'Enterprise Tier',
      code: 'enterprise',
      pricing: { monthly: 9999, yearly: 99999 },
      modules: {
        biometricAttendance: true,
        faceAttendance: true,
      },
    });

    testTenantId = new mongoose.Types.ObjectId();

    // Create Tenant
    tenant = await Tenant.create({
      _id: testTenantId,
      name: 'Apex Institute of Technology',
      subdomain: 'apex',
      contact: { email: 'admin@apex.edu' },
      subscription: {
        plan: 'enterprise',
        status: 'active',
      },
      settings: {
        biometricSettings: {
          faceMatchThreshold: 0.45,
          requireLiveness: true,
          allowTeacherReEnrollment: true,
        },
      },
    });

    // Create Users
    testAdminUser = await User.create({
      name: 'System Admin',
      email: 'admin@apex.edu',
      password: 'Password123!',
      role: 'admin',
      tenantId: testTenantId,
      isActive: true,
    });

    testTeacherUser = await User.create({
      name: 'Prof. David Clark',
      email: 'dclark@apex.edu',
      rollNo: 'EMP-T101',
      password: 'Password123!',
      role: 'teacher',
      tenantId: testTenantId,
      isActive: true,
    });

    testStudentUser = await User.create({
      name: 'Alice Johnson',
      email: 'alice@apex.edu',
      rollNo: '2026CS101',
      section: 'A',
      password: 'Password123!',
      role: 'student',
      tenantId: testTenantId,
      isActive: true,
      faceDescriptor: new Array(128).fill(0.12),
      faceRegistered: true,
      isFaceRegistered: true,
    });

    // Set up test Express app
    app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    // Mock authentication middleware injector
    app.use((req, res, next) => {
      const authRole = req.headers['x-test-role'] || 'admin';
      if (authRole === 'teacher') {
        req.user = testTeacherUser;
      } else if (authRole === 'student') {
        req.user = testStudentUser;
      } else {
        req.user = testAdminUser;
      }
      req.tenantId = testTenantId;
      req.tenant = tenant;
      req.user.tenantId = testTenantId;
      next();
    });

    app.use('/api/upload', uploadRoutes);
    app.use('/api/faces', faceRoutes);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  describe('H5: Transform Presets & Signed Upload Parameters', () => {
    test('transformPresets provides standard avatar, receipt, thumbnail, and banner presets', () => {
      const avatarPreset = transformPresets.getPreset('avatar');
      expect(avatarPreset).toBeDefined();
      expect(avatarPreset.width).toBe(200);
      expect(avatarPreset.height).toBe(200);
      expect(avatarPreset.crop).toBe('thumb');

      const receiptPreset = transformPresets.getPreset('receipt');
      expect(receiptPreset.crop).toBe('limit');
      expect(receiptPreset.width).toBe(1200);

      const allPresets = transformPresets.getAllPresets();
      expect(allPresets.length).toBeGreaterThanOrEqual(4);
    });

    test('toCloudinaryTransformation converts preset to transformation spec', () => {
      const transform = transformPresets.toCloudinaryTransformation('avatar');
      expect(Array.isArray(transform)).toBe(true);
      expect(transform[0].width).toBe(200);
      expect(transform[0].gravity).toBe('face');
    });

    test('generateSignedUploadParams produces valid signed upload credentials', () => {
      const params = uploadService.generateSignedUploadParams({
        tenantId: testTenantId.toString(),
        folder: 'profile-photos',
        preset: 'avatar',
        userId: testAdminUser._id.toString(),
      });

      expect(params).toBeDefined();
      expect(params.uploadUrl).toBeDefined();
      expect(params.folder).toContain('attendease/');
      expect(params.publicId).toBeDefined();

      if (params.uploadType === 'local') {
        expect(params.token).toBeDefined();
        const verified = uploadService.verifyLocalToken(params.token);
        expect(verified).not.toBeNull();
        expect(verified.tenantId).toBe(testTenantId.toString());
      }
    });

    test('GET /api/upload/presets lists available presets', async () => {
      const res = await request(app).get('/api/upload/presets');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(4);
    });

    test('POST /api/upload/sign generates credentials via API route', async () => {
      const res = await request(app)
        .post('/api/upload/sign')
        .send({
          folder: 'avatars',
          preset: 'avatar',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.uploadUrl).toBeDefined();
    });

    test('POST /api/upload/direct accepts multipart upload and stores asset', async () => {
      const buffer = Buffer.from('fake image content for testing');
      const res = await request(app)
        .post('/api/upload/direct')
        .attach('file', buffer, 'test-photo.png');

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.url).toBeDefined();
    });
  });

  describe('H6: Biometric Settings, Configurable Threshold & Face Re-Enrollment', () => {
    test('GET /api/faces/settings returns tenant biometric configuration', async () => {
      const res = await request(app).get('/api/faces/settings');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.faceMatchThreshold).toBe(0.45);
      expect(res.body.data.requireLiveness).toBe(true);
    });

    test('PUT /api/faces/settings updates threshold and logs audit entry', async () => {
      const res = await request(app)
        .put('/api/faces/settings')
        .send({
          faceMatchThreshold: 0.52,
          requireLiveness: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.faceMatchThreshold).toBe(0.52);

      // Verify AuditLog
      const audit = await AuditLog.findOne({
        action: 'UPDATE_FACE_SETTINGS',
        tenantId: testTenantId,
      }).sort({ createdAt: -1 });

      expect(audit).not.toBeNull();
      expect(audit.after['settings.biometricSettings.faceMatchThreshold']).toBe(0.52);
    });

    test('PUT /api/faces/settings rejects invalid threshold out of range', async () => {
      const res = await request(app)
        .put('/api/faces/settings')
        .send({
          faceMatchThreshold: 0.95, // max allowed is 0.75
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('POST /api/faces/re-enroll allows teacher to update descriptor and preserves history', async () => {
      const newDescriptor = new Array(128).fill(0.35);

      const res = await request(app)
        .post('/api/faces/re-enroll')
        .set('x-test-role', 'teacher')
        .send({
          studentId: testStudentUser._id.toString(),
          faceDescriptor: newDescriptor,
          reason: 'Lighting variation in original classroom enrollment',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.student.reEnrollmentCount).toBe(1);

      // Verify student in database
      const updatedStudent = await User.findById(testStudentUser._id);
      expect(updatedStudent.faceDescriptor[0]).toBeCloseTo(0.35, 2);
      expect(updatedStudent.faceReEnrollmentHistory.length).toBe(1);
      expect(updatedStudent.faceReEnrollmentHistory[0].reason).toBe('Lighting variation in original classroom enrollment');
      expect(updatedStudent.faceReEnrollmentHistory[0].previousDescriptor[0]).toBeCloseTo(0.12, 2);

      // Verify AuditLog
      const audit = await AuditLog.findOne({
        action: 'FACE_RE_ENROLLMENT',
        resourceId: testStudentUser._id.toString(),
      });
      expect(audit).not.toBeNull();
      expect(audit.actorRole).toBe('teacher');
    });

    test('POST /api/faces/re-enroll rejects unauthorized student role', async () => {
      const res = await request(app)
        .post('/api/faces/re-enroll')
        .set('x-test-role', 'student')
        .send({
          studentId: testStudentUser._id.toString(),
          faceDescriptor: new Array(128).fill(0.5),
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });
});
