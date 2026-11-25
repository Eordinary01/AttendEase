const mongoose = require('mongoose');

const MaintenanceSettingsSchema = new mongoose.Schema(
  {
    isEnabled: {
      type: Boolean,
      default: false,
    },
    startAt: {
      type: Date,
      default: null,
    },
    endAt: {
      type: Date,
      default: null,
    },
    message: {
      type: String,
      default: 'AttendEase is currently undergoing scheduled maintenance. Please check back shortly.',
      trim: true,
    },
    title: {
      type: String,
      default: 'Scheduled System Maintenance',
      trim: true,
    },
    allowedIPs: {
      type: [String],
      default: [],
    },
    bypassToken: {
      type: String,
      default: null,
    },
    notifiedAt: {
      type: Date,
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Helper static method to get or create the singleton settings document
MaintenanceSettingsSchema.statics.getSettings = async function () {
  let settings = await this.findOne();
  if (!settings) {
    settings = await this.create({
      isEnabled: false,
      message: 'AttendEase is currently undergoing scheduled maintenance. Please check back shortly.',
    });
  }
  return settings;
};

module.exports = mongoose.model('MaintenanceSettings', MaintenanceSettingsSchema);
