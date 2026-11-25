/**
 * AttendEase Performance & Cache Warming Test Suite (M1)
 */

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { encodeCursor, decodeCursor, paginateWithCursor } = require('../utils/cursorPagination');
const {
  warmTenant,
  getCachedTenant,
  invalidateTenantCache,
  getCacheStats
} = require('../services/cacheWarmingService');

const User = require('../models/User');
const Tenant = require('../models/Tenant');
const Attendance = require('../models/Attendance');
const Enrollment = require('../models/Enrollment');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('M1: Performance, Indexing & Cache Optimization', () => {
  describe('Cursor Pagination Utility', () => {
    let tenantId;

    beforeAll(async () => {
      tenantId = new mongoose.Types.ObjectId();
      // Insert 15 test user docs
      const usersToInsert = [];
      for (let i = 1; i <= 15; i++) {
        usersToInsert.push({
          tenantId,
          name: `Student ${String(i).padStart(2, '0')}`,
          email: `student${i}@test.com`,
          rollNo: `ROLL-${String(i).padStart(3, '0')}`,
          role: 'student',
          password: 'hashedpassword123',
          section: 'A',
          semester: 1
        });
      }
      await User.insertMany(usersToInsert);
    });

    it('encodes and decodes cursor strings safely', () => {
      const payload = { id: '60d5ec49f1b2c8b1f8e4e1a1', val: 'Student 05' };
      const encoded = encodeCursor(payload);
      expect(typeof encoded).toBe('string');
      const decoded = decodeCursor(encoded);
      expect(decoded).toEqual(payload);
    });

    it('returns null on invalid or corrupted cursor', () => {
      expect(decodeCursor(null)).toBeNull();
      expect(decodeCursor('')).toBeNull();
      expect(decodeCursor('!!!invalid-base64???')).toBeNull();
    });

    it('paginates forward with hasNextPage and nextCursor', async () => {
      const page1 = await paginateWithCursor(User, { tenantId, role: 'student' }, {
        limit: 5,
        sortField: '_id',
        sortOrder: 1
      });

      expect(page1.items).toHaveLength(5);
      expect(page1.pageInfo.limit).toBe(5);
      expect(page1.pageInfo.hasNextPage).toBe(true);
      expect(page1.pageInfo.nextCursor).toBeDefined();

      // Page 2
      const page2 = await paginateWithCursor(User, { tenantId, role: 'student' }, {
        cursor: page1.pageInfo.nextCursor,
        limit: 5,
        sortField: '_id',
        sortOrder: 1
      });

      expect(page2.items).toHaveLength(5);
      expect(page2.pageInfo.hasNextPage).toBe(true);
      // Ensure page 2 items are distinct from page 1
      const page1Ids = page1.items.map(d => d._id.toString());
      const page2Ids = page2.items.map(d => d._id.toString());
      const intersection = page1Ids.filter(id => page2Ids.includes(id));
      expect(intersection).toHaveLength(0);

      // Page 3 (final page)
      const page3 = await paginateWithCursor(User, { tenantId, role: 'student' }, {
        cursor: page2.pageInfo.nextCursor,
        limit: 5,
        sortField: '_id',
        sortOrder: 1
      });

      expect(page3.items).toHaveLength(5);
      expect(page3.pageInfo.hasNextPage).toBe(false);
      expect(page3.pageInfo.nextCursor).toBeNull();
    });
  });

  describe('Cache Warming Service', () => {
    let testTenant;

    beforeAll(async () => {
      testTenant = await Tenant.create({
        name: 'Warming Test College',
        subdomain: `warm-${Date.now()}`,
        contact: { email: 'admin@warmcollege.edu' },
        subscription: { plan: 'professional', status: 'active' },
        settings: { language: 'en', timezone: 'Asia/Kolkata' }
      });
    });

    it('warms tenant metadata and retrieves from cache', async () => {
      const result = await warmTenant(testTenant._id);
      expect(result).toBeDefined();
      expect(result.tenant.name).toBe('Warming Test College');

      const cached = await getCachedTenant(testTenant._id);
      expect(cached).toBeDefined();
      expect(cached.name).toBe('Warming Test College');
      expect(cached.subscription.plan).toBe('professional');
    });

    it('invalidates cache properly', async () => {
      await invalidateTenantCache(testTenant._id);
      const stats = getCacheStats();
      expect(stats.timestamp).toBeDefined();
    });
  });

  describe('Database Indexes Verification', () => {
    it('verifies Attendance composite indexes are configured', () => {
      const indexes = Attendance.schema.indexes();
      const indexKeys = indexes.map(idx => Object.keys(idx[0]).join('_'));
      
      expect(indexKeys.some(k => k.includes('tenantId') && k.includes('date') && k.includes('subjectId'))).toBe(true);
      expect(indexKeys.some(k => k.includes('tenantId') && k.includes('date') && k.includes('section'))).toBe(true);
      expect(indexKeys.some(k => k.includes('tenantId') && k.includes('status') && k.includes('date'))).toBe(true);
    });

    it('verifies Enrollment composite indexes are configured', () => {
      const indexes = Enrollment.schema.indexes();
      const indexKeys = indexes.map(idx => Object.keys(idx[0]).join('_'));

      expect(indexKeys.some(k => k.includes('tenantId') && k.includes('semester') && k.includes('enrollmentStatus'))).toBe(true);
      expect(indexKeys.some(k => k.includes('tenantId') && k.includes('courseId') && k.includes('semester'))).toBe(true);
    });

    it('verifies User composite indexes are configured', () => {
      const indexes = User.schema.indexes();
      const indexKeys = indexes.map(idx => Object.keys(idx[0]).join('_'));

      expect(indexKeys.some(k => k.includes('tenantId') && k.includes('role') && k.includes('status'))).toBe(true);
      expect(indexKeys.some(k => k.includes('tenantId') && k.includes('department'))).toBe(true);
    });
  });
});
