const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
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
    heading: {
      type: String,
      trim: true,
      default: '',
    },
    subHeading: {
      type: String,
      trim: true,
      default: '',
    },
    registrationDeadline: {
      type: Date,
      default: null,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      enum: ['Academic', 'Cultural', 'Sports', 'Workshop', 'Seminar', 'Conference', 'Hackathon', 'Other'],
      default: 'Academic',
    },
    venue: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
      required: true,
      index: true,
    },
    minStayMinutes: {
      type: Number,
      default: 45,
      min: 0,
    },
    lateEntryCutoffMinutes: {
      type: Number,
      default: 30,
      min: 0,
    },
    capacity: {
      type: Number,
      default: null, // null = unlimited
    },
    registeredCount: {
      type: Number,
      default: 0,
    },
    eligibility: {
      targetAudience: {
        type: String,
        enum: ['all', 'specific_courses', 'faculty_only'],
        default: 'all',
      },
      allowedCourses: [{ type: String, trim: true }],
      allowedBranches: [{ type: String, trim: true }],
      allowedSemesters: [{ type: Number }],
    },
    scannerSettings: {
      allowedMethods: [
        {
          type: String,
          enum: ['Face', 'QR', 'Manual'],
          default: ['Face', 'QR'],
        },
      ],
      dynamicQRRefreshSec: {
        type: Number,
        default: 15,
      },
    },
    // User Decision #3: Strict opt-in for certificates
    certificatesEnabled: {
      type: Boolean,
      default: false,
    },
    certificateTemplate: {
      type: String,
      default: 'standard_participation',
    },
    status: {
      type: String,
      enum: ['Draft', 'Published', 'Ongoing', 'Completed', 'Cancelled'],
      default: 'Published',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ tenantId: 1, startDate: 1 });
eventSchema.index({ tenantId: 1, status: 1 });

module.exports = mongoose.model('Event', eventSchema);

