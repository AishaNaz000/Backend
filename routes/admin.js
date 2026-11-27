const router = require('express').Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const Task = require('../models/Task');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect, adminOnly);                                   // role-based access control

router.get('/users', async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).limit(200).select('name email role createdAt lastLoginAt loginCount');
  res.json({ users });
});

router.delete('/users/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'User not found' });
  if (id === String(req.user._id)) return res.status(400).json({ message: 'You cannot delete your own admin account here' });
  const user = await User.findByIdAndDelete(id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  await Task.deleteMany({ user: id });
  res.json({ message: 'User deleted' });
});

module.exports = router;
