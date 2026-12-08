/* ============================================
   RAZMERA — السلة (نسخة الصفحات المستقلة).
   نفس المفتاح ونفس الشكل اللي js/app.js و checkout.html بيقروا منه:
   localStorage rz_cart = [[key, qty], ...] و key = id أو id::variant
   ============================================ */
(function () {
  'use strict';
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  function cartMap() { return new Map(read('rz_cart', [])); }
  function cartCount() { let n = 0; cartMap().forEach(q => { n += Number(q) || 0; }); return n; }
  function addToCart(id, variant, qty) {
    const m = cartMap(), k = variant ? id + '::' + variant : id;
    m.set(k, Math.min(99, (Number(m.get(k)) || 0) + (qty || 1)));
    write('rz_cart', [...m]);
    if (window.RZ_activityChanged) window.RZ_activityChanged();
    badge();
  }
  function badge() {
    const n = cartCount();
    document.querySelectorAll('[data-cart-count]').forEach(el => { el.textContent = String(n); el.hidden = n === 0; });
  }
  function toast(msg) {
    let t = document.getElementById('rz-toast');
    if (!t) { t = document.createElement('div'); t.id = 'rz-toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2400);
  }
  window.RZ = window.RZ || {};
  Object.assign(window.RZ, { addToCart, cartCount, badge, toast });
})();
