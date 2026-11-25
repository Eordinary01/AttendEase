const mongoose = require('mongoose');

const institutionalIdentitySchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    enrollmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Enrollment',
      default: null,
    },
    admissionApplicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AdmissionApplication',
      default: null,
    },
    entityType: {
      type: String,
      enum: ['student', 'faculty', 'staff'],
      required: true,
      default: 'student',
    },

    // Dual Email Identification
    collegeEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    personalEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    // Provider Details
    provider: {
      type: String,
      enum: ['simulated', 'google_workspace', 'microsoft_365'],
      required: true,
      default: 'simulated',
    },
    isSimulated: {
      type: Boolean,
      default: false,
      index: true,
    },
    externalUserId: {
      type: String,
      default: null,
      trim: true,
    },

    // Provisioning Status & State Machine
    provisioningStatus: {
      type: String,
      enum: ['pending', 'provisioned', 'failed', 'suspended', 'deprovisioned'],
      default: 'pending',
      index: true,
    },
    provisioningStep: {
      type: String,
      enum: ['generated', 'reserved', 'requested', 'created', 'enabled', 'mailbox_ready'],
      default: 'generated',
    },

    // Operational Tracking & Diagnostics
    lastSyncAt: {
      type: Date,
      default: null,
    },
    lastError: {
      code: { type: String, default: null },
      message: { type: String, default: null },
      timestamp: { type: Date, default: null },
      attemptCount: { type: Number, default: 0 },
    },
    operationHistory: [
      {
        action: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        status: { type: String, enum: ['success', 'failure', 'pending'], default: 'success' },
        details: { type: mongoose.Schema.Types.Mixed, default: {} },
        operatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      },
    ],
  },
  { timestamps: true }
);

// Tenant-scoped uniqueness
institutionalIdentitySchema.index({ tenantId: 1, collegeEmail: 1 }, { unique: true });
institutionalIdentitySchema.index({ tenantId: 1, userId: 1 }, { unique: true });
institutionalIdentitySchema.index({ tenantId: 1, entityType: 1, provisioningStatus: 1 });

module.exports = mongoose.model('InstitutionalIdentity', institutionalIdentitySchema);

