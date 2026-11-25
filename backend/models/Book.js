const mongoose = require('mongoose');

const copySchema = new mongoose.Schema(
  {
    copyNumber: {
      type: Number,
      required: true,
    },
    qrCodeToken: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['available', 'issued', 'maintenance', 'lost'],
      default: 'available',
    },
    currentTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BookTransaction',
      default: null,
    },
  },
  { _id: true }
);

const bookSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    isbn: {
      type: String,
      trim: true,
      index: true,
      default: '',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    author: {
      type: String,
      required: true,
      trim: true,
    },
    publisher: {
      type: String,
      trim: true,
      default: '',
    },
    edition: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
      index: true,
    },
    coverImageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    totalCopies: {
      type: Number,
      default: 1,
      min: 1,
    },
    availableCopies: {
      type: Number,
      default: 1,
      min: 0,
    },
    shelfLocation: {
      floor: { type: String, default: '1' },
      rack: { type: String, default: 'A' },
      shelf: { type: String, default: '1' },
    },
    copies: [copySchema],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Compound indexes for fast multi-tenant queries
bookSchema.index({ tenantId: 1, isbn: 1 });
bookSchema.index({ tenantId: 1, category: 1 });
bookSchema.index({ tenantId: 1, title: 'text', author: 'text' });

module.exports = mongoose.model('Book', bookSchema);

