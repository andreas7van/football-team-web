/**
 * Partouzan FC — SQLite database layer.
 * Creates the schema on first run and seeds it with the club's content.
 */

const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, 'partouzan.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS players (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    number       INTEGER,
    name         TEXT NOT NULL,
    position     TEXT NOT NULL DEFAULT 'Midfielder',
    is_captain   INTEGER NOT NULL DEFAULT 0,
    goals        INTEGER NOT NULL DEFAULT 0,
    assists      INTEGER NOT NULL DEFAULT 0,
    yellow_cards INTEGER NOT NULL DEFAULT 0,
    red_cards    INTEGER NOT NULL DEFAULT 0,
    appearances  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS matches (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    matchday    INTEGER,
    competition TEXT NOT NULL DEFAULT 'Propathlima League',
    opponent    TEXT NOT NULL,
    home_away   TEXT NOT NULL DEFAULT 'home' CHECK (home_away IN ('home', 'away')),
    status      TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'finished')),
    our_score   INTEGER,
    opp_score   INTEGER,
    date_time   TEXT NOT NULL,
    venue       TEXT,
    report      TEXT,
    video_url   TEXT,
    image_url   TEXT
  );

  CREATE TABLE IF NOT EXISTS standings (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    team          TEXT NOT NULL UNIQUE,
    played        INTEGER NOT NULL DEFAULT 0,
    wins          INTEGER NOT NULL DEFAULT 0,
    draws         INTEGER NOT NULL DEFAULT 0,
    losses        INTEGER NOT NULL DEFAULT 0,
    goals_for     INTEGER NOT NULL DEFAULT 0,
    goals_against INTEGER NOT NULL DEFAULT 0,
    points        INTEGER NOT NULL DEFAULT 0,
    is_us         INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS instagram_posts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    url        TEXT NOT NULL UNIQUE,
    shortcode  TEXT NOT NULL,
    kind       TEXT NOT NULL DEFAULT 'p' CHECK (kind IN ('p', 'reel')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT,
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    image_url   TEXT,
    sizes       TEXT NOT NULL DEFAULT 'S,M,L,XL',
    active      INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS orders (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name  TEXT NOT NULL,
    email          TEXT NOT NULL,
    phone          TEXT,
    delivery       TEXT NOT NULL DEFAULT 'pickup' CHECK (delivery IN ('pickup', 'courier')),
    address        TEXT,
    payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'bank_transfer')),
    notes          TEXT,
    status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
    total_cents    INTEGER NOT NULL,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id   INTEGER,
    product_name TEXT NOT NULL,
    size         TEXT,
    qty          INTEGER NOT NULL CHECK (qty > 0),
    price_cents  INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    email      TEXT,
    phone      TEXT,
    subject    TEXT NOT NULL,
    message    TEXT NOT NULL,
    is_read    INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Migrations: extra columns on instagram_posts added over time.
const igColumns = db.prepare('PRAGMA table_info(instagram_posts)').all();
const addIgColumn = (name, ddl) => {
  if (!igColumns.some((c) => c.name === name)) db.exec(`ALTER TABLE instagram_posts ADD COLUMN ${ddl}`);
};
addIgColumn('source', "source TEXT NOT NULL DEFAULT 'manual'");
addIgColumn('caption', 'caption TEXT');
addIgColumn('media_type', 'media_type TEXT');
addIgColumn('local_image', 'local_image TEXT');

function seed() {
  const hasUsers = db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0;
  if (!hasUsers) {
    const password = process.env.ADMIN_PASSWORD || 'partouzan2022';
    db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(
      'admin',
      bcrypt.hashSync(password, 12)
    );
    console.log(
      `[db] Created admin user "admin"${process.env.ADMIN_PASSWORD ? '' : ' with the default password — change it via ADMIN_PASSWORD before deploying'}`
    );
  }

  const hasPlayers = db.prepare('SELECT COUNT(*) AS n FROM players').get().n > 0;
  if (!hasPlayers) {
    const insert = db.prepare(`
      INSERT INTO players (number, name, position, is_captain, goals, assists, yellow_cards, red_cards, appearances)
      VALUES (@number, @name, @position, @is_captain, @goals, @assists, @yellow_cards, @red_cards, @appearances)
    `);
    const players = [
      { number: 1, name: 'Andreas Vanikiotis', position: 'Goalkeeper', is_captain: 0, goals: 2, assists: 3, yellow_cards: 0, red_cards: 0, appearances: 10 },
      { number: 2, name: 'Ioannis Vasilopoulos', position: 'Defender', is_captain: 0, goals: 1, assists: 3, yellow_cards: 1, red_cards: 0, appearances: 5 },
      { number: 3, name: 'Haris Giannelis', position: 'Defender', is_captain: 0, goals: 1, assists: 7, yellow_cards: 1, red_cards: 1, appearances: 7 },
      { number: 4, name: 'Rafael Nikolopoulos', position: 'Defender', is_captain: 0, goals: 5, assists: 7, yellow_cards: 2, red_cards: 0, appearances: 10 },
      { number: 5, name: 'Giorgos Papanikolopoulos', position: 'Midfielder', is_captain: 0, goals: 5, assists: 7, yellow_cards: 2, red_cards: 0, appearances: 10 },
      { number: 6, name: 'Kostas Pastromas', position: 'Midfielder', is_captain: 0, goals: 5, assists: 7, yellow_cards: 2, red_cards: 0, appearances: 10 },
      { number: 7, name: 'Xenofontas Politis', position: 'Midfielder', is_captain: 0, goals: 5, assists: 7, yellow_cards: 2, red_cards: 0, appearances: 10 },
      { number: 8, name: 'Andreas Sikalias', position: 'Forward', is_captain: 0, goals: 5, assists: 7, yellow_cards: 2, red_cards: 0, appearances: 10 },
      { number: 9, name: 'Stelios Charalambopoulos', position: 'Forward', is_captain: 0, goals: 5, assists: 7, yellow_cards: 2, red_cards: 0, appearances: 10 },
      { number: 10, name: 'Vasilis Christopoulos', position: 'Forward', is_captain: 1, goals: 5, assists: 7, yellow_cards: 2, red_cards: 0, appearances: 10 },
    ];
    const tx = db.transaction((rows) => rows.forEach((row) => insert.run(row)));
    tx(players);
  }

  const hasMatches = db.prepare('SELECT COUNT(*) AS n FROM matches').get().n > 0;
  if (!hasMatches) {
    const insert = db.prepare(`
      INSERT INTO matches (matchday, competition, opponent, home_away, status, our_score, opp_score, date_time, venue, report, video_url, image_url)
      VALUES (@matchday, @competition, @opponent, @home_away, @status, @our_score, @opp_score, @date_time, @venue, @report, @video_url, @image_url)
    `);
    const matches = [
      {
        matchday: 9,
        competition: 'Propathlima League',
        opponent: 'Atletico Bobonieras',
        home_away: 'home',
        status: 'finished',
        our_score: 2,
        opp_score: 1,
        date_time: '2024-01-11T20:00',
        venue: 'Fokianos Arena',
        report:
          'In the first match of 2024, our team faced a very strong Atletico Bobonieras. We started slowly and conceded early, going into half time 0–1 down. The second half was a different story: the introduction of Haris Giannelis lifted the tempo, and captain Vasilis Christopoulos struck the equaliser early in the half. With both teams pushing, Christopoulos pounced on the rebound from a Giannelis shot to make it 2–1 — a lead the team managed until the final whistle.\n\nGood luck to our opponents, and a big thank you to the fans who came to the arena and honoured us with their presence. 🟣⚫️',
        video_url: null,
        image_url: '/assets/img/matchday-9.jpg',
      },
      {
        matchday: 10,
        competition: 'Propathlima League',
        opponent: 'Asteiatores FC',
        home_away: 'away',
        status: 'finished',
        our_score: 7,
        opp_score: 10,
        date_time: '2024-01-18T21:00',
        venue: 'Thunders Sports Arena',
        report:
          'In a spectacular, high-scoring game, our team was defeated 7–10 in Agios Antonios, playing there for the first time. Although we opened the scoring through Giorgos Papanikolopoulos, we soon found ourselves trailing 1–4 by the end of the first quarter — a first for the team this season. Despite constant reactions and pressure for the equaliser, we kept conceding and could not overturn a very strong Asteiatores FC side.\n\nMany thanks to Asteiatores FC for a hard-fought match — we wish them every success in the rest of the competition. We continue, stronger. 🟣⚫️',
        video_url: 'https://www.youtube.com/embed/VrCKcd2mbqA',
        image_url: null,
      },
      {
        matchday: 11,
        competition: 'Propathlima League',
        opponent: 'Deportivo Tavernas',
        home_away: 'home',
        status: 'scheduled',
        our_score: null,
        opp_score: null,
        date_time: '2024-01-25T21:00',
        venue: 'Fokianos Arena',
        report: null,
        video_url: null,
        image_url: null,
      },
    ];
    const tx = db.transaction((rows) => rows.forEach((row) => insert.run(row)));
    tx(matches);
  }

  const hasProducts = db.prepare('SELECT COUNT(*) AS n FROM products').get().n > 0;
  if (!hasProducts) {
    const insert = db.prepare(`
      INSERT INTO products (name, description, price_cents, image_url, sizes, active)
      VALUES (@name, @description, @price_cents, @image_url, @sizes, @active)
    `);
    // Sample prices — set the real ones in the admin panel before going live.
    const products = [
      {
        name: 'Home Kit 2023/24',
        description:
          'The official Partouzan FC home jersey in club purple & black, produced by VSR and sponsored by Aggelopoulos-Lambropoulos O.E.',
        price_cents: 3500,
        image_url: '/assets/img/kits.jpg',
        sizes: 'S,M,L,XL,XXL',
        active: 1,
      },
      {
        name: 'Goalkeeper Kit 2023/24',
        description: 'The official Partouzan FC goalkeeper jersey — same VSR quality, keeper colours.',
        price_cents: 3500,
        image_url: '/assets/img/kits.jpg',
        sizes: 'S,M,L,XL,XXL',
        active: 1,
      },
    ];
    const tx = db.transaction((rows) => rows.forEach((row) => insert.run(row)));
    tx(products);
  }

  const hasStandings = db.prepare('SELECT COUNT(*) AS n FROM standings').get().n > 0;
  if (!hasStandings) {
    const insert = db.prepare(`
      INSERT INTO standings (team, played, wins, draws, losses, goals_for, goals_against, points, is_us)
      VALUES (@team, @played, @wins, @draws, @losses, @goals_for, @goals_against, @points, @is_us)
    `);
    // Sample Group F table — maintained by the club through the admin panel.
    const rows = [
      { team: 'Asteiatores FC', played: 10, wins: 8, draws: 1, losses: 1, goals_for: 52, goals_against: 30, points: 25, is_us: 0 },
      { team: 'Atletico Bobonieras', played: 10, wins: 6, draws: 2, losses: 2, goals_for: 41, goals_against: 28, points: 20, is_us: 0 },
      { team: 'Partouzan FC', played: 10, wins: 5, draws: 2, losses: 3, goals_for: 38, goals_against: 33, points: 17, is_us: 1 },
      { team: 'Deportivo Tavernas', played: 10, wins: 4, draws: 1, losses: 5, goals_for: 30, goals_against: 34, points: 13, is_us: 0 },
      { team: 'Olympiakos Gialovas', played: 10, wins: 2, draws: 2, losses: 6, goals_for: 25, goals_against: 41, points: 8, is_us: 0 },
      { team: 'AO Thourias', played: 10, wins: 1, draws: 2, losses: 7, goals_for: 22, goals_against: 42, points: 5, is_us: 0 },
    ];
    const tx = db.transaction((r) => r.forEach((row) => insert.run(row)));
    tx(rows);
  }
}

seed();

module.exports = db;
