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
  function rzSet(u) { return (window.RZ_IMG && window.RZ_IMG.attr) ? window.RZ_IMG.attr(u) : ''; }

  const HEART = '<svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-heart"/></svg>';
  const PLUS = '<svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-plus"/></svg>';

  function card(p) {
    const href = 'product.html?id=' + encodeURIComponent(p.id);
    const cat = p.category ? `<span class="tag">${esc(({lingerie:'لانجري',homeware:'هوم وير'}[p.category]||p.category))}</span>` : '';
    const on = wishSet().has(p.id) ? ' on' : '';
    return `<article class="pcard">
      <div class="ph"><img class="real" src="${esc(pic(p))}"${rzSet(pic(p))} alt="${esc(p.name)}" loading="lazy">${(p.images && p.images[1]) ? `<img class="alt" src="${esc(p.images[1])}"${rzSet(p.images[1])} alt="" aria-hidden="true" loading="lazy">` : ''}</div>
      <a class="cardlink" href="${href}" aria-label="${esc(p.name)}"></a>
      ${cat}
      <button class="heart${on}" type="button" data-wish="${esc(p.id)}" aria-label="أضيفي ${esc(p.name)} للمفضلة">${HEART}</button>
      <div class="pscrim"></div>
      <div class="info">
        <b>${esc(p.name)}</b>
        <span class="price">${money(p.price)}</span>
        <button class="addbtn" type="button" data-add="${esc(p.id)}" aria-label="أضيفي ${esc(p.name)} للسلة">إضافة للسلة</button>
      </div>
    </article>`;
  }

  function header(active) {
    return `<header class="site-header">
      <div class="hd-start">
        <button class="icon-btn" data-back aria-label="رجوع">
          <svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-back"/></svg>
        </button>
      </div>
      <a class="brand" href="index.html" aria-label="RAZMERA — الرئيسية">
        <img class="brandmark" src="assets/logo-mark.svg" alt="RAZMERA" width="343" height="332">
      </a>
      <div class="header-icons">
        <a class="icon-btn hd-cart" href="cart.html" aria-label="السلة"><svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-cart"/></svg><span class="bagdot" data-cart-count hidden>0</span></a>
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
      ['home', 'index.html', 'الرئيسية', 'i-home', false],
      ['store', 'shop.html', 'المتجر', 'i-grid', false],
      ['cart', 'cart.html', 'السلة', 'i-cart', true],
      ['more', null, 'المزيد', 'i-more', false]
    ];
    return '<nav class="bottomnav" aria-label="التنقل الرئيسي"><span class="nav-dot" aria-hidden="true"></span>' + items.map(([key, href, label, icon, badge]) => {
      const inner = '<svg class="ic" aria-hidden="true"><use href="assets/icons.svg#' + icon + '"/></svg>' +
        (badge ? '<span class="bagdot" data-cart-count hidden>0</span>' : '');
      const on = key === active;
      if (key === 'more') {
        return '<button class="item' + (on ? ' active' : '') + '" data-nav="more" type="button" data-more-open aria-label="' + label + '">' + inner + '</button>';
      }
      return '<a class="item' + (on ? ' active" aria-current="page' : '') + '" data-nav="' + key + '" href="' + href + '" aria-label="' + label + '">' + inner + '</a>';
    }).join('') + '</nav>';
  }

  function sheet() {
    return `<div class="moresheet" id="more-sheet" hidden>
      <div class="moresheet-bd" data-more-close></div>
      <div class="moresheet-panel" role="dialog" aria-label="المزيد">
        <b>المزيد</b>
        <a href="favorites.html">المفضلة</a>
        <a href="account.html">حسابي</a>
        <a href="track.html">تتبع الطلب</a>
        <a href="index.html">المتجر</a>
        <button type="button" data-more-close>إغلاق</button>
      </div>
    </div>`;
  }

  function mount(active) {
    const h = document.getElementById('rz-head');
    if (h) h.outerHTML = header(active);
    const f = document.getElementById('rz-foot');
    if (f) f.outerHTML = footer();
    const n = document.getElementById('rz-nav');
    if (n) n.outerHTML = nav(active);
    if (!document.getElementById('more-sheet')) {
      const w = document.createElement('div');
      w.innerHTML = sheet();
      document.body.appendChild(w.firstElementChild);
    }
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
        if (!on) toast('اتشالت من المفضلة');
        return;
      }
      if (e.target.closest('[data-more-open]')) {
        const sh = document.getElementById('more-sheet');
        if (sh) { sh.hidden = false; requestAnimationFrame(() => sh.classList.add('on')); }
        return;
      }
      if (e.target.closest('[data-more-close]')) {
        const sh = document.getElementById('more-sheet');
        if (sh) { sh.classList.remove('on'); setTimeout(() => { sh.hidden = true; }, 200); }
        return;
      }
      const a = e.target.closest('[data-add]');
      if (a) {
        addToCart(a.getAttribute('data-add'), '', 1);
      }
    });
  }

  return { esc, money, ck, ckParse, cartMap, cartCount, saveCart, addToCart, setQty,
           wishSet, saveWish, toggleWish, badge, toast, catalog, pic, card, mount };
})();
