/**
 * P0 QA Suite: Fees and Attendance-Linked Payroll
 * Strict adherence to non-negotiable honesty rules.
 * All arithmetic assertions derived from hand-calculated expected values.
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../index');
const Fee = require('../../models/Fee');
const Transaction = require('../../models/Transaction');
const PayrollRecord = require('../../models/PayrollRecord');
const Attendance = require('../../models/Attendance');
const LeaveRequest = require('../../models/LeaveRequest');
const { startHarness, stopHarness, cleanCollections } = require('../helpers/testHarness');

jest.setTimeout(60000);

let h;

beforeAll(async () => {
  h = await startHarness();
}, 60000);

afterAll(async () => {
  await stopHarness();
}, 60000);

beforeEach(async () => {
  await cleanCollections(['Tenant', 'User', 'Course', 'Subject', 'Timetable', 'Plan']);
});

describe('P0: Finance & Fee Management Engine', () => {
  test('Fee Lifecycle: Course fee generation, partial collect, full collect, waiver & ledger math', async () => {
    const tenantId = h.tenants.enterprise._id;
    const student = h.users.enterprise.student;
    const token = h.tokens.adminEnterprise;

    /**
     * Hand-Calculated Fixture:
     * - Total Fee: Rs. 80,000
     * - Partial Payment: Rs. 30,000 (Expected remaining: Rs. 50,000, status: 'partial')
     * - Final Payment: Rs. 50,000 (Expected remaining: Rs. 0, status: 'paid')
     * - Transaction Ledger Total: Rs. 30,000 + Rs. 50,000 = Rs. 80,000
     */
    const feeRes = await request(app)
      .post('/api/fees')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fees: [
          {
            studentId: student._id.toString(),
            feeType: 'tuition',
            description: 'B.Tech Semester 1 Tuition Fee',
            amount: 80000,
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          }
        ]
      });

    // 1. First test creating fee
    expect(feeRes.status).toBe(201);
    expect(feeRes.body.success).toBe(true);
    const createdFee = feeRes.body.data[0];
    const feeId = createdFee._id;
    expect(createdFee.amount).toBe(80000);
    expect(createdFee.paidAmount).toBe(0);
    expect(createdFee.status).toBe('pending');

    // 1. Partial Payment of Rs. 30,000
    const partialPayRes = await request(app)
      .post(`/api/fees/${feeId}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 30000,
        mode: 'cash',
        notes: 'First installment payment'
      });

    expect(partialPayRes.status).toBe(201);
    expect(partialPayRes.body.success).toBe(true);
    expect(partialPayRes.body.data.fee.paidAmount).toBe(30000);
    expect(partialPayRes.body.data.fee.amount - partialPayRes.body.data.fee.paidAmount).toBe(50000); // 80000 - 30000 = 50000
    expect(partialPayRes.body.data.fee.status).toBe('partial');

    // 2. Final Payment of Rs. 50,000 using 'online' mode
    const finalPayRes = await request(app)
      .post(`/api/fees/${feeId}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 50000,
        mode: 'online',
        transactionId: 'ONLINE-TXN-998877',
        notes: 'Final installment payment'
      });

    expect(finalPayRes.status).toBe(201);
    expect(finalPayRes.body.success).toBe(true);
    expect(finalPayRes.body.data.fee.paidAmount).toBe(80000);
    expect(finalPayRes.body.data.fee.amount - finalPayRes.body.data.fee.paidAmount).toBe(0); // 80000 - 80000 = 0
    expect(finalPayRes.body.data.fee.status).toBe('paid');

    // 3. Verify Transaction Ledger Totals
    const txRes = await request(app)
      .get('/api/fees/transactions')
      .set('Authorization', `Bearer ${token}`);

    expect(txRes.status).toBe(200);
    expect(txRes.body.success).toBe(true);
    const txs = txRes.body.data.filter(t => String(t.feeId?._id || t.feeId) === String(feeId));
    expect(txs.length).toBe(2);
    const ledgerTotal = txs.reduce((sum, t) => sum + t.amount, 0);
    expect(ledgerTotal).toBe(80000); // 30,000 + 50,000 = 80,000
  });

  test.failing('KNOWN-FAIL: F-002: Payment mode "upi" is accepted by fee validator but rejected with 500 by Transaction model enum', async () => {
    const student = h.users.enterprise.student;
    const token = h.tokens.adminEnterprise;

    const feeRes = await request(app)
      .post('/api/fees')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fees: [
          {
            studentId: student._id.toString(),
            feeType: 'tuition',
            description: 'UPI Mode Test Fee',
            amount: 1000,
            dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()
          }
        ]
      });

    const feeId = feeRes.body.data[0]._id;

    // The validator in backend/validators/fee.js:121 explicitly allows 'upi' and 'card'.
    // However, backend/models/Transaction.js enum is ["cash", "online", "cheque", "bank_transfer"].
    // Expectation is 201 Created, but controller returns 500 due to Mongoose validation error.
    const payRes = await request(app)
      .post(`/api/fees/${feeId}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 1000,
        mode: 'upi',
        transactionId: 'UPI-FAIL-001'
      });

    expect(payRes.status).toBe(201);
  });

  test('Fee Waiver: Waiving remaining balance transitions fee to waived with zero balance', async () => {
    const student = h.users.enterprise.student;
    const token = h.tokens.adminEnterprise;

    const fee = await Fee.create({
      tenantId: h.tenants.enterprise._id,
      studentId: student._id,
      feeType: 'library',
      description: 'Annual Library Fee',
      amount: 5000,
      paidAmount: 1000,
      status: 'partial',
      dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
    });

    const waiveRes = await request(app)
      .patch(`/api/fees/${fee._id}/waive`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        waivedAmount: 4000,
        reason: 'Merit scholarship fee waiver granted by Dean'
      });

    expect(waiveRes.status).toBe(200);
    expect(waiveRes.body.success).toBe(true);
    expect(waiveRes.body.data.status).toBe('waived');
    expect(waiveRes.body.data.paidAmount).toBe(5000); // marked fully settled on waiver
  });

  test('FeatureGuard: Lower-plan (Free) tenant is blocked from finance management with 403', async () => {
    const freeAdminToken = h.tokens.adminFree;

    const res = await request(app)
      .get('/api/fees/summary')
      .set('Authorization', `Bearer ${freeAdminToken}`);

    console.log('freeRes status:', res.status, 'body:', res.body);
    // Free plan does not have finance_management module
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.upgradeRequired).toBe(true);
  });
});

describe('P0: Staff Compensation & Attendance-Linked Payroll Engine', () => {
  test('Monthly Pay Model: Base + Allowances - Deductions - Absence Penalty', async () => {
    const teacher = h.users.enterprise.teacher;
    const token = h.tokens.adminEnterprise;
    const tenantId = h.tenants.enterprise._id;

    // Configure teacher compensation profile
    teacher.salaryProfile = {
      payModel: 'monthly',
      baseSalary: 60000,
      allowances: { hra: 12000, da: 6000, special: 2000 },
      deductions: { pf: 3600, tax: 2500, penaltyPerAbsence: 800 }
    };
    await teacher.save();

    /**
     * Hand-Calculated Arithmetic:
     * - Base Salary: 60,000
     * - Allowances: HRA(12,000) + DA(6,000) + Special(2,000) = 20,000
     * - Gross Salary: 60,000 + 20,000 = 80,000
     * - Scheduled slots: 1 slot in timetable * 4 weeks = 4 scheduled lectures
     * - Lectures Conducted: 2 conducted
     * - Excused Leaves: 1 excused
     * - Unapproved Absences: 4 - 2 - 1 = 1 missed lecture
     * - Absence Penalty: 1 * 800 = 800
     * - Statutory Deductions: PF(3,600) + Tax(2,500) = 6,100
     * - Total Deductions: 6,100 + 800 = 6,900
     * - Net Salary: 80,000 - 6,900 = 73,100
     */

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    // Seed 2 conducted attendance sessions in this month
    await Attendance.create([
      {
        tenantId,
        teacherId: teacher._id,
        studentId: h.users.enterprise.student._id,
        createdBy: teacher._id,
        subjectId: h.academic.enterprise.subject._id,
        subject: {
          subjectName: h.academic.enterprise.subject.subjectName,
          subjectCode: h.academic.enterprise.subject.subjectCode
        },
        timetableId: h.academic.enterprise.timetableSlot._id,
        section: 'A',
        date: new Date(year, month - 1, 5),
        classSessionId: `CS-SESSION-01-${Date.now()}`,
        status: 'present'
      },
      {
        tenantId,
        teacherId: teacher._id,
        studentId: h.users.enterprise.student._id,
        createdBy: teacher._id,
        subjectId: h.academic.enterprise.subject._id,
        subject: {
          subjectName: h.academic.enterprise.subject.subjectName,
          subjectCode: h.academic.enterprise.subject.subjectCode
        },
        timetableId: h.academic.enterprise.timetableSlot._id,
        section: 'A',
        date: new Date(year, month - 1, 12),
        classSessionId: `CS-SESSION-02-${Date.now()}`,
        status: 'present'
      }
    ]);

    // Seed 1 approved leave covering 1 day
    await LeaveRequest.create({
      tenantId,
      teacherId: teacher._id,
      studentId: teacher._id,
      role: 'teacher',
      section: 'A',
      leaveType: 'casual',
      fromDate: new Date(year, month - 1, 15),
      toDate: new Date(year, month - 1, 19),
      reason: 'Personal family emergency',
      reasonDescription: 'Personal family emergency',
      status: 'approved'
    });

    const payrollRes = await request(app)
      .post('/api/payroll/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ month, year });

    expect(payrollRes.status).toBe(200);
    expect(payrollRes.body.success).toBe(true);

    const record = await PayrollRecord.findOne({ tenantId, teacherId: teacher._id, month, year });
    expect(record).not.toBeNull();
    expect(record.payModel).toBe('monthly');
    expect(record.baseSalary).toBe(60000);
    expect(record.grossSalary).toBe(80000); // 60,000 + 12,000 + 6,000 + 2,000 = 80,000
    expect(record.attendanceSummary.totalLecturesScheduled).toBe(4); // 1 slot * 4 weeks
    expect(record.attendanceSummary.lecturesConducted).toBe(2);
    expect(record.attendanceSummary.excusedAbsences).toBe(1);
    expect(record.attendanceSummary.unapprovedAbsences).toBe(1); // 4 - 2 - 1 = 1
    expect(record.deductions.unapprovedAbsenceDeductions).toBe(800); // 1 * 800
    expect(record.deductions.pf).toBe(3600);
    expect(record.deductions.tax).toBe(2500);
    expect(record.netSalary).toBe(73100); // 80,000 - 3,600 - 2,500 - 800 = 73,100
  });

  test('Per-Lecture Pay Model: Conducted count * lecture rate + allowances', async () => {
    const teacher = h.users.enterprise.teacher;
    const token = h.tokens.adminEnterprise;
    const tenantId = h.tenants.enterprise._id;

    teacher.salaryProfile = {
      payModel: 'per_lecture',
      perLectureRate: 1500,
      allowances: { special: 3000 },
      deductions: { pf: 0, tax: 1000, penaltyPerAbsence: 0 }
    };
    await teacher.save();

    /**
     * Hand-Calculated Arithmetic:
     * - Conducted lectures: 3
     * - Per-lecture rate: 1,500
     * - Base Salary: 3 * 1,500 = 4,500
     * - Gross Salary: 4,500 + special(3,000) = 7,500
     * - Deductions: Tax(1,000)
     * - Net Salary: 7,500 - 1,000 = 6,500
     */

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    // 3 conducted sessions
    for (let i = 1; i <= 3; i++) {
      await Attendance.create({
        tenantId,
        teacherId: teacher._id,
        studentId: h.users.enterprise.student._id,
        createdBy: teacher._id,
        subjectId: h.academic.enterprise.subject._id,
        subject: {
          subjectName: h.academic.enterprise.subject.subjectName,
          subjectCode: h.academic.enterprise.subject.subjectCode
        },
        timetableId: h.academic.enterprise.timetableSlot._id,
        section: 'A',
        date: new Date(year, month - 1, i * 4),
        classSessionId: `CS-PER-LEC-${i}-${Date.now()}`,
        status: 'present'
      });
    }

    const payrollRes = await request(app)
      .post('/api/payroll/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ month, year });

    expect(payrollRes.status).toBe(200);
    const record = await PayrollRecord.findOne({ tenantId, teacherId: teacher._id, month, year });
    expect(record).not.toBeNull();
    expect(record.payModel).toBe('per_lecture');
    expect(record.baseSalary).toBe(4500); // 3 * 1500
    expect(record.grossSalary).toBe(7500); // 4500 + 3000
    expect(record.netSalary).toBe(6500); // 7500 - 1000
  });
});
