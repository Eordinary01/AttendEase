const mongoose = require('mongoose');

const surveyCampaignSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    subtitle: {
      type: String,
      trim: true,
      default: 'Your feedback helps us continuously improve the campus experience.',
    },
    category: {
      type: String,
      enum: ['attendance', 'fee_payment', 'academic', 'campus_experience', 'general'],
      default: 'campus_experience',
    },
    targetRoles: {
      type: [String],
      default: ['student', 'teacher', 'parent'],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      default: null,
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

surveyCampaignSchema.index({ tenantId: 1, isActive: 1, createdAt: -1 });

module.exports = mongoose.model('SurveyCampaign', surveyCampaignSchema);
