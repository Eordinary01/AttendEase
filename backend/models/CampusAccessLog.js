const mongoose = require("mongoose");

const campusAccessLogSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    gateId: {
      type: String,
      trim: true,
      default: "Main Campus Ingress Gate",
      index: true,
    },
    direction: {
      type: String,
      enum: ["IN", "OUT"],
      default: "IN",
      required: true,
      index: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    scanMethod: {
      type: String,
      enum: ["dynamic_qr", "rfid_nfc", "optical_face", "manual_guard"],
      default: "dynamic_qr",
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["granted", "anti_passback_override", "denied"],
      default: "granted",
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

campusAccessLogSchema.index({ tenantId: 1, studentId: 1, timestamp: -1 });
campusAccessLogSchema.index({ tenantId: 1, timestamp: -1 });
campusAccessLogSchema.index({ tenantId: 1, studentId: 1, direction: 1, timestamp: -1 });

module.exports = mongoose.model("CampusAccessLog", campusAccessLogSchema);
