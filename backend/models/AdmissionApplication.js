const mongoose = require('mongoose');

const admissionApplicationSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    applicationNumber: {
      type: String,
      required: true,
      trim: true,
    },
    academicYear: {
      type: String,
      default: '2026-2027',
      trim: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    branch: {
      type: String,
      trim: true,
      default: '',
    },
    applicantName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other'],
      default: 'male',
    },
    dob: {
      type: Date,
      default: null,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
    },
    qualifyingMarks: {
      tenthPercentage: { type: Number, default: 0 },
      twelfthPercentage: { type: Number, default: 0 },
      entranceScore: { type: Number, default: 0 },
      compositeMeritScore: { type: Number, default: 0, index: true },
    },
    documents: [
      {
        name: { type: String, trim: true },
        url: { type: String, trim: true },
      },
    ],
    status: {
      type: String,
      enum: ['submitted', 'shortlisted', 'admitted', 'rejected'],
      default: 'submitted',
      index: true,
    },
    meritRank: {
      type: Number,
      default: 0,
      index: true,
    },
    admittedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewNotes: {
      type: String,
      trim: true,
      default: '',
    },
    customFields: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: () => new Map(),
    },
  },
  { timestamps: true }
);

admissionApplicationSchema.index({ tenantId: 1, applicationNumber: 1 }, { unique: true });
admissionApplicationSchema.index({ tenantId: 1, courseId: 1, status: 1 });
admissionApplicationSchema.index({ tenantId: 1, 'qualifyingMarks.compositeMeritScore': -1 });

module.exports = mongoose.model('AdmissionApplication', admissionApplicationSchema);

