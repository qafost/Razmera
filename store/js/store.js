/* RAZMERA storefront — shared runtime (catalog, cart, chrome, pages)
   Reads Firestore over the public REST API (read-only, no auth, no SDK download). */
const CFG = window.RAZMERA_FIREBASE_CONFIG || {};
const API_KEY = CFG.apiKey || '';
const FS = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents`;
const STORE_WA = '201122499841';          // رقم المتجر (واتساب)
const CART_KEY = 'rz_cart_v1';
const CAT_TTL = 10 * 60 * 1000;           // نسخة الكتالوج في الجلسة

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(Number(n) || 0);
const money = n => num(n) + ' ج.م';
const qs = k => new URLSearchParams(location.search).get(k);

function imgUrl(p) {
  if (!p) return '';
  if (/^(https?:|data:|blob:)/.test(p)) return p;
  return '../' + String(p).replace(/^\.?\//, '');
}

/* ---------- firestore (REST) ---------- */
function val(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return docOf(v.mapValue);
  if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(val);
  return null;
}
const docOf = m => { const o = {}; const f = (m && m.fields) || {}; for (const k in f) o[k] = val(f[k]); return o; };

async function fsGet(path) {
  const r = await fetch(`${FS}/${path}?key=${API_KEY}`, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('firestore ' + r.status);
  return docOf(await r.json());
}
async function fsList(col, pageSize = 300) {
  const r = await fetch(`${FS}/${col}?key=${API_KEY}&pageSize=${pageSize}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('firestore ' + r.status);
  const j = await r.json();
  return (j.documents || []).map(d => ({ id: d.name.split('/').pop(), ...docOf(d) }));
}

/* ---------- catalog ---------- */
let _cat = null;
async function catalog() {
  if (_cat) return _cat;
  try {
    const raw = sessionStorage.getItem('rz_cat');
    if (raw) {
      const c = JSON.parse(raw);
      if (Date.now() - c.t < CAT_TTL && c.data) return (_cat = c.data);
    }
  } catch (e) { /* ignore */ }

  let data = null;
  try {
    const head = await fsGet('settings/catalog_v');
    if (head && head.v) {
      const parts = []; let total = 1;
      for (let i = 0; i < total && i < 40; i++) {
        const p = await fsGet('settings/catalog_' + i);
        if (!p) break;
        parts.push(p); total = Number(p.parts) || 1;
      }
      if (parts.length) data = JSON.parse(parts.map(p => p.d).join(''));
    }
  } catch (e) { console.warn('catalog bundle:', e.message); }

  if (!data || !Array.isArray(data.products)) {
    const [products, categories] = await Promise.all([fsList('products'), fsList('categories')]);
    data = { products, categories, offers: [], settings: {} };
  }
  data.products = (data.products || []).filter(p => p && !p.hidden);
  data.categories = (data.categories || []).filter(c => c && !c.hidden);
  if (!data.categories.length) {
    try { data.categories = (await fsList('categories')).filter(c => c && !c.hidden && c.name); } catch (e) { /* offline */ }
  }
  if (!data.categories.length) {                       // مفيش أقسام في قاعدة البيانات — نستنتجها من المنتجات
    const seen = new Map();
    for (const p of data.products) {
      if (!p.category || seen.has(p.category)) continue;
      const cover = data.products.find(x => x.category === p.category && x.image);
      seen.set(p.category, { id: p.category, name: CAT_LABEL[p.category] || p.category, image: cover ? cover.image : null });
    }
    data.categories = [...seen.values()];
  }
  try { sessionStorage.setItem('rz_cat', JSON.stringify({ t: Date.now(), data })); } catch (e) { /* quota */ }
  return (_cat = data);
}

const CAT_LABEL = { lingerie: 'لانجري', homeware: 'هوم وير', sleepwear: 'ملابس نوم', dresses: 'فساتين', sets: 'أطقم', robes: 'روبات' };

const catName = (d, id) => {
  const c = (d.categories || []).find(x => x.id === id || x.name === id);
  return c ? c.name : (id || '');
};

/* ---------- product helpers ---------- */
const variantsOf = p => (Array.isArray(p.variants) ? p.variants.filter(v => v && (v.label || v.key)) : []);
const stockOf = p => {
  const vs = variantsOf(p);
  if (vs.length) return vs.reduce((a, v) => a + (Number(v.stock) || 0), 0);
  return typeof p.stock === 'number' ? p.stock : null;
};
const soldOut = p => {
  const vs = variantsOf(p);
  if (vs.length) return vs.every(v => (Number(v.stock) || 0) <= 0);
  return typeof p.stock === 'number' && p.stock <= 0;
};
const discountPct = p => {
  const old = Number(p.oldPrice) || 0, now = Number(p.price) || 0;
  return old > now && now >= 0 ? Math.round((1 - now / old) * 100) : 0;
};

/* ---------- cart ---------- */
const cart = {
  read() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } },
  write(list) { localStorage.setItem(CART_KEY, JSON.stringify(list)); paintBadge(); },
  key: (id, v) => id + '|' + (v || ''),
  add(id, v, qty) {
    const list = cart.read();
    const k = cart.key(id, v);
    const hit = list.find(x => x.k === k);
    if (hit) hit.q += qty || 1;
    else list.push({ k, id, v: v || '', q: qty || 1 });
    cart.write(list);
  },
  setQty(k, q) {
    const list = cart.read();
    const hit = list.find(x => x.k === k);
    if (hit) { hit.q = Math.max(1, q); cart.write(list); }
  },
  remove(k) { cart.write(cart.read().filter(x => x.k !== k)); },
  count() { return cart.read().reduce((a, x) => a + (x.q || 0), 0); }
};

function paintBadge() {
  const n = cart.count();
  ['#cart-badge', '#cart-badge-b'].forEach(sel => {
    const b = $(sel);
    if (!b) return;
    b.textContent = num(n);
    b.hidden = n === 0;
  });
}

/* ---------- favourites ---------- */
const FAV_KEY = 'rz_fav_v1';
const favs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } };
const isFav = id => favs().indexOf(id) > -1;
function toggleFav(id) {
  const l = favs(), i = l.indexOf(id);
  if (i < 0) l.push(id); else l.splice(i, 1);
  try { localStorage.setItem(FAV_KEY, JSON.stringify(l)); } catch (e) { /* quota */ }
  return i < 0;
}
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('on'), 1900);
}

/* ---------- card ---------- */
function card(p, i) {
  const out = soldOut(p);
  const pct = discountPct(p);
  const tag = out
    ? '<span class="tag out">نفد المخزون</span>'
    : (pct ? `<span class="tag sale">خصم ${num(pct)}٪</span>` : (p.isNew ? '<span class="tag">جديد</span>' : ''));
  const src = imgUrl(p.image);
  const v0 = (p.variants && p.variants[0] && p.variants[0].label) || '';
  const media = src
    ? `<img src="${esc(src)}" alt="${esc(p.name || '')}" loading="${(i || 0) < 8 ? 'eager' : 'lazy'}" decoding="async">`
    : `<span class="ph-ph"><svg class="icon"><use href="#i-hanger"/></svg></span>`;
  const href = `p/${encodeURIComponent(p.id)}.html`;
  const on = isFav(p.id);
  return `<article class="card${out ? ' out' : ''}">
  <div class="ph tall">
    <a class="ph-a" href="${href}" aria-label="${esc(p.name || '')}">${media}</a>
    ${tag}
    <button class="fav${on ? ' on' : ''}" type="button" data-fav="${esc(p.id)}" aria-label="أضيفي للمفضلة" aria-pressed="${on ? 'true' : 'false'}"><svg class="icon"><use href="#i-heart"/></svg></button>
    ${out ? '' : `<button class="qadd" type="button" data-add="${esc(p.id)}" data-v="${esc(v0)}" aria-label="أضيفي للعربة"><svg class="icon"><use href="#i-plus"/></svg></button>`}
  </div>
  <div class="cinfo">
    <h3><a href="${href}">${esc(p.name || 'بدون اسم')}</a></h3>
    <p class="pr">${money(p.price)}${Number(p.oldPrice) > Number(p.price) ? ` <s>${num(p.oldPrice)}</s>` : ''}</p>
  </div>
</article>`;
}

function skeletons(n) {
  return Array.from({ length: n }, () => '<div class="card sk"><span class="ph tall"></span><span class="l1"></span><span class="l2"></span></div>').join('');
}

/* ---------- chrome ---------- */
function buildMenu(d) {
  const old = $('#menu-sheet'); if (old) old.remove();
  const cats = (d.categories || []).map(c =>
    `<a href="shop.html?cat=${encodeURIComponent(c.id)}">${esc(c.name)}</a>`).join('');
  const el = document.createElement('div');
  el.id = 'menu-sheet';
  el.className = 'sheet';
  el.innerHTML = `<div class="sheet-in">
    <button class="sheet-x" aria-label="إغلاق"><svg class="icon"><use href="#i-close"/></svg></button>
    <span class="eyebrow">Razmera</span>
    <a class="sheet-all" href="shop.html">كل القطع</a>
    ${cats}
    <div class="sheet-foot">
      <a href="search.html"><svg class="icon"><use href="#i-search"/></svg> ابحثي</a>
      <a href="cart.html"><svg class="icon"><use href="#i-cart"/></svg> العربة</a>
      <a href="https://wa.me/${STORE_WA}" target="_blank" rel="noopener"><svg class="icon"><use href="#i-whatsapp"/></svg> واتساب</a>
    </div>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 260); };
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('.sheet-x') || e.target.closest('a')) close(); });
}

function siteSettings(d) {
  const s = (d && d.settings) || {};
  const announce = Array.isArray(s.announce) ? s.announce.filter(Boolean) : [];
  if (announce[0] && $('#top-1')) $('#top-1').textContent = announce[0];
  if (announce[1] && $('#top-2')) $('#top-2').textContent = announce[1];
  if (s.heroCaption && $('#hero-caption')) $('#hero-caption').textContent = s.heroCaption;
  if ($('#hero-ship')) {
    const fee = Number(s.deliveryFee);
    $('#hero-ship').textContent = fee > 0 ? 'الشحن ' + money(fee) : 'شحن لكل محافظات مصر';
  }
  return s;
}

/* ---------- pages ---------- */
async function pageHome() {
  const grid = $('#grid'), cols = $('#cols');
  if (grid) grid.innerHTML = skeletons(4);
  const d = await catalog();
  siteSettings(d);
  const list = d.products.slice(0, 8);
  if (grid) {
    grid.innerHTML = list.length ? list.map((p, i) => card(p, i)).join('') : emptyNote('مفيش قطع منشورة لسه.');
    grid.removeAttribute('aria-busy');
  }
  if (cols) {
    const cats = (d.categories || []).slice(0, 2);
    if (!cats.length) { cols.remove(); return; }
    cols.classList.toggle('solo', cats.length === 1);
    cols.innerHTML = cats.map(c => `<a class="col" href="shop.html?cat=${encodeURIComponent(c.id)}">
      ${c.image ? `<img src="${esc(imgUrl(c.image))}" alt="${esc(c.name)}" loading="lazy">` : ''}
      <span>${esc(c.name)}<small>${esc(c.subtitle || '')}</small></span></a>`).join('');
    cols.removeAttribute('aria-busy');
  }
}

async function pageShop() {
  const d = await catalog();
  siteSettings(d);
  const cats = [{ id: '', name: 'الكل' }].concat(d.categories || []);
  const active = qs('cat') || '';
  const grid = $('#grid');
  let shown = 8, sort = 'new';

  $('#filters').innerHTML = cats.map(c =>
    `<a class="chip-f${(c.id === active) ? ' on' : ''}" href="shop.html${c.id ? '?cat=' + encodeURIComponent(c.id) : ''}">${esc(c.name)}</a>`).join('');

  const base = () => {
    let list = d.products.slice();
    if (active) list = list.filter(p => p.category === active);
    if (sort === 'price-asc') list.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    else if (sort === 'price-desc') list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    else list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(a.name || '').localeCompare(String(b.name || '')));
    return list;
  };

  function draw() {
    const list = base();
    $('#sort-count').textContent = num(list.length) + ' قطعة';
    const countEl = $('#shop-count');
    if (countEl) countEl.textContent = active ? catName(d, active) : (num(list.length) + ' قطعة في المتجر');
    grid.innerHTML = list.length ? list.slice(0, shown).map((p, i) => card(p, i)).join('') : emptyNote('مفيش قطع في القسم ده لسه.');
    grid.removeAttribute('aria-busy');
    const more = $('#more');
    if (more) more.hidden = list.length <= shown;
  }

  const sel = $('#sort');
  if (sel) sel.onchange = () => { sort = sel.value; draw(); };
  const more = $('#more');
  if (more) more.onclick = () => { shown += 8; draw(); };
  draw();
}

async function pageProduct() {
  const id = qs('id') || document.body.dataset.pid || '';
  const d = await catalog();
  siteSettings(d);
  const p = (d.products || []).find(x => x.id === id);
  const main = $('#pdp');
  if (!p) {
    if (main) main.innerHTML = `<div class="wrap pdp-missing"><h1>القطعة مش موجودة</h1>
      <p>يمكن اتباعت أو اتشالت من المتجر.</p><a class="btn" href="shop.html">رجوع للمتجر <svg class="icon"><use href="#i-back"/></svg></a></div>`;
    return;
  }
  document.title = `${p.name || 'قطعة'} — رازميرا`;
  { /* per-product social preview (best effort: bots that run JS) */
    const absImg = p.image ? 'https://qafost.github.io/Razmera/' + String(p.image).replace(/^\.?\//, '') : '';
    const ogd = `${money(p.price)} — ${p.name || ''}`;
    const setM = (sel, attr, v) => { const m = document.querySelector(sel); if (m && v) m.setAttribute(attr, v); };
    setM('meta[property="og:title"]', 'content', p.name);
    setM('meta[property="og:description"]', 'content', ogd);
    setM('meta[name="description"]', 'content', ogd);
    setM('meta[property="og:image"]', 'content', absImg);
    setM('meta[property="og:url"]', 'content', location.href);
  }
  const vs = variantsOf(p);
  let vsel = vs.find(v => (Number(v.stock) || 0) > 0) ? vs.find(v => (Number(v.stock) || 0) > 0).label : (vs[0] && vs[0].label) || '';
  let qty = 1;

  const pic = imgUrl(p.image);
  const gm = $('#gmain-img');
  if (gm) { if (pic) gm.src = pic; else gm.remove(); }
  $('#p-name').textContent = p.name || 'قطعة';
  $('#p-code').innerHTML = `${p.code ? 'RAZ · ' + esc(p.code) : ''}${p.bestseller ? ' <span style="color:var(--gold-deep)">· الأكثر مبيعًا</span>' : ''}`;
  const pct = discountPct(p);
  $('#p-price').innerHTML = `<b>${money(p.price)}</b>${Number(p.oldPrice) > Number(p.price) ? `<s>${num(p.oldPrice)}</s><em>−${num(pct)}٪</em>` : ''}`;

  const thumbs = $('#thumbs');
  if (thumbs) thumbs.innerHTML = pic ? `<i class="on"><img src="${esc(pic)}" alt=""></i>` : '';

  const box = $('#p-variants');
  if (box) {
    if (vs.length) {
      box.innerHTML = `<div class="opt"><div class="lbl"><span>المقاس</span><a href="https://wa.me/${STORE_WA}?text=${encodeURIComponent('محتاجة مساعدة في المقاسات')}" target="_blank" rel="noopener"><svg class="icon"><use href="#i-ruler"/></svg>دليل المقاسات</a></div>
        <div class="sizes" id="sizes">${vs.map(v => `<button data-v="${esc(v.label)}" class="${v.label === vsel ? 'on' : ''}" ${(Number(v.stock) || 0) <= 0 ? 'disabled' : ''}>${esc(v.label)}</button>`).join('')}</div></div>`;
      box.querySelectorAll('#sizes button').forEach(b => b.onclick = () => {
        vsel = b.dataset.v;
        box.querySelectorAll('#sizes button').forEach(x => x.classList.toggle('on', x === b));
      });
    } else box.innerHTML = '';
  }

  const out = soldOut(p);
  const addBtn = $('#add-btn');
  if (addBtn) {
    if (out) { addBtn.disabled = true; addBtn.innerHTML = 'نفد المخزون'; }
    addBtn.onclick = () => {
      cart.add(p.id, vsel, qty);
      addBtn.classList.add('ok');
      const t = addBtn.innerHTML;
      addBtn.innerHTML = 'اتضافت للعربة <svg class="icon"><use href="#i-cart"/></svg>';
      setTimeout(() => { addBtn.classList.remove('ok'); addBtn.innerHTML = t; }, 1600);
    };
  }
  const qv = $('#q-val');
  const setQ = n => { qty = Math.max(1, Math.min(9, n)); if (qv) qv.textContent = num(qty); };
  if ($('#q-minus')) $('#q-minus').onclick = () => setQ(qty - 1);
  if ($('#q-plus')) $('#q-plus').onclick = () => setQ(qty + 1);

  const wa = $('#wa-btn');
  if (wa) {
    const msg = `مساء الخير، عندي سؤال عن ${p.name || ''}${p.code ? ' (كود ' + p.code + ')' : ''}`;
    wa.onclick = () => window.open(`https://wa.me/${STORE_WA}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  }

  const desc = (p.description || '').trim();
  $('#p-desc').textContent = desc || 'قطعة من مجموعة RAZMERA، تُخاط بمقاسات حقيقية وتوصل لكل محافظات مصر.';
  const dRow = $('#p-desc') && $('#p-desc').closest('details');
  if (dRow) dRow.open = true;
  $('#p-care').textContent = 'غسيل يدوي بماء بارد، كي على حرارة منخفضة، من غير مبيّض.';
  $('#p-ship').textContent = 'التوصيل لكل محافظات مصر، والتكلفة بتظهر عند تأكيد الطلب. الاسترجاع خلال ١٤ يوم بشرط عدم الاستخدام.';

  const ship = (d.settings && Number(d.settings.deliveryFee)) || 0;
  const notes = $('#p-notes');
  if (notes) notes.innerHTML =
    `<div class="row"><svg class="icon"><use href="#i-truck"/></svg>توصيل لكل محافظات مصر${ship ? ' · الشحن ' + money(ship) : ''}</div>
     <div class="row"><svg class="icon"><use href="#i-return"/></svg>استرجاع خلال ١٤ يوم من الاستلام</div>
     <div class="row"><svg class="icon"><use href="#i-shield"/></svg>دفع عند الاستلام</div>`;
}

async function pageCart() {
  const d = await catalog();
  siteSettings(d);
  const items = cart.read();
  const box = $('#citems'), empty = $('#cempty'), sum = $('#summary');
  const byId = id => (d.products || []).find(p => p.id === id);

  if (!items.length) {
    if (box) box.innerHTML = '';
    if (empty) empty.hidden = false;
    if (sum) sum.hidden = true;
    const sub1 = $('#cart-sub');
    if (sub1) { sub1.textContent = ''; sub1.hidden = true; }
    return;
  }
  if (empty) empty.hidden = true;
  if (sum) sum.hidden = false;
  const sub0 = $('#cart-sub');
  if (sub0) { sub0.hidden = false; sub0.textContent = num(items.reduce((a, x) => a + (x.q || 0), 0)) + ' قطع في العربية'; }

  let sub = 0;
  box.innerHTML = items.map(it => {
    const p = byId(it.id);
    const name = p ? (p.name || 'قطعة') : 'قطعة اتشالت من المتجر';
    const price = p ? Number(p.price) || 0 : 0;
    sub += price * it.q;
    const pic = p ? imgUrl(p.image) : '';
    return `<div class="citem" data-k="${esc(it.k)}">
      <div class="th">${pic ? `<img src="${esc(pic)}" alt="${esc(name)}" loading="lazy">` : '<svg class="icon"><use href="#i-hanger"/></svg>'}</div>
      <div>
        <div class="top"><h3>${esc(name)}</h3><span class="p">${money(price * it.q)}</span></div>
        <div class="meta">${it.v ? esc(it.v) : 'مقاس واحد'}${p && p.code ? ' · كود ' + esc(p.code) : ''}</div>
        <div class="bottom">
          <div class="qty"><button data-m="-1" aria-label="أقل"><svg class="icon"><use href="#i-minus"/></svg></button><span>${num(it.q)}</span><button data-m="1" aria-label="أكتر"><svg class="icon"><use href="#i-plus"/></svg></button></div>
          <button class="rm" data-rm><svg class="icon"><use href="#i-close"/></svg>إزالة</button>
        </div>
      </div>
    </div>`;
  }).join('');

  const ship = (d.settings && Number(d.settings.deliveryFee)) || 0;
  $('#s-sub').textContent = money(sub);
  $('#s-ship').textContent = ship ? money(ship) : 'يتحدد عند التأكيد';
  $('#s-total').textContent = money(sub + ship);

  box.querySelectorAll('.citem').forEach(el => {
    const k = el.dataset.k;
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const cur = cart.read().find(x => x.k === k);
      if (!cur) return;
      const q = cur.q + Number(b.dataset.m);
      if (q < 1) cart.remove(k); else cart.setQty(k, q);
      pageCart();
    });
    const rm = el.querySelector('[data-rm]');
    if (rm) rm.onclick = () => { cart.remove(k); pageCart(); };
  });

  const text = () => {
    const lines = cart.read().map(it => {
      const p = byId(it.id);
      return `• ${p ? p.name : it.id}${it.v ? ' — ' + it.v : ''} × ${it.q}${p ? ' = ' + (Number(p.price) || 0) * it.q + ' ج.م' : ''}`;
    });
    return `طلبي من RAZMERA:\n${lines.join('\n')}\n\nالمجموع الفرعي: ${sub} ج.م`;
  };
  const go = () => window.open(`https://wa.me/${STORE_WA}?text=${encodeURIComponent(text())}`, '_blank', 'noopener');
  const wa = $('#wa-cart'); if (wa) { wa.hidden = false; wa.onclick = go; }
  const co = $('#checkout-btn'); if (co) co.onclick = () => { location.href = 'checkout.html'; };
}

function norm(s) {
  return String(s == null ? '' : s).toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .replace(/\s+/g, ' ').trim();
}

async function pageSearch() {
  const input = $('#q'), note = $('#snote'), grid = $('#grid');
  if (!grid) return;
  let d;
  try {
    d = await catalog();
  } catch (err) {
    grid.innerHTML = emptyNote('مش قادرين نحمّل المنتجات دلوقتي. جرّبي تحديث الصفحة.');
    if (note) note.textContent = '';
    return;
  }
  siteSettings(d);
  const q0 = qs('q') || '';
  if (input) input.value = q0;

  function run(q) {
    q = (q || '').trim();
    if (!q) {
      if (note) note.textContent = 'اكتبي اسم القطعة أو الكود.';
      grid.innerHTML = '';
      grid.removeAttribute('aria-busy');
      return;
    }
    const nq = norm(q), words = nq.split(' ').filter(Boolean);
    const list = d.products.filter(p => {
      const hay = norm([p.name, p.code, p.description, catName(d, p.category), p.id].join(' '));
      return hay.indexOf(nq) > -1 || words.every(w => hay.indexOf(w) > -1);
    });
    if (note) note.textContent = list.length ? `${num(list.length)} نتيجة لـ «${q}»` : `مفيش نتائج لـ «${q}». جرّبي كلمة تانية زي «ساتان» أو كود القطعة.`;
    grid.innerHTML = list.length ? list.map((p, i) => card(p, i)).join('') : '';
    grid.removeAttribute('aria-busy');
  }

  const form = $('#searchform');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const q = (input && input.value || '').trim();
    try { history.replaceState(null, '', q ? `?q=${encodeURIComponent(q)}` : 'search.html'); } catch (err) { /* file:// */ }
    run(q);
  });
  if (input) {
    let t = null;
    input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => run(input.value), 220);
    });
    input.addEventListener('search', () => run(input.value));
  }
  run(q0);
}

const emptyNote = msg => `<p class="grid-empty">${esc(msg)}</p>`;

/* ---------- hero plate: keep the cover piece in sync with the catalog ---------- */
const heroPlate = $('[data-hero-id]');
if (heroPlate) {
  catalog().then(d => {
    const p = (d.products || []).find(x => x.id === heroPlate.dataset.heroId);
    if (!p) return;
    const pr = heroPlate.querySelector('[data-hero-price]');
    if (pr && p.price != null) pr.textContent = money(p.price);
    const im = heroPlate.querySelector('img');
    if (im && p.image) im.src = imgUrl(p.image);
  }).catch(() => {});
}


/* ---------- checkout ---------- */
const GOVS = ['القاهرة','الجيزة','الإسكندرية','القليوبية','الشرقية','الدقهلية','البحيرة','المنوفية','الغربية','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','شمال سيناء','جنوب سيناء','بني سويف','الفيوم','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح'];
const CO_KEY = 'rz_co_v1';
const ar2en = s => String(s || '').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0));
const digitsOnly = s => ar2en(s).replace(/[^0-9]/g, '');

async function pageCheckout() {
  const d = await catalog();
  const s = siteSettings(d) || {};
  const byId = id => (d.products || []).find(p => p.id === id);
  const fee = Number(s.deliveryFee) || 0;

  const items = cart.read();
  const lines = $('#co-lines'), form = $('#co-form'), done = $('#co-done');
  let total = 0, sub = 0;

  if (!items.length) {
    if (lines) lines.innerHTML = emptyNote('الحقيبة فاضية — اختاري قطعة الأول.');
    const go = $('#co-go'); if (go) go.disabled = true;
    if ($('#e-cart')) $('#e-cart').textContent = '';
  } else {
    const rows = items.map(it => {
      const p = byId(it.id);
      const price = p ? Number(p.price) || 0 : 0;
      const q = Number(it.q) || 1;
      sub += price * q;
      return `<div class="co-item">
        <div class="co-item-t"><b>${esc(p ? p.name : it.id)}</b><small>${it.v ? esc(it.v) + ' · ' : ''}الكمية ${num(q)}</small></div>
        <span>${money(price * q)}</span>
      </div>`;
    }).join('');
    lines.innerHTML = rows;
  }
  total = sub + (items.length ? fee : 0);
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set('#co-sub', money(sub));
  set('#co-ship', items.length ? (fee ? money(fee) : 'بيتحدد على واتساب') : '—');
  set('#co-total', items.length ? money(total) : '—');
  set('#co-bar-total', items.length ? money(total) : '—');

  const gov = $('#co-gov');
  if (gov && gov.options.length < 3) GOVS.forEach(g => {
    const o = document.createElement('option'); o.value = g; o.textContent = g; gov.appendChild(o);
  });

  /* restore saved details */
  try {
    const saved = JSON.parse(localStorage.getItem(CO_KEY)) || {};
    ['name', 'phone', 'gov', 'addr', 'notes'].forEach(k => { const el = $('#co-' + k); if (el && saved[k]) el.value = saved[k]; });
    if (saved.pay) { const r = document.querySelector(`input[name="pay"][value="${saved.pay}"]`); if (r) r.checked = true; }
  } catch (e) { /* ignore */ }

  const save = () => {
    const o = {};
    ['name', 'phone', 'gov', 'addr', 'notes'].forEach(k => { const el = $('#co-' + k); if (el) o[k] = el.value.trim(); });
    const r = document.querySelector('input[name="pay"]:checked'); o.pay = r ? r.value : 'cod';
    try { localStorage.setItem(CO_KEY, JSON.stringify(o)); } catch (e) { /* quota */ }
    return o;
  };

  const showErr = (id, msg) => { const el = $('#e-' + id); if (el) el.textContent = msg || ''; };

  const validate = o => {
    let ok = true;
    showErr('name', ''); showErr('phone', ''); showErr('gov', ''); showErr('addr', '');
    if (o.name.length < 3) { showErr('name', 'اكتبي الاسم بالكامل'); ok = false; }
    const ph = digitsOnly(o.phone);
    if (!/^01[0-9]{9}$/.test(ph)) { showErr('phone', 'رقم موبايل مصري ١١ رقم يبدأ بـ 01'); ok = false; }
    if (!o.gov) { showErr('gov', 'اختاري المحافظة'); ok = false; }
    if (o.addr.length < 10) { showErr('addr', 'اكتبي العنوان بالتفصيل (الشارع ورقم العمارة)'); ok = false; }
    return ok;
  };

  const payName = v => v === 'vf' ? 'فودافون كاش' : v === 'insta' ? 'إنستاباي' : 'الدفع عند الاستلام';

  const message = (o, code) => {
    const rows = cart.read().map(it => {
      const p = byId(it.id);
      const q = Number(it.q) || 1;
      const price = p ? Number(p.price) || 0 : 0;
      return `• ${p ? p.name : it.id}${it.v ? ' — ' + it.v : ''} × ${q} = ${price * q} ج.م`;
    });
    return `طلب جديد من RAZMERA — ${code}\n\n${rows.join('\n')}\n\nالمجموع الفرعي: ${sub} ج.م\nالشحن: ${fee ? fee + ' ج.م' : 'يتحدد'}\nالإجمالي: ${total} ج.م\n\nالاسم: ${o.name}\nالموبايل: ${digitsOnly(o.phone)}\nالمحافظة: ${o.gov}\nالعنوان: ${o.addr}${o.notes ? '\nملاحظات: ' + o.notes : ''}\nالدفع: ${payName(o.pay)}`;
  };

  const code = () => 'RZ-' + String(Date.now()).slice(-6);
  let lastMsg = '', lastCode = '';

  const send = () => {
    if (!lastMsg) return;
    window.open(`https://wa.me/${STORE_WA}?text=${encodeURIComponent(lastMsg)}`, '_blank', 'noopener');
  };

  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    if (!cart.read().length) { toast('الحقيبة فاضية'); return; }
    const o = save();
    if (!validate(o)) { toast('راجعي البيانات الناقصة'); const first = document.querySelector('.co-err:not(:empty)'); if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    lastCode = code();
    lastMsg = message(o, lastCode);
    send();
    if (done) {
      form.hidden = true;
      done.hidden = false;
      $('#co-code').textContent = lastCode;
      done.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    cart.write([]);
  });

  const again = $('#co-again'); if (again) again.onclick = send;
}

/* ---------- boot ---------- */
const PAGES = { home: pageHome, shop: pageShop, product: pageProduct, cart: pageCart, search: pageSearch, checkout: pageCheckout };
paintBadge();
const page = document.body.dataset.page;
if (PAGES[page]) {
  PAGES[page]().catch(err => {
    console.error(err);
    const g = $('#grid');
    if (g) g.innerHTML = emptyNote('مش قادرين نحمّل المنتجات دلوقتي. جرّبي تحديث الصفحة.');
  });
}
document.addEventListener('click', e => {
  if (e.target.closest('#menu-btn')) {
    catalog().then(buildMenu).catch(() => {});
  }
});

/* ---------- soft reveal on scroll (skipped for reduced motion) ---------- */
try {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    const els = [...document.querySelectorAll('.sec, .card, .band, .trust, .pdp, .summary, .page-head')];
    els.forEach(el => el.classList.add('rv'));
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    els.forEach(el => io.observe(el));
  }
} catch (e) { /* no-op */ }

/* ---------- card actions (favourites + quick add) ---------- */
document.addEventListener('click', e => {
  const f = e.target.closest('[data-fav]');
  if (f) {
    e.preventDefault();
    const on = toggleFav(f.dataset.fav);
    f.classList.toggle('on', on);
    f.setAttribute('aria-pressed', on ? 'true' : 'false');
    toast(on ? 'اتضافت للمفضلة' : 'اتشالت من المفضلة');
    return;
  }
  const a = e.target.closest('[data-add]');
  if (a) {
    e.preventDefault();
    cart.add(a.dataset.add, a.dataset.v || '', 1);
    toast('اتضافت للعربة');
    a.classList.add('ok');
    setTimeout(() => a.classList.remove('ok'), 1200);
  }
});
