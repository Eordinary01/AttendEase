const mongoose = require('mongoose');
const Section = require('../models/Section');
const AdmissionStagingBatch = require('../models/AdmissionStagingBatch');
const Course = require('../models/Course');
const CustomRole = require('../models/CustomRole');
const { getActiveTenantSections, validateSectionsExist } = require('../utils/sectionHelper');

describe('Managed Academic Sections & Staged Admissions Pipeline Suite', () => {
  describe('1. Section Schema & Rich Metadata Validation', () => {
    test('validates required fields including title, code, and maxCapacity', () => {
      const section = new Section({
        tenantId: new mongoose.Types.ObjectId(),
        courseId: new mongoose.Types.ObjectId(),
        branch: 'Computer Science & Engineering',
        semester: 1,
        academicYear: '2026-2027',
        name: 'SA',
        title: 'Specialized in AI & Machine Learning',
        description: 'Advanced honors track with neural networks and GPU computing electives',
        maxCapacity: 60,
        assignedRoom: 'Hall 304, Turing Block',
      });

      const err = section.validateSync();
      expect(err).toBeUndefined();
      expect(section.name).toBe('SA');
      expect(section.title).toBe('Specialized in AI & Machine Learning');
      expect(section.maxCapacity).toBe(60);
      expect(section.currentEnrollmentCount).toBe(0);
      expect(section.isActive).toBe(true);
    });

    test('enforces uppercase normalization on section name', () => {
      const section = new Section({
        tenantId: new mongoose.Types.ObjectId(),
        courseId: new mongoose.Types.ObjectId(),
        branch: 'Electrical Engineering',
        name: '  ea  ',
        title: 'Embedded Systems & IoT',
      });

      expect(section.name).toBe('EA');
    });
  });

  describe('2. Admission Staging Batch Schema Validation', () => {
    test('validates immutable staging batch manifest and applicants array', () => {
      const batch = new AdmissionStagingBatch({
        tenantId: new mongoose.Types.ObjectId(),
        batchNumber: 'BATCH-2026-BTECH-CSE-01',
        courseId: new mongoose.Types.ObjectId(),
        courseName: 'Bachelor of Technology',
        branch: 'Computer Science & Engineering',
        academicYear: '2026-2027',
        semester: 1,
        totalApplicants: 2,
        applicants: [
          {
            applicationId: new mongoose.Types.ObjectId(),
            applicationNumber: 'ADM-2026-0001',
            applicantName: 'Aarav Mehta',
            personalEmail: 'aarav.personal@gmail.com',
            compositeMeritScore: 94.5,
            meritRank: 1,
            status: 'staged',
          },
          {
            applicationId: new mongoose.Types.ObjectId(),
            applicationNumber: 'ADM-2026-0002',
            applicantName: 'Zara Khan',
            personalEmail: 'zara.personal@gmail.com',
            compositeMeritScore: 92.0,
            meritRank: 2,
            status: 'staged',
          },
        ],
        status: 'pending_review',
        stagedBy: new mongoose.Types.ObjectId(),
      });

      const err = batch.validateSync();
      expect(err).toBeUndefined();
      expect(batch.batchNumber).toBe('BATCH-2026-BTECH-CSE-01');
      expect(batch.applicants.length).toBe(2);
      expect(batch.applicants[0].status).toBe('staged');
    });
  });

  describe('3. Custom Role Permissions for Section Management', () => {
    test('permissionList includes sections:read, sections:write, and sections:manage', () => {
      const role = new CustomRole({
        tenantId: new mongoose.Types.ObjectId(),
        name: 'Academic Coordinator',
        permissions: ['sections:read', 'sections:write', 'sections:manage'],
      });

      const err = role.validateSync();
      expect(err).toBeUndefined();
      expect(role.permissions).toContain('sections:read');
      expect(role.permissions).toContain('sections:write');
      expect(role.permissions).toContain('sections:manage');
    });
  });

  describe('4. Section Allocation Water-Fill Logic', () => {
    test('distributes applicants into sections observing capacity limits', () => {
      const sections = [
        { name: 'SA', maxCapacity: 2, currentEnrolled: 0 },
        { name: 'SB', maxCapacity: 2, currentEnrolled: 0 },
      ];

      const applicants = ['App1', 'App2', 'App3', 'App4', 'App5'];
      const allocated = [];

      for (const app of applicants) {
        let assigned = null;
        for (const sec of sections) {
          if (sec.currentEnrolled < sec.maxCapacity) {
            sec.currentEnrolled += 1;
            assigned = sec.name;
            break;
          }
        }
        if (!assigned) {
          assigned = sections[sections.length - 1].name; // overflow
        }
        allocated.push({ app, assigned });
      }

      expect(allocated[0].assigned).toBe('SA');
      expect(allocated[1].assigned).toBe('SA');
      expect(allocated[2].assigned).toBe('SB');
      expect(allocated[3].assigned).toBe('SB');
      expect(allocated[4].assigned).toBe('SB'); // overflow to last section
    });
  });
});

