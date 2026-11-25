/**
 * Test Suite for H7 (Billing PDF, Proration, Limits) and H10 (Certificates, Transcripts, iCal, Hold Promotion)
 */

const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { generateInvoicePdf } = require('../services/billingPdf');
const { calculateProration } = require('../services/proration');
const { generateCertificatePdf } = require('../services/certificateService');
const { generateTranscriptPdf } = require('../services/transcriptService');
const { generateIcalFeed } = require('../services/icalService');
const { enforcePlanUserLimits } = require('../middleware/limits');

const billingRoutes = require('../routes/billingRoutes');
const academicRoutes = require('../routes/academicRoutes');
const calendarRoute = require('../routes/calendarRoute');

const User = require('../models/User');
const Tenant = require('../models/Tenant');
const Plan = require('../models/Plan');
const Invoice = require('../models/Invoice');
const Calendar = require('../models/Calendar');

describe('H7: Billing & Proration & H10: Academic Extras', () => {
  let mongoServer;
  let app;
  let testTenantId;
  let testTenant;
  let testAdminUser;
  let testStudentUser;
  let testInvoice;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await mongoose.connect(uri);

    testTenantId = new mongoose.Types.ObjectId();

    // Create Plans
    await Plan.create([
      {
        name: 'Basic Tier',
        code: 'basic',
        pricing: { monthly: 999, yearly: 9999 },
        modules: { academicStructure: true, calendar: true },
        limits: { maxStudents: 2, maxTeachers: 2 },
      },
      {
        name: 'Professional Tier',
        code: 'professional',
        pricing: { monthly: 2999, yearly: 29999 },
        modules: { academicStructure: true, calendar: true },
        limits: { maxStudents: 200, maxTeachers: 20 },
      },
    ]);

    // Create Tenant
    testTenant = await Tenant.create({
      _id: testTenantId,
      name: 'Pinnacle University',
      subdomain: 'pinnacle',
      code: 'PINN-2026',
      contact: { email: 'billing@pinnacle.edu', phone: '9876543210' },
      subscription: {
        plan: 'professional',
        status: 'active',
        startDate: new Date('2026-09-01T00:00:00.000Z'),
        nextBillingDate: new Date('2026-10-01T00:00:00.000Z'),
      },
      limits: {
        maxStudents: 2,
        maxTeachers: 2,
      },
    });

    // Create Users
    testAdminUser = await User.create({
      name: 'Dean Evans',
      email: 'admin@pinnacle.edu',
      password: 'Password123!',
      role: 'admin',
      tenantId: testTenantId,
      isActive: true,
    });

    testStudentUser = await User.create({
      name: 'Ethan Hunt',
      email: 'ethan@pinnacle.edu',
      rollNo: '2026CS901',
      section: 'A',
      courseName: 'B.Tech Cybersecurity',
      semester: 4,
      password: 'Password123!',
      role: 'student',
      tenantId: testTenantId,
      isActive: true,
      attendance: { overallPercentage: 89 },
      subjectAttendance: [
        { subjectId: new mongoose.Types.ObjectId(), subjectCode: 'CS401', subjectName: 'Network Security', semester: 4, percentage: 91 },
        { subjectId: new mongoose.Types.ObjectId(), subjectCode: 'CS402', subjectName: 'Cryptography', semester: 4, percentage: 87 },
      ],
    });

    // Create Invoice
    testInvoice = await Invoice.create({
      tenantId: testTenantId,
      invoiceNumber: 'INV-PINN-001',
      amount: 2999,
      currency: 'INR',
      status: 'paid',
      plan: 'professional',
      paidAt: new Date('2026-09-01T10:00:00.000Z'),
      items: [
        { description: 'Professional Tier Monthly Subscription', amount: 2999, quantity: 1 },
      ],
    });

    // Create Calendar Event
    await Calendar.create({
      tenantId: testTenantId,
      createdBy: testAdminUser._id,
      title: 'Mid-Semester Examinations',
      type: 'exam',
      startDate: new Date('2026-10-15T09:00:00.000Z'),
      endDate: new Date('2026-10-20T17:00:00.000Z'),
      description: 'University-wide Midterm Assessments',
      isActive: true,
    });

    // Set up Express test app
    app = express();
    app.use(express.json());

    // Inject mock user and tenant
    app.use((req, res, next) => {
      req.user = testAdminUser;
      req.tenant = testTenant;
      req.tenantId = testTenantId;
      req.user.tenantId = testTenantId;
      next();
    });

    app.use('/api/billing', billingRoutes);
    app.use('/api/academic', academicRoutes);
    app.use('/api/calendar', calendarRoute);

    // Endpoint testing limits middleware
    app.post('/test/create-student', enforcePlanUserLimits('student'), (req, res) => {
      res.json({ success: true, message: 'Student allowed' });
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  describe('H7: Billing PDF, Proration & Plan Quota Limits', () => {
    test('generateInvoicePdf generates valid PDF vector stream starting with %PDF-', async () => {
      const pdfBuffer = await generateInvoicePdf(testInvoice, testTenant);
      expect(pdfBuffer).toBeInstanceOf(Buffer);
      expect(pdfBuffer.length).toBeGreaterThan(1000);
      expect(pdfBuffer.slice(0, 5).toString('ascii')).toBe('%PDF-');
    });

    test('calculateProration calculates daily usage credit on plan upgrade', () => {
      const result = calculateProration({
        currentPlanPrice: 1000,
        newPlanPrice: 3000,
        cycleStartDate: '2026-09-01',
        cycleEndDate: '2026-10-01',
        changeDate: '2026-09-16', // 15 days used out of 30
      });

      expect(result.totalDays).toBe(30);
      expect(result.daysRemaining).toBe(15);
      expect(result.unconsumedCredit).toBe(500); // 50% unused credit
      expect(result.netPayable).toBe(2500); // 3000 - 500 = 2500
    });

    test('GET /api/billing/invoices/:invoiceId/download delivers application/pdf', async () => {
      const res = await request(app).get(`/api/billing/invoices/${testInvoice._id}/download`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.body.slice(0, 5).toString('ascii')).toBe('%PDF-');
    });

    test('POST /api/billing/proration-preview computes upgrade preview via API', async () => {
      const res = await request(app)
        .post('/api/billing/proration-preview')
        .send({
          targetPlanCode: 'basic',
          billingCycle: 'monthly',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.targetPlan).toBe('basic');
      expect(res.body.data.netPayable).toBeDefined();
    });

    test('enforcePlanUserLimits rejects student creation when limit is exceeded', async () => {
      // Current students: 1. Max allowed: 2.
      const res1 = await request(app).post('/test/create-student');
      expect(res1.status).toBe(200);

      // Create a 2nd student to hit the quota of 2
      await User.create({
        name: 'Second Student',
        email: 'second@pinnacle.edu',
        rollNo: '2026CS902',
        section: 'A',
        password: 'Password123!',
        role: 'student',
        tenantId: testTenantId,
        isActive: true,
      });

      // Now with 2 active students, limit of 2 is reached
      const res2 = await request(app).post('/test/create-student');
      expect(res2.status).toBe(403);
      expect(res2.body.code).toBe('PLAN_LIMIT_EXCEEDED');
    });
  });

  describe('H10: Certificates, Transcripts, iCal & Hold Promotion', () => {
    test('generateCertificatePdf generates landscape certificate PDF', async () => {
      const pdf = await generateCertificatePdf(testStudentUser, {
        institutionName: 'Pinnacle University',
        courseName: 'B.Tech Cybersecurity',
      });
      expect(pdf).toBeInstanceOf(Buffer);
      expect(pdf.length).toBeGreaterThan(1000);
      expect(pdf.slice(0, 5).toString('ascii')).toBe('%PDF-');
    });

    test('generateTranscriptPdf generates academic transcript PDF', async () => {
      const pdf = await generateTranscriptPdf(testStudentUser, testStudentUser.subjectAttendance, {
        institutionName: 'Pinnacle University',
      });
      expect(pdf).toBeInstanceOf(Buffer);
      expect(pdf.length).toBeGreaterThan(1000);
      expect(pdf.slice(0, 5).toString('ascii')).toBe('%PDF-');
    });

    test('generateIcalFeed creates valid RFC 5545 calendar text', () => {
      const events = [
        {
          title: 'Fall Semester Orientation',
          date: new Date('2026-08-15'),
          isAllDay: true,
        },
      ];
      const ical = generateIcalFeed(events, { calendarName: 'Campus Feed' });
      expect(ical).toContain('BEGIN:VCALENDAR');
      expect(ical).toContain('VERSION:2.0');
      expect(ical).toContain('BEGIN:VEVENT');
      expect(ical).toContain('SUMMARY:Fall Semester Orientation');
      expect(ical).toContain('END:VCALENDAR');
    });

    test('GET /api/academic/students/:studentId/certificate delivers valid certificate PDF', async () => {
      const res = await request(app).get(`/api/academic/students/${testStudentUser._id}/certificate`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.body.slice(0, 5).toString('ascii')).toBe('%PDF-');
    });

    test('GET /api/academic/students/:studentId/transcript delivers valid transcript PDF', async () => {
      const res = await request(app).get(`/api/academic/students/${testStudentUser._id}/transcript`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.body.slice(0, 5).toString('ascii')).toBe('%PDF-');
    });

    test('PATCH /api/academic/students/:studentId/hold-promotion toggles holdPromotion', async () => {
      const res = await request(app)
        .patch(`/api/academic/students/${testStudentUser._id}/hold-promotion`)
        .send({
          holdPromotion: true,
          reason: 'Fee clearance pending for semester 4',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.student.holdPromotion).toBe(true);

      const updated = await User.findById(testStudentUser._id);
      expect(updated.holdPromotion).toBe(true);
    });

    test('GET /api/calendar/ical delivers text/calendar file', async () => {
      const res = await request(app).get('/api/calendar/ical');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/calendar');
      expect(res.text).toContain('BEGIN:VCALENDAR');
      expect(res.text).toContain('Mid-Semester Examinations');
      expect(res.text).toContain('END:VCALENDAR');
    });
  });
});
