const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const Course = require('../models/Course');
const AdmissionApplication = require('../models/AdmissionApplication');
const User = require('../models/User');
const CustomRole = require('../models/CustomRole');
const csrfProtection = require('../middleware/csrf');

describe('Tenant Portal CMS, Dynamic Custom Fields & Surprise Me Palettes', () => {
  const tenantId = new mongoose.Types.ObjectId();
  const courseId = new mongoose.Types.ObjectId();

  test('1. Tenant schema validates navbarConfig, aboutConfig, and customFieldsConfig', () => {
    const tenantDoc = new Tenant({
      name: 'Apex Institute of Advanced Tech',
      subdomain: 'apex-custom',
      contact: {
        email: 'admin@apex.edu',
        phone: '9876543210',
      },
      landingPageConfig: {
        navbarConfig: {
          brandTitleOverride: 'Apex Tech University',
          brandSubtitleOverride: 'Autonomous Excellence Hub',
          showNaacBadge: true,
          ctaButtonText: 'Apply Today',
          loginButtonText: 'ERP Access',
        },
        aboutConfig: {
          badgeText: 'Institutional Heritage',
          title: 'Decades of Uncompromising Academic Rigor',
          paragraphs: [
            'Our research laboratories collaborate directly with Fortune 500 engineering teams.',
          ],
          checklist: [
            { text: 'NBA & NAAC Cycle 2 A++ Accredited', icon: 'Award' },
            { text: '100% Outcome-Based Education Framework', icon: 'Cpu' },
          ],
        },
        customFieldsConfig: [
          {
            fieldKey: 'bloodGroup',
            label: 'Blood Group',
            fieldType: 'select',
            required: true,
            options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'],
          },
          {
            fieldKey: 'hostelRequired',
            label: 'Hostel Accommodation Needed',
            fieldType: 'boolean',
            required: false,
          },
        ],
      },
    });

    const err = tenantDoc.validateSync();
    expect(err).toBeUndefined();
    expect(tenantDoc.landingPageConfig.navbarConfig.brandTitleOverride).toBe('Apex Tech University');
    expect(tenantDoc.landingPageConfig.aboutConfig.checklist.length).toBe(2);
    expect(tenantDoc.landingPageConfig.customFieldsConfig.length).toBe(2);
    expect(tenantDoc.landingPageConfig.customFieldsConfig[0].fieldKey).toBe('bloodGroup');
    expect(tenantDoc.landingPageConfig.customFieldsConfig[0].required).toBe(true);
  });

  test('2. AdmissionApplication schema validates customFields Map and merit score', () => {
    const app = new AdmissionApplication({
      tenantId,
      applicationNumber: 'ADM-2026-0001',
      courseId,
      applicantName: 'Aarav Patel',
      email: 'aarav.patel@gmail.com',
      phone: '9876543210',
      qualifyingMarks: {
        tenthPercentage: 85,
        twelfthPercentage: 90,
        entranceScore: 92,
        compositeMeritScore: 89.4,
      },
      customFields: {
        bloodGroup: 'O+',
        hostelRequired: true,
        guardianOccupation: 'Civil Engineer',
      },
    });

    const err = app.validateSync();
    expect(err).toBeUndefined();
    expect(app.customFields.get('bloodGroup')).toBe('O+');
    expect(app.customFields.get('hostelRequired')).toBe(true);
    expect(app.customFields.get('guardianOccupation')).toBe('Civil Engineer');
  });

  test('3. User schema validates customProfileFields Map for student profile persistence', () => {
    const student = new User({
      tenantId,
      name: 'Aarav Patel',
      email: 'aarav.patel@gmail.com',
      password: 'HashedPassword123!',
      role: 'student',
      rollNo: 'APEX26AI001',
      enrollmentNumber: 'ENR2600001',
      courseId,
      branch: 'Artificial Intelligence',
      section: 'A',
      customProfileFields: {
        bloodGroup: 'O+',
        hostelRequired: true,
        guardianOccupation: 'Civil Engineer',
      },
    });

    const err = student.validateSync();
    expect(err).toBeUndefined();
    expect(student.customProfileFields.get('bloodGroup')).toBe('O+');
    expect(student.customProfileFields.get('hostelRequired')).toBe(true);
  });

  test('4. CustomRole permissions include cms:manage and admissions:manage_fields', () => {
    expect(CustomRole.permissionList).toContain('cms:manage');
    expect(CustomRole.permissionList).toContain('admissions:manage_fields');

    const role = new CustomRole({
      tenantId,
      name: 'Admissions Coordinator',
      permissions: ['cms:manage', 'admissions:manage_fields', 'admissions:read'],
    });

    const err = role.validateSync();
    expect(err).toBeUndefined();
    expect(role.permissions).toContain('cms:manage');
    expect(role.permissions).toContain('admissions:manage_fields');
  });

  test('5. Dynamic custom field required validation logic', () => {
    const customFieldsConfig = [
      { fieldKey: 'bloodGroup', label: 'Blood Group', required: true },
      { fieldKey: 'hostelRequired', label: 'Hostel Accommodation', required: false },
    ];

    const validatePayload = (payload) => {
      for (const field of customFieldsConfig) {
        if (field.required) {
          const val = payload[field.fieldKey];
          if (val === undefined || val === null || val === '') {
            return `${field.label || field.fieldKey} is required`;
          }
        }
      }
      return null;
    };

    // Missing required field
    expect(validatePayload({ hostelRequired: true })).toBe('Blood Group is required');

    // Valid payload
    expect(validatePayload({ bloodGroup: 'B+', hostelRequired: true })).toBeNull();
  });

  test('6. csrfProtection middleware exempts POST /api/admissions/apply from CSRF check', () => {
    let nextCalled = false;
    const req = {
      method: 'POST',
      originalUrl: '/api/admissions/apply',
      path: '/api/admissions/apply',
      cookies: {
        someTrackingCookie: '123',
      },
      headers: {},
    };
    const res = {
      status: () => res,
      json: () => res,
    };
    csrfProtection(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
  });
});
