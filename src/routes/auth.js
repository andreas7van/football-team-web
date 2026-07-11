/**
 * Session authentication: login, logout, current user.
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { asString } = require('../validate');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many login attempts — please try again later.' },
});

router.post('/login', loginLimiter, (req, res, next) => {
  try {
    const username = asString(req.body.username, { max: 80, required: true, name: 'username' });
    const password = asString(req.body.password, { max: 200, required: true, name: 'password' });

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    // Always run a hash comparison so response timing does not reveal valid usernames.
    const hash = user ? user.password_hash : '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva';
    const valid = bcrypt.compareSync(password, hash) && Boolean(user);

    if (!valid) return res.status(401).json({ error: 'Invalid username or password' });

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      req.session.username = user.username;
      res.json({ ok: true, username: user.username });
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('partouzan.sid');
    res.json({ ok: true });
  });
});

router.get('/me', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ username: req.session.username });
});

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Authentication required' });
  next();
}

module.exports = { router, requireAuth };
