/**
 * Partouzan FC — admin panel.
 * Login + CRUD for matches, players, standings; contact-message inbox.
 */

const state = { matches: [], players: [], standings: [], messages: [] };

document.addEventListener('DOMContentLoaded', async () => {
  document.querySelector('#login-form').addEventListener('submit', onLogin);
  document.querySelector('#logout-btn').addEventListener('click', onLogout);
  document.querySelectorAll('.tab-link').forEach((btn) => btn.addEventListener('click', () => showTab(btn.dataset.tab)));

  bindCrudForm('match-form', 'match-cancel', saveMatch, 'match-form-title', 'Add match', 'Edit match');
  bindCrudForm('player-form', 'player-cancel', savePlayer, 'player-form-title', 'Add player', 'Edit player');
  bindCrudForm('standing-form', 'standing-cancel', saveStanding, 'standing-form-title', 'Add team', 'Edit team');
  bindCrudForm('product-form', 'product-cancel', saveProduct, 'product-form-title', 'Add product', 'Edit product');
  document.querySelector('#instagram-form').addEventListener('submit', onAddInstagram);
  document.querySelector('#instagram-token-form').addEventListener('submit', onSaveInstagramToken);
  document.querySelector('#ig-sync-now').addEventListener('click', onSyncInstagram);
  document.querySelector('#password-form').addEventListener('submit', onChangePassword);

  const me = await fetch('/api/auth/me');
  if (me.ok) enterApp((await me.json()).username);
  else document.querySelector('#login-view').hidden = false;
});

/* ---------------------------------- helpers ---------------------------------- */

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && !path.startsWith('/auth')) {
    location.reload();
    throw new Error('Session expired');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function setStatus(tab, kind, text) {
  const el = document.querySelector(`[data-status="${tab}"]`);
  if (!el) return;
  el.textContent = text;
  el.className = `form-status${kind ? ` form-status--${kind}` : ''}`;
  if (kind === 'ok') setTimeout(() => { el.textContent = ''; }, 3000);
}

function formatDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/* ------------------------------- auth & layout ------------------------------- */

async function onLogin(event) {
  event.preventDefault();
  const form = event.target;
  const status = document.querySelector('#login-status');
  status.textContent = '';
  try {
    const data = Object.fromEntries(new FormData(form).entries());
    const res = await api('/auth/login', { method: 'POST', body: data });
    form.reset();
    enterApp(res.username);
  } catch (err) {
    status.textContent = err.message;
    status.className = 'form-status form-status--error';
  }
}

async function onLogout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  location.reload();
}

function enterApp(username) {
  document.querySelector('#login-view').hidden = true;
  document.querySelector('#admin-nav').hidden = false;
  document.querySelector('#admin-session').hidden = false;
  document.querySelector('#admin-username').textContent = username;
  showTab('matches');
  refreshAll();
}

function showTab(tab) {
  document.querySelectorAll('.tab-view').forEach((v) => { v.hidden = v.id !== `tab-${tab}`; });
  document.querySelectorAll('.tab-link').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

async function refreshAll() {
  await Promise.all([loadMatches(), loadPlayers(), loadStandings(), loadInstagram(), loadInstagramStatus(), loadProducts(), loadOrders(), loadMessages()]);
}

/* ------------------------------- generic CRUD -------------------------------- */

function bindCrudForm(formId, cancelId, saveFn, titleId, addTitle, editTitle) {
  const form = document.querySelector(`#${formId}`);
  const cancel = document.querySelector(`#${cancelId}`);
  form.addEventListener('submit', (e) => { e.preventDefault(); saveFn(form); });
  cancel.addEventListener('click', () => resetForm(form, cancel, titleId, addTitle));
  form._enterEdit = () => {
    document.querySelector(`#${titleId}`).textContent = editTitle;
    cancel.hidden = false;
  };
  form._reset = () => resetForm(form, cancel, titleId, addTitle);
}

function resetForm(form, cancel, titleId, addTitle) {
  form.reset();
  form.elements.id.value = '';
  document.querySelector(`#${titleId}`).textContent = addTitle;
  cancel.hidden = true;
}

function formData(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  form.querySelectorAll('input[type="checkbox"]').forEach((cb) => { data[cb.name] = cb.checked; });
  return data;
}

/* ---------------------------------- matches ---------------------------------- */

async function loadMatches() {
  state.matches = await api('/matches');
  const rows = state.matches.map((m) => `
    <tr>
      <td class="num">${m.matchday ?? '—'}</td>
      <td>${esc(m.opponent)}</td>
      <td>${m.home_away === 'home' ? 'Home' : 'Away'}</td>
      <td>${m.status === 'finished' ? `${m.our_score}–${m.opp_score}` : 'Scheduled'}</td>
      <td>${esc(formatDate(m.date_time))}</td>
      <td class="row-actions">
        <button data-edit="${m.id}">Edit</button>
        <button class="danger" data-delete="${m.id}">Delete</button>
      </td>
    </tr>`).join('');
  const table = document.querySelector('#matches-table');
  table.innerHTML = `
    <thead><tr><th class="num">MD</th><th>Opponent</th><th>H/A</th><th>Result</th><th>Date</th><th></th></tr></thead>
    <tbody>${rows}</tbody>`;
  table.onclick = (e) => {
    const editId = e.target.dataset?.edit;
    const deleteId = e.target.dataset?.delete;
    if (editId) editMatch(Number(editId));
    if (deleteId) removeItem('matches', Number(deleteId), loadMatches);
  };
}

function editMatch(id) {
  const m = state.matches.find((x) => x.id === id);
  const form = document.querySelector('#match-form');
  form.elements.id.value = m.id;
  form.elements.matchday.value = m.matchday ?? '';
  form.elements.opponent.value = m.opponent;
  form.elements.home_away.value = m.home_away;
  form.elements.status.value = m.status;
  form.elements.date_time.value = m.date_time.slice(0, 16);
  form.elements.venue.value = m.venue ?? '';
  form.elements.our_score.value = m.our_score ?? '';
  form.elements.opp_score.value = m.opp_score ?? '';
  form.elements.report.value = m.report ?? '';
  form.elements.video_url.value = m.video_url ?? '';
  form.elements.image_url.value = m.image_url ?? '';
  form._enterEdit();
  form.scrollIntoView({ behavior: 'smooth' });
}

async function saveMatch(form) {
  const data = formData(form);
  try {
    if (data.id) await api(`/admin/matches/${data.id}`, { method: 'PUT', body: data });
    else await api('/admin/matches', { method: 'POST', body: data });
    form._reset();
    setStatus('matches', 'ok', 'Match saved.');
    loadMatches();
  } catch (err) {
    setStatus('matches', 'error', err.message);
  }
}

/* ---------------------------------- players ---------------------------------- */

async function loadPlayers() {
  state.players = await api('/players');
  const rows = state.players.map((p) => `
    <tr>
      <td class="num">${p.number ?? '—'}</td>
      <td>${esc(p.name)}${p.is_captain ? '<span class="captain-badge" title="Captain">C</span>' : ''}</td>
      <td>${esc(p.position)}</td>
      <td class="num">${p.goals}</td>
      <td class="num">${p.assists}</td>
      <td class="num">${p.yellow_cards}</td>
      <td class="num">${p.red_cards}</td>
      <td class="num">${p.appearances}</td>
      <td class="row-actions">
        <button data-edit="${p.id}">Edit</button>
        <button class="danger" data-delete="${p.id}">Delete</button>
      </td>
    </tr>`).join('');
  const table = document.querySelector('#players-table');
  table.innerHTML = `
    <thead><tr><th class="num">#</th><th>Player</th><th>Position</th><th class="num">G</th><th class="num">A</th><th class="num">Y</th><th class="num">R</th><th class="num">Caps</th><th></th></tr></thead>
    <tbody>${rows}</tbody>`;
  table.onclick = (e) => {
    const editId = e.target.dataset?.edit;
    const deleteId = e.target.dataset?.delete;
    if (editId) editPlayer(Number(editId));
    if (deleteId) removeItem('players', Number(deleteId), loadPlayers);
  };
}

function editPlayer(id) {
  const p = state.players.find((x) => x.id === id);
  const form = document.querySelector('#player-form');
  form.elements.id.value = p.id;
  form.elements.number.value = p.number ?? '';
  form.elements.name.value = p.name;
  form.elements.position.value = p.position;
  form.elements.is_captain.checked = Boolean(p.is_captain);
  form.elements.goals.value = p.goals;
  form.elements.assists.value = p.assists;
  form.elements.yellow_cards.value = p.yellow_cards;
  form.elements.red_cards.value = p.red_cards;
  form.elements.appearances.value = p.appearances;
  form._enterEdit();
  form.scrollIntoView({ behavior: 'smooth' });
}

async function savePlayer(form) {
  const data = formData(form);
  try {
    if (data.id) await api(`/admin/players/${data.id}`, { method: 'PUT', body: data });
    else await api('/admin/players', { method: 'POST', body: data });
    form._reset();
    setStatus('players', 'ok', 'Player saved.');
    loadPlayers();
  } catch (err) {
    setStatus('players', 'error', err.message);
  }
}

/* --------------------------------- standings --------------------------------- */

async function loadStandings() {
  state.standings = await api('/standings');
  const rows = state.standings.map((s, i) => `
    <tr class="${s.is_us ? 'is-us' : ''}">
      <td class="num">${i + 1}</td>
      <td>${esc(s.team)}</td>
      <td class="num">${s.played}</td>
      <td class="num">${s.wins}</td>
      <td class="num">${s.draws}</td>
      <td class="num">${s.losses}</td>
      <td class="num">${s.goals_for}</td>
      <td class="num">${s.goals_against}</td>
      <td class="num">${s.points}</td>
      <td class="row-actions">
        <button data-edit="${s.id}">Edit</button>
        <button class="danger" data-delete="${s.id}">Delete</button>
      </td>
    </tr>`).join('');
  const table = document.querySelector('#standings-table');
  table.innerHTML = `
    <thead><tr><th class="num">Pos</th><th>Team</th><th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">GF</th><th class="num">GA</th><th class="num">Pts</th><th></th></tr></thead>
    <tbody>${rows}</tbody>`;
  table.onclick = (e) => {
    const editId = e.target.dataset?.edit;
    const deleteId = e.target.dataset?.delete;
    if (editId) editStanding(Number(editId));
    if (deleteId) removeItem('standings', Number(deleteId), loadStandings);
  };
}

function editStanding(id) {
  const s = state.standings.find((x) => x.id === id);
  const form = document.querySelector('#standing-form');
  form.elements.id.value = s.id;
  form.elements.team.value = s.team;
  form.elements.played.value = s.played;
  form.elements.wins.value = s.wins;
  form.elements.draws.value = s.draws;
  form.elements.losses.value = s.losses;
  form.elements.goals_for.value = s.goals_for;
  form.elements.goals_against.value = s.goals_against;
  form.elements.points.value = s.points;
  form.elements.is_us.checked = Boolean(s.is_us);
  form._enterEdit();
  form.scrollIntoView({ behavior: 'smooth' });
}

async function saveStanding(form) {
  const data = formData(form);
  try {
    if (data.id) await api(`/admin/standings/${data.id}`, { method: 'PUT', body: data });
    else await api('/admin/standings', { method: 'POST', body: data });
    form._reset();
    setStatus('standings', 'ok', 'Team saved.');
    loadStandings();
  } catch (err) {
    setStatus('standings', 'error', err.message);
  }
}

/* --------------------------------- instagram --------------------------------- */

async function loadInstagram() {
  const posts = await api('/instagram');
  const rows = posts.map((p) => `
    <tr>
      <td>${p.kind === 'reel' ? 'Reel' : 'Post'}</td>
      <td>${p.source === 'api' ? 'Auto-sync' : 'Manual'}</td>
      <td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a></td>
      <td>${esc(formatDate(p.created_at + 'Z'))}</td>
      <td class="row-actions"><button class="danger" data-delete="${p.id}">Delete</button></td>
    </tr>`).join('');
  const table = document.querySelector('#instagram-table');
  table.innerHTML = `
    <thead><tr><th>Type</th><th>Source</th><th>Link</th><th>Date</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">No posts added yet.</td></tr>'}</tbody>`;
  table.onclick = async (e) => {
    const deleteId = e.target.dataset?.delete;
    if (!deleteId || !confirm('Remove this post from the site?')) return;
    try {
      await api(`/admin/instagram/${deleteId}`, { method: 'DELETE' });
      setStatus('instagram', 'ok', 'Removed.');
      loadInstagram();
    } catch (err) {
      setStatus('instagram', 'error', err.message);
    }
  };
}

async function loadInstagramStatus() {
  try {
    const s = await api('/admin/instagram/status');
    const el = document.querySelector('#ig-sync-status');
    if (!s.configured) {
      el.textContent = 'Status: not configured — posts can still be added manually below.';
      return;
    }
    const parts = [`connected`, `${s.synced_posts} synced posts`];
    if (s.last_sync) parts.push(`last sync ${formatDate(s.last_sync)}`);
    if (s.last_error) parts.push(`last error: ${s.last_error}`);
    el.textContent = `Status: ${parts.join(' · ')}`;
  } catch { /* status is informational only */ }
}

async function onSaveInstagramToken(event) {
  event.preventDefault();
  const form = event.target;
  const token = form.elements.token.value.trim();
  if (!token) { setStatus('instagram-sync', 'error', 'Paste a token first.'); return; }
  setStatus('instagram-sync', '', 'Saving & syncing…');
  try {
    const r = await api('/admin/instagram/token', { method: 'PUT', body: { token } });
    form.reset();
    setStatus('instagram-sync', 'ok', `Connected — fetched ${r.fetched} posts (${r.added} new).`);
    loadInstagramStatus();
    loadInstagram();
  } catch (err) {
    setStatus('instagram-sync', 'error', err.message);
    loadInstagramStatus();
  }
}

async function onSyncInstagram() {
  setStatus('instagram-sync', '', 'Syncing…');
  try {
    const r = await api('/admin/instagram/sync', { method: 'POST' });
    setStatus('instagram-sync', 'ok', `Fetched ${r.fetched} posts (${r.added} new).`);
    loadInstagramStatus();
    loadInstagram();
  } catch (err) {
    setStatus('instagram-sync', 'error', err.message);
    loadInstagramStatus();
  }
}

async function onAddInstagram(event) {
  event.preventDefault();
  const form = event.target;
  try {
    await api('/admin/instagram', { method: 'POST', body: Object.fromEntries(new FormData(form).entries()) });
    form.reset();
    setStatus('instagram', 'ok', 'Post added — it is now live on the Social page.');
    loadInstagram();
  } catch (err) {
    setStatus('instagram', 'error', err.message);
  }
}

/* ---------------------------------- messages ---------------------------------- */

async function loadMessages() {
  state.messages = await api('/admin/messages');
  const unread = state.messages.filter((m) => !m.is_read).length;
  const badge = document.querySelector('#unread-badge');
  badge.hidden = unread === 0;
  badge.textContent = unread;

  const list = document.querySelector('#messages-list');
  if (!state.messages.length) {
    list.innerHTML = '<p class="data-empty">No messages yet.</p>';
    return;
  }
  list.innerHTML = state.messages.map((m) => `
    <article class="message-card ${m.is_read ? '' : 'is-unread'}">
      <div class="message-card__top">
        <strong>${esc(m.subject)}</strong>
        <span>from ${esc(m.name)}</span>
        <span class="when">${esc(formatDate(m.created_at + 'Z'))}</span>
      </div>
      <p class="message-card__contact">${[m.email, m.phone].filter(Boolean).map(esc).join(' · ') || 'No contact details'}</p>
      <p class="message-card__body">${esc(m.message)}</p>
      <div class="row-actions" style="justify-content: flex-start;">
        ${m.is_read ? '' : `<button data-read="${m.id}">Mark as read</button>`}
        <button class="danger" data-delete="${m.id}">Delete</button>
      </div>
    </article>`).join('');
  list.onclick = async (e) => {
    const readId = e.target.dataset?.read;
    const deleteId = e.target.dataset?.delete;
    try {
      if (readId) { await api(`/admin/messages/${readId}/read`, { method: 'PUT' }); loadMessages(); }
      if (deleteId && confirm('Delete this message?')) { await api(`/admin/messages/${deleteId}`, { method: 'DELETE' }); loadMessages(); }
    } catch (err) {
      setStatus('messages', 'error', err.message);
    }
  };
}

/* ----------------------------------- shop ------------------------------------ */

function euros(cents) {
  return `€${(cents / 100).toFixed(2)}`;
}

async function loadProducts() {
  state.products = await api('/admin/products');
  const rows = state.products.map((p) => `
    <tr>
      <td>${esc(p.name)}</td>
      <td class="num">${euros(p.price_cents)}</td>
      <td>${esc(p.sizes) || '—'}</td>
      <td>${p.active ? 'Visible' : 'Hidden'}</td>
      <td class="row-actions">
        <button data-edit="${p.id}">Edit</button>
        <button class="danger" data-delete="${p.id}">Delete</button>
      </td>
    </tr>`).join('');
  const table = document.querySelector('#products-table');
  table.innerHTML = `
    <thead><tr><th>Product</th><th class="num">Price</th><th>Sizes</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">No products yet.</td></tr>'}</tbody>`;
  table.onclick = (e) => {
    const editId = e.target.dataset?.edit;
    const deleteId = e.target.dataset?.delete;
    if (editId) editProduct(Number(editId));
    if (deleteId) deleteProduct(Number(deleteId));
  };
}

async function deleteProduct(id) {
  if (!confirm('Delete this product? This cannot be undone.')) return;
  try {
    await api(`/admin/products/${id}`, { method: 'DELETE' });
    setStatus('shop', 'ok', 'Product deleted.');
    loadProducts();
  } catch (err) {
    setStatus('shop', 'error', err.message);
  }
}

function editProduct(id) {
  const p = state.products.find((x) => x.id === id);
  const form = document.querySelector('#product-form');
  form.elements.id.value = p.id;
  form.elements.name.value = p.name;
  form.elements.price.value = (p.price_cents / 100).toFixed(2);
  form.elements.sizes.value = p.sizes;
  form.elements.active.checked = Boolean(p.active);
  form.elements.image_url.value = p.image_url ?? '';
  form.elements.description.value = p.description ?? '';
  form._enterEdit();
  form.scrollIntoView({ behavior: 'smooth' });
}

async function saveProduct(form) {
  const data = formData(form);
  try {
    if (data.id) await api(`/admin/products/${data.id}`, { method: 'PUT', body: data });
    else await api('/admin/products', { method: 'POST', body: data });
    form._reset();
    setStatus('shop', 'ok', 'Product saved.');
    loadProducts();
  } catch (err) {
    setStatus('shop', 'error', err.message);
  }
}

/* ---------------------------------- orders ----------------------------------- */

const ORDER_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

async function loadOrders() {
  state.orders = await api('/admin/orders');
  const pending = state.orders.filter((o) => o.status === 'pending').length;
  const badge = document.querySelector('#pending-badge');
  badge.hidden = pending === 0;
  badge.textContent = pending;

  const list = document.querySelector('#orders-list');
  if (!state.orders.length) {
    list.innerHTML = '<p class="data-empty">No orders yet.</p>';
    return;
  }
  list.innerHTML = state.orders.map((o) => `
    <article class="message-card ${o.status === 'pending' ? 'is-unread' : ''}">
      <div class="message-card__top">
        <strong>Order #${o.id} · ${euros(o.total_cents)}</strong>
        <span>${esc(o.customer_name)}</span>
        <span class="when">${esc(formatDate(o.created_at + 'Z'))}</span>
      </div>
      <p class="message-card__contact">
        ${[o.email, o.phone].filter(Boolean).map(esc).join(' · ')}
        · ${o.delivery === 'courier' ? `Courier${o.address ? ` — ${esc(o.address)}` : ''}` : 'Pickup'}
        · ${o.payment_method === 'bank_transfer' ? 'Bank transfer' : 'Cash'}
      </p>
      <ul class="order-items">
        ${o.items.map((i) => `<li>${esc(i.product_name)}${i.size ? ` (${esc(i.size)})` : ''} × ${i.qty} — ${euros(i.price_cents * i.qty)}</li>`).join('')}
      </ul>
      ${o.notes ? `<p class="message-card__body">Notes: ${esc(o.notes)}</p>` : ''}
      <div class="row-actions" style="justify-content: flex-start;">
        <label class="order-status-label">Status
          <select data-order="${o.id}">
            ${ORDER_STATUSES.map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </label>
        <button class="danger" data-delete-order="${o.id}">Delete</button>
      </div>
    </article>`).join('');

  list.onchange = async (e) => {
    const orderId = e.target.dataset?.order;
    if (!orderId) return;
    try {
      await api(`/admin/orders/${orderId}/status`, { method: 'PUT', body: { status: e.target.value } });
      setStatus('orders', 'ok', `Order #${orderId} → ${e.target.value}.`);
      loadOrders();
    } catch (err) {
      setStatus('orders', 'error', err.message);
    }
  };
  list.onclick = async (e) => {
    const deleteId = e.target.dataset?.deleteOrder;
    if (!deleteId || !confirm('Delete this order? This cannot be undone.')) return;
    try {
      await api(`/admin/orders/${deleteId}`, { method: 'DELETE' });
      setStatus('orders', 'ok', 'Order deleted.');
      loadOrders();
    } catch (err) {
      setStatus('orders', 'error', err.message);
    }
  };
}

/* ----------------------------------- delete ----------------------------------- */

async function removeItem(resource, id, reload) {
  if (!confirm('Delete this entry? This cannot be undone.')) return;
  try {
    await api(`/admin/${resource}/${id}`, { method: 'DELETE' });
    setStatus(resource, 'ok', 'Deleted.');
    reload();
  } catch (err) {
    setStatus(resource, 'error', err.message);
  }
}

/* ---------------------------------- settings ---------------------------------- */

async function onChangePassword(event) {
  event.preventDefault();
  const form = event.target;
  try {
    await api('/admin/password', { method: 'PUT', body: Object.fromEntries(new FormData(form).entries()) });
    form.reset();
    setStatus('settings', 'ok', 'Password updated.');
  } catch (err) {
    setStatus('settings', 'error', err.message);
  }
}
