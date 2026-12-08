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

function renderGrid(products) {
  const grid = document.getElementById('grid');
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

  if (page === 'shop') {
    renderGrid(products);
    const count = document.getElementById('shop-count');
    if (count) count.textContent = `${num(products.length)} موديل متاح للطلب`;
  }
}

main();
