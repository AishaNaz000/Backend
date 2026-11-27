const jwt = require('jsonwebtoken');
const User = require('../models/User');

const deny = (res, message) => res.status(401).json({ message });

// protect: only logged-in users pass
const protect = async (req, res, next) => {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (!token) return deny(res, 'Please log in first');
    const { id, v } = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(id);
    if (!user) return deny(res, 'Account not found');
    if (user.tokenVersion !== v) return deny(res, 'Session ended. Log in again.');
    req.user = user;
    next();
  } catch { deny(res, 'Session expired, log in again'); }
};

// adminOnly: use after protect
const adminOnly = (req, res, next) =>
  req.user.role === 'admin' ? next() : res.status(403).json({ message: 'Admins only' });

module.exports = { protect, adminOnly };
