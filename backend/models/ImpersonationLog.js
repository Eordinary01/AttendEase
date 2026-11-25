const mongoose = require('mongoose');

const impersonationLogSchema = new mongoose.Schema(
  {
    superAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    superAdminEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    targetTenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true
    },
    targetTenantName: {
      type: String,
      default: ''
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true
    },
    action: {
      type: String,
      enum: ['START_IMPERSONATION', 'END_IMPERSONATION', 'ACCESS_RESOURCE', 'MUTATION', 'TENANT_SWITCH'],
      default: 'START_IMPERSONATION',
      required: true
    },
    path: String,
    method: String,
    ipAddress: String,
    userAgent: String,
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

impersonationLogSchema.index({ targetTenantId: 1, createdAt: -1 });
impersonationLogSchema.index({ superAdminId: 1, createdAt: -1 });

module.exports = mongoose.model('ImpersonationLog', impersonationLogSchema);
