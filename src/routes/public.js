/**
 * Public read-only API + contact form endpoint.
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { asString, asInt, asChoice, badRequest } = require('../validate');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const router = express.Router();

router.get('/matches', (req, res) => {
  const { status } = req.query;
  let rows;
  if (status === 'finished' || status === 'scheduled') {
    rows = db
      .prepare('SELECT * FROM matches WHERE status = ? ORDER BY date_time DESC')
      .all(status);
  } else {
    rows = db.prepare('SELECT * FROM matches ORDER BY date_time DESC').all();
  }
  res.json(rows);
});

router.get('/matches/next', (req, res) => {
  const row = db
    .prepare("SELECT * FROM matches WHERE status = 'scheduled' ORDER BY date_time ASC LIMIT 1")
    .get();
  res.json(row || null);
});

router.get('/matches/:id(\\d+)', (req, res) => {
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Match not found' });
  res.json(row);
});

router.get('/players', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM players ORDER BY number IS NULL, number, name')
    .all();
  res.json(rows);
});

router.get('/standings', (req, res) => {
  const rows = db
    .prepare(
      `SELECT *, (goals_for - goals_against) AS goal_diff
       FROM standings
       ORDER BY points DESC, (goals_for - goals_against) DESC, goals_for DESC, team`
    )
    .all();
  res.json(rows);
});

router.get('/products', (req, res) => {
  const rows = db.prepare('SELECT * FROM products WHERE active = 1 ORDER BY id').all();
  res.json(rows);
});

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many orders placed — please try again later.' },
});

router.post('/orders', orderLimiter, (req, res, next) => {
  try {
    const customer_name = asString(req.body.customer_name, { max: 120, required: true, name: 'customer_name' });
    const email = asString(req.body.email, { max: 200, required: true, name: 'email' });
    const phone = asString(req.body.phone, { max: 40, name: 'phone' });
    const delivery = asChoice(req.body.delivery, ['pickup', 'courier'], { required: true, name: 'delivery' });
    const address = asString(req.body.address, { max: 400, name: 'address' });
    const payment_method = asChoice(req.body.payment_method, ['cash', 'bank_transfer'], { required: true, name: 'payment_method' });
    const notes = asString(req.body.notes, { max: 1000, name: 'notes' });

    if (!EMAIL.test(email)) return res.status(400).json({ error: 'email is not valid' });
    if (delivery === 'courier' && !address) return res.status(400).json({ error: 'address is required for courier delivery' });

    const items = req.body.items;
    if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
      return res.status(400).json({ error: 'items must be a list of 1–20 entries' });
    }

    const getProduct = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1');
    const resolved = items.map((item, i) => {
      const product_id = asInt(item.product_id, { min: 1, max: 1000000, required: true, name: `items[${i}].product_id` });
      const qty = asInt(item.qty, { min: 1, max: 20, required: true, name: `items[${i}].qty` });
      const size = asString(item.size, { max: 20, name: `items[${i}].size` });
      const product = getProduct.get(product_id);
      if (!product) throw badRequest(`items[${i}]: product not found`);
      const sizes = product.sizes.split(',').map((s) => s.trim()).filter(Boolean);
      if (sizes.length && (!size || !sizes.includes(size))) {
        throw badRequest(`items[${i}]: choose a size (${sizes.join(', ')})`);
      }
      return { product, qty, size };
    });

    // Prices always come from the database, never from the client.
    const total_cents = resolved.reduce((sum, r) => sum + r.product.price_cents * r.qty, 0);

    const orderId = db.transaction(() => {
      const info = db
        .prepare(`INSERT INTO orders (customer_name, email, phone, delivery, address, payment_method, notes, total_cents)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(customer_name, email, phone, delivery, address, payment_method, notes, total_cents);
      const insertItem = db.prepare(`INSERT INTO order_items (order_id, product_id, product_name, size, qty, price_cents)
                                     VALUES (?, ?, ?, ?, ?, ?)`);
      resolved.forEach((r) =>
        insertItem.run(info.lastInsertRowid, r.product.id, r.product.name, r.size, r.qty, r.product.price_cents)
      );
      return info.lastInsertRowid;
    })();

    res.status(201).json({ ok: true, order_id: orderId, total_cents });
  } catch (err) {
    next(err);
  }
});

router.get('/news', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, url, shortcode, kind, caption, media_type, local_image, created_at
       FROM instagram_posts
       ORDER BY created_at DESC, id DESC`
    )
    .all();
  res.json(rows);
});

router.get('/instagram', (req, res) => {
  const rows = db.prepare('SELECT * FROM instagram_posts ORDER BY created_at DESC, id DESC').all();
  res.json(rows);
});

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many messages sent — please try again later.' },
});

router.post('/contact', contactLimiter, (req, res, next) => {
  try {
    const name = asString(req.body.name, { max: 120, required: true, name: 'name' });
    const email = asString(req.body.email, { max: 200, name: 'email' });
    const phone = asString(req.body.phone, { max: 40, name: 'phone' });
    const subject = asString(req.body.subject, { max: 200, required: true, name: 'subject' });
    const message = asString(req.body.message, { max: 5000, required: true, name: 'message' });

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'email is not valid' });
    }

    db.prepare(
      'INSERT INTO messages (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)'
    ).run(name, email, phone, subject, message);

    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
