/**
 * AttendEase Tenant Settings & Branding Update Test Suite
 */

const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const Tenant = require('../models/Tenant');
const User = require('../models/User');
const { updateTenantSettings } = require('../controllers/tenantController');

let mongoServer;
let app;
let testTenant;
let adminUser;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  testTenant = await Tenant.create({
    name: 'Branding Test University',
    subdomain: `brand-${Date.now()}`,
    contact: { email: 'admin@brand.edu' },
    subscription: { plan: 'professional', status: 'active' },
    branding: {
      primaryColor: '#6366f1',
      secondaryColor: '#8b5cf6'
    }
  });

  adminUser = await User.create({
    tenantId: testTenant._id,
    name: 'Branding Admin',
    email: 'admin@brand.edu',
    role: 'admin',
    password: 'securePassword123',
    rollNo: 'BA-001'
  });

  app = express();
  app.use(express.json());

  // Mock authenticated admin request
  app.use((req, res, next) => {
    req.user = adminUser;
    req.tenantId = testTenant._id;
    next();
  });

  app.put('/api/tenant/settings', updateTenantSettings);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Tenant Settings & Branding Update API', () => {
  it('updates branding colors successfully without ReferenceError', async () => {
    const res = await request(app)
      .put('/api/tenant/settings')
      .send({
        branding: {
          primaryColor: '#4f46e5',
          secondaryColor: '#7c3aed',
          accentColor: '#4338ca'
        }
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.branding.primaryColor).toBe('#4f46e5');
    expect(res.body.data.branding.secondaryColor).toBe('#7c3aed');

    const updated = await Tenant.findById(testTenant._id);
    expect(updated.branding.primaryColor).toBe('#4f46e5');
    expect(updated.branding.secondaryColor).toBe('#7c3aed');
  });

  it('updates general tenant settings and contact details', async () => {
    const res = await request(app)
      .put('/api/tenant/settings')
      .send({
        settings: {
          language: 'en',
          timezone: 'Asia/Kolkata',
          enableParentPortal: true
        },
        contact: {
          phone: '+91 9876543210',
          city: 'New Delhi'
        }
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const updated = await Tenant.findById(testTenant._id);
    expect(updated.settings.enableParentPortal).toBe(true);
    expect(updated.contact.phone).toBe('+91 9876543210');
  });
});
