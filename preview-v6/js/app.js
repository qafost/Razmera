/* ============================================================
   RAZMERA v6 — تشغيل الصفحات.
   الصفحة بتتبني من الكتالوج، والنسخ هنا من نصوص الموقع الحالية.
   ============================================================ */
import { getCatalogue, getSite, CATEGORIES } from './data.js';

const num = n => Number(n).toLocaleString('en-EG');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => `${num(n)} ج.م`;

/* ------------------------------------------------------------
   السلة والمفضلة — نفس شكل التخزين اللي checkout.html بيقراه:
   localStorage rz_cart = [[key, qty], ...] و key = id أو id::variant،
   والمفضلة rz_wishlist = [id, ...].
   مفيش أي كتابة على Firestore من هنا، ومفيش أي تعديل على الدفع.
   ------------------------------------------------------------ */
const readLS = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* التخزين مقفول */ } };
const ck = (id, v) => (v ? id + '::' + v : id);
const ckParse = k => {
  const s = String(k), i = s.indexOf('::');
  return i < 0 ? { id: s, v: '' } : { id: s.slice(0, i), v: s.slice(i + 2) };
};
const cartMap = () => new Map(readLS('rz_cart', []));
const wishSet = () => new Set(readLS('rz_wishlist', []));

let ALL = [];
const page = document.body.dataset.page || 'home';

function bagCount() { let n = 0; cartMap().forEach(q => { n += Number(q) || 0; }); return n; }
function paintBag() {
  const n = bagCount();
  document.querySelectorAll('[data-bag-count]').forEach(el => { el.textContent = num(n); });
}
function saveCart(m) {
  writeLS('rz_cart', [...m]);
  if (window.RZ_activityChanged) window.RZ_activityChanged();
  paintBag();
}
function addToCart(id, qty) {
  const m = cartMap();
  const k = ck(id);
  m.set(k, Math.min(99, (Number(m.get(k)) || 0) + (qty || 1)));
  saveCart(m);
}
function setQty(key, qty) {
  const m = cartMap();
  if (qty <= 0) m.delete(key); else m.set(key, Math.min(99, qty));
  saveCart(m);
}
function toggleWish(id) {
  const s = wishSet();
  const on = !s.has(id);
  if (on) s.add(id); else s.delete(id);
  writeLS('rz_wishlist', [...s]);
  return on;
}

/* ---------- الكارت ---------- */
const cardHtml = p => {
  const on = wishSet().has(p.id);
  return `
      <article class="card" data-product="${esc(p.id)}">
        <div class="card-shot">
          <img src="${esc(p.image)}" alt="" loading="lazy">
          <button class="card-wish${on ? ' is-on' : ''}" type="button" data-wish="${esc(p.id)}"
                  aria-label="أضيفي ${esc(p.name)} للمفضلة" aria-pressed="${on}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20s-7-4.6-7-9.3A4 4 0 0 1 12 7a4 4 0 0 1 7 3.7C19 15.4 12 20 12 20z"/></svg>
          </button>
        </div>
        <p class="card-name">${esc(p.name)}</p>
        <div class="card-foot">
          <span class="card-price">${num(p.price)} <i>ج.م</i></span>
          <button class="card-add" type="button" data-add="${esc(p.id)}" aria-label="أضيفي ${esc(p.name)} للسلة">+</button>
        </div>
      </article>`;
};

function renderGrid(products, id) {
  const grid = document.getElementById(id || 'grid');
  if (grid) grid.innerHTML = products.map(cardHtml).join('');
}

function renderStats(products, fee) {
  const wrap = document.getElementById('stats');
  if (!wrap) return;
  const cells = [
    [num(products.length), 'موديل في الكتالوج'],
    fee > 0 ? [num(fee) + ' ج.م', 'توصيل لكل المحافظات'] : null
  ].filter(Boolean);
  wrap.innerHTML = cells.map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');
}

function renderCollections(products) {
  const rail = document.getElementById('collections');
  if (!rail) return;
  const items = CATEGORIES.map(c => {
    const first = products.find(p => p.category === c.id);
    return first ? { c, img: first.image } : null;
  }).filter(Boolean);
  if (items.length < 2) { const sec = rail.closest('section'); if (sec) sec.hidden = true; return; }
  rail.innerHTML = items.map(({ c, img }) => `
        <a class="coll" href="shop.html">
          <img src="${esc(img)}" alt="" loading="lazy">
          <span class="coll-label"><b>${esc(c.name)}</b><span>${esc(c.subtitle)}</span><em class="coll-cta">تسوقي القسم</em></span>
        </a>`).join('');
}

/* ---------- صفحة السلة ---------- */
function renderCart() {
  const lines = document.getElementById('cart-lines');
  if (!lines) return;
  const filled = document.getElementById('cart-filled');
  const empty = document.getElementById('cart-empty');
  const countEl = document.getElementById('cart-count');
  const m = cartMap();

  if (!m.size) {
    lines.innerHTML = '';
    filled.hidden = true;
    empty.hidden = false;
    if (countEl) countEl.textContent = '';
    return;
  }

  empty.hidden = true;
  filled.hidden = false;

  let total = 0, units = 0, html = '';
  m.forEach((qty, key) => {
    const parsed = ckParse(key);
    const p = ALL.find(x => x.id === parsed.id) || null;
    const n = Number(qty) || 0;
    units += n;
    if (!p) {
      html += `
      <div class="line" data-key="${esc(key)}">
        <span class="line-shot"></span>
        <div class="line-info">
          <b>منتج مش متاح</b>
          <span class="line-gone">اتشال من المتجر</span>
        </div>
        <div class="line-side"><button class="line-rm" type="button" data-rm="1">إزالة</button></div>
      </div>`;
      return;
    }
    total += (Number(p.price) || 0) * n;
    html += `
      <div class="line" data-key="${esc(key)}">
        <span class="line-shot"><img src="${esc(p.image)}" alt="" loading="lazy"></span>
        <div class="line-info">
          <b>${esc(p.name)}</b>
          <span class="line-price">${money((Number(p.price) || 0) * n)}</span>
        </div>
        <div class="line-side">
          <div class="qty">
            <button type="button" data-step="-1" aria-label="تقليل">−</button>
            <b>${num(n)}</b>
            <button type="button" data-step="1" aria-label="زيادة">+</button>
          </div>
          <button class="line-rm" type="button" data-rm="1">إزالة</button>
        </div>
      </div>`;
  });

  lines.innerHTML = html;
  const t = document.getElementById('cart-total');
  if (t) t.textContent = money(total);
  if (countEl) countEl.textContent = `${num(units)} قطعة`;
}

function renderWish() {
  const grid = document.getElementById('wish-grid');
  if (!grid) return;
  const s = wishSet();
  const items = ALL.filter(p => s.has(p.id));
  grid.innerHTML = items.map(cardHtml).join('');
  grid.hidden = items.length === 0;
  const empty = document.getElementById('wish-empty');
  if (empty) empty.hidden = items.length > 0;
  const c = document.getElementById('wish-count');
  if (c) c.textContent = items.length ? `${num(items.length)} قطعة` : '';
}

/* ---------- الأحداث ---------- */
function onClick(e) {
  const wish = e.target.closest('[data-wish]');
  if (wish) {
    const id = wish.dataset.wish;
    const on = toggleWish(id);
    document.querySelectorAll(`[data-wish="${id}"]`).forEach(b => {
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (page === 'cart') renderWish();
    return;
  }

  const add = e.target.closest('[data-add]');
  if (add) {
    addToCart(add.dataset.add);
    add.classList.add('is-added');
    setTimeout(() => add.classList.remove('is-added'), 800);
    if (page === 'cart') renderCart();
    return;
  }

  const step = e.target.closest('[data-step]');
  if (step) {
    const key = step.closest('[data-key]').dataset.key;
    setQty(key, (Number(cartMap().get(key)) || 0) + Number(step.dataset.step));
    renderCart();
    return;
  }

  const rm = e.target.closest('[data-rm]');
  if (rm) {
    setQty(rm.closest('[data-key]').dataset.key, 0);
    renderCart();
    return;
  }

  const card = e.target.closest('[data-product]');
  if (card) location.href = 'product.html?id=' + encodeURIComponent(card.dataset.product);
}

async function main() {
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
  paintBag();

  /* التاب النشط بيتبع الصفحة، مش مثبّت على الرئيسية */
  const TAB_OF = { home: 'index.html', shop: 'shop.html', category: 'shop.html', product: 'shop.html', search: 'shop.html', cart: 'cart.html' };
  const onTab = TAB_OF[page];
  document.querySelectorAll('.tabbar a').forEach(a => {
    a.classList.toggle('is-on', !!onTab && a.getAttribute('href') === onTab);
  });

  let cat;
  try { cat = await getCatalogue(); }
  catch (err) { console.error('الكتالوج مش راجع:', err.message); return; }
  const products = cat.products;
  ALL = products;

  document.addEventListener('click', onClick);

  if (page === 'home') {
    const img = document.getElementById('hero-img');
    if (img && products[0]) { img.src = products[0].image; img.alt = products[0].name; }
    const sub = document.getElementById('hero-sub');
    if (sub) sub.textContent = `${num(products.length)} موديل — توصيل لكل المحافظات، والدفع عند الاستلام.`;
    let fee = 0;
    try { fee = Number((await getSite()).deliveryFee) || 0; } catch (e) {}
    renderStats(products, fee);
    renderCollections(products);
    renderGrid(products);
  }

  if (page === 'category') {
    const id = new URLSearchParams(location.search).get('cat') || '';
    const c = CATEGORIES.find(x => x.id === id);
    const list = c ? products.filter(p => p.category === c.id) : products;
    const h1 = document.getElementById('cat-name');
    if (h1) h1.textContent = c ? c.name : 'المتجر';
    if (c) document.title = `${c.name} — RAZMERA`;
    const count = document.getElementById('shop-count');
    if (count) count.textContent = `${num(list.length)} موديل متاح للطلب`;
    renderGrid(list);
  }

  if (page === 'product') {
    const id = new URLSearchParams(location.search).get('id') || '';
    const p = products.find(x => x.id === id);
    if (!p) { location.replace('shop.html'); return; }
    const cat = CATEGORIES.find(c => c.id === p.category);
    document.title = `${p.name} — RAZMERA`;
    const main = document.getElementById('pdp-img');
    const thumbs = document.getElementById('pdp-thumbs');
    if (main) { main.src = p.images[0] || ''; main.alt = p.name; }
    if (thumbs) {
      thumbs.innerHTML = p.images.map((src, i) => `<button type="button" class="${i === 0 ? 'is-on' : ''}" data-src="${esc(src)}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('');
      thumbs.addEventListener('click', e => {
        const b = e.target.closest('button[data-src]');
        if (!b) return;
        if (main) main.src = b.dataset.src;
        thumbs.querySelectorAll('button').forEach(x => x.classList.toggle('is-on', x === b));
        if (thumbs.scrollWidth > thumbs.clientWidth + 4) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      });
    }
    const set = (el, v) => { const n = document.getElementById(el); if (n) n.textContent = v; };
    set('pdp-cat', cat ? cat.name : '');
    set('pdp-name', p.name);
    const price = document.getElementById('pdp-price');
    if (price) price.innerHTML = `${num(p.price)} <i>ج.م</i>`;
    let fee = 0;
    try { fee = Number((await getSite()).deliveryFee) || 0; } catch (e) {}
    const facts = document.getElementById('pdp-facts');
    if (facts) facts.innerHTML = [
      fee > 0 ? `<li>توصيل لكل المحافظات — ${num(fee)} ج.م</li>` : '',
      '<li>الدفع عند الاستلام</li>'
    ].filter(Boolean).join('');
    const addBtn = document.getElementById('pdp-add');
    if (addBtn) addBtn.addEventListener('click', () => {
      addToCart(p.id);
      addBtn.textContent = 'اتضافت للسلة ✓';
      setTimeout(() => { addBtn.textContent = 'أضيفي للسلة'; }, 1400);
    });
    const others = products.filter(x => x.id !== p.id && x.category === p.category).slice(0, 4);
    const moreBlock = document.getElementById('pdp-more-block');
    if (others.length && moreBlock) { moreBlock.hidden = false; renderGrid(others, 'pdp-more'); }
  }

  if (page === 'search') {
    const q = (new URLSearchParams(location.search).get('q') || '').trim();
    const input = document.getElementById('q');
    if (input) input.value = q;
    const norm = t => String(t).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '').toLowerCase();
    const list = q ? products.filter(p => norm(p.name).includes(norm(q))) : products;
    renderGrid(list);
    const c = document.getElementById('search-count');
    if (c) c.textContent = q ? `${num(list.length)} نتيجة لـ «${q}»` : `${num(products.length)} موديل متاح للطلب`;
    const form = document.getElementById('search-form');
    if (form && input) form.addEventListener('submit', e => {
      e.preventDefault();
      const v = input.value.trim();
      location.search = v ? '?q=' + encodeURIComponent(v) : '';
    });
  }

  if (page === 'shop') {
    renderGrid(products);
    const count = document.getElementById('shop-count');
    if (count) count.textContent = `${num(products.length)} موديل متاح للطلب`;
  }

  if (page === 'cart') {
    renderCart();
    renderWish();
  }
}

main();
