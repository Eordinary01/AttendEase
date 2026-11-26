const mongoose = require('mongoose');

const timetableSubstitutionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD (local campus date)
      required: true,
      index: true,
    },
    day: {
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      required: true,
    },
    timetableSlotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Timetable',
      required: true,
    },
    leaveRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeaveRequest',
      default: null,
    },
    originalTeacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    originalTeacherName: {
      type: String,
      default: '',
    },
    substituteTeacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    substituteTeacherName: {
      type: String,
      default: '',
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    subjectName: {
      type: String,
      default: '',
    },
    subjectCode: {
      type: String,
      default: '',
    },
    section: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    room: {
      type: String,
      default: '',
      trim: true,
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['assigned', 'completed', 'cancelled'],
      default: 'assigned',
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

timetableSubstitutionSchema.index(
  { tenantId: 1, date: 1, timetableSlotId: 1 },
  { unique: true }
);
timetableSubstitutionSchema.index({ tenantId: 1, date: 1, substituteTeacherId: 1, status: 1 });
timetableSubstitutionSchema.index({ tenantId: 1, leaveRequestId: 1 });

module.exports = mongoose.model('TimetableSubstitution', timetableSubstitutionSchema);
