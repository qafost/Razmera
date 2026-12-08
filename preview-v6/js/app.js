/* ============================================================
   RAZMERA v6 — تشغيل الصفحات.
   الصفحة بتتبني من الكتالوج، والنسخ هنا من نصوص الموقع الحالية.
   ============================================================ */
import { getCatalogue, getSite, CATEGORIES } from './data.js';

const num = n => Number(n).toLocaleString('en-EG');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const cardHtml = p => `
      <article class="card" data-product="${esc(p.id)}">
        <div class="card-shot"><img src="${esc(p.image)}" alt="" loading="lazy"></div>
        <p class="card-name">${esc(p.name)}</p>
        <div class="card-foot">
          <span class="card-price">${num(p.price)} <i>ج.م</i></span>
          <button class="card-add" type="button" aria-label="أضيفي ${esc(p.name)} للسلة">+</button>
        </div>
      </article>`;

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

async function main() {
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
  document.querySelectorAll('[data-bag-count]').forEach(el => { el.textContent = '0'; });

  const page = document.body.dataset.page || 'home';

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
}

main();
