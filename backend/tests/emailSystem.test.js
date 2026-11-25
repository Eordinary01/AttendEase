const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const express = require('express');

let mongod;
let app;
let EmailLog;
let User;
let Tenant;
let Attendance;
let Subject;
let emailService;
let queueUtils;
let absenceDigestService;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  EmailLog = require('../models/EmailLog');
  User = require('../models/User');
  Tenant = require('../models/Tenant');
  Attendance = require('../models/Attendance');
  Subject = require('../models/Subject');
  emailService = require('../utils/emailService');
  queueUtils = require('../utils/queue');
  absenceDigestService = require('../services/absenceDigest');

  // Build Express app for endpoint testing
  app = express();
  app.use(express.json());
  app.use('/api/email', require('../routes/emailRoutes'));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await EmailLog.deleteMany({});
  await User.deleteMany({});
  await Tenant.deleteMany({});
  await Attendance.deleteMany({});
  await Subject.deleteMany({});
});

describe('H1 & H2: Email System & Delivery Lifecycle', () => {
  test('1. renderTemplate successfully renders all templates with custom context', () => {
    const templates = [
      { name: 'verify-email', data: { name: 'John', otp: '889900' } },
      { name: 'reset-password', data: { name: 'Jane', resetUrl: 'http://localhost/reset' } },
      { name: 'teacher-invite', data: { name: 'Prof. Smith', email: 'smith@univ.edu', tempPassword: 'pass', loginUrl: 'http://localhost/login' } },
      { name: 'absence-alert', data: { studentName: 'Bob', streakLength: 3, absenceDate: '29/09/2026' } },
      { name: 'trial-reminder', data: { name: 'Admin', title: 'Trial Ending', message: '4 days left' } },
      { name: 'admin-notice', data: { name: 'Admin', title: 'System Notice', message: 'Maintenance scheduled' } },
      { name: 'absence-digest', data: { date: '29/09/2026', absences: [{ studentName: 'Bob', subjectName: 'Physics' }] } },
    ];

    for (const t of templates) {
      const rendered = emailService.renderTemplate(t.name, t.data);
      expect(typeof rendered).toBe('string');
      expect(rendered.length).toBeGreaterThan(100);
      expect(rendered).toContain('AttendEase');
    }
  });

  test('2. sendMail creates an EmailLog entry and sets status: sent in dev mode', async () => {
    const res = await emailService.sendMail({
      to: 'student@example.com',
      subject: 'Test Subject',
      text: 'Test Body',
      template: 'custom',
    });

    expect(res.success).toBe(true);
    expect(res.devMode).toBe(true);
    expect(res.messageId).toMatch(/^dev-/);

    const log = await EmailLog.findOne({ to: 'student@example.com' });
    expect(log).toBeTruthy();
    expect(log.subject).toBe('Test Subject');
    expect(log.status).toBe('sent');
    expect(log.provider).toBe('dev');
  });

  test('3. High-level email helper functions dispatch with proper templates', async () => {
    await emailService.sendVerificationOTP('verify@example.com', 'Alice', '654321');
    const otpLog = await EmailLog.findOne({ to: 'verify@example.com' });
    expect(otpLog).toBeTruthy();
    expect(otpLog.template).toBe('verify-email');

    await emailService.sendPasswordResetEmail('reset@example.com', 'Bob', 'sample-token');
    const resetLog = await EmailLog.findOne({ to: 'reset@example.com' });
    expect(resetLog).toBeTruthy();
    expect(resetLog.template).toBe('reset-password');

    await emailService.sendTeacherCredentialsEmail('prof@example.com', 'Prof. X', 'secret', 'Tech Campus', 'tech');
    const teacherLog = await EmailLog.findOne({ to: 'prof@example.com' });
    expect(teacherLog).toBeTruthy();
    expect(teacherLog.template).toBe('teacher-invite');
  });

  test('4. POST /api/email/webhook updates EmailLog status on delivery, open, and click events', async () => {
    const log = await EmailLog.create({
      to: 'recipient@example.com',
      subject: 'Webhook Test',
      messageId: 'msg-12345',
      status: 'sent',
      sentAt: new Date(),
    });

    // Simulate delivered event
    const delRes = await request(app)
      .post('/api/email/webhook')
      .send({
        event: 'delivered',
        'message-id': 'msg-12345',
        email: 'recipient@example.com',
        date: new Date().toISOString(),
      });
    expect(delRes.status).toBe(200);

    let updated = await EmailLog.findById(log._id);
    expect(updated.status).toBe('delivered');
    expect(updated.deliveredAt).toBeTruthy();

    // Simulate opened event
    await request(app)
      .post('/api/email/webhook')
      .send({
        event: 'opened',
        'message-id': 'msg-12345',
        email: 'recipient@example.com',
      });

    updated = await EmailLog.findById(log._id);
    expect(updated.status).toBe('opened');
    expect(updated.openedAt).toBeTruthy();

    // Simulate bounce event
    await request(app)
      .post('/api/email/webhook')
      .send({
        event: 'hard_bounce',
        'message-id': 'msg-12345',
        email: 'recipient@example.com',
        reason: 'Mailbox does not exist',
      });

    updated = await EmailLog.findById(log._id);
    expect(updated.status).toBe('bounced');
    expect(updated.error).toBe('Mailbox does not exist');
  });

  test('5. POST /api/email/unsubscribe opts out user and updates emailPreferences', async () => {
    const dummyTenantId = new mongoose.Types.ObjectId();
    const user = await User.create({
      name: 'Test Student',
      email: 'unsubscribe-me@example.com',
      password: 'hash',
      role: 'student',
      section: 'A',
      rollNo: 'TEST100',
      tenantId: dummyTenantId,
    });

    const res = await request(app)
      .post('/api/email/unsubscribe')
      .send({
        email: 'unsubscribe-me@example.com',
        unsubscribeAll: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const updatedUser = await User.findById(user._id);
    expect(updatedUser.emailPreferences.unsubscribed).toBe(true);
  });

  test('6. checkTenantEmailQuota enforces plan limits but allows critical bypass', async () => {
    const tenant = await Tenant.create({
      name: 'Free College',
      subdomain: 'free-college',
      contact: { email: 'admin@freecollege.edu' },
      subscription: { plan: 'free' },
    });

    // Quota for free plan is 280
    const quotaCheck = await queueUtils.checkTenantEmailQuota(tenant._id, 'normal');
    expect(quotaCheck.allowed).toBe(true);
    expect(quotaCheck.dailyLimit).toBe(280);

    // Critical priority (OTPs, password reset) must bypass
    const criticalCheck = await queueUtils.checkTenantEmailQuota(tenant._id, 'critical');
    expect(criticalCheck.allowed).toBe(true);
    expect(criticalCheck.criticalBypass).toBe(true);

    // Simulate 280 emails sent today
    const logs = [];
    for (let i = 0; i < 280; i++) {
      logs.push({
        tenantId: tenant._id,
        to: `user${i}@example.com`,
        subject: `Notice ${i}`,
        status: 'sent',
        sentAt: new Date(),
      });
    }
    await EmailLog.insertMany(logs);

    // Now normal priority should be blocked
    const blockedCheck = await queueUtils.checkTenantEmailQuota(tenant._id, 'normal');
    expect(blockedCheck.allowed).toBe(false);
    expect(blockedCheck.remaining).toBe(0);

    // Critical priority still passes!
    const criticalAfterQuota = await queueUtils.checkTenantEmailQuota(tenant._id, 'critical');
    expect(criticalAfterQuota.allowed).toBe(true);
  });

  test('7. runDailyAbsenceDigest coalesces multiple student absences into a single email per parent', async () => {
    const tenant = await Tenant.create({
      name: 'Apex Academy',
      subdomain: 'apex-academy',
      contact: { email: 'admin@apexacademy.edu' },
      settings: {
        automatedNotifications: {
          enableParentEmailNotifications: true,
        },
      },
    });

    const student1 = await User.create({
      name: 'Bobby Tables',
      email: 'bobby@apex.edu',
      password: 'hash',
      role: 'student',
      section: 'CS-A',
      rollNo: 'APEX01',
      parentEmail: 'parent.tables@example.com',
      tenantId: tenant._id,
    });

    const student2 = await User.create({
      name: 'Susie Tables',
      email: 'susie@apex.edu',
      password: 'hash',
      role: 'student',
      section: 'CS-B',
      rollNo: 'APEX02',
      parentEmail: 'parent.tables@example.com',
      tenantId: tenant._id,
    });

    const subject1 = await Subject.create({
      subjectName: 'Computer Networks',
      subjectCode: 'CS401',
      semester: '4',
      createdBy: tenant._id,
      tenantId: tenant._id,
    });

    const subject2 = await Subject.create({
      subjectName: 'Operating Systems',
      subjectCode: 'CS402',
      semester: '4',
      createdBy: tenant._id,
      tenantId: tenant._id,
    });

    const teacher = await User.create({
      name: 'Prof. Turing',
      email: 'turing@apex.edu',
      password: 'hash',
      role: 'teacher',
      section: 'CS-A',
      rollNo: 'TEA01',
      tenantId: tenant._id,
    });

    const today = new Date();

    // Create 3 absence records for the same parent (2 for student1, 1 for student2)
    await Attendance.create([
      {
        studentId: student1._id,
        subjectId: subject1._id,
        subject: {
          subjectName: 'Computer Networks',
          subjectCode: 'CS401',
        },
        teacherId: teacher._id,
        createdBy: teacher._id,
        section: 'CS-A',
        classSessionId: 'session-101',
        tenantId: tenant._id,
        date: today,
        status: 'absent',
      },
      {
        studentId: student1._id,
        subjectId: subject2._id,
        subject: {
          subjectName: 'Operating Systems',
          subjectCode: 'CS402',
        },
        teacherId: teacher._id,
        createdBy: teacher._id,
        section: 'CS-A',
        classSessionId: 'session-102',
        tenantId: tenant._id,
        date: today,
        status: 'absent',
      },
      {
        studentId: student2._id,
        subjectId: subject1._id,
        subject: {
          subjectName: 'Computer Networks',
          subjectCode: 'CS401',
        },
        teacherId: teacher._id,
        createdBy: teacher._id,
        section: 'CS-B',
        classSessionId: 'session-103',
        tenantId: tenant._id,
        date: today,
        status: 'absent',
      },
    ]);

    const result = await absenceDigestService.runDailyAbsenceDigest(today, { tenantId: tenant._id });

    expect(result.totalAbsences).toBe(3);
    expect(result.parentsNotified).toBe(1); // Coalesced into 1 parent email!

    const digestLog = await EmailLog.findOne({
      to: 'parent.tables@example.com',
      template: 'absence-digest',
    });
    expect(digestLog).toBeTruthy();
    expect(digestLog.metadata.absenceCount).toBe(3);
  });
});
