const mongoose = require('mongoose');

const emailLogSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      default: null,
      index: true,
    },
    to: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    template: {
      type: String,
      default: 'custom',
      index: true,
    },
    status: {
      type: String,
      enum: [
        'queued',
        'sent',
        'delivered',
        'opened',
        'clicked',
        'bounced',
        'failed',
        'complaint',
        'unsubscribed',
      ],
      default: 'sent',
      index: true,
    },
    provider: {
      type: String,
      enum: ['brevo', 'smtp', 'mock', 'dev'],
      default: 'dev',
    },
    messageId: {
      type: String,
      sparse: true,
      index: true,
    },
    error: {
      type: String,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    sentAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    openedAt: {
      type: Date,
      default: null,
    },
    clickedAt: {
      type: Date,
      default: null,
    },
    bouncedAt: {
      type: Date,
      default: null,
    },
    unsubscribedAt: {
      type: Date,
      default: null,
    },
    attempts: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

emailLogSchema.index({ tenantId: 1, sentAt: -1 });
emailLogSchema.index({ to: 1, sentAt: -1 });

module.exports = mongoose.model('EmailLog', emailLogSchema);
