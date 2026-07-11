/**
 * Partouzan FC — site scripts.
 * UI behaviour (nav, scroll) plus data rendering from the club REST API.
 */

document.addEventListener('DOMContentLoaded', () => {
  initMobileNav();
  initScrollToTop();
  initContactForm();

  renderInto('#next-match', renderNextMatch);
  renderInto('#latest-results', (el) => renderResults(el, 2));
  renderInto('#all-results', (el) => renderResults(el, null));
  renderInto('#upcoming-fixtures', renderFixtures);
  renderInto('#squad-table', renderSquad);
  renderInto('#league-table', renderStandings);
  renderInto('#instagram-feed', renderInstagram);
  renderInto('#news-feed', renderNews);

  initScrollReveal();
});

/* --------------------------------- helpers --------------------------------- */

async function api(path) {
  const res = await fetch(`/api${path}`);
  if (!res.ok) throw new Error(`API ${path} failed (${res.status})`);
  return res.json();
}

/** Escape user/admin-entered text before inserting into HTML. */
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
  return `${date} · ${time}`;
}

async function renderInto(selector, renderer) {
  const el = document.querySelector(selector);
  if (!el) return;
  try {
    await renderer(el);
  } catch (err) {
    console.error(err);
    el.innerHTML = '<p class="data-error">Could not load data — please try again later.</p>';
  }
}

/* ------------------------------ match rendering ----------------------------- */

function matchTeams(match) {
  const us = 'Partouzan FC';
  return match.home_away === 'home'
    ? { left: us, right: match.opponent }
    : { left: match.opponent, right: us };
}

function matchScore(match) {
  if (match.status !== 'finished') return 'VS';
  return match.home_away === 'home'
    ? `${match.our_score} – ${match.opp_score}`
    : `${match.opp_score} – ${match.our_score}`;
}

function resultChip(match) {
  if (match.status !== 'finished') return '<span class="result-chip result-chip--upcoming">Upcoming</span>';
  if (match.our_score > match.opp_score) return '<span class="result-chip result-chip--win">Win</span>';
  if (match.our_score < match.opp_score) return '<span class="result-chip result-chip--loss">Loss</span>';
  return '<span class="result-chip result-chip--draw">Draw</span>';
}

function matchCard(match, { withReport = true } = {}) {
  const teams = matchTeams(match);
  const report = withReport && match.report
    ? `<div class="match-card__report">
         ${match.report.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join('')}
         ${matchMedia(match)}
       </div>`
    : '';
  return `
    <article class="match-card reveal">
      <div class="match-card__top">
        <span>${match.matchday ? `Matchday ${esc(match.matchday)}` : esc(match.competition)}</span>
        ${resultChip(match)}
      </div>
      <div class="scoreline">
        <span class="team">${esc(teams.left)}</span>
        <span class="score">${matchScore(match)}</span>
        <span class="team">${esc(teams.right)}</span>
      </div>
      <div class="match-card__meta">
        <span>${esc(formatDate(match.date_time))}</span>
        ${match.venue ? `<span>${esc(match.venue)}</span>` : ''}
      </div>
      ${report}
    </article>`;
}

function matchMedia(match) {
  if (match.video_url && /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com)\/embed\//.test(match.video_url)) {
    return `<div class="match-card__media"><iframe src="${esc(match.video_url)}" title="Match highlights" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`;
  }
  if (match.image_url) {
    return `<div class="match-card__media"><img src="${esc(match.image_url)}" alt="Match photo" loading="lazy"></div>`;
  }
  return '';
}

/* --------------------------------- sections --------------------------------- */

async function renderNextMatch(el) {
  const match = await api('/matches/next');
  if (!match) {
    el.closest('section')?.remove();
    return;
  }
  const teams = matchTeams(match);
  el.innerHTML = `
    <div class="next-match reveal">
      <div class="next-match__label">Next match · ${match.matchday ? `Matchday ${esc(match.matchday)}` : esc(match.competition)}</div>
      <div class="next-match__teams">
        <span>${esc(teams.left)}</span><em>vs</em><span>${esc(teams.right)}</span>
      </div>
      <div class="next-match__meta">
        <span>${esc(formatDate(match.date_time))}</span>
        ${match.venue ? `<span>${esc(match.venue)}</span>` : ''}
      </div>
      <div class="countdown" data-kickoff="${esc(match.date_time)}"></div>
    </div>`;
  startCountdown(el.querySelector('.countdown'));
}

function startCountdown(el) {
  if (!el) return;
  const kickoff = new Date(el.dataset.kickoff).getTime();
  if (Number.isNaN(kickoff)) return;
  const tick = () => {
    const diff = kickoff - Date.now();
    if (diff <= 0) {
      el.innerHTML = '<span class="countdown__live">Matchday!</span>';
      clearInterval(timer);
      return;
    }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    el.innerHTML = [
      ['Days', d], ['Hrs', h], ['Min', m], ['Sec', s],
    ].map(([label, value]) => `<span class="countdown__cell"><strong>${String(value).padStart(2, '0')}</strong><small>${label}</small></span>`).join('');
  };
  tick();
  const timer = setInterval(tick, 1000);
}

async function renderResults(el, limit) {
  let matches = await api('/matches?status=finished');
  if (limit) matches = matches.slice(0, limit);
  el.innerHTML = matches.length
    ? matches.map((m) => matchCard(m)).join('')
    : '<p class="data-empty">No results yet — check back after our first match.</p>';
}

async function renderFixtures(el) {
  const matches = await api('/matches?status=scheduled');
  matches.sort((a, b) => a.date_time.localeCompare(b.date_time));
  el.innerHTML = matches.length
    ? matches.map((m) => matchCard(m, { withReport: false })).join('')
    : '<p class="data-empty">No upcoming fixtures scheduled at the moment.</p>';
}

async function renderSquad(el) {
  const players = await api('/players');
  const rows = players.map((p) => `
    <tr>
      <td class="num">${p.number ?? '—'}</td>
      <td>${esc(p.name)}${p.is_captain ? '<span class="captain-badge" title="Captain">C</span>' : ''}</td>
      <td>${esc(p.position)}</td>
      <td class="num">${p.goals}</td>
      <td class="num">${p.assists}</td>
      <td class="num">${p.yellow_cards}</td>
      <td class="num">${p.red_cards}</td>
      <td class="num">${p.appearances}</td>
    </tr>`).join('');
  el.innerHTML = `
    <table class="stats">
      <thead>
        <tr>
          <th class="num">#</th><th>Player</th><th>Position</th>
          <th class="num">Goals</th><th class="num">Assists</th>
          <th class="num">Yellow</th><th class="num">Red</th><th class="num">Caps</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

async function renderStandings(el) {
  const rows = await api('/standings');
  const body = rows.map((r, i) => `
    <tr class="${r.is_us ? 'is-us' : ''}">
      <td class="num">${i + 1}</td>
      <td>${esc(r.team)}</td>
      <td class="num">${r.played}</td>
      <td class="num">${r.wins}</td>
      <td class="num">${r.draws}</td>
      <td class="num">${r.losses}</td>
      <td class="num">${r.goals_for}</td>
      <td class="num">${r.goals_against}</td>
      <td class="num">${r.goal_diff > 0 ? '+' : ''}${r.goal_diff}</td>
      <td class="num"><strong>${r.points}</strong></td>
    </tr>`).join('');
  el.innerHTML = `
    <table class="stats">
      <thead>
        <tr>
          <th class="num">Pos</th><th>Team</th>
          <th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th>
          <th class="num">GF</th><th class="num">GA</th><th class="num">GD</th><th class="num">Pts</th>
        </tr>
      </thead>
      <tbody>${body}</tbody>
    </table>`;
}

async function renderInstagram(el) {
  let posts = await api('/instagram');
  const limit = Number(el.dataset.limit) || 0;
  if (!posts.length) {
    if (limit) {
      el.closest('section')?.remove();
      return;
    }
    el.innerHTML = `<p class="data-empty">No posts yet — follow us on
      <a href="https://www.instagram.com/partouzan_fc2022/" target="_blank" rel="noopener">@partouzan_fc2022</a>.</p>`;
    return;
  }
  if (limit) posts = posts.slice(0, limit);
  el.innerHTML = posts
    .filter((p) => /^[A-Za-z0-9_-]+$/.test(p.shortcode) && (p.kind === 'p' || p.kind === 'reel'))
    .map((p) => `
      <div class="insta-card reveal">
        <iframe src="https://www.instagram.com/${p.kind}/${p.shortcode}/embed/captioned/"
                title="Instagram post by Partouzan FC" loading="lazy"
                allow="clipboard-write; encrypted-media; picture-in-picture; web-share"
                allowfullscreen></iframe>
      </div>`).join('');
}

async function renderNews(el) {
  const posts = await api('/news');
  if (!posts.length) {
    el.closest('section')?.remove();
    return;
  }
  el.innerHTML = posts.map((p) => {
    const when = formatDate(p.created_at.replace(' ', 'T') + 'Z').split(' · ')[0];
    return `
      <article class="news-card reveal">
        ${p.local_image ? `<img src="${esc(p.local_image)}" alt="" loading="lazy">` : ''}
        <div class="news-card__body">
          <p class="news-card__date">${esc(when)}${p.media_type === 'VIDEO' ? ' · Video' : ''}${p.media_type === 'CAROUSEL_ALBUM' ? ' · Gallery' : ''}</p>
          ${p.caption ? `<p class="news-card__text">${esc(p.caption)}</p>` : ''}
          <div class="news-card__actions">
            <button type="button" class="news-card__more" hidden>Read more</button>
            <a href="${esc(p.url)}" target="_blank" rel="noopener">View on Instagram &rarr;</a>
          </div>
        </div>
      </article>`;
  }).join('');

  // Show a "Read more" toggle only where the caption is actually clamped.
  el.querySelectorAll('.news-card').forEach((card) => {
    const text = card.querySelector('.news-card__text');
    const button = card.querySelector('.news-card__more');
    if (!text || !button) return;
    requestAnimationFrame(() => {
      if (text.scrollHeight > text.clientHeight + 2) button.hidden = false;
    });
    button.addEventListener('click', () => {
      const expanded = text.classList.toggle('is-expanded');
      button.textContent = expanded ? 'Show less' : 'Read more';
    });
  });
}

/* ------------------------------- contact form ------------------------------- */

function initContactForm() {
  const form = document.querySelector('#contact-form');
  if (!form) return;
  const status = document.querySelector('#form-status');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus(status, '', '');

    const data = Object.fromEntries(new FormData(form).entries());
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Something went wrong — please try again.');
      form.reset();
      setStatus(status, 'ok', 'Thank you! Your message has been sent — we will get back to you soon.');
    } catch (err) {
      setStatus(status, 'error', err.message);
    } finally {
      button.disabled = false;
    }
  });
}

function setStatus(el, kind, text) {
  if (!el) return;
  el.textContent = text;
  el.className = kind ? `form-status form-status--${kind}` : 'form-status';
}

/* ------------------------------- UI behaviour ------------------------------- */

function initMobileNav() {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('.site-nav');
  if (!toggle || !nav) return;

  const close = () => {
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
  };

  toggle.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

function initScrollToTop() {
  const button = document.querySelector('.to-top');
  if (!button) return;

  const onScroll = () => {
    button.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.6);
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  button.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function initScrollReveal() {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );

  const observe = (el) => observer.observe(el);
  document.querySelectorAll('.reveal').forEach(observe);

  // Cards rendered later from the API also fade in.
  new MutationObserver((mutations) => {
    mutations.forEach((m) => {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.matches?.('.reveal')) observe(node);
        node.querySelectorAll?.('.reveal').forEach(observe);
      });
    });
  }).observe(document.body, { childList: true, subtree: true });
}
