// backend/models/EmailSequence.js
// Multi-step Automated Email & SMS Drip Sequencing Engine
const mongoose = require('mongoose');

const SequenceStepSchema = new mongoose.Schema({
  stepNumber: {
    type: Number,
    required: true,
  },
  delayDays: {
    type: Number,
    default: 0, // days after previous step
    min: 0,
  },
  delayHours: {
    type: Number,
    default: 0,
    min: 0,
  },
  channel: {
    type: String,
    enum: ['email', 'sms', 'both'],
    default: 'email',
  },
  subject: {
    type: String,
    required: true,
    trim: true,
  },
  templateBody: {
    type: String,
    required: true,
  },
  callToActionUrl: {
    type: String,
    trim: true,
  },
  callToActionText: {
    type: String,
    trim: true,
    default: 'View Details',
  },
}, { _id: true });

const StepExecutionLogSchema = new mongoose.Schema({
  stepNumber: { type: Number, required: true },
  dispatchedAt: { type: Date, default: Date.now },
  channel: { type: String, default: 'email' },
  status: {
    type: String,
    enum: ['sent', 'delivered', 'opened', 'clicked', 'failed'],
    default: 'sent',
  },
  error: { type: String },
}, { _id: false });

const SequenceEnrollmentSchema = new mongoose.Schema({
  recipientEmail: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  recipientName: {
    type: String,
    trim: true,
  },
  recipientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  currentStep: {
    type: Number,
    default: 0,
  },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed', 'paused', 'unsubscribed'],
    default: 'pending',
  },
  enrolledAt: {
    type: Date,
    default: Date.now,
  },
  lastExecutedAt: {
    type: Date,
  },
  nextExecutionAt: {
    type: Date,
  },
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {},
  },
  stepHistory: [StepExecutionLogSchema],
}, { _id: true });

const EmailSequenceSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    triggerType: {
      type: String,
      enum: ['attendance_low', 'fee_due', 'trial_ending', 'trial_start', 'manual'],
      default: 'manual',
      index: true,
    },
    triggerConditions: {
      minAttendancePercentage: { type: Number, default: 75 },
      daysBeforeDue: { type: Number, default: 3 },
      daysBeforeTrialEnd: { type: Number, default: 2 },
    },
    channel: {
      type: String,
      enum: ['email', 'sms', 'both'],
      default: 'email',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    steps: {
      type: [SequenceStepSchema],
      default: [],
    },
    enrollments: {
      type: [SequenceEnrollmentSchema],
      default: [],
    },
    stats: {
      totalEnrolled: { type: Number, default: 0 },
      totalSent: { type: Number, default: 0 },
      totalDelivered: { type: Number, default: 0 },
      totalOpened: { type: Number, default: 0 },
      totalClicked: { type: Number, default: 0 },
      totalCompleted: { type: Number, default: 0 },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

EmailSequenceSchema.index({ tenantId: 1, triggerType: 1, isActive: 1 });

module.exports = mongoose.model('EmailSequence', EmailSequenceSchema);
