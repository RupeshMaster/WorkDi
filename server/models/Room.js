const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 20,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Room', roomSchema);
