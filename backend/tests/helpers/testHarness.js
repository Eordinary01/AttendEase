/**
 * Universal In-Memory Test Harness for AttendEase
 * Strict adherence to non-negotiable honesty rules:
 * - Local ephemeral DB guard
 * - Realistic factories for tenants, roles, and academic fixtures
 * - External service mocking (SMTP/Brevo, Cloudinary, Redis)
 */

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'attendease_test_jwt_secret_key_7788';
process.env.MONGOMS_SYSTEM_BINARY = process.env.MONGOMS_SYSTEM_BINARY || 'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe';
delete process.env.REDIS_URL;

const EventEmitter = require('events');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

if (typeof jest !== 'undefined') {
  jest.setTimeout(60000);
}

// Mock external Redis before requiring app components
class MockRedis extends EventEmitter {
  constructor() {
    super();
    this.status = 'ready';
    this.options = { redisOptions: {} };
  }
  info() { return Promise.resolve('redis_version:6.0.0'); }
  duplicate() { return new MockRedis(); }
  get() { return Promise.resolve(null); }
  set() { return Promise.resolve('OK'); }
  del() { return Promise.resolve(1); }
  delPattern() { return Promise.resolve(1); }
  quit() { return Promise.resolve('OK'); }
  disconnect() {}
}

const redisClientModule = require('../../utils/redisClient');
redisClientModule.getSharedRedisClient = () => new MockRedis();
redisClientModule.createDedicatedRedisClient = () => new MockRedis();
redisClientModule.createBullRedisClient = () => new MockRedis();

// Mock Cloudinary storage service
const cloudinary = require('../../utils/cloudinary');
cloudinary.uploader = cloudinary.uploader || {};
cloudinary.uploader.upload_stream = (options, cb) => {
  const stream = new (require('stream').Writable)();
  stream._write = (chunk, enc, next) => next();
  stream.on('finish', () => {
    cb(null, {
      secure_url: 'https://res.cloudinary.com/attendease/image/upload/mock_sample.png',
      public_id: 'mock_sample_id'
    });
  });
  return stream;
};
cloudinary.uploader.destroy = () => Promise.resolve({ result: 'ok' });

// External Brevo/SMTP sending is disabled via BREVO_PRODUCTION=false (default)
// keeping AttendEase's internal suppression gate and email logic active under test.
const emailMockCalls = [];

const Tenant = require('../../models/Tenant');
const User = require('../../models/User');
const Course = require('../../models/Course');
const Subject = require('../../models/Subject');
const Timetable = require('../../models/Timetable');
const Plan = require('../../models/Plan');
const { DEFAULT_PLAN_MODULES, DEFAULT_PLAN_LIMITS } = require('../../utils/planDefaults');

let mongoServer = null;

function assertEphemeralDb(uri) {
  if (!uri) throw new Error('GUARD FAILED: No MONGO_URI provided');
  if (uri.includes('mongodb.net') || uri.includes('atlas') || uri.includes('attend_backend')) {
    throw new Error(`CRITICAL GUARD VIOLATION: Attempted to run test against live/production database! URI: ${uri}`);
  }
  if (!uri.includes('127.0.0.1') && !uri.includes('localhost')) {
    throw new Error(`CRITICAL GUARD VIOLATION: MONGO_URI must point to 127.0.0.1 or localhost in-memory instance: ${uri}`);
  }
}

function generateToken(user, tenant, extra = {}) {
  return jwt.sign(
    {
      userId: user._id,
      id: user._id,
      _id: user._id,
      email: user.email,
      role: user.role,
      tenantId: tenant ? tenant._id : user.tenantId,
      tokenVersion: user.tokenVersion || 0,
      isSuperAdmin: user.role === 'super_admin',
      ...extra
    },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function createTenantFixture(plan = 'enterprise', overrides = {}) {
  const timestamp = Date.now() + Math.floor(Math.random() * 100000);
  const isEnterprise = plan === 'enterprise';
  
  const tenantData = {
    name: overrides.name || (isEnterprise ? `Apex University ${timestamp}` : `Free Academy ${timestamp}`),
    subdomain: overrides.subdomain || `tenant-${timestamp}`,
    contact: {
      email: overrides.email || `contact@${timestamp}.edu`,
      phone: '9876543210'
    },
    subscription: {
      plan,
      status: 'active',
      startDate: new Date(),
      endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      trialEndsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    },
    limits: {
      maxStudents: isEnterprise ? 10000 : 50,
      maxTeachers: isEnterprise ? 500 : 5,
      maxStorageGB: isEnterprise ? 100 : 1
    },
    modules: {
      bulk_operations: isEnterprise,
      academic_structure: true,
      examStructure: isEnterprise,
      libraryManagement: isEnterprise,
      payrollManagement: isEnterprise,
      lmsManagement: isEnterprise,
      accreditation: isEnterprise,
      biometricAttendance: true
    },
    settings: {
      featureFlags: new Map([
        ['biometricAttendance', true],
        ['bulk_operations', isEnterprise],
        ['academic_structure', true],
        ['libraryManagement', isEnterprise],
        ['payrollManagement', isEnterprise],
        ['lmsManagement', isEnterprise]
      ])
    },
    ...overrides
  };

  return await Tenant.create(tenantData);
}

async function createUserFixture(tenant, role = 'admin', overrides = {}) {
  const timestamp = Date.now() + Math.floor(Math.random() * 100000);
  const hashedPassword = await bcrypt.hash(overrides.password || 'TestPassword123!', 10);
  
  const userData = {
    tenantId: tenant ? tenant._id : null,
    name: overrides.name || `${role.toUpperCase()} User ${timestamp}`,
    email: overrides.email || `${role}-${timestamp}@${tenant ? tenant.subdomain : 'platform'}.edu`,
    password: hashedPassword,
    role,
    isActive: true,
    isFirstLogin: false,
    forcePasswordChange: false,
    tokenVersion: 0,
    rollNo: role !== 'admin' && role !== 'super_admin' ? (overrides.rollNo || `R-${timestamp}`) : undefined,
    section: role === 'student' ? (overrides.section || 'A') : undefined,
    branch: overrides.branch || 'Computer Science',
    semester: overrides.semester || 1,
    ...overrides
  };

  const user = await User.create(userData);
  const token = generateToken(user, tenant);
  return { user, token };
}

async function seedAcademicFixture(tenant, teacherUser) {
  const timestamp = Date.now() + Math.floor(Math.random() * 10000);
  
  const course = await Course.create({
    tenantId: tenant._id,
    name: `B.Tech Computer Science ${timestamp}`,
    code: `CS-${timestamp}`,
    durationYears: 4,
    semestersPerYear: 2,
    branches: [
      {
        name: 'Computer Science and Engineering',
        code: 'CSE',
        durationYears: 4,
        totalSemesters: 8,
        feeStructure: { enabled: true, totalFee: 80000 }
      }
    ]
  });

  const subject = await Subject.create({
    tenantId: tenant._id,
    subjectCode: `CS201-${timestamp}`,
    subjectName: `Data Structures ${timestamp}`,
    credits: 4,
    semester: '1',
    courseId: course._id,
    branch: 'CSE',
    createdBy: teacherUser._id
  });

  const timetableSlot = await Timetable.create({
    tenantId: tenant._id,
    day: 'Monday',
    startTime: '09:00',
    endTime: '10:00',
    subjectId: subject._id,
    subjectName: subject.subjectName,
    subjectCode: subject.subjectCode,
    teacherId: teacherUser._id,
    teacherName: teacherUser.name,
    classroom: 'Room-101',
    section: 'A',
    semester: '1'
  });

  return { course, subject, timetableSlot };
}

async function startHarness() {
  if (!mongoServer) {
    mongoServer = await MongoMemoryServer.create({
      instance: { launchTimeout: 60000 }
    });
    const uri = mongoServer.getUri();
    assertEphemeralDb(uri);
    await mongoose.connect(uri);
  }

  // Seed default Plans for featureGuard validation
  const planCodes = ['free', 'basic', 'professional', 'enterprise'];
  for (const code of planCodes) {
    await Plan.findOneAndUpdate(
      { code },
      {
        $setOnInsert: {
          name: code.charAt(0).toUpperCase() + code.slice(1),
          code,
          pricing: { monthly: code === 'free' ? 0 : 4999, yearly: code === 'free' ? 0 : 49999 },
          modules: DEFAULT_PLAN_MODULES[code],
          limits: DEFAULT_PLAN_LIMITS[code],
          isActive: true
        }
      },
      { upsert: true, new: true }
    );
  }

  // Create baseline fixtures
  const tenantEnterprise = await createTenantFixture('enterprise', { name: 'Apex Institute (Enterprise)' });
  const tenantFree = await createTenantFixture('free', { name: 'Community Academy (Free)' });

  const adminEnt = await createUserFixture(tenantEnterprise, 'admin', { email: `admin@${tenantEnterprise.subdomain}.edu` });
  const teacherEnt = await createUserFixture(tenantEnterprise, 'teacher', { email: `teacher@${tenantEnterprise.subdomain}.edu` });
  const studentEnt = await createUserFixture(tenantEnterprise, 'student', { email: `student@${tenantEnterprise.subdomain}.edu`, section: 'A' });
  const parentEnt = await createUserFixture(tenantEnterprise, 'student', { email: `parent@${tenantEnterprise.subdomain}.edu`, section: 'A' }); // parent accessMode
  
  const adminFree = await createUserFixture(tenantFree, 'admin', { email: `admin@${tenantFree.subdomain}.edu` });
  const teacherFree = await createUserFixture(tenantFree, 'teacher', { email: `teacher@${tenantFree.subdomain}.edu` });
  const studentFree = await createUserFixture(tenantFree, 'student', { email: `student@${tenantFree.subdomain}.edu`, section: 'A' });
  const parentFree = await createUserFixture(tenantFree, 'student', { email: `parent@${tenantFree.subdomain}.edu`, section: 'A' });

  const superAdmin = await createUserFixture(null, 'super_admin', { email: 'superadmin@attendease.platform' });

  // Academic fixtures
  const academicEnt = await seedAcademicFixture(tenantEnterprise, teacherEnt.user);
  const academicFree = await seedAcademicFixture(tenantFree, teacherFree.user);

  return {
    mongoServer,
    tenants: { enterprise: tenantEnterprise, free: tenantFree },
    users: {
      enterprise: {
        admin: adminEnt.user,
        teacher: teacherEnt.user,
        student: studentEnt.user,
        parent: parentEnt.user
      },
      free: {
        admin: adminFree.user,
        teacher: teacherFree.user,
        student: studentFree.user,
        parent: parentFree.user
      },
      superAdmin: superAdmin.user
    },
    tokens: {
      adminEnterprise: adminEnt.token,
      teacherEnterprise: teacherEnt.token,
      studentEnterprise: studentEnt.token,
      parentEnterprise: generateToken(parentEnt.user, tenantEnterprise, { accessMode: 'parent' }),
      adminFree: adminFree.token,
      teacherFree: teacherFree.token,
      studentFree: studentFree.token,
      parentFree: generateToken(parentFree.user, tenantFree, { accessMode: 'parent' }),
      superAdmin: superAdmin.token
    },
    academic: {
      enterprise: academicEnt,
      free: academicFree
    },
    emailMockCalls
  };
}

async function stopHarness() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}

async function cleanCollections(excludeModels = ['Tenant', 'User', 'Course', 'Subject', 'Timetable', 'Plan']) {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    const modelName = collections[key].modelName;
    if (!excludeModels.includes(modelName)) {
      await collections[key].deleteMany({});
    }
  }
}

module.exports = {
  assertEphemeralDb,
  generateToken,
  createTenantFixture,
  createUserFixture,
  seedAcademicFixture,
  startHarness,
  stopHarness,
  cleanCollections,
  emailMockCalls
};
