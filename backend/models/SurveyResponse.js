const mongoose = require('mongoose');

const surveyResponseSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true
    },
    surveyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurveyCampaign',
      index: true
    },
    category: {
      type: String,
      enum: ['attendance', 'fee_payment', 'academic', 'campus_experience', 'general'],
      default: 'general',
      required: true
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      required: true
    },
    npsScore: {
      type: Number,
      min: 0,
      max: 10
    },
    feedback: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

surveyResponseSchema.index({ tenantId: 1, category: 1, createdAt: -1 });

module.exports = mongoose.model('SurveyResponse', surveyResponseSchema);
