const mongoose = require('mongoose');
const crypto = require('crypto');

const eventAttendanceSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    checkIn: {
      type: Date,
      default: null,
      index: true,
    },
    checkOut: {
      type: Date,
      default: null,
      index: true,
    },
    durationMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['Registered', 'Checked-In', 'Present', 'Early-Exit', 'Absent'],
      default: 'Registered',
      index: true,
    },
    checkInMethod: {
      type: String,
      enum: ['Face', 'QR', 'Manual'],
      default: 'QR',
    },
    checkOutMethod: {
      type: String,
      enum: ['Face', 'QR', 'Manual'],
    },
    scannedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    // Cryptographic proof hash for immutable auditing
    proofHash: {
      type: String,
      trim: true,
    },
    // Certificate tracking (strictly opt-in per event)
    certificateIssued: {
      type: Boolean,
      default: false,
    },
    certificateIssuedAt: {
      type: Date,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// One registration/attendance document per student per event
eventAttendanceSchema.index({ eventId: 1, studentId: 1 }, { unique: true });
// Fast query for scheduled class timetable overlap checks
eventAttendanceSchema.index({ tenantId: 1, studentId: 1, status: 1, checkIn: 1, checkOut: 1 });

/**
 * Computes an immutable SHA-256 proof hash for attendance record verification
 */
eventAttendanceSchema.methods.generateProofHash = function () {
  const payload = [
    this.tenantId.toString(),
    this.eventId.toString(),
    this.studentId.toString(),
    this.checkIn ? this.checkIn.toISOString() : 'NONE',
    this.checkOut ? this.checkOut.toISOString() : 'NONE',
    this.durationMinutes.toString(),
    this.status,
    'attendease_event_proof_v1',
  ].join('|');

  this.proofHash = crypto.createHash('sha256').update(payload).digest('hex');
  return this.proofHash;
};

module.exports = mongoose.model('EventAttendance', eventAttendanceSchema);

