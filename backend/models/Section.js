const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    branch: {
      type: String,
      required: true,
      trim: true,
    },
    semester: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    academicYear: {
      type: String, // e.g. "2026-2027"
      required: true,
      trim: true,
      default: () => `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    },

    // Descriptive Section Metadata (e.g. Code "SA", Title "Specialized in AI & ML")
    name: {
      type: String, // e.g. "SA", "A", "B", "CSE-1A"
      required: true,
      trim: true,
      uppercase: true,
    },
    title: {
      type: String, // e.g. "Specialized in AI & Machine Learning"
      required: true,
      trim: true,
    },
    description: {
      type: String, // e.g. "Advanced honors cohort with deep learning & GPU computing electives"
      default: '',
      trim: true,
    },

    // Capacity & Attendance Governance
    maxCapacity: {
      type: Number,
      required: true,
      min: 1,
      default: 60,
    },
    currentEnrollmentCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Faculty Mentorship & Physical Logistics
    classAdvisorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', // Teacher in charge
      default: null,
    },
    assignedRoom: {
      type: String, // e.g. "Hall 304, Turing Block"
      default: '',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

// Tenant-scoped uniqueness per course, branch, semester, and section code
sectionSchema.index({ tenantId: 1, courseId: 1, branch: 1, semester: 1, name: 1 }, { unique: true });
sectionSchema.index({ tenantId: 1, isActive: 1 });
sectionSchema.index({ tenantId: 1, courseId: 1, semester: 1 });

module.exports = mongoose.model('Section', sectionSchema);

