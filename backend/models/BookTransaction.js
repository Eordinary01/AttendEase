const mongoose = require('mongoose');

const bookTransactionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    bookId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Book',
      required: true,
      index: true,
    },
    copyNumber: {
      type: Number,
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    returnedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    issueDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    returnDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['issued', 'returned', 'overdue', 'lost'],
      default: 'issued',
      index: true,
    },
    fineRatePerDay: {
      type: Number,
      default: 5,
    },
    calculatedFine: {
      type: Number,
      default: 0,
    },
    finePaid: {
      type: Boolean,
      default: false,
    },
    feeRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Fee',
      default: null,
    },
    returnCondition: {
      type: String,
      enum: ['good', 'damaged', 'lost'],
      default: 'good',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

// Compound indexes
bookTransactionSchema.index({ tenantId: 1, userId: 1, status: 1 });
bookTransactionSchema.index({ tenantId: 1, status: 1, dueDate: 1 });
bookTransactionSchema.index({ tenantId: 1, bookId: 1, copyNumber: 1 });

module.exports = mongoose.model('BookTransaction', bookTransactionSchema);

