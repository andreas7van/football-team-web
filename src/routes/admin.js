/**
 * Admin API — session-protected CRUD for matches, players, standings and messages.
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const instagram = require('../instagram');
const { requireAuth } = require('./auth');
const { asString, asInt, asChoice, asDateTime, asUrl, badRequest } = require('../validate');

const router = express.Router();
router.use(requireAuth);

/* ---------------------------------- matches ---------------------------------- */

function matchFromBody(body) {
  const status = asChoice(body.status, ['scheduled', 'finished'], { required: true, name: 'status' });
  const match = {
    matchday: asInt(body.matchday, { min: 1, max: 200, name: 'matchday' }),
    competition: asString(body.competition, { max: 120, name: 'competition' }) || 'Propathlima League',
    opponent: asString(body.opponent, { max: 120, required: true, name: 'opponent' }),
    home_away: asChoice(body.home_away, ['home', 'away'], { required: true, name: 'home_away' }),
    status,
    our_score: asInt(body.our_score, { min: 0, max: 99, name: 'our_score' }),
    opp_score: asInt(body.opp_score, { min: 0, max: 99, name: 'opp_score' }),
    date_time: asDateTime(body.date_time, { required: true, name: 'date_time' }),
    venue: asString(body.venue, { max: 160, name: 'venue' }),
    report: asString(body.report, { max: 20000, name: 'report' }),
    video_url: asUrl(body.video_url, { name: 'video_url' }),
    image_url: asUrl(body.image_url, { name: 'image_url' }),
  };
  if (status === 'finished' && (match.our_score === null || match.opp_score === null)) {
    throw badRequest('A finished match needs both scores');
  }
  if (status === 'scheduled') {
    match.our_score = null;
    match.opp_score = null;
  }
  return match;
}

router.post('/matches', (req, res, next) => {
  try {
    const m = matchFromBody(req.body);
    const info = db
      .prepare(`INSERT INTO matches (matchday, competition, opponent, home_away, status, our_score, opp_score, date_time, venue, report, video_url, image_url)
                VALUES (@matchday, @competition, @opponent, @home_away, @status, @our_score, @opp_score, @date_time, @venue, @report, @video_url, @image_url)`)
      .run(m);
    res.status(201).json(db.prepare('SELECT * FROM matches WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    next(err);
  }
});

router.put('/matches/:id(\\d+)', (req, res, next) => {
  try {
    const m = matchFromBody(req.body);
    const info = db
      .prepare(`UPDATE matches SET matchday=@matchday, competition=@competition, opponent=@opponent, home_away=@home_away,
                status=@status, our_score=@our_score, opp_score=@opp_score, date_time=@date_time, venue=@venue,
                report=@report, video_url=@video_url, image_url=@image_url WHERE id=@id`)
      .run({ ...m, id: req.params.id });
    if (info.changes === 0) return res.status(404).json({ error: 'Match not found' });
    res.json(db.prepare('SELECT * FROM matches WHERE id = ?').get(req.params.id));
  } catch (err) {
    next(err);
  }
});

router.delete('/matches/:id(\\d+)', (req, res) => {
  const info = db.prepare('DELETE FROM matches WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Match not found' });
  res.json({ ok: true });
});

/* ---------------------------------- players ---------------------------------- */

function playerFromBody(body) {
  return {
    number: asInt(body.number, { min: 1, max: 99, name: 'number' }),
    name: asString(body.name, { max: 120, required: true, name: 'name' }),
    position: asChoice(body.position, ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'], { required: true, name: 'position' }),
    is_captain: body.is_captain ? 1 : 0,
    goals: asInt(body.goals, { name: 'goals' }) ?? 0,
    assists: asInt(body.assists, { name: 'assists' }) ?? 0,
    yellow_cards: asInt(body.yellow_cards, { name: 'yellow_cards' }) ?? 0,
    red_cards: asInt(body.red_cards, { name: 'red_cards' }) ?? 0,
    appearances: asInt(body.appearances, { name: 'appearances' }) ?? 0,
  };
}

router.post('/players', (req, res, next) => {
  try {
    const p = playerFromBody(req.body);
    const info = db
      .prepare(`INSERT INTO players (number, name, position, is_captain, goals, assists, yellow_cards, red_cards, appearances)
                VALUES (@number, @name, @position, @is_captain, @goals, @assists, @yellow_cards, @red_cards, @appearances)`)
      .run(p);
    res.status(201).json(db.prepare('SELECT * FROM players WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    next(err);
  }
});

router.put('/players/:id(\\d+)', (req, res, next) => {
  try {
    const p = playerFromBody(req.body);
    const info = db
      .prepare(`UPDATE players SET number=@number, name=@name, position=@position, is_captain=@is_captain, goals=@goals,
                assists=@assists, yellow_cards=@yellow_cards, red_cards=@red_cards, appearances=@appearances WHERE id=@id`)
      .run({ ...p, id: req.params.id });
    if (info.changes === 0) return res.status(404).json({ error: 'Player not found' });
    res.json(db.prepare('SELECT * FROM players WHERE id = ?').get(req.params.id));
  } catch (err) {
    next(err);
  }
});

router.delete('/players/:id(\\d+)', (req, res) => {
  const info = db.prepare('DELETE FROM players WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Player not found' });
  res.json({ ok: true });
});

/* --------------------------------- standings --------------------------------- */

function standingFromBody(body) {
  return {
    team: asString(body.team, { max: 120, required: true, name: 'team' }),
    played: asInt(body.played, { name: 'played' }) ?? 0,
    wins: asInt(body.wins, { name: 'wins' }) ?? 0,
    draws: asInt(body.draws, { name: 'draws' }) ?? 0,
    losses: asInt(body.losses, { name: 'losses' }) ?? 0,
    goals_for: asInt(body.goals_for, { name: 'goals_for' }) ?? 0,
    goals_against: asInt(body.goals_against, { name: 'goals_against' }) ?? 0,
    points: asInt(body.points, { name: 'points' }) ?? 0,
    is_us: body.is_us ? 1 : 0,
  };
}

router.post('/standings', (req, res, next) => {
  try {
    const s = standingFromBody(req.body);
    const info = db
      .prepare(`INSERT INTO standings (team, played, wins, draws, losses, goals_for, goals_against, points, is_us)
                VALUES (@team, @played, @wins, @draws, @losses, @goals_for, @goals_against, @points, @is_us)`)
      .run(s);
    res.status(201).json(db.prepare('SELECT * FROM standings WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(400).json({ error: 'That team already exists in the table' });
    next(err);
  }
});

router.put('/standings/:id(\\d+)', (req, res, next) => {
  try {
    const s = standingFromBody(req.body);
    const info = db
      .prepare(`UPDATE standings SET team=@team, played=@played, wins=@wins, draws=@draws, losses=@losses,
                goals_for=@goals_for, goals_against=@goals_against, points=@points, is_us=@is_us WHERE id=@id`)
      .run({ ...s, id: req.params.id });
    if (info.changes === 0) return res.status(404).json({ error: 'Row not found' });
    res.json(db.prepare('SELECT * FROM standings WHERE id = ?').get(req.params.id));
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(400).json({ error: 'That team already exists in the table' });
    next(err);
  }
});

router.delete('/standings/:id(\\d+)', (req, res) => {
  const info = db.prepare('DELETE FROM standings WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Row not found' });
  res.json({ ok: true });
});

/* --------------------------------- instagram --------------------------------- */

const INSTAGRAM_URL = /^https:\/\/(?:www\.)?instagram\.com\/(p|reel)\/([A-Za-z0-9_-]{5,40})\/?(?:[?#].*)?$/;

router.get('/instagram/status', (req, res) => {
  res.json(instagram.status());
});

router.put('/instagram/token', async (req, res, next) => {
  try {
    const token = asString(req.body.token, { max: 500, required: true, name: 'token' });
    instagram.saveToken(token);
    const result = await instagram.sync();
    if (!result.ok) return res.status(400).json({ error: `Token saved, but sync failed: ${result.error}` });
    res.json({ ok: true, ...result, ...instagram.status() });
  } catch (err) {
    next(err);
  }
});

router.post('/instagram/sync', async (req, res, next) => {
  try {
    const result = await instagram.sync();
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true, ...result, ...instagram.status() });
  } catch (err) {
    next(err);
  }
});

router.post('/instagram', (req, res, next) => {
  try {
    const url = asString(req.body.url, { max: 300, required: true, name: 'url' });
    const match = INSTAGRAM_URL.exec(url);
    if (!match) {
      return res.status(400).json({ error: 'url must be an Instagram post or reel link, e.g. https://www.instagram.com/p/ABC123/' });
    }
    const [, kind, shortcode] = match;
    const info = db
      .prepare('INSERT INTO instagram_posts (url, shortcode, kind) VALUES (?, ?, ?)')
      .run(`https://www.instagram.com/${kind}/${shortcode}/`, shortcode, kind);
    res.status(201).json(db.prepare('SELECT * FROM instagram_posts WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(400).json({ error: 'That post has already been added' });
    next(err);
  }
});

router.delete('/instagram/:id(\\d+)', (req, res) => {
  const info = db.prepare('DELETE FROM instagram_posts WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Post not found' });
  res.json({ ok: true });
});

/* ---------------------------------- messages ---------------------------------- */

router.get('/messages', (req, res) => {
  res.json(db.prepare('SELECT * FROM messages ORDER BY created_at DESC').all());
});

router.put('/messages/:id(\\d+)/read', (req, res) => {
  const info = db.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Message not found' });
  res.json({ ok: true });
});

router.delete('/messages/:id(\\d+)', (req, res) => {
  const info = db.prepare('DELETE FROM messages WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Message not found' });
  res.json({ ok: true });
});

/* ---------------------------------- products ---------------------------------- */

function productFromBody(body) {
  const priceEuros = Number(body.price);
  if (!Number.isFinite(priceEuros) || priceEuros < 0 || priceEuros > 10000) {
    throw badRequest('price must be a number between 0 and 10000 (euros)');
  }
  const sizes = asString(body.sizes, { max: 200, name: 'sizes' }) || '';
  return {
    name: asString(body.name, { max: 160, required: true, name: 'name' }),
    description: asString(body.description, { max: 2000, name: 'description' }),
    price_cents: Math.round(priceEuros * 100),
    image_url: asUrl(body.image_url, { name: 'image_url' }),
    sizes: sizes.split(',').map((s) => s.trim()).filter(Boolean).join(','),
    active: body.active ? 1 : 0,
  };
}

router.get('/products', (req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY id').all());
});

router.post('/products', (req, res, next) => {
  try {
    const p = productFromBody(req.body);
    const info = db
      .prepare(`INSERT INTO products (name, description, price_cents, image_url, sizes, active)
                VALUES (@name, @description, @price_cents, @image_url, @sizes, @active)`)
      .run(p);
    res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id(\\d+)', (req, res, next) => {
  try {
    const p = productFromBody(req.body);
    const info = db
      .prepare(`UPDATE products SET name=@name, description=@description, price_cents=@price_cents,
                image_url=@image_url, sizes=@sizes, active=@active WHERE id=@id`)
      .run({ ...p, id: req.params.id });
    if (info.changes === 0) return res.status(404).json({ error: 'Product not found' });
    res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id));
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id(\\d+)', (req, res) => {
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Product not found' });
  res.json({ ok: true });
});

/* ----------------------------------- orders ----------------------------------- */

router.get('/orders', (req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  const itemsByOrder = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  res.json(orders.map((o) => ({ ...o, items: itemsByOrder.all(o.id) })));
});

router.put('/orders/:id(\\d+)/status', (req, res, next) => {
  try {
    const status = asChoice(req.body.status, ['pending', 'confirmed', 'completed', 'cancelled'], {
      required: true,
      name: 'status',
    });
    const info = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'Order not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/orders/:id(\\d+)', (req, res) => {
  const info = db.prepare('DELETE FROM orders WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Order not found' });
  res.json({ ok: true });
});

/* ---------------------------------- account ---------------------------------- */

router.put('/password', (req, res, next) => {
  try {
    const current = asString(req.body.current_password, { max: 200, required: true, name: 'current_password' });
    const nextPassword = asString(req.body.new_password, { max: 200, required: true, name: 'new_password' });
    if (nextPassword.length < 10) return res.status(400).json({ error: 'New password must be at least 10 characters' });

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
    if (!user || !bcrypt.compareSync(current, user.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(nextPassword, 12), user.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
