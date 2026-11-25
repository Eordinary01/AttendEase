const mongoose = require('mongoose');

const slaCreditLedgerSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    claimReference: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['breach_credit', 'manual_adjustment', 'goodwill_credit'],
      default: 'breach_credit',
    },
    status: {
      type: String,
      enum: ['pending_review', 'approved', 'applied', 'rejected'],
      default: 'pending_review',
      index: true,
    },
    creditAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    creditPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    billingCycle: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SLAIncident',
      default: null,
    },
    measuredUptime: {
      type: Number,
      default: null,
    },
    claimedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    appliedAt: {
      type: Date,
      default: null,
    },
    reviewNotes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { timestamps: true }
);

slaCreditLedgerSchema.index({ tenantId: 1, createdAt: -1 });

module.exports = mongoose.model('SLACreditLedger', slaCreditLedgerSchema);
