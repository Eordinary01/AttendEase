const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    fileUrl: {
      type: String,
      required: true,
      trim: true,
    },
    fileName: {
      type: String,
      default: '',
    },
    fileSizeMB: {
      type: Number,
      default: 0,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    isLate: {
      type: Boolean,
      default: false,
    },
    marksObtained: {
      type: Number,
      default: null,
    },
    feedback: {
      type: String,
      trim: true,
      default: '',
    },
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    gradedAt: Date,
  },
  { _id: true }
);

const assignmentSchema = new mongoose.Schema(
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
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    semester: {
      type: Number,
      default: 1,
    },
    section: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'ALL',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    instructions: {
      type: String,
      trim: true,
      default: '',
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    maxMarks: {
      type: Number,
      default: 20,
    },
    passingMarks: {
      type: Number,
      default: 8,
    },
    minFileSizeMB: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxFileSizeMB: {
      type: Number,
      default: 25,
      min: 0.1,
    },
    allowedFormats: {
      type: [String],
      default: ['.pdf', '.docx', '.zip'],
    },
    attachmentUrl: {
      type: String,
      default: '',
    },
    attachmentName: {
      type: String,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    submissions: [submissionSchema],
  },
  { timestamps: true }
);

assignmentSchema.index({ tenantId: 1, subjectId: 1, dueDate: 1 });
assignmentSchema.index({ tenantId: 1, courseId: 1, semester: 1 });

module.exports = mongoose.model('Assignment', assignmentSchema);
