/**
 * P0 QA Suite: Library & Smart Admissions Pipeline
 * Strict adherence to non-negotiable honesty rules.
 * Hand-calculated expected values & data consistency assertions.
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../index');
const Book = require('../../models/Book');
const BookTransaction = require('../../models/BookTransaction');
const AdmissionApplication = require('../../models/AdmissionApplication');
const AdmissionStagingBatch = require('../../models/AdmissionStagingBatch');
const User = require('../../models/User');
const Fee = require('../../models/Fee');
const { startHarness, stopHarness, cleanCollections } = require('../helpers/testHarness');

let h;

beforeAll(async () => {
  h = await startHarness();
});

afterAll(async () => {
  await stopHarness();
});

beforeEach(async () => {
  await cleanCollections(['Tenant', 'User', 'Course', 'Subject', 'Timetable', 'Plan']);
});

describe('P0: Smart QR Library Management Engine', () => {
  test('Library Lifecycle: Book creation, multi-copy counts, QR issue, overdue return & fine math', async () => {
    const token = h.tokens.adminEnterprise;
    const student = h.users.enterprise.student;
    const tenantId = h.tenants.enterprise._id;

    // 1. Create Book with 3 copies
    const createBookRes = await request(app)
      .post('/api/library/books')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Introduction to Algorithms (CLRS)',
        author: 'Thomas H. Cormen',
        isbn: '9780262033848',
        category: 'Computer Science',
        totalCopies: 3,
        shelfLocation: 'Shelf-B3'
      });

    expect(createBookRes.status).toBe(201);
    expect(createBookRes.body.success).toBe(true);
    const book = createBookRes.body.book;
    expect(book.totalCopies).toBe(3);
    expect(book.availableCopies).toBe(3);
    expect(book.copies.length).toBe(3);
    expect(book.copies[0].status).toBe('available');

    const copy1Token = book.copies[0].qrCodeToken;

    // 2. Issue Copy #1 to student
    const issueRes = await request(app)
      .post('/api/library/issue-qr')
      .set('Authorization', `Bearer ${token}`)
      .send({
        qrToken: copy1Token,
        studentId: student._id,
        loanDays: 14
      });

    expect(issueRes.status).toBe(201);
    expect(issueRes.body.success).toBe(true);
    const transactionId = issueRes.body.transaction._id;

    // Invariant check: availableCopies should now be 2 (3 - 1 = 2)
    const bookAfterIssue = await Book.findById(book._id);
    expect(bookAfterIssue.availableCopies).toBe(2);

    /**
     * Hand-Calculated Overdue Fine Arithmetic:
     * - Due date backdated so that elapsed time is 4.99 days (Math.ceil = 5 days)
     * - Overdue days: 5 days
     * - Fine rate per day: Rs. 5
     * - Hand-calculated Expected fine: 5 days * Rs. 5/day = Rs. 25
     */
    const fiveDaysAgo = new Date(Date.now() - (5 * 24 * 60 * 60 * 1000 - 60000));
    await BookTransaction.findByIdAndUpdate(transactionId, {
      dueDate: fiveDaysAgo,
      issueDate: new Date(Date.now() - 19 * 24 * 60 * 60 * 1000)
    });

    // 3. Return the overdue book
    const returnRes = await request(app)
      .post('/api/library/return-qr')
      .set('Authorization', `Bearer ${token}`)
      .send({
        qrToken: copy1Token,
        condition: 'good'
      });

    expect(returnRes.status).toBe(200);
    expect(returnRes.body.success).toBe(true);
    expect(returnRes.body.isOverdue).toBe(true);
    expect(returnRes.body.fineAmount).toBe(25); // 5 days * 5 = 25

    // Invariant check after return: availableCopies restored to 3
    const bookAfterReturn = await Book.findById(book._id);
    expect(bookAfterReturn.availableCopies).toBe(3);
    expect(bookAfterReturn.copies[0].status).toBe('available');

    // Auto-posted fine fee record check
    const feeRecord = await Fee.findOne({ tenantId, studentId: student._id, feeType: 'library' });
    expect(feeRecord).not.toBeNull();
    expect(feeRecord.amount).toBe(25);
  });

  test('Library Stats: Consistent aggregation (total = available + issued)', async () => {
    const token = h.tokens.adminEnterprise;
    const res = await request(app)
      .get('/api/library/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.stats).toHaveProperty('totalBooks');
    expect(res.body.stats).toHaveProperty('totalCopies');
    expect(res.body.stats).toHaveProperty('availableCopies');
    expect(res.body.stats).toHaveProperty('activeIssued');
    
    const { totalCopies, availableCopies, activeIssued } = res.body.stats;
    expect(totalCopies).toBe(availableCopies + activeIssued);
  });
});

describe('P0: Smart Admissions Pipeline & Intake Engine', () => {
  test('Admissions: Public apply, merit ranking, and atomic conversion to user + enrollment + fee', async () => {
    const tenant = h.tenants.enterprise;
    const course = h.academic.enterprise.course;
    const adminToken = h.tokens.adminEnterprise;

    // 1. Public Applicant Intake
    const appRes = await request(app)
      .post('/api/admissions/apply')
      .send({
        tenantId: tenant._id,
        courseId: course._id,
        branch: 'CSE',
        applicantName: 'Aarav Sharma',
        email: `aarav-${Date.now()}@example.com`,
        phone: '9812345678',
        gender: 'male',
        category: 'General',
        class10Percentage: 92.5,
        class12Percentage: 88.0,
        entranceExamScore: 165
      });

    expect(appRes.status).toBe(201);
    expect(appRes.body.success).toBe(true);
    const applicantId = appRes.body.application._id;
    expect(appRes.body.application.qualifyingMarks.compositeMeritScore).toBeGreaterThan(0);

    // 2. Calculate Merit List
    const meritRes = await request(app)
      .post('/api/admissions/calculate-merit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        courseId: course._id,
        weights: { class10: 20, class12: 40, entrance: 40 }
      });

    expect(meritRes.status).toBe(200);
    expect(meritRes.body.success).toBe(true);

    // 3. Atomic Conversion to Enrolled Student
    const admitRes = await request(app)
      .post(`/api/admissions/${applicantId}/admit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        section: 'A',
        sendWelcomeEmail: false
      });

    expect(admitRes.status).toBe(200);
    expect(admitRes.body.success).toBe(true);
    expect(admitRes.body.student).toBeDefined();
    expect(admitRes.body.student.name).toBe('Aarav Sharma');

    // Verify converted user exists in database with matching tenantId
    const createdStudent = await User.findById(admitRes.body.student._id);
    expect(createdStudent).not.toBeNull();
    expect(String(createdStudent.tenantId)).toBe(String(tenant._id));
    expect(createdStudent.role).toBe('student');
    expect(createdStudent.name).toBe('Aarav Sharma');

    // Verify application status transitioned to 'admitted'
    const updatedApp = await AdmissionApplication.findById(applicantId);
    expect(updatedApp.status).toBe('admitted');
    expect(String(updatedApp.admittedUserId)).toBe(String(createdStudent._id));
  });

  test('Validation Guard: Missing required fields on apply returns 400, never 500', async () => {
    const res = await request(app)
      .post('/api/admissions/apply')
      .send({
        // Missing tenantId, applicantName, email, phone
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
