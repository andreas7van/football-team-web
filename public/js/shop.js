/**
 * Partouzan FC — shop page.
 * Product grid, localStorage cart and checkout via POST /api/orders.
 * Prices shown are informational; the server always recalculates from the DB.
 */

const CART_KEY = 'pfc-cart';

document.addEventListener('DOMContentLoaded', () => {
  if (!document.querySelector('#shop-products')) return;
  loadProducts();
  renderCart();

  document.querySelector('#co-delivery').addEventListener('change', (e) => {
    const group = document.querySelector('#co-address-group');
    group.hidden = e.target.value !== 'courier';
    document.querySelector('#co-address').required = e.target.value === 'courier';
  });

  document.querySelector('#checkout-form').addEventListener('submit', onCheckout);
});

/* --------------------------------- helpers --------------------------------- */

function escS(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function euros(cents) {
  return `€${(cents / 100).toFixed(2)}`;
}

function getCart() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(cart) ? cart : [];
  } catch {
    return [];
  }
}

function setCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  renderCart();
}

/* --------------------------------- products --------------------------------- */

let PRODUCTS = [];

async function loadProducts() {
  const el = document.querySelector('#shop-products');
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error(`API failed (${res.status})`);
    PRODUCTS = await res.json();
  } catch (err) {
    console.error(err);
    el.innerHTML = '<p class="data-error">Could not load products — please try again later.</p>';
    return;
  }
  if (!PRODUCTS.length) {
    el.innerHTML = '<p class="data-empty">The shop is currently empty — check back soon.</p>';
    return;
  }
  el.innerHTML = PRODUCTS.map((p) => {
    const sizes = p.sizes.split(',').map((s) => s.trim()).filter(Boolean);
    return `
      <article class="product-card reveal" data-id="${p.id}">
        ${p.image_url ? `<img src="${escS(p.image_url)}" alt="${escS(p.name)}" loading="lazy">` : ''}
        <div class="product-card__body">
          <h3>${escS(p.name)}</h3>
          ${p.description ? `<p>${escS(p.description)}</p>` : ''}
          <p class="product-card__price">${euros(p.price_cents)}</p>
          <div class="product-card__controls">
            ${sizes.length ? `
              <label>Size
                <select data-size>${sizes.map((s) => `<option>${escS(s)}</option>`).join('')}</select>
              </label>` : ''}
            <label>Qty
              <input type="number" data-qty value="1" min="1" max="20">
            </label>
            <button class="btn btn-primary" data-add>Add to order</button>
          </div>
        </div>
      </article>`;
  }).join('');

  el.addEventListener('click', (e) => {
    if (!e.target.matches('[data-add]')) return;
    const card = e.target.closest('.product-card');
    const product = PRODUCTS.find((p) => p.id === Number(card.dataset.id));
    const size = card.querySelector('[data-size]')?.value || null;
    const qty = Math.min(20, Math.max(1, Number(card.querySelector('[data-qty]').value) || 1));
    addToCart(product, size, qty);
  });
}

/* ----------------------------------- cart ----------------------------------- */

function addToCart(product, size, qty) {
  const cart = getCart();
  const existing = cart.find((i) => i.product_id === product.id && i.size === size);
  if (existing) existing.qty = Math.min(20, existing.qty + qty);
  else cart.push({ product_id: product.id, name: product.name, size, qty, price_cents: product.price_cents });
  setCart(cart);
  document.querySelector('.cart').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderCart() {
  const cart = getCart();
  const itemsEl = document.querySelector('#cart-items');
  const totalEl = document.querySelector('#cart-total');
  const countEl = document.querySelector('#cart-count');
  const form = document.querySelector('#checkout-form');

  countEl.hidden = cart.length === 0;
  countEl.textContent = cart.reduce((n, i) => n + i.qty, 0);

  if (!cart.length) {
    itemsEl.innerHTML = '<p class="data-empty">Your order is empty — pick a kit on the left.</p>';
    totalEl.hidden = true;
    form.hidden = true;
    return;
  }

  itemsEl.innerHTML = cart.map((item, i) => `
    <div class="cart-item">
      <span>${escS(item.name)}${item.size ? ` · ${escS(item.size)}` : ''} × ${item.qty}</span>
      <span>${euros(item.price_cents * item.qty)}
        <button type="button" class="cart-remove" data-remove="${i}" aria-label="Remove">✕</button></span>
    </div>`).join('');

  itemsEl.onclick = (e) => {
    const idx = e.target.dataset?.remove;
    if (idx === undefined) return;
    const next = getCart();
    next.splice(Number(idx), 1);
    setCart(next);
  };

  const total = cart.reduce((sum, i) => sum + i.price_cents * i.qty, 0);
  totalEl.hidden = false;
  totalEl.textContent = `Total: ${euros(total)}`;
  form.hidden = false;
  document.querySelector('#order-success').hidden = true;
}

/* --------------------------------- checkout --------------------------------- */

async function onCheckout(event) {
  event.preventDefault();
  const form = event.target;
  const status = document.querySelector('#checkout-status');
  const button = form.querySelector('button[type="submit"]');
  const cart = getCart();
  if (!cart.length) return;

  button.disabled = true;
  status.textContent = '';
  status.className = 'form-status';

  const data = Object.fromEntries(new FormData(form).entries());
  data.items = cart.map((i) => ({ product_id: i.product_id, size: i.size, qty: i.qty }));

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Something went wrong — please try again.');

    localStorage.removeItem(CART_KEY);
    form.reset();
    renderCart();
    const success = document.querySelector('#order-success');
    success.hidden = false;
    success.innerHTML = `
      <h3>Thank you! 🟣⚫️</h3>
      <p>Your order <strong>#${body.order_id}</strong> (${euros(body.total_cents)}) has been received.</p>
      <p>${data.payment_method === 'bank_transfer'
        ? 'We will email you the bank details and confirm your order shortly.'
        : 'We will contact you to confirm pickup/delivery — you pay in cash on the spot.'}</p>`;
    success.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    status.textContent = err.message;
    status.className = 'form-status form-status--error';
  } finally {
    button.disabled = false;
  }
}
