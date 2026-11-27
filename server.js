require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const app = express();
app.set('trust proxy', 1);
app.use(helmet());                                   // secure HTTP headers
app.use(cors({ origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((s) => s.trim()) : true }));
app.use(express.json({ limit: '10kb' }));            // block huge payloads

// Brute-force protection on every auth route
app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many requests. Please wait a few minutes.' },
}));

// Cached DB connection (needed for Vercel serverless)
let conn;
const connectDB = () => (conn ||= mongoose.connect(process.env.MONGO_URI));
app.use(async (req, res, next) => {
  try { await connectDB(); next(); }
  catch { conn = null; res.status(500).json({ message: 'Database connection failed' }); }
});

app.get('/', (req, res) => res.json({ status: 'Lumen API running' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/students', require('./routes/students'));
app.use('/api/admin', require('./routes/admin'));
app.use((req, res) => res.status(404).json({ message: 'Route not found' }));

if (!process.env.VERCEL) app.listen(process.env.PORT || 5000, () => console.log('API running on port ' + (process.env.PORT || 5000)));
module.exports = app;
