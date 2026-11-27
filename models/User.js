const mongoose = require('mongoose');
const loginSchema = new mongoose.Schema({ at: Date, ip: String, device: String }, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },       // bcrypt hash, never returned by default
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  tokenVersion: { type: Number, default: 0 },                       // bump it to log out every device
  failedAttempts: { type: Number, default: 0 },
  lockUntil: Date,                                                  // account lock after 5 wrong passwords
  resetTokenHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
  signupIp: String,
  signupDevice: String,
  lastLoginAt: Date,
  loginCount: { type: Number, default: 0 },
  loginHistory: { type: [loginSchema], default: [] },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
