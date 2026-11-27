const router = require('express').Router();
const mongoose = require('mongoose');
const Student = require('../models/Student');
const { protect } = require('../middleware/auth');

router.use(protect);
const fields = ['fullName', 'fatherName', 'email', 'phone', 'dateOfBirth', 'gender', 'program', 'semester', 'address'];
const pick = (body) => Object.fromEntries(fields.filter((key) => typeof body[key] === 'string').map((key) => [key, body[key].trim()]));
const valid = (data) => fields.every((key) => typeof data[key] === 'string' && data[key].trim()) && /^\S+@\S+\.\S+$/.test(data.email) && !Number.isNaN(new Date(data.dateOfBirth).getTime());
const makeRegNo = () => `ST-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

router.get('/', async (req, res) => {
  try {
    const students = await Student.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(500);
    res.json({ students });
  } catch { res.status(500).json({ message: 'Could not load student records' }); }
});

router.post('/', async (req, res) => {
  const data = pick(req.body);
  if (!valid(data)) return res.status(400).json({ message: 'Please complete all required fields with a valid email and date of birth.' });
  try {
    const student = await Student.create({ ...data, owner: req.user._id, registrationNo: makeRegNo() });
    res.status(201).json({ student });
  } catch (e) {
    res.status(400).json({ message: e.name === 'ValidationError' ? 'Please check the selected program and semester.' : 'Could not save this registration. Please try again.' });
  }
});

router.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Student record not found' });
  const data = pick(req.body);
  if (!valid(data)) return res.status(400).json({ message: 'Please complete all required fields with valid details.' });
  try {
    const student = await Student.findOneAndUpdate({ _id: req.params.id, owner: req.user._id }, data, { new: true, runValidators: true });
    student ? res.json({ student }) : res.status(404).json({ message: 'Student record not found' });
  } catch { res.status(400).json({ message: 'Could not update this registration' }); }
});

router.patch('/:id/status', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Student record not found' });
  const { status } = req.body;
  if (!['Pending', 'Approved', 'Review'].includes(status)) return res.status(400).json({ message: 'Invalid student status' });
  try {
    const student = await Student.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status },
      { new: true, runValidators: true }
    );
    student ? res.json({ student }) : res.status(404).json({ message: 'Student record not found' });
  } catch { res.status(500).json({ message: 'Could not update student status' }); }
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Student record not found' });
  try {
    const student = await Student.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    student ? res.json({ message: 'Registration removed' }) : res.status(404).json({ message: 'Student record not found' });
  } catch { res.status(500).json({ message: 'Could not remove this registration' }); }
});

module.exports = router;
