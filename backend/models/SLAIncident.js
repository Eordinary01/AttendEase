const mongoose = require('mongoose');

const SLAIncidentSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      default: null, // null means platform-wide outage affecting all tenants
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['investigating', 'identified', 'monitoring', 'resolved'],
      default: 'investigating',
      index: true,
    },
    impact: {
      type: String,
      enum: ['none', 'minor', 'major', 'critical'],
      default: 'minor',
    },
    affectedComponents: {
      type: [String],
      default: ['api'], // e.g. 'api', 'database', 'redis', 'face-api', 'email'
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    downtimeMinutes: {
      type: Number,
      default: 0,
    },
    updates: [
      {
        message: { type: String, required: true },
        status: { type: String },
        timestamp: { type: Date, default: Date.now },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    creditsCalculated: {
      type: Number,
      default: 0,
    },
    isMaintenance: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Auto-compute downtimeMinutes on save when resolvedAt is present
SLAIncidentSchema.pre('save', function (next) {
  if (this.resolvedAt && this.startedAt) {
    const diffMs = new Date(this.resolvedAt).getTime() - new Date(this.startedAt).getTime();
    if (diffMs > 0) {
      this.downtimeMinutes = Math.round(diffMs / (60 * 1000));
    }
  }
  next();
});

module.exports = mongoose.model('SLAIncident', SLAIncidentSchema);
