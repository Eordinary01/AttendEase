const mongoose = require('mongoose');

const payrollRecordSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: true,
    },
    payModel: {
      type: String,
      enum: ['monthly', 'per_lecture'],
      default: 'monthly',
    },
    perLectureRate: {
      type: Number,
      default: 1200,
    },
    baseSalary: {
      type: Number,
      required: true,
      default: 50000,
    },
    allowances: {
      hra: { type: Number, default: 10000 },
      da: { type: Number, default: 5000 },
      special: { type: Number, default: 0 },
    },
    grossSalary: {
      type: Number,
      required: true,
    },
    deductions: {
      pf: { type: Number, default: 3600 },
      tax: { type: Number, default: 2000 },
      unapprovedAbsenceDeductions: { type: Number, default: 0 },
    },
    netSalary: {
      type: Number,
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['draft', 'approved', 'paid'],
      default: 'draft',
      index: true,
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    attendanceSummary: {
      totalLecturesScheduled: { type: Number, default: 0 },
      lecturesConducted: { type: Number, default: 0 },
      excusedAbsences: { type: Number, default: 0 },
      unapprovedAbsences: { type: Number, default: 0 },
      biometricPunchDays: { type: Number, default: 0 },
      quorumVerifiedLectures: { type: Number, default: 0 },
    },
    qrVerificationToken: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

payrollRecordSchema.index({ tenantId: 1, teacherId: 1, month: 1, year: 1 }, { unique: true });
payrollRecordSchema.index({ tenantId: 1, paymentStatus: 1 });

module.exports = mongoose.model('PayrollRecord', payrollRecordSchema);

