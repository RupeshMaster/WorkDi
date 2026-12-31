const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    roomCode: {
      type: String,
      required: true,
      uppercase: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    nameKey: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    color: {
      type: String,
      required: true,
    },
    pinHash: {
      type: String,
      default: null,
    },
    pinSalt: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.index({ roomCode: 1, nameKey: 1 }, { unique: true });

userSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    roomCode: this.roomCode,
    name: this.name,
    color: this.color,
    hasPin: Boolean(this.pinHash),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
