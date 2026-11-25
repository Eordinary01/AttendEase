const mongoose = require('mongoose');

const migrationBatchSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    batchId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['fedena', 'quickschool', 'edusys', 'generic'],
      default: 'generic',
    },
    fileName: {
      type: String,
      trim: true,
      default: 'import.csv',
    },
    totalRows: {
      type: Number,
      default: 0,
    },
    importedCount: {
      type: Number,
      default: 0,
    },
    skippedCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['in_progress', 'completed', 'rolled_back', 'failed'],
      default: 'in_progress',
      index: true,
    },
    createdUserIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    executedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    rollbackExpiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      index: true,
    },
    rolledBackAt: {
      type: Date,
      default: null,
    },
    fieldMapping: {
      type: Map,
      of: String,
    },
    summaryReport: {
      type: Object,
      default: {},
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MigrationBatch', migrationBatchSchema);
