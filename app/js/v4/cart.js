/* ============================================
   RAZMERA — السلة: مصدر واحد للحقيقة.
   السلة الجانبية وصفحة السلة الاتنين بيرسموا من هنا،
   ومفيش مكان تاني بيقرا أو يكتب rz_cart لوحده.
   المفتاح والشكل زي ما هما من الأول:
   localStorage rz_cart = [[key, qty], ...] و key = id أو id::variant
   ============================================ */
(function () {
  'use strict';
  const KEY = 'rz_cart';

  /* الصور: نفس قاعدة العرض في ui.js — بس من مصدر مسموح. */
  const FALLBACK_IMG = 'assets/products/p1.png';
  const IMG_OK = /^(assets\/|data:image\/|blob:|https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/razmera-eg[.\/]|https:\/\/[a-z0-9-]+\.firebasestorage\.app\/)/i;
  const safeImg = u => (typeof u === 'string' && IMG_OK.test(u.trim())) ? u.trim() : FALLBACK_IMG;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const price = n => Number(n || 0).toLocaleString('en-EG') + ' ج.م';
  const num = n => Number(n || 0).toLocaleString('en-US');

  /* ---------- الشكل الأساسي للمفتاح ---------- */
  const ck = (id, v) => v ? id + '::' + v : id;
  const ckParse = k => { const s = String(k), i = s.indexOf('::'); return i < 0 ? { id: s, v: '' } : { id: s.slice(0, i), v: s.slice(i + 2) }; };
  const pVars = p => Array.isArray(p.variants) ? p.variants.filter(v => v && (v.key != null || v.label)) : [];
  const vKeyOf = v => String(v.key != null ? v.key : v.label);
  const vLabelOf = (p, key) => { const v = pVars(p).find(x => vKeyOf(x) === String(key)); return v ? String(v.label || v.key) : ''; };

  /* ---------- التخزين ---------- */
  function readRaw() {
    try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  const map = new Map(readRaw());   /* Map<key, qty> — بيتشارك مع ui.js عن طريق RZ.cart.map */

  const listeners = new Set();
  const containers = new Set();     /* {el, opts} — كل مكان بيرسم السلة */

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify([...map])); } catch (e) {}
    emit();
  }

  function emit() {
    badge();
    listeners.forEach(fn => { try { fn(); } catch (e) {} });
    if (window.RZ_activityChanged) window.RZ_activityChanged();
  }

  /* أي تبويب تاني بيغيّر السلة (الجذر مثلًا) — نقراها من جديد ونرسم */
  window.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    const fresh = readRaw();
    map.clear();
    fresh.forEach(([k, q]) => { if (k) map.set(k, Number(q) || 0); });
    emit();
    renderAll();
  });

  /* ---------- قراءة ---------- */
  function count() { let n = 0; map.forEach(q => { n += Number(q) || 0; }); return n; }
  function items() { return [...map].map(([key, qty]) => Object.assign({ key, qty }, ckParse(key))); }

  function badge() {
    const n = count();
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = num(n);
      el.hidden = n === 0;
    });
  }

  /* ---------- كتابة ---------- */
  function add(id, variant, qty) {
    const k = ck(id, variant);
    map.set(k, Math.min(99, (Number(map.get(k)) || 0) + (Number(qty) || 1)));
    save();
    renderAll();
    return k;
  }
  function setQty(key, q) {
    const n = Math.max(0, Math.min(99, Number(q) || 0));
    if (!n) map.delete(key); else map.set(key, n);
    save(); renderAll();
  }
  function remove(key) {
    if (!map.has(key)) return false;
    map.delete(key);
    save(); renderAll();
    if (window.RZ && window.RZ.toast) window.RZ.toast('اتشالت من السلة');
    return true;
  }
  function clear() { map.clear(); save(); renderAll(); }

  /* ---------- الرسم ---------- */
  async function render(el, opts) {
    if (!el) return 0;
    opts = opts || {};
    const DATA = window.RAZMERA_DATA;
    const totalEl = opts.total ? document.getElementById(opts.total) : null;
    const footEl = opts.foot ? document.getElementById(opts.foot) : null;
    const emptyEl = opts.empty ? document.getElementById(opts.empty) : null;

    if (map.size === 0) {
      el.innerHTML = '';
      if (footEl) footEl.hidden = true;
      if (emptyEl) emptyEl.style.display = 'flex';
      if (totalEl) totalEl.textContent = price(0);
      return 0;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    let total = 0, html = '';
    for (const [key, qty] of map) {
      const parsed = ckParse(key);
      let p = null;
      try { p = DATA ? await DATA.getProductById(parsed.id) : null; } catch (e) { p = null; }
      if (!p) continue;
      total += (Number(p.price) || 0) * qty;
      const vLab = parsed.v ? vLabelOf(p, parsed.v) : '';
      html += `
      <div class="cart-item">
        <img src="${esc(safeImg(p.image))}" alt="${esc(p.name)}">
        <div class="ci-info">
          <b>${esc(p.name)}</b>
          ${vLab ? `<span class="ci-var">${esc(vLab)}</span>` : ''}
          <span class="price">${price(p.price)}</span>
        </div>
        <div class="ci-controls">
          <div class="ci-qty">
            <button data-qty-plus="${esc(key)}" aria-label="زيادة">+</button>
            <b>${num(qty)}</b>
            <button data-qty-minus="${esc(key)}" aria-label="تقليل">−</button>
          </div>
          <button class="ci-remove" data-remove="${esc(key)}">إزالة</button>
        </div>
      </div>`;
    }
    el.innerHTML = html;
    if (totalEl) totalEl.textContent = price(total);
    if (footEl) footEl.hidden = false;
    return total;
  }

  /* سجّل مكان بيرسم السلة، وأي تغيير بيرسم كل الأماكن المسجلة */
  function register(el, opts) {
    if (!el) return null;
    const entry = { el, opts: opts || {} };
    containers.add(entry);
    render(el, entry.opts);
    return entry;
  }
  function renderAll() {
    containers.forEach(c => { render(c.el, c.opts); });
    if (window.RZ_fitFooter) setTimeout(window.RZ_fitFooter, 0);
  }

  /* ---------- الأزرار: مكان واحد بيسمع لكل السلات ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-qty-plus],[data-qty-minus],[data-remove]');
    if (!t) return;
    if (t.dataset.qtyPlus != null) { const k = t.dataset.qtyPlus; map.set(k, Math.min(99, (Number(map.get(k)) || 0) + 1)); save(); renderAll(); return; }
    if (t.dataset.qtyMinus != null) { const k = t.dataset.qtyMinus; const q = (Number(map.get(k)) || 0) - 1; if (q <= 0) map.delete(k); else map.set(k, q); save(); renderAll(); return; }
    if (t.dataset.remove != null) { remove(t.dataset.remove); return; }
  });

  /* الشيك أوت الحقيقي لسه على الجذر، والبروفة ساكنة في /app/ */
  function checkoutHref() {
    return location.pathname.indexOf('/app/') >= 0 ? '../checkout.html' : 'checkout.html';
  }

  window.RZ = window.RZ || {};
  window.RZ.cart = {
    KEY, map, count, items, badge, save, add, setQty, remove, clear,
    render, register, renderAll, checkoutHref, ck, ckParse, price,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  };


  /* ---------- توست ---------- */
  let toastTimer = null;
  function toast(msg) {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.hidden = false;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); setTimeout(() => { el.hidden = true; }, 300); }, 1800);
  }

  /* ---------- الدراور: نفس السلوك على كل الصفحات ----------
     الصفحات اللي فيها ui.js هي اللي بتفتح وتقفل، والباقي هنا. */
  const hasUI = () => document.documentElement.dataset.rzui === '1';
  function openDrawer() {
    const d = document.getElementById('drawer-cart'), s = document.getElementById('scrim');
    if (!d) return;
    renderAll();
    if (s) { s.hidden = false; requestAnimationFrame(() => s.classList.add('show')); }
    d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeDrawer() {
    const d = document.getElementById('drawer-cart'), s = document.getElementById('scrim');
    if (d) { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); }
    if (s) { s.classList.remove('show'); setTimeout(() => { s.hidden = true; }, 300); }
    document.body.style.overflow = '';
  }
  document.addEventListener('click', e => {
    if (hasUI()) return;
    if (e.target.closest('[data-open-cart]')) { e.preventDefault(); openDrawer(); return; }
    if (e.target.closest('[data-close-drawer]') || e.target.id === 'scrim') { closeDrawer(); return; }
    if (e.target.closest('#checkout-btn')) {
      if (count() === 0) { toast('السلة فاضية'); return; }
      location.href = checkoutHref();
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !hasUI()) closeDrawer(); });

  /* ---------- أسماء قديمة لسه الصفحات بتنادي عليها ---------- */
  window.RZ.addToCart = (id, variant, qty) => { add(id, variant, qty || 1); };
  window.RZ.cartCount = count;
  window.RZ.badge = badge;
  window.RZ.toast = toast;
  window.RZ.openCartDrawer = openDrawer;

  /* لو الصفحة فيها دراور، بيتسجل لوحده */
  document.addEventListener('DOMContentLoaded', () => {
    badge();
    const drawerBody = document.getElementById('cart-body');
    if (drawerBody) register(drawerBody, { total: 'cart-total', foot: 'cart-foot', empty: 'cart-empty' });
  });
})();
