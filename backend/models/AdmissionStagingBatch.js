const mongoose = require('mongoose');

const applicantManifestItemSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AdmissionApplication',
      required: true,
    },
    applicationNumber: {
      type: String,
      required: true,
    },
    applicantName: {
      type: String,
      required: true,
      trim: true,
    },
    personalEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      default: '',
    },
    compositeMeritScore: {
      type: Number,
      default: 0,
    },
    meritRank: {
      type: Number,
      default: null,
    },
    // Cohort Allocation Fields
    allocatedSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      default: null,
    },
    allocatedSectionName: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
    rollNo: {
      type: String,
      default: '',
      trim: true,
    },
    enrollmentNumber: {
      type: String,
      default: '',
      trim: true,
    },
    collegeEmail: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['staged', 'enrolled', 'failed'],
      default: 'staged',
    },
    errorReason: {
      type: String,
      default: null,
    },
  },
  { _id: true }
);

const admissionStagingBatchSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    batchNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    courseName: {
      type: String,
      required: true,
      trim: true,
    },
    branch: {
      type: String,
      required: true,
      trim: true,
    },
    academicYear: {
      type: String,
      required: true,
      trim: true,
      default: () => `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    },
    semester: {
      type: Number,
      default: 1,
      min: 1,
    },
    totalApplicants: {
      type: Number,
      required: true,
      min: 1,
    },
    enrolledCount: {
      type: Number,
      default: 0,
    },
    applicants: [applicantManifestItemSchema],
    status: {
      type: String,
      enum: ['pending_review', 'partially_enrolled', 'completed', 'cancelled'],
      default: 'pending_review',
      index: true,
    },
    stagedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    enrolledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    enrolledAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

admissionStagingBatchSchema.index({ tenantId: 1, batchNumber: 1 }, { unique: true });
admissionStagingBatchSchema.index({ tenantId: 1, status: 1 });

module.exports = mongoose.model('AdmissionStagingBatch', admissionStagingBatchSchema);

