/**
 * AttendEase AI Insights (L1) & Surveys/NPS (L5) Test Suite
 */

const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { calculateStats, detectAttendanceAnomalies } = require('../services/anomalyDetectionService');
const { assessStudentFeeRisk } = require('../services/feeRiskService');
const SurveyResponse = require('../models/SurveyResponse');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Attendance = require('../models/Attendance');

let mongoServer;
let app;
let testTenant;
let testUser;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  testTenant = await Tenant.create({
    name: 'Insights Test University',
    subdomain: `insights-${Date.now()}`,
    contact: { email: 'admin@insights.edu' }
  });

  testUser = await User.create({
    tenantId: testTenant._id,
    name: 'Survey Respondent',
    email: 'respondent@insights.edu',
    role: 'student',
    password: 'securePassword123',
    rollNo: 'SR-001',
    section: 'A'
  });

  app = express();
  app.use(express.json());

  // Mock authentication middleware
  app.use((req, res, next) => {
    req.user = testUser;
    next();
  });

  const surveyRoutes = require('../routes/surveyRoutes');
  app.use('/api/surveys', surveyRoutes);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('L1: AI Insights & Statistical Anomaly Detection', () => {
  it('calculates mean and standard deviation correctly', () => {
    const numbers = [10, 20, 30, 40, 50];
    const { mean, stdDev } = calculateStats(numbers);
    expect(mean).toBe(30);
    expect(Math.round(stdDev)).toBe(14);
  });

  it('assesses student fee delinquency risk tiers accurately', () => {
    // Low risk: on time, small balance
    const lowRisk = assessStudentFeeRisk({
      pendingAmount: 5000,
      dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
    });
    expect(lowRisk.riskLevel).toBe('LOW');

    // Critical risk: overdue by 65 days with high balance
    const criticalRisk = assessStudentFeeRisk({
      pendingAmount: 60000,
      dueDate: new Date(Date.now() - 65 * 24 * 60 * 60 * 1000),
      pastLateFeeCount: 3
    });
    expect(criticalRisk.riskLevel).toBe('CRITICAL');
    expect(criticalRisk.riskScore).toBeGreaterThanOrEqual(70);
    expect(criticalRisk.recommendedAction).toBe('SCHEDULE_PARENT_COUNSELING');
  });
});

describe('L5: Feedback & CSAT / NPS Surveys', () => {
  it('submits student feedback and stores response in database', async () => {
    const res = await request(app)
      .post('/api/surveys/submit')
      .send({
        category: 'attendance',
        rating: 5,
        npsScore: 10,
        feedback: 'The biometric check-in is extremely fast!'
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.rating).toBe(5);
    expect(res.body.data.npsScore).toBe(10);

    const doc = await SurveyResponse.findById(res.body.data._id);
    expect(doc).toBeDefined();
    expect(doc.feedback).toBe('The biometric check-in is extremely fast!');
  });

  it('aggregates CSAT and NPS metrics for administrators', async () => {
    // Add additional responses
    await SurveyResponse.create([
      {
        tenantId: testTenant._id,
        userId: testUser._id,
        category: 'fee_payment',
        rating: 4,
        npsScore: 8,
        feedback: 'Good payment portal'
      },
      {
        tenantId: testTenant._id,
        userId: testUser._id,
        category: 'general',
        rating: 2,
        npsScore: 4,
        feedback: 'WiFi in library needs improvement'
      }
    ]);

    testUser.role = 'admin';
    const res = await request(app).get('/api/surveys/stats');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalResponses).toBe(3);
    expect(res.body.data.averageCsat).toBeGreaterThan(3);
    expect(res.body.data.promoters).toBe(1);
    expect(res.body.data.passives).toBe(1);
    expect(res.body.data.detractors).toBe(1);
  });
});
