/* ============================================
   RAZMERA — أدوات الصفحات المستقلة
   (المنتج · السلة · المفضلة · حسابي)
   نفس منطق السلة اللي في js/app.js بالظبط:
   localStorage rz_cart = [[key, qty], ...] و key = id أو id::variant
   عشان checkout.html يقرا نفس السلة من غير أي تغيير.
   ============================================ */
window.RZ_SHOP = (function () {
  'use strict';

  const D = () => window.RAZMERA_DATA;

  function readLS(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function money(n) { return Number(n || 0).toLocaleString('en-US') + ' ج.م'; }
  function ck(id, v) { return v ? id + '::' + v : id; }
  function ckParse(k) { const s = String(k), i = s.indexOf('::'); return i < 0 ? { id: s, v: '' } : { id: s.slice(0, i), v: s.slice(i + 2) }; }

  function cartMap() { return new Map(readLS('rz_cart', [])); }
  function cartCount() { let n = 0; cartMap().forEach(q => { n += Number(q) || 0; }); return n; }
  function saveCart(m) { writeLS('rz_cart', [...m]); if (window.RZ_activityChanged) window.RZ_activityChanged(); badge(); }
  function addToCart(id, variant, qty) {
    const m = cartMap(), k = ck(id, variant);
    m.set(k, Math.min(99, (Number(m.get(k)) || 0) + (qty || 1)));
    saveCart(m);
  }
  function setQty(key, qty) {
    const m = cartMap();
    if (qty <= 0) m.delete(key); else m.set(key, Math.min(99, qty));
    saveCart(m);
  }

  function wishSet() { return new Set(readLS('rz_wishlist', [])); }
  function saveWish(s) { writeLS('rz_wishlist', [...s]); }
  function toggleWish(id) {
    const s = wishSet();
    if (s.has(id)) s.delete(id); else s.add(id);
    saveWish(s);
    return s.has(id);
  }

  function badge() {
    const n = cartCount();
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = String(n);
      el.hidden = n === 0;
    });
  }

  function toast(msg) {
    let t = document.getElementById('rz-toast');
    if (!t) { t = document.createElement('div'); t.id = 'rz-toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2400);
  }

  async function catalog() { try { return await D().getProducts('all'); } catch (e) { return []; } }
  function pic(p) { return (p.images && p.images[0]) ? p.images[0] : p.image; }

  const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';

  function card(p) {
    const w = wishSet().has(p.id);
    const badgeHtml = p.offerPct ? `<span class="badge sale">خصم ${p.offerPct}%</span>`
      : p.isNew ? '<span class="badge">جديد</span>' : '';
    return `<article class="pcard">
      ${badgeHtml}
      <button class="heart${w ? ' on' : ''}" data-wish="${esc(p.id)}" aria-label="أضيفي ${esc(p.name)} للمفضلة">${HEART}</button>
      <a class="ph" href="product.html?id=${encodeURIComponent(p.id)}"><img src="${esc(pic(p))}" alt="${esc(p.name)}" loading="lazy"></a>
      <div class="info">
        <b><a href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a></b>
        <div class="row">
          <span class="price">${money(p.price)}</span>
          <button class="qadd" data-add="${esc(p.id)}" aria-label="أضيفي ${esc(p.name)} للسلة">${PLUS}</button>
        </div>
      </div>
    </article>`;
  }

  function header() {
    return `<header class="site-header">
      <div class="hd-start">
        <button class="icon-btn" data-back aria-label="رجوع">
          <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
        </button>
      </div>
      <a class="brand" href="index.html" aria-label="RAZMERA — الرئيسية">
        <img class="brandmark" src="assets/logo-mark.svg" alt="RAZMERA" width="343" height="332">
      </a>
      <div class="header-icons">
        <a class="icon-btn bagwrap" href="cart.html" aria-label="السلة">
          <svg viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>
          <span class="bagdot" data-cart-count hidden>0</span>
        </a>
      </div>
    </header>`;
  }

  function footer() {
    return `<footer class="site-footer">
      <nav class="links" aria-label="روابط">
        <a href="index.html">المتجر</a>
        <a href="favorites.html">المفضلة</a>
        <a href="account.html">حسابي</a>
        <a href="track.html">تتبع الطلب</a>
        <a href="privacy.html">سياسة الخصوصية</a>
      </nav>
      <small>RAZMERA © 2026</small>
      <div class="foot-word"><img src="assets/logo-wordmark.svg" alt="RAZMERA" width="1158" height="221"></div>
    </footer>`;
  }

  function nav(active) {
    const items = [
      ['index.html', 'home', 'الرئيسية', '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-9z"/>'],
      ['index.html#store', 'store', 'المتجر', '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'],
      ['favorites.html', 'wishlist', 'المفضلة', '<path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/>'],
      ['cart.html', 'cart', 'السلة', '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'],
      ['account.html', 'account', 'حسابي', '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>']
    ];
    return `<nav class="bottomnav" aria-label="التنقل الرئيسي">` + items.map(([href, key, label, path]) =>
      `<a class="item${key === active ? ' active' : ''}" href="${href}">
        <svg viewBox="0 0 24 24">${path}</svg><span>${label}</span>
      </a>`).join('') + `</nav>`;
  }

  function mount(active) {
    const h = document.getElementById('rz-head');
    if (h) h.outerHTML = header();
    const f = document.getElementById('rz-foot');
    if (f) f.outerHTML = footer();
    const n = document.getElementById('rz-nav');
    if (n) n.outerHTML = nav(active);
    badge();

    document.addEventListener('click', e => {
      const back = e.target.closest('[data-back]');
      if (back) {
        if (history.length > 1) history.back();
        else location.href = 'index.html';
        return;
      }
      const w = e.target.closest('[data-wish]');
      if (w) {
        const on = toggleWish(w.getAttribute('data-wish'));
        w.classList.toggle('on', on);
        toast(on ? 'اتضافت للمفضلة' : 'اتشالت من المفضلة');
        return;
      }
      const a = e.target.closest('[data-add]');
      if (a) {
        addToCart(a.getAttribute('data-add'), '', 1);
        toast('اتضافت للسلة');
      }
    });
  }

  return { esc, money, ck, ckParse, cartMap, cartCount, saveCart, addToCart, setQty,
           wishSet, saveWish, toggleWish, badge, toast, catalog, pic, card, mount };
})();
