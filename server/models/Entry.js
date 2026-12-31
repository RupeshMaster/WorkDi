const mongoose = require('mongoose');

const entrySchema = new mongoose.Schema(
  {
    roomCode: {
      type: String,
      required: true,
      uppercase: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    content: {
      type: String,
      default: '',
      trim: true,
      maxlength: 4000,
    },
    status: {
      type: String,
      enum: ['done', 'in-progress', 'blocked'],
      default: 'done',
    },
  },
  { timestamps: true }
);

entrySchema.index({ roomCode: 1, date: 1 });

module.exports = mongoose.model('Entry', entrySchema);
