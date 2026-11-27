const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const Task = require('../models/Task');
const { protect } = require('../middleware/auth');

const MAX_FAILS = 5, LOCK_MS = 15 * 60 * 1000;

const sign = (u) => jwt.sign({ id: u._id, v: u.tokenVersion }, process.env.JWT_SECRET, { expiresIn: '7d' });
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const clean = (u) => ({
  id: u._id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt,
  lastLoginAt: u.lastLoginAt, loginCount: u.loginCount, loginHistory: u.loginHistory.slice(-10).reverse(),
});
const session = (u) => ({ token: sign(u), user: clean(u) });
const meta = (req) => ({ ip: req.ip, device: req.headers['user-agent'] || 'unknown' });
const fail = (res, code, message) => res.status(code).json({ message });

const isStr = (s) => typeof s === 'string';                       // also stops NoSQL injection like {"$ne":""}
const emailOk = (e) => isStr(e) && /^\S+@\S+\.\S+$/.test(e);
const passOk = (p) => isStr(p) && p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
const PASS_MSG = 'Password needs 8+ characters with a letter and a number';

// Wrap async handlers so one place handles errors
const wrap = (fn) => (req, res) => fn(req, res).catch((e) =>
  e.code === 11000 ? fail(res, 409, 'This email already has an account') : fail(res, 500, 'Something went wrong. Try again.'));

router.post('/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!isStr(name) || name.trim().length < 2) return fail(res, 400, 'Enter your full name');
  if (!emailOk(email)) return fail(res, 400, 'Enter a valid email address');
  if (!passOk(password)) return fail(res, 400, PASS_MSG);
  const e = email.toLowerCase().trim();
  if (await User.exists({ email: e })) return fail(res, 409, 'This email already has an account');
  const m = meta(req);
  const isAdmin = process.env.ADMIN_EMAIL && e === process.env.ADMIN_EMAIL.toLowerCase().trim();
  const user = await User.create({
    name, email: e, password: await bcrypt.hash(password, 12), role: isAdmin ? 'admin' : 'user',
    signupIp: m.ip, signupDevice: m.device, lastLoginAt: new Date(), loginCount: 1,
    loginHistory: [{ at: new Date(), ...m }],
  });
  res.status(201).json(session(user));
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!emailOk(email) || !isStr(password)) return fail(res, 401, 'Email or password is incorrect');
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');

  if (user?.lockUntil && user.lockUntil > Date.now())
    return fail(res, 423, `Too many wrong attempts. Try again in ${Math.ceil((user.lockUntil - Date.now()) / 60000)} min.`);

  if (!user || !(await bcrypt.compare(password, user.password))) {
    if (user) {
      user.failedAttempts += 1;
      if (user.failedAttempts >= MAX_FAILS) { user.lockUntil = new Date(Date.now() + LOCK_MS); user.failedAttempts = 0; }
      await user.save();
    }
    return fail(res, 401, 'Email or password is incorrect');
  }

  const m = meta(req);
  user.failedAttempts = 0; user.lockUntil = undefined;
  user.lastLoginAt = new Date(); user.loginCount += 1;
  user.loginHistory.push({ at: new Date(), ...m });
  if (user.loginHistory.length > 20) user.loginHistory.shift();
  await user.save();
  res.json(session(user));
}));

router.get('/me', protect, (req, res) => res.json({ user: clean(req.user) }));

router.patch('/profile', protect, wrap(async (req, res) => {
  const { name } = req.body;
  if (!isStr(name) || name.trim().length < 2) return fail(res, 400, 'Enter your full name');
  req.user.name = name;
  await req.user.save();
  res.json({ user: clean(req.user) });
}));

router.patch('/password', protect, wrap(async (req, res) => {
  const { current, next } = req.body;
  if (!passOk(next)) return fail(res, 400, PASS_MSG);
  const user = await User.findById(req.user._id).select('+password');
  if (!isStr(current) || !(await bcrypt.compare(current, user.password))) return fail(res, 400, 'Current password is wrong');
  user.password = await bcrypt.hash(next, 12);
  user.tokenVersion += 1;                                         // every other device is logged out
  await user.save();
  res.json(session(user));
}));

router.post('/logout-all', protect, wrap(async (req, res) => {
  req.user.tokenVersion += 1;
  await req.user.save();
  res.json(session(req.user));                                    // this device gets a fresh token
}));

router.delete('/account', protect, wrap(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!isStr(req.body.password) || !(await bcrypt.compare(req.body.password, user.password))) return fail(res, 400, 'Password is wrong');
  await Task.deleteMany({ user: user._id });
  await user.deleteOne();
  res.json({ message: 'Account deleted' });
}));

// Forgot password: store only a hash of the token, valid for 15 minutes
router.post('/forgot', wrap(async (req, res) => {
  const { email } = req.body;
  if (!emailOk(email)) return fail(res, 400, 'Enter a valid email address');
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  let resetLink;
  if (user) {
    const raw = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = sha(raw);
    user.resetExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();
    if (process.env.SHOW_RESET_LINK === 'true') resetLink = `${(process.env.CLIENT_URL || '').split(',')[0].trim()}/reset/${raw}`;
  }
  res.json({ message: 'If that email has an account, a reset link is ready.', resetLink });
}));

router.post('/reset/:token', wrap(async (req, res) => {
  if (!passOk(req.body.password)) return fail(res, 400, PASS_MSG);
  const user = await User.findOne({ resetTokenHash: sha(req.params.token), resetExpires: { $gt: new Date() } }).select('+password');
  if (!user) return fail(res, 400, 'This reset link is invalid or has expired');
  user.password = await bcrypt.hash(req.body.password, 12);
  user.resetTokenHash = undefined; user.resetExpires = undefined;
  user.tokenVersion += 1; user.failedAttempts = 0; user.lockUntil = undefined;
  await user.save();
  res.json(session(user));
}));

module.exports = router;
