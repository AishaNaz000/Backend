const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  registrationNo: { type: String, required: true, unique: true, index: true },
  fullName: { type: String, required: true, trim: true, maxlength: 80 },
  fatherName: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 24 },
  dateOfBirth: { type: Date, required: true },
  gender: { type: String, enum: ['Female', 'Male', 'Prefer not to say'], required: true },
  program: { type: String, required: true, enum: ['B.Com', 'BS Computer Science', 'BS Information Technology', 'BBA', 'Associate Degree', 'Other'] },
  semester: { type: String, required: true, enum: ['1st Semester', '2nd Semester', '3rd Semester', '4th Semester', '5th Semester', '6th Semester', '7th Semester', '8th Semester'] },
  address: { type: String, required: true, trim: true, maxlength: 300 },
  status: { type: String, enum: ['Pending', 'Approved', 'Review'], default: 'Pending' }
}, { timestamps: true });

module.exports = mongoose.model('Student', studentSchema);
