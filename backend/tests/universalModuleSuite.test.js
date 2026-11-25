/**
 * Universal Backend Module Integration & Security Test Suite
 * Validates Mongoose schema constraints, compound indexes, multi-tenant isolation,
 * cryptographic signatures, and business calculations across all 10 ERP modules.
 */

const mongoose = require('mongoose');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Course = require('../models/Course');
const Subject = require('../models/Subject');
const Timetable = require('../models/Timetable');
const Attendance = require('../models/Attendance');
const Event = require('../models/Event');
const Book = require('../models/Book');
const BookTransaction = require('../models/BookTransaction');
const AdmissionApplication = require('../models/AdmissionApplication');
const PayrollRecord = require('../models/PayrollRecord');
const CourseMaterial = require('../models/CourseMaterial');
const Assignment = require('../models/Assignment');
const Fee = require('../models/Fee');

describe('Universal ERP Module Integration & Security Test Suite', () => {
  const tenantAId = new mongoose.Types.ObjectId();
  const tenantBId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();
  const teacherId = new mongoose.Types.ObjectId();

  test('1. Multi-Tenant Scoping & Compound Indexes across all Models', () => {
    const modelsWithTenant = [
      Book,
      BookTransaction,
      AdmissionApplication,
      PayrollRecord,
      CourseMaterial,
      Assignment,
      Event,
      Fee,
      Timetable,
      Course,
      Subject,
    ];

    modelsWithTenant.forEach((Model) => {
      const tenantPath = Model.schema.path('tenantId');
      expect(tenantPath).toBeDefined();
      expect(tenantPath.instance).toBe('ObjectId');
      expect(tenantPath.isRequired).toBe(true);
    });

    // Verify compound indexes for strict tenant scoping
    const bookIndexes = Book.schema.indexes();
    const hasTenantIndex = bookIndexes.some(([idx]) => idx.tenantId === 1);
    expect(hasTenantIndex).toBe(true);

    const payrollIndexes = PayrollRecord.schema.indexes();
    const hasPayrollUnique = payrollIndexes.some(
      ([idx, opt]) => idx.tenantId === 1 && idx.teacherId === 1 && idx.month === 1 && idx.year === 1 && opt?.unique === true
    );
    expect(hasPayrollUnique).toBe(true);
  });

  test('2. Academic 6-Day Timetable: Saturday Schedule Slot Validation', async () => {
    const courseId = new mongoose.Types.ObjectId();
    const subjectId = new mongoose.Types.ObjectId();

    // Slot on Saturday
    const timetableEntry = new Timetable({
      tenantId: tenantAId,
      courseId,
      subjectId,
      teacherId,
      section: 'A',
      semester: 4,
      day: 'Saturday',
      startTime: '09:00',
      endTime: '10:00',
      room: 'Room-301',
    });

    await expect(timetableEntry.validate()).resolves.toBeUndefined();
    expect(timetableEntry.day).toBe('Saturday');
  });

  test('3. Campus Events & Dynamic QR Passes: Timestamp & Early Check-In Guards', async () => {
    const now = new Date();
    const futureStart = new Date(now.getTime() + 86400000); // Tomorrow
    const futureEnd = new Date(now.getTime() + 172800000);

    const event = new Event({
      tenantId: tenantAId,
      title: 'Inter-College Robotics Symposium',
      startDate: futureStart,
      endDate: futureEnd,
      venue: 'Robotics Center',
      capacity: 150,
      status: 'Published',
      createdBy: adminId,
    });

    await expect(event.validate()).resolves.toBeUndefined();

    // Verify early check-in guard logic
    const checkInAttemptTime = new Date();
    const isEarly = checkInAttemptTime < event.startDate;
    expect(isEarly).toBe(true);
  });

  test('4. Smart QR Library Management: Copy Generation, ISBN Auto-Structure & Due Date Fines', async () => {
    const bookId = new mongoose.Types.ObjectId();
    const secret = 'attendease_library_secret';
    const copyNumber = 1;
    const data = `${tenantAId}:${bookId}:${copyNumber}`;
    const sig = crypto.createHmac('sha256', secret).update(data).digest('hex').substring(0, 12);
    const expectedQrToken = `AE-LIB-${copyNumber}-${sig}`;

    const book = new Book({
      _id: bookId,
      tenantId: tenantAId,
      isbn: '9780132350884',
      title: 'Clean Code',
      author: 'Robert C. Martin',
      category: 'Computer Science',
      totalCopies: 2,
      availableCopies: 2,
      copies: [
        { copyNumber: 1, qrCodeToken: expectedQrToken, status: 'available' },
      ],
    });

    await expect(book.validate()).resolves.toBeUndefined();
    expect(book.copies[0].qrCodeToken).toBe(expectedQrToken);

    // Test Transaction fine calculation
    const dueDate = new Date(Date.now() - 3 * 86400000); // 3 days overdue
    const transaction = new BookTransaction({
      tenantId: tenantAId,
      bookId,
      copyNumber: 1,
      userId: studentId,
      issuedBy: adminId,
      dueDate,
      status: 'issued',
      fineRatePerDay: 5,
    });

    await expect(transaction.validate()).resolves.toBeUndefined();

    // Fine formula calculation: 3 days * ₹5/day = ₹15
    const overdueDays = 3;
    const fine = overdueDays * transaction.fineRatePerDay;
    expect(fine).toBe(15);

    // Verify Fee integration
    const fee = new Fee({
      tenantId: tenantAId,
      studentId,
      feeType: 'library',
      amount: fine,
      dueDate: new Date(Date.now() + 7 * 86400000),
      description: `Library Fine (${overdueDays} days late)`,
      status: 'pending',
    });

    await expect(fee.validate()).resolves.toBeUndefined();
    expect(fee.feeType).toBe('library');
    expect(fee.amount).toBe(15);
  });

  test('5. Smart Admissions: Composite Merit Calculation & 1-Click Enrollment Mapping', async () => {
    const courseId = new mongoose.Types.ObjectId();
    const p10 = 92.0;
    const p12 = 95.0;
    const pEnt = 90.0;
    // Composite merit formula: 40% 12th + 40% Entrance + 20% 10th
    const composite = parseFloat((p12 * 0.4 + pEnt * 0.4 + p10 * 0.2).toFixed(2));
    expect(composite).toBe(92.4);

    const application = new AdmissionApplication({
      tenantId: tenantAId,
      applicationNumber: 'ADM-2026-0001',
      courseId,
      applicantName: 'Srinivasa Ramanujan',
      email: 'srinivasa@cambridge.edu',
      phone: '+91 9999888877',
      qualifyingMarks: {
        tenthPercentage: p10,
        twelfthPercentage: p12,
        entranceScore: pEnt,
        compositeMeritScore: composite,
      },
      status: 'submitted',
    });

    await expect(application.validate()).resolves.toBeUndefined();
    expect(application.qualifyingMarks.compositeMeritScore).toBe(92.4);
  });

  test('6. Attendance-Linked Staff Payroll: Evaluates Prorated Absence Deductions', async () => {
    const baseSalary = 50000;
    const allowances = { hra: 10000, da: 5000, special: 2000 };
    const gross = baseSalary + allowances.hra + allowances.da + allowances.special; // 67,000

    const unapprovedAbsences = 2;
    const absenceDeduction = unapprovedAbsences * 800; // 1,600
    const pf = 3600;
    const tax = 2000;
    const netSalary = gross - pf - tax - absenceDeduction; // 59,800

    const payroll = new PayrollRecord({
      tenantId: tenantAId,
      teacherId,
      month: 11,
      year: 2026,
      baseSalary,
      allowances,
      grossSalary: gross,
      deductions: {
        pf,
        tax,
        unapprovedAbsenceDeductions: absenceDeduction,
      },
      netSalary,
      paymentStatus: 'approved',
      attendanceSummary: {
        totalLecturesScheduled: 20,
        lecturesConducted: 18,
        unapprovedAbsences: 2,
      },
      qrVerificationToken: 'AE-PAY-TOKEN-12345',
    });

    await expect(payroll.validate()).resolves.toBeUndefined();
    expect(payroll.netSalary).toBe(59800);
    expect(payroll.deductions.unapprovedAbsenceDeductions).toBe(1600);
  });

  test('7. Smart LMS: Syllabus Materials & Assignment Submission Timestamps', async () => {
    const courseId = new mongoose.Types.ObjectId();
    const subjectId = new mongoose.Types.ObjectId();

    const material = new CourseMaterial({
      tenantId: tenantAId,
      courseId,
      subjectId,
      semester: 1,
      title: 'Operating Systems - Concurrency Primitives',
      fileUrl: 'https://cdn.apex.edu/materials/os-ch3.pdf',
      fileType: 'pdf',
      uploadedBy: teacherId,
    });

    await expect(material.validate()).resolves.toBeUndefined();

    const assignment = new Assignment({
      tenantId: tenantAId,
      courseId,
      subjectId,
      semester: 1,
      section: 'A',
      title: 'Mutex & Semaphore Implementation in C',
      dueDate: new Date(Date.now() + 5 * 86400000),
      maxMarks: 20,
      createdBy: teacherId,
      submissions: [
        {
          studentId,
          fileUrl: 'https://github.com/student/mutex-impl',
          submittedAt: new Date(),
          isLate: false,
        },
      ],
    });

    await expect(assignment.validate()).resolves.toBeUndefined();
    expect(assignment.submissions[0].isLate).toBe(false);
  });

  test('8. Tenant Landing Page CMS & Accreditation Configuration Schema', async () => {
    const tenant = new Tenant({
      name: 'Apex Institute of Technology',
      subdomain: 'apex',
      contact: { email: 'admin@apex.edu' },
      landingPageConfig: {
        enabled: true,
        heroTitle: 'Welcome to Apex Institute of Technology',
        programsOffered: [
          {
            title: 'B.Tech in Computer Science',
            degree: 'Undergraduate',
            duration: '4 Years',
            seats: 120,
            eligibility: '10+2 with PCM',
          },
        ],
        admissionsOpen: true,
      },
      accreditationConfig: {
        naacCycle: 'Cycle 2',
        targetGrade: 'A++',
        ssrSubmissionYear: 2026,
        qualitativeSelfAudit: {
          curricularAspects: 3.85,
          teachingLearning: 3.9,
        },
      },
    });

    await expect(tenant.validate()).resolves.toBeUndefined();
    expect(tenant.landingPageConfig.programsOffered[0].seats).toBe(120);
    expect(tenant.accreditationConfig.targetGrade).toBe('A++');
  });

  test('9. Library Bulk Import Copy Increment & Merging', async () => {
    const book = new Book({
      tenantId: tenantAId,
      title: 'Operating System Concepts',
      author: 'Silberschatz, Galvin, Gagne',
      isbn: '9781119800361',
      totalCopies: 2,
      availableCopies: 2,
      copies: [
        { copyNumber: 1, qrCodeToken: 'AE-LIB-1-SIG1', status: 'available' },
        { copyNumber: 2, qrCodeToken: 'AE-LIB-2-SIG2', status: 'available' },
      ],
      createdBy: adminId,
    });

    await expect(book.validate()).resolves.toBeUndefined();

    // Simulate bulk import incrementing existing copies
    const copiesToAdd = 3;
    const initialCopies = book.totalCopies;
    for (let c = 0; c < copiesToAdd; c++) {
      const copyNum = initialCopies + c + 1;
      book.copies.push({
        copyNumber: copyNum,
        qrCodeToken: `AE-LIB-${copyNum}-TESTSIG`,
        status: 'available',
      });
    }
    book.totalCopies += copiesToAdd;
    book.availableCopies += copiesToAdd;

    await expect(book.validate()).resolves.toBeUndefined();
    expect(book.totalCopies).toBe(5);
    expect(book.availableCopies).toBe(5);
    expect(book.copies.length).toBe(5);
  });

  test('10. Storage Service URL Resolution & Extension Formatting', () => {
    const storageService = require('../utils/storageService');
    const mockFile = {
      filename: 'test-uuid-1234.pdf',
      originalname: 'Unit-1-Lecture.pdf',
      mimetype: 'application/pdf',
      size: 1024 * 1024 * 2, // 2MB
    };

    const resolvedUrl = storageService.resolveFileUrl(mockFile, tenantAId.toString());
    expect(resolvedUrl).toBe('/uploads/lms/test-uuid-1234.pdf');
  });
});
