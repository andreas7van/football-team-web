/**
 * Instagram Graph API sync.
 * Pulls the club account's posts (permalinks only) and upserts them into
 * instagram_posts, where the public Social page renders them as official
 * embeds. Long-lived tokens (60 days) are auto-refreshed weekly.
 *
 * Free to use — requires an Instagram Professional account connected to a
 * Meta app, and a long-lived access token pasted in Admin → Instagram.
 */

const fs = require('fs');
const path = require('path');
const db = require('./db');

const GRAPH = 'https://graph.instagram.com';
const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads', 'instagram');
const PERMALINK = /instagram\.com\/(p|reel|tv)\/([A-Za-z0-9_-]{5,40})/;
const REFRESH_EVERY_MS = 7 * 24 * 3600 * 1000; // refresh weekly, well inside the 60-day window
const MAX_POSTS = 500;

function getSetting(key) {
  return db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value ?? null;
}

function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

function status() {
  const count = db.prepare("SELECT COUNT(*) AS n FROM instagram_posts WHERE source = 'api'").get().n;
  return {
    configured: Boolean(getSetting('instagram_token')),
    last_sync: getSetting('instagram_last_sync'),
    last_error: getSetting('instagram_last_error'),
    synced_posts: count,
  };
}

function saveToken(token) {
  setSetting('instagram_token', token);
  setSetting('instagram_token_refreshed_at', String(Date.now()));
  setSetting('instagram_last_error', null);
}

async function maybeRefreshToken(token) {
  const last = Number(getSetting('instagram_token_refreshed_at') || 0);
  if (Date.now() - last < REFRESH_EVERY_MS) return token;
  try {
    const res = await fetch(
      `${GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`
    );
    const data = await res.json();
    if (res.ok && data.access_token) {
      setSetting('instagram_token', data.access_token);
      setSetting('instagram_token_refreshed_at', String(Date.now()));
      return data.access_token;
    }
    console.warn('[instagram] Token refresh failed:', data.error?.message || res.status);
  } catch (err) {
    console.warn('[instagram] Token refresh failed:', err.message);
  }
  return token;
}

async function sync() {
  let token = getSetting('instagram_token');
  if (!token) return { ok: false, error: 'No access token configured' };

  token = await maybeRefreshToken(token);

  const media = [];
  let url = `${GRAPH}/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=100&access_token=${encodeURIComponent(token)}`;
  try {
    while (url && media.length < MAX_POSTS) {
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) {
        const message = data.error?.message || `Instagram API error (${res.status})`;
        setSetting('instagram_last_error', message);
        return { ok: false, error: message };
      }
      media.push(...(data.data || []));
      url = data.paging?.next || null;
    }
  } catch (err) {
    setSetting('instagram_last_error', err.message);
    return { ok: false, error: `Could not reach Instagram: ${err.message}` };
  }

  // Download each post's image once, so the news feed never depends on
  // Instagram's expiring CDN URLs.
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const images = new Map();
  for (const item of media) {
    const match = PERMALINK.exec(item.permalink || '');
    if (!match) continue;
    const shortcode = match[2];
    const file = path.join(UPLOADS_DIR, `${shortcode}.jpg`);
    if (fs.existsSync(file)) {
      images.set(shortcode, `/uploads/instagram/${shortcode}.jpg`);
      continue;
    }
    const source = item.media_type === 'VIDEO' ? item.thumbnail_url : item.media_url;
    if (!source) continue;
    try {
      const res = await fetch(source);
      if (!res.ok) continue;
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      images.set(shortcode, `/uploads/instagram/${shortcode}.jpg`);
    } catch (err) {
      console.warn(`[instagram] Could not download image for ${shortcode}:`, err.message);
    }
  }

  const before = db.prepare('SELECT COUNT(*) AS n FROM instagram_posts').get().n;
  const upsert = db.prepare(`
    INSERT INTO instagram_posts (url, shortcode, kind, source, created_at, caption, media_type, local_image)
    VALUES (@url, @shortcode, @kind, 'api', @created_at, @caption, @media_type, @local_image)
    ON CONFLICT(url) DO UPDATE SET
      caption = excluded.caption,
      media_type = excluded.media_type,
      local_image = COALESCE(excluded.local_image, instagram_posts.local_image),
      created_at = excluded.created_at,
      source = 'api'
  `);
  const tx = db.transaction((items) => {
    for (const item of items) {
      const match = PERMALINK.exec(item.permalink || '');
      if (!match) continue;
      const kind = match[1] === 'reel' ? 'reel' : 'p'; // /tv/ posts embed fine via /p/
      const created_at = (item.timestamp || '').slice(0, 19).replace('T', ' ') || null;
      upsert.run({
        url: `https://www.instagram.com/${kind}/${match[2]}/`,
        shortcode: match[2],
        kind,
        created_at: created_at || new Date().toISOString().slice(0, 19).replace('T', ' '),
        caption: item.caption || null,
        media_type: item.media_type || null,
        local_image: images.get(match[2]) || null,
      });
    }
  });
  tx(media);
  const added = db.prepare('SELECT COUNT(*) AS n FROM instagram_posts').get().n - before;

  setSetting('instagram_last_sync', new Date().toISOString());
  setSetting('instagram_last_error', null);
  return { ok: true, fetched: media.length, added };
}

/** Sync on boot and every 6 hours, when a token is configured. */
function startAutoSync() {
  const run = () => {
    if (!getSetting('instagram_token')) return;
    sync()
      .then((r) => console.log(r.ok ? `[instagram] Synced ${r.fetched} posts (${r.added} new)` : `[instagram] Sync failed: ${r.error}`))
      .catch((err) => console.warn('[instagram] Sync failed:', err.message));
  };
  run();
  setInterval(run, 6 * 3600 * 1000).unref();
}

module.exports = { sync, status, saveToken, startAutoSync };
