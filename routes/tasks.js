const router = require('express').Router();
const mongoose = require('mongoose');
const Task = require('../models/Task');
const { protect } = require('../middleware/auth');

router.use(protect);                                              // every task route needs login

// Take only the fields we allow from the request body
const pick = (b) => {
  const o = {};
  if (typeof b.title === 'string') o.title = b.title.trim();
  if (['low', 'medium', 'high'].includes(b.priority)) o.priority = b.priority;
  if (typeof b.done === 'boolean') o.done = b.done;
  if ('dueDate' in b) o.dueDate = b.dueDate ? new Date(b.dueDate) : null;
  return o;
};
const bad = (o) => (o.title !== undefined && !o.title) || (o.dueDate instanceof Date && isNaN(o.dueDate));

router.get('/', async (req, res) => {
  res.json({ tasks: await Task.find({ user: req.user._id }).sort({ createdAt: -1 }) });
});

router.post('/', async (req, res) => {
  const o = pick(req.body);
  if (!o.title || bad(o)) return res.status(400).json({ message: 'Give the task a title (max 120 characters)' });
  try { res.status(201).json({ task: await Task.create({ ...o, user: req.user._id }) }); }
  catch { res.status(400).json({ message: 'Task title is too long' }); }
});

router.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Task not found' });
  const o = pick(req.body);
  if (bad(o)) return res.status(400).json({ message: 'Invalid task data' });
  const task = await Task.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, o, { new: true, runValidators: true });
  task ? res.json({ task }) : res.status(404).json({ message: 'Task not found' });
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Task not found' });
  const task = await Task.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  task ? res.json({ message: 'Deleted' }) : res.status(404).json({ message: 'Task not found' });
});

module.exports = router;
