/* ============================================================
   وحدة: inventory (المخزون)
   collections: products(edit), stockMoves, stocktakes, costs(read)
   ERP.api.inventory:
     ready()                         -> Promise: يحمّل المنتجات في الذاكرة (لازم قبل moveOps لو لسه ما اتحمّلتش)
     moveOps({productId,variant?,qty,type,ref}) -> ops[]   (متزامنة، تستخدم الذاكرة)
     moveOpsMany([moves])            -> ops[]   (استخدميها لو في أكتر من حركة لنفس المنتج في batch واحد، بتدمجهم صح)
     product(id) / products()        -> من الذاكرة
   كل حركة = عملية update على products/{id} (stock بـ inc + variants لو في مقاسات) + مستند stockMoves.
   ============================================================ */
(function () {
  const U = () => ERP.ui;
  const esc = s => ERP.ui.esc(s);
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  let P = null; // id -> product (من الذاكرة)
  let warming = null;
  const TYPES = { sale: 'بيع', return: 'مرتجع', purchase: 'شراء', adjust: 'تسوية', waste: 'هالك', stocktake: 'جرد' };
  const vKey = v => v.key || v.label;

  function ready(force) {
    if (P && !force) return Promise.resolve(P);
    if (warming && !force) return warming;
    warming = ERP.data.list('products', { force: !!force }).then(rows => { P = {}; rows.forEach(r => { P[r.id] = r; }); warming = null; return P; });
    return warming;
  }
  function moveOpsMany(moves) {
    if (!P) throw new Error('المخزون لسه بيحمّل: استني ERP.api.inventory.ready()');
    const by = {}, ops = [];
    moves.forEach(m => {
      const q = Number(m.qty); if (!q) return;
      const p = P[m.productId]; if (!p) throw new Error('منتج مش موجود: ' + m.productId);
      (by[m.productId] = by[m.productId] || []).push(Object.assign({}, m, { qty: q }));
      ops.push({ op: 'set', col: 'stockMoves', id: rid(), data: { productId: m.productId, name: p.name || '', variant: m.variant || null, qty: q, type: m.type || 'adjust', ref: String(m.ref == null ? '' : m.ref) } });
    });
    Object.keys(by).forEach(pid => {
      const p = P[pid], list = by[pid], total = list.reduce((a, m) => a + m.qty, 0);
      const data = { stock: ERP.inc(total) };
      if (Array.isArray(p.variants) && p.variants.length) {
        const vs = p.variants.map(v => Object.assign({}, v));
        list.forEach(m => {
          if (!m.variant) throw new Error('اختاري المقاس/اللون للمنتج: ' + p.name);
          const v = vs.find(x => vKey(x) === m.variant || x.label === m.variant);
          if (!v) throw new Error('المقاس مش موجود: ' + m.variant);
          v.stock = (Number(v.stock) || 0) + m.qty;
        });
        data.variants = vs;
      }
      ops.push({ op: 'update', col: 'products', id: pid, data });
      // تحديث الذاكرة فورًا (تفاؤلي)
      p.stock = (Number(p.stock) || 0) + total; if (data.variants) p.variants = data.variants;
    });
    return ops;
  }
  ERP.api.inventory = {
    ready, moveOpsMany,
    moveOps: m => moveOpsMany([m]),
    product: id => (P || {})[id] || null,
    products: () => Object.values(P || {})
  };
  ERP.events.on('tab:open', () => { if (ERP.user && !P) ready(); });

  /* ---------- Code 39 (باركود) ---------- */
  const C39 = { '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn' };
  function barcodeSvg(text) {
    const t = '*' + String(text).toUpperCase().replace(/[^0-9A-Z\-. ]/g, '') + '*';
    let x = 0, bars = '';
    for (const ch of t) {
      const pat = C39[ch]; if (!pat) continue;
      for (let i = 0; i < 9; i++) { const w = pat[i] === 'w' ? 3 : 1; if (i % 2 === 0) bars += '<rect x="' + x + '" y="0" width="' + w + '" height="46" fill="#000"/>'; x += w; }
      x += 1;
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + x + ' 46" width="150" height="46" preserveAspectRatio="none">' + bars + '</svg>';
  }
  function printLabels(items) { // items: [{name, code, price, copies}]
    const w = window.open('', '_blank'); if (!w) return U().toast('اسمحي بالنوافذ المنبثقة عشان الطباعة');
    let h = '<!doctype html><html dir="rtl"><meta charset="utf-8"><title>ملصقات</title><style>body{font-family:Tajawal,Arial;margin:8px}.l{display:inline-block;width:200px;border:1px dashed #999;padding:6px;margin:3px;text-align:center;page-break-inside:avoid}.l b{display:block;font-size:12px}.l small{display:block;font-size:11px}</style><body>';
    items.forEach(it => { for (let i = 0; i < (it.copies || 1); i++) h += '<div class="l"><b>' + esc(it.name) + '</b>' + barcodeSvg(it.code) + '<small>' + esc(it.code) + '</small><b>' + esc(U().money(it.price)) + '</b></div>'; });
    w.document.write(h + '<script>setTimeout(function(){print()},300)<\/script></body></html>'); w.document.close();
  }

  function seedDemo() {
    if (!ERP.demo || ERP._invSeeded) return; ERP._invSeeded = true;
    const m = ERP.data._mem; const prod = m.products; if (!prod) return;
    const set = (id, d) => prod.has(id) && prod.set(id, Object.assign(prod.get(id), d));
    set('1001', { category: 'أطقم', minStock: 5, barcode: '1001', variants: [{ key: 'S', label: 'S', stock: 2 }, { key: 'M', label: 'M', stock: 4 }, { key: 'L', label: 'L', stock: 2 }], stock: 8 });
    set('1002', { category: 'روبات', minStock: 4 }); set('1003', { category: 'قمصان نوم', minStock: 5 }); set('1005', { category: 'أطقم سرير', minStock: 2 });
    (m.costs = m.costs || new Map());
    [['1001', 520], ['1002', 610], ['1003', 380], ['1005', 900]].forEach(([id, c]) => m.costs.set(id, { id, avgCost: c, lastCost: c }));
  }

  if (ERP.seedDemo) { const prev = ERP.seedDemo; ERP.seedDemo = function () { prev(); seedDemo(); }; }

  ERP.register({
    id: 'inventory', title: 'المخزون', perm: 'inventory', rail: { label: 'مخزون', icon: 'box', order: 20 }, bar: [{ label: 'جرد المخزن', order: 80, params: { kind: 'stocktake' } }],
    onParams(pane, p) { if (pane._ivGo) pane._ivGo(p && p.kind === 'stocktake' ? 'stocktake' : 'products'); },
    render(root, ctx) {
      seedDemo();
      const S = { sec: (ctx.params && ctx.params.kind === 'stocktake') ? 'stocktake' : 'products', q: '', filter: 'all', rows: [], costs: {}, sel: new Set(), moves: null, cats: [] };
      root.innerHTML = '<div class="m-inventory erp-page">' +
        '<div class="iv-top"><div class="iv-title"><h2>المخزون</h2>' +
          '<p class="erp-muted">المنتجات والأقسام وحركة المخزن والجرد والتقييم — كل حاجة من شاشة واحدة.</p></div>' +
          '<div class="iv-tabs" id="iv-tabs"></div></div>' +
        '<div id="iv-body"></div></div>';
      const body = root.querySelector('#iv-body'), tabsEl = root.querySelector('#iv-tabs');
      const SECS = [['products', 'المنتجات'], ['cats', 'الأقسام'], ['moves', 'حركة المخزون'], ['stocktake', 'الجرد'], ['value', 'تقييم المخزون']];
      const drawTabs = () => { tabsEl.innerHTML = SECS.map(([k, l]) => '<button class="iv-tab' + (S.sec === k ? ' on' : '') + '" data-sec="' + k + '">' + l + '</button>').join(''); };
      const low = p => (Number(p.minStock) || 0) > 0 && (Number(p.stock) || 0) <= Number(p.minStock);
      const stockTxt = p => Array.isArray(p.variants) && p.variants.length ? p.variants.map(v => '<span class="inv-v' + ((Number(v.stock) || 0) <= 0 ? ' zero' : '') + '">' + esc(v.label || v.key) + ' ' + U().num(v.stock) + '</span>').join('') : '';

      async function load(force) {
        S.rows = await ERP.data.list('products', { force: !!force });
        try { S.cats = (await ERP.data.list('categories', { force: !!force })).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)); } catch (e) { S.cats = []; }
        await ready(force);
        if (ERP.canSeeCost()) { try { (await ERP.data.list('costs', { force: !!force })).forEach(c => { S.costs[c.id] = c; }); } catch (e) { /* مفيش صلاحية */ } }
      }
      function go(sec) { S.sec = sec; drawTabs(); draw(); }

      /* ---------- الأقسام (كانت في صفحة الأدمن بس) ---------- */
      function catOpts(cur) {
        const list = S.cats.map(c => '<option value="' + esc(c.id) + '"' + (c.id === cur ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
        const extra = cur && !S.cats.some(c => c.id === cur) ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + ' (مش في الأقسام)</option>' : '';
        return '<option value="">— من غير قسم —</option>' + list + extra;
      }
      function drawCats() {
        const rows = S.cats;
        const table = '<div class="iv-table-wrap"><table class="iv-table"><thead><tr><th></th><th>القسم</th><th>الوصف</th><th>الترتيب</th><th>المنتجات</th><th>الحالة</th><th></th></tr></thead><tbody>' +
          (rows.length ? rows.map(c => {
            const n = S.rows.filter(p => p.category === c.id).length;
            return '<tr' + (c.hidden ? ' class="is-hidden"' : '') + '><td class="iv-thumb">' + RZ.img.html(c.image, { w: 34, h: 34 }) + '</td>' +
              '<td><b class="iv-name">' + esc(c.name) + '</b></td><td class="iv-cat">' + esc(c.subtitle || '') + '</td>' +
              '<td>' + U().num(c.order || 0) + '</td><td>' + U().num(n) + '</td>' +
              '<td><span class="iv-badge ' + (c.hidden ? 'bad' : 'ok') + '">' + (c.hidden ? 'مخفي' : 'ظاهر') + '</span></td>' +
              '<td class="inv-acts"><button class="erp-btn" data-catedit="' + esc(c.id) + '">تعديل</button></td></tr>';
          }).join('') : '<tr><td colspan="7" class="erp-muted">مفيش أقسام لسه — اعمل قسم الأول عشان المنتجات تتوزع عليه.</td></tr>') + '</tbody></table></div>';
        const cards = '<div class="iv-cards">' + rows.map(c => {
          const n = S.rows.filter(p => p.category === c.id).length;
          return '<article class="iv-card' + (c.hidden ? ' is-hidden' : '') + '"><div class="iv-card-h">' +
            RZ.img.html(c.image, { w: 40, h: 40 }) +
            '<div class="iv-cn"><b>' + esc(c.name) + '</b><span class="iv-code">' + esc(c.subtitle || '') + '</span></div>' +
            '<span class="iv-badge ' + (c.hidden ? 'bad' : 'ok') + '">' + (c.hidden ? 'مخفي' : 'ظاهر') + '</span></div>' +
            '<div class="iv-card-m"><span class="iv-min">الترتيب ' + U().num(c.order || 0) + '</span>' +
            '<span class="iv-min">' + U().num(n) + ' منتج</span></div>' +
            '<div class="iv-card-a"><button class="erp-btn" data-catedit="' + esc(c.id) + '">تعديل</button></div></article>';
        }).join('') + '</div>';
        body.innerHTML = '<div class="iv-bar"><p class="iv-note" style="margin:0">الترتيب بيحدد ظهور الأقسام في المتجر. القسم المخفي منتجاته بتفضل موجودة بس القسم مش بيظهر في القايمة.</p>' +
            '<div class="iv-bar-acts"><button class="erp-btn primary" id="iv-catnew">+ قسم جديد</button></div></div>' +
          '<div class="iv-list">' + (rows.length ? table + cards : '<div class="erp-empty">مفيش أقسام لسه — ابدأي بـ «+ قسم جديد».</div>') + '</div>';
        body.querySelector('#iv-catnew').onclick = () => editCat(null);
        body.querySelectorAll('[data-catedit]').forEach(b => b.onclick = () => editCat(b.dataset.catedit));
      }
      function editCat(id) {
        const c = id ? S.cats.find(x => x.id === id) : null;
        let imgData = null;
        const wrap = document.createElement('div');
        wrap.innerHTML = '<div class="inv-form"><label>اسم القسم<input id="c-name" value="' + esc(c ? c.name : '') + '"></label>' +
          '<label>الوصف<input id="c-sub" value="' + esc(c ? c.subtitle || '' : '') + '"></label>' +
          '<label>الترتيب<input id="c-order" type="number" min="0" value="' + (c ? (c.order || 0) : S.cats.length + 1) + '"></label>' +
          '<div class="inv-full"><b>صورة القسم</b><div class="inv-img"><span id="c-prev"></span>' +
            '<label class="erp-btn inv-file">ارفعي صورة<input id="c-imgfile" type="file" accept="image/*" hidden></label>' +
            '<input id="c-imgurl" dir="ltr" placeholder="أو رابط صورة" value="' + esc(c && c.image && !String(c.image).startsWith('data:') ? c.image : '') + '"></div></div>' +
          '<div class="inv-full inv-flags"><label><input type="checkbox" id="c-hidden"' + (c && c.hidden ? ' checked' : '') + '> مخفي من المتجر</label></div></div>';
        const prevEl = wrap.querySelector('#c-prev');
        const drawPrev = () => { const u = imgData || wrap.querySelector('#c-imgurl').value.trim() || (c && c.image) || ''; prevEl.innerHTML = u ? RZ.img.html(u, { w: 64, h: 64 }) : '<span class="erp-muted">من غير صورة</span>'; };
        drawPrev();
        wrap.querySelector('#c-imgurl').oninput = drawPrev;
        wrap.querySelector('#c-imgfile').onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          try { imgData = await RZ.img.compress(f, { maxDim: 500, maxBytes: 40000 }); wrap.querySelector('#c-imgurl').value = ''; drawPrev(); }
          catch (err) { U().toast('مقدرتش أقرا الصورة'); }
        };
        const actions = [{ label: 'إلغاء' }];
        if (c) actions.push({ label: 'حذف', onClick: async () => {
          const nIn = S.rows.filter(p => p.category === c.id).length;
          if (!await U().confirm('حذف القسم «' + c.name + '»؟' + (nIn ? ' فيه ' + U().num(nIn) + ' منتج هيفضلوا موجودين بس من غير قسم.' : ''), 'حذف قسم')) return false;
          try { await ERP.data.remove('categories', c.id); } catch (err) { U().toast('فشل الحذف: ' + (err.message || err)); return false; }
          U().toast('اتحذف القسم'); await load(true); drawCats(); return false;
        } });
        actions.push({ label: 'حفظ', primary: true, onClick: async () => {
          const name = wrap.querySelector('#c-name').value.trim();
          if (!name) { U().toast('اكتبي اسم القسم'); return false; }
          const cid = id || ('c-' + Date.now().toString(36));
          const data = { name, subtitle: wrap.querySelector('#c-sub').value.trim(), order: Number(wrap.querySelector('#c-order').value) || 0,
            hidden: wrap.querySelector('#c-hidden').checked, image: imgData || wrap.querySelector('#c-imgurl').value.trim() || (c && c.image) || null };
          try { await ERP.data.save('categories', cid, data); } catch (err) { U().toast('فشل الحفظ: ' + (err.message || err)); return false; }
          U().toast('اتحفظ القسم'); await load(true); drawCats();
        } });
        U().modal({ title: c ? 'تعديل قسم' : 'قسم جديد', body: wrap, actions });
      }

      function draw() { ({ products: drawProducts, cats: drawCats, moves: drawMoves, stocktake: drawStocktake, value: drawValue })[S.sec](); }
      /* اسم القسم من الـ id — المتجر بيعرض القسم بالـ id ده */
      const catName = id => (S.cats.find(c => c.id === id) || {}).name || id || '—';

      /* ---------- المنتجات ---------- */
      const chip = (key, label, n) => '<button class="iv-chip' + (S.filter === key ? ' on' : '') + '" data-f="' + key + '">' + label + '<i>' + U().num(n) + '</i></button>';
      function drawProducts() {
        const q = S.q.trim().toLowerCase();
        const rows = S.rows.filter(p => {
          if (q && !((p.name || '') + ' ' + (p.code || '') + ' ' + (p.barcode || '') + ' ' + (p.category || '')).toLowerCase().includes(q)) return false;
          if (S.filter === 'low') return low(p) && (Number(p.stock) || 0) > 0;
          if (S.filter === 'out') return (Number(p.stock) || 0) <= 0;
          return true;
        });
        const nLow = S.rows.filter(p => low(p) && (Number(p.stock) || 0) > 0).length, nOut = S.rows.filter(p => (Number(p.stock) || 0) <= 0).length;
        const cost = ERP.canSeeCost();
        const badge = p => '<span class="iv-badge ' + ((Number(p.stock) || 0) <= 0 ? 'bad' : low(p) ? 'warn' : 'ok') + '">' + U().num(p.stock) + '</span>';
        const table = '<div class="iv-table-wrap"><table class="iv-table"><thead><tr><th class="iv-cks"><input type="checkbox" data-selall></th><th>الكود</th><th>المنتج</th><th>القسم</th><th>المخزون</th><th>الحد الأدنى</th>' +
          (cost ? '<th>التكلفة</th>' : '') + '<th>السعر</th><th></th></tr></thead><tbody>' +
          rows.map(p => '<tr><td class="iv-cks"><input type="checkbox" data-sel="' + esc(p.id) + '"' + (S.sel.has(p.id) ? ' checked' : '') + '></td>' +
            '<td dir="ltr" class="iv-code">' + esc(p.code || p.id) + '</td>' +
            '<td><b class="iv-name">' + esc(p.name) + '</b><div class="inv-vs">' + stockTxt(p) + '</div></td>' +
            '<td class="iv-cat">' + esc(catName(p.category)) + '</td><td>' + badge(p) + '</td><td>' + (p.minStock ? U().num(p.minStock) : '-') + '</td>' +
            (cost ? '<td>' + (S.costs[p.id] ? U().money(S.costs[p.id].avgCost) : '-') + '</td>' : '') +
            '<td class="iv-price">' + U().money(p.price) + '</td>' +
            '<td class="inv-acts"><button class="erp-btn" data-edit="' + esc(p.id) + '">تعديل</button><button class="erp-btn" data-adj="' + esc(p.id) + '">تسوية / هالك</button></td></tr>').join('') +
          '</tbody></table></div>';
        const cards = '<div class="iv-cards">' + rows.map(p => '<article class="iv-card">' +
          '<div class="iv-card-h"><input type="checkbox" data-sel="' + esc(p.id) + '"' + (S.sel.has(p.id) ? ' checked' : '') + '>' +
            '<div class="iv-cn"><b>' + esc(p.name) + '</b><span class="iv-code" dir="ltr">' + esc(p.code || p.id) + '</span></div></div>' +
          '<div class="iv-card-m"><span class="iv-mi">المخزون ' + badge(p) + '</span>' +
            '<span class="iv-cat">' + esc(catName(p.category)) + '</span>' +
            '<span class="iv-min">الحد الأدنى ' + (p.minStock ? U().num(p.minStock) : '—') + '</span>' +
            (cost ? '<span class="iv-min">التكلفة ' + (S.costs[p.id] ? U().money(S.costs[p.id].avgCost) : '—') + '</span>' : '') + '</div>' +
          (stockTxt(p) ? '<div class="inv-vs">' + stockTxt(p) + '</div>' : '') +
          '<div class="iv-card-f"><b class="iv-price">' + U().money(p.price) + '</b></div>' +
          '<div class="iv-card-a"><button class="erp-btn" data-edit="' + esc(p.id) + '">تعديل</button>' +
            '<button class="erp-btn" data-adj="' + esc(p.id) + '">تسوية / هالك</button></div></article>').join('') + '</div>';

        body.innerHTML = '<div class="iv-bar">' +
            '<div class="iv-search"><input class="iv-q" id="iv-q" placeholder="دوري بالاسم أو الكود أو الباركود" value="' + esc(S.q) + '"></div>' +
            '<div class="iv-filters">' + chip('all', 'الكل', S.rows.length) + chip('low', 'مخزون قليل', nLow) + chip('out', 'نفد', nOut) + '</div>' +
            '<div class="iv-bar-acts"><button class="erp-btn" id="iv-lab">طباعة ملصقات</button>' +
              '<button class="erp-btn primary" id="iv-new">+ منتج جديد</button></div></div>' +
          (S.sel.size ? '<p class="iv-note">محدد <b>' + U().num(S.sel.size) + '</b> منتج — «طباعة ملصقات» بتطبع المحدد بس.</p>' : '') +
          '<div class="iv-list">' + (rows.length ? table + cards : '<div class="erp-empty">مفيش منتجات مطابقة للبحث ده.</div>') + '</div>';

        const bar = body.querySelector('.iv-bar');
        if (bar) body.style.setProperty('--iv-barh', bar.offsetHeight + 'px');
        body.querySelector('#iv-q').oninput = e => { S.q = e.target.value; const pos = e.target.selectionStart; drawProducts(); const i = body.querySelector('#iv-q'); i.focus(); i.setSelectionRange(pos, pos); };
        body.querySelectorAll('.iv-chip').forEach(b => b.onclick = () => { S.filter = b.dataset.f; drawProducts(); });
        body.querySelector('#iv-new').onclick = () => editProduct(null);
        const all = body.querySelector('[data-selall]');
        if (all) { all.checked = rows.length > 0 && rows.every(p => S.sel.has(p.id)); all.onchange = () => { rows.forEach(p => all.checked ? S.sel.add(p.id) : S.sel.delete(p.id)); drawProducts(); }; }
        body.querySelector('#iv-lab').onclick = () => {
          const items = S.rows.filter(p => S.sel.has(p.id)); if (!items.length) return U().toast('حددي منتج واحد على الأقل');
          const b = document.createElement('div'); b.innerHTML = '<label>عدد النسخ لكل منتج<input type="number" id="cp" min="1" max="100" value="1"></label>';
          U().modal({ title: 'طباعة ملصقات', body: b, actions: [{ label: 'إلغاء' }, { label: 'طباعة', primary: true, onClick: () => { const n = Math.max(1, Math.min(100, parseInt(b.querySelector('#cp').value) || 1)); printLabels(items.map(p => ({ name: p.name, code: p.barcode || p.code || p.id, price: p.price, copies: n }))); } }] });
        };
      }
      body.addEventListener('change', e => { const s = e.target.closest('[data-sel]'); if (s) { s.checked ? S.sel.add(s.dataset.sel) : S.sel.delete(s.dataset.sel); } });
      body.addEventListener('click', e => {
        const ed = e.target.closest('[data-edit]'); if (ed) return editProduct(ed.dataset.edit);
        const ad = e.target.closest('[data-adj]'); if (ad) return adjust(ad.dataset.adj);
      });
      tabsEl.addEventListener('click', e => { const b = e.target.closest('[data-sec]'); if (b) go(b.dataset.sec); });

      function editProduct(id) {
        const p = id ? S.rows.find(x => x.id === id) : { variants: [], units: [] };
        let imgData = null;
        const hasV = () => wrap.querySelector('#e-vs').children.length > 0;
        const wrap = document.createElement('div');
        wrap.innerHTML = '<div class="inv-form"><label>الاسم<input id="e-name" value="' + esc(p.name || '') + '"></label><label>الكود<input id="e-code" dir="ltr" value="' + esc(p.code || '') + '"></label><label>الباركود<input id="e-bar" dir="ltr" value="' + esc(p.barcode || '') + '"></label>' +
          '<label>القسم<select id="e-cat">' + catOpts(p.category) + '</select></label><label>سعر البيع<input id="e-price" type="number" min="0" value="' + (p.price || '') + '"></label><label>السعر قبل الخصم<input id="e-old" type="number" min="0" value="' + (p.oldPrice || '') + '"></label>' +
          '<label>الحد الأدنى للمخزون<input id="e-min" type="number" min="0" value="' + (p.minStock || '') + '"></label>' + (id ? '' : '<label>المخزون الافتتاحي (من غير مقاسات)<input id="e-stock" type="number" min="0" value="0"></label>') +
          '<div class="inv-full"><b>صورة المنتج</b><div class="inv-img"><span id="e-prev"></span>' +
            '<label class="erp-btn inv-file">ارفعي صورة<input id="e-imgfile" type="file" accept="image/*" hidden></label>' +
            '<input id="e-imgurl" dir="ltr" placeholder="أو رابط صورة" value="' + esc(p.image && !String(p.image).startsWith('data:') ? p.image : '') + '"></div>' +
            '<p class="erp-muted">الصورة اللي بتترفع بتتصغّر لوحدها عشان المتجر يفتح بسرعة.</p></div>' +
          '<div class="inv-full"><label>الوصف<textarea id="e-desc" rows="3">' + esc(p.description || '') + '</textarea></label></div>' +
          '<div class="inv-full inv-flags"><label><input type="checkbox" id="e-new"' + (p.isNew ? ' checked' : '') + '> جديد</label>' +
            '<label><input type="checkbox" id="e-best"' + (p.bestseller ? ' checked' : '') + '> الأكثر مبيعًا</label>' +
            '<label><input type="checkbox" id="e-hidden"' + (p.hidden ? ' checked' : '') + '> مخفي من المتجر</label></div>' +
          '<div class="inv-full"><b>المقاسات / الألوان</b><div id="e-vs"></div><button type="button" class="erp-btn" id="e-addv">+ إضافة مقاس / لون</button>' + (id ? '<p class="erp-muted">كمية كل مقاس بتتغيّر من «تسوية / هالك» أو الجرد، مش من هنا.</p>' : '') + '</div>' +
          '<div class="inv-full"><b>الوحدات</b> <span class="erp-muted">(الوحدة الأساسية: قطعة. أضيفي وحدة زي «دستة» = ١٢)</span><div id="e-us"></div><button type="button" class="erp-btn" id="e-addu">+ إضافة وحدة</button></div></div>';
        const prevEl = wrap.querySelector('#e-prev');
        const drawPrev = () => { const u = imgData || wrap.querySelector('#e-imgurl').value.trim() || (p.image || ''); prevEl.innerHTML = u ? RZ.img.html(u, { w: 64, h: 64 }) : '<span class="erp-muted">من غير صورة</span>'; };
        drawPrev();
        wrap.querySelector('#e-imgurl').oninput = drawPrev;
        wrap.querySelector('#e-imgfile').onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          try {
            imgData = await RZ.img.compress(f, { maxDim: 600, maxBytes: 50000 });   /* صغيرة عشان باقة المتجر تفضل خفيفة */
            wrap.querySelector('#e-imgurl').value = ''; drawPrev();
          } catch (err) { U().toast('مقدرتش أقرا الصورة'); }
        };
        const vsEl = wrap.querySelector('#e-vs'), usEl = wrap.querySelector('#e-us');
        const addV = v => { const d = document.createElement('div'); d.className = 'inv-line'; d.innerHTML = '<input class="vl" placeholder="الاسم (M / أسود)" value="' + esc(v.label || '') + '">' + (id ? '<span class="erp-muted">' + U().num(v.stock || 0) + ' قطعة</span><input type="hidden" class="vs" value="' + (Number(v.stock) || 0) + '">' : '<input class="vs" type="number" min="0" placeholder="الكمية" value="' + (v.stock || 0) + '">') + '<button type="button" class="erp-btn" data-rm>×</button>'; vsEl.appendChild(d); };
        const addU = u => { const d = document.createElement('div'); d.className = 'inv-line'; d.innerHTML = '<input class="ul" placeholder="اسم الوحدة" value="' + esc(u.label || '') + '"><input class="uf" type="number" min="1" placeholder="كام قطعة" value="' + (u.factor || '') + '"><button type="button" class="erp-btn" data-rm>×</button>'; usEl.appendChild(d); };
        (p.variants || []).forEach(addV); (p.units || []).forEach(addU);
        wrap.querySelector('#e-addv').onclick = () => addV({}); wrap.querySelector('#e-addu').onclick = () => addU({});
        wrap.addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r) r.parentElement.remove(); });
        U().modal({
          title: id ? 'تعديل منتج' : 'منتج جديد', body: wrap, actions: [{ label: 'إلغاء' }, {
            label: 'حفظ', primary: true, onClick: async () => {
              const g = s => wrap.querySelector(s).value.trim();
              const name = g('#e-name'); if (!name) { U().toast('اكتبي اسم المنتج'); return false; }
              const price = Number(g('#e-price')); if (!(price >= 0) || g('#e-price') === '') { U().toast('اكتبي سعر البيع'); return false; }
              const vs = [...vsEl.children].map(d => ({ label: d.querySelector('.vl').value.trim(), stock: Math.max(0, Number(d.querySelector('.vs').value) || 0) })).filter(v => v.label);
              const labels = vs.map(v => v.label); if (new Set(labels).size !== labels.length) { U().toast('اسم المقاس مكرر'); return false; }
              vs.forEach(v => { v.key = v.label; });
              const us = [...usEl.children].map(d => ({ label: d.querySelector('.ul').value.trim(), factor: Number(d.querySelector('.uf').value) || 0 })).filter(u => u.label && u.factor > 0);
              const code = g('#e-code');
              if (code && S.rows.some(x => x.id !== id && String(x.code) === code)) { U().toast('الكود ده مستخدم في منتج تاني'); return false; }
              const data = { name, code, barcode: g('#e-bar'), category: g('#e-cat'), price, oldPrice: Number(g('#e-old')) || 0, minStock: Number(g('#e-min')) || 0, variants: vs, units: us,
                description: g('#e-desc') || null,
                isNew: wrap.querySelector('#e-new').checked,
                bestseller: wrap.querySelector('#e-best').checked,
                hidden: wrap.querySelector('#e-hidden').checked,
                image: imgData || g('#e-imgurl') || (p && p.image) || null,
                discount: Number(g('#e-old')) > price ? 'خصم ' + U().num(Math.round((1 - price / Number(g('#e-old'))) * 100)) + '٪' : null };
              if (vs.length) data.stock = vs.reduce((a, v) => a + v.stock, 0); else if (!id) data.stock = Math.max(0, Number(g('#e-stock')) || 0);
              if (id && !vs.length) { /* لا نلمس المخزون هنا */ }
              try { const nid = await ERP.data.save('products', id, data); U().toast('اتحفظ'); await load(true); drawProducts(); ERP.events.emit('stock:changed', { productId: nid }); } catch (err) { U().toast('فشل الحفظ: ' + (err.message || err)); return false; }
            }
          }]
        });
      }

      function adjust(id) {
        const p = S.rows.find(x => x.id === id); if (!p) return;
        const vs = Array.isArray(p.variants) ? p.variants : [];
        const wrap = document.createElement('div');
        wrap.innerHTML = '<div class="inv-form"><div class="inv-full"><b>' + esc(p.name) + '</b></div>' + (vs.length ? '<label>المقاس / اللون<select id="a-v">' + vs.map(v => '<option value="' + esc(vKey(v)) + '">' + esc(v.label) + ' (' + U().num(v.stock) + ')</option>').join('') + '</select></label>' : '') +
          '<label>نوع الحركة<select id="a-t"><option value="adjust">تسوية: الكمية الفعلية</option><option value="waste">هالك / تالف (نقص)</option></select></label><label><span id="a-l">الكمية الفعلية</span><input id="a-q" type="number" min="0"></label><label class="inv-full">ملاحظة<input id="a-n" placeholder="السبب"></label><div class="inv-full erp-muted" id="a-cur"></div></div>';
        const cur = () => vs.length ? Number((vs.find(v => vKey(v) === wrap.querySelector('#a-v').value) || {}).stock) || 0 : Number(p.stock) || 0;
        const upd = () => { wrap.querySelector('#a-cur').textContent = 'الكمية الحالية: ' + U().num(cur()); wrap.querySelector('#a-l').textContent = wrap.querySelector('#a-t').value === 'waste' ? 'كمية الهالك' : 'الكمية الفعلية'; };
        wrap.addEventListener('change', upd); upd();
        U().modal({
          title: 'تسوية / هالك', body: wrap, actions: [{ label: 'إلغاء' }, {
            label: 'حفظ', primary: true, onClick: async () => {
              const type = wrap.querySelector('#a-t').value, raw = wrap.querySelector('#a-q').value; const n = Number(raw);
              if (raw === '' || !(n >= 0)) { U().toast('اكتبي الكمية'); return false; }
              const c = cur(); const delta = type === 'waste' ? -n : n - c;
              if (type === 'waste' && n > c) { U().toast('الهالك أكبر من الموجود'); return false; }
              if (!delta) { U().toast('مفيش تغيير'); return false; }
              try {
                await ready();
                const ops = moveOpsMany([{ productId: id, variant: vs.length ? wrap.querySelector('#a-v').value : undefined, qty: delta, type, ref: wrap.querySelector('#a-n').value.trim() }]);
                await ERP.data.batch(ops); U().toast('اتسجّل'); await load(true); drawProducts(); ERP.events.emit('stock:changed', { productId: id });
              } catch (err) { U().toast('فشل: ' + (err.message || err)); await ready(true); return false; }
            }
          }]
        });
      }

      /* ---------- سجل الحركة ---------- */
      async function drawMoves() {
        body.innerHTML = '<div class="erp-empty">بيحمّل…</div>';
        if (!S.moves) S.moves = await ERP.data.list('stockMoves', { orderBy: ['createdAt', 'desc'], max: 200 });
        const q = S.mq || '';
        const rows = S.moves.filter(m => !q || (String(m.name || '') + ' ' + (m.ref || '') + ' ' + (TYPES[m.type] || '')).toLowerCase().includes(q.toLowerCase()));
        const qty = m => '<span class="' + (m.qty < 0 ? 'inv-neg' : 'inv-pos') + '" dir="ltr">' + (m.qty > 0 ? '+' : '') + U().num(m.qty) + '</span>';
        const table = '<div class="iv-table-wrap"><table class="iv-table"><thead><tr><th>التاريخ</th><th>المنتج</th><th>المقاس</th><th>النوع</th><th>الكمية</th><th>مرجع</th><th>بواسطة</th></tr></thead><tbody>' +
          (rows.length ? rows.map(m => '<tr><td class="iv-cat">' + U().date(m.createdAt, true) + '</td><td><b class="iv-name">' + esc(m.name || m.productId) + '</b></td>' +
            '<td class="iv-cat">' + esc(m.variant || '—') + '</td><td>' + (TYPES[m.type] || esc(m.type)) + '</td><td>' + qty(m) + '</td>' +
            '<td class="iv-cat">' + esc(m.ref || '') + '</td><td class="iv-cat" dir="ltr">' + esc((m.by || '').split('@')[0]) + '</td></tr>').join('')
            : '<tr><td colspan="7" class="erp-muted">لسه مفيش حركة.</td></tr>') + '</tbody></table></div>';
        const cards = '<div class="iv-cards">' + rows.map(m => '<article class="iv-card"><div class="iv-card-h">' +
            '<div class="iv-cn"><b>' + esc(m.name || m.productId) + '</b><span class="iv-code">' + U().date(m.createdAt, true) + '</span></div>' + qty(m) + '</div>' +
            '<div class="iv-card-m"><span class="iv-min">' + (TYPES[m.type] || esc(m.type)) + '</span>' +
            (m.variant ? '<span class="iv-min">' + esc(m.variant) + '</span>' : '') +
            (m.ref ? '<span class="iv-min">' + esc(m.ref) + '</span>' : '') +
            (m.by ? '<span class="iv-min" dir="ltr">' + esc((m.by || '').split('@')[0]) + '</span>' : '') + '</div></article>').join('') + '</div>';
        body.innerHTML = '<div class="iv-bar"><div class="iv-search"><input class="iv-q" id="mv-q" placeholder="منتج / نوع / مرجع" value="' + esc(q) + '"></div>' +
            '<div class="iv-bar-acts"><button class="erp-btn" id="mv-r">تحديث</button></div></div>' +
          '<p class="iv-note">آخر ٢٠٠ حركة.</p>' +
          '<div class="iv-list">' + (rows.length ? table + cards : '<div class="erp-empty">مفيش حركة مطابقة.</div>') + '</div>';
        body.querySelector('#mv-q').oninput = e => { S.mq = e.target.value; const p = e.target.selectionStart; drawMoves().then(() => { const i = body.querySelector('#mv-q'); i.focus(); i.setSelectionRange(p, p); }); };
        body.querySelector('#mv-r').onclick = async () => { S.moves = await ERP.data.list('stockMoves', { orderBy: ['createdAt', 'desc'], max: 200, force: true }); drawMoves(); };
      }

      /* ---------- الجرد ---------- */
      function stLines() { const L = []; S.rows.forEach(p => { if (Array.isArray(p.variants) && p.variants.length) p.variants.forEach(v => L.push({ id: p.id, name: p.name, variant: vKey(v), label: v.label, sys: Number(v.stock) || 0 })); else L.push({ id: p.id, name: p.name, variant: '', label: '', sys: Number(p.stock) || 0 }); }); return L; }
      function drawStocktake() {
        const L = stLines();
        const table = '<div class="iv-table-wrap"><table class="iv-table"><thead><tr><th>المنتج</th><th>المقاس</th><th>على النظام</th><th>الفعلي</th><th>الفرق</th></tr></thead><tbody>' +
          L.map((l, i) => '<tr><td><b class="iv-name">' + esc(l.name) + '</b></td><td class="iv-cat">' + esc(l.label) + '</td><td>' + U().num(l.sys) + '</td>' +
            '<td><input class="st-in" data-i="' + i + '" type="number" min="0" inputmode="numeric"></td><td class="st-d" data-d="' + i + '">-</td></tr>').join('') + '</tbody></table></div>';
        const cards = '<div class="iv-cards">' + L.map((l, i) => '<article class="iv-card"><div class="iv-card-h">' +
            '<div class="iv-cn"><b>' + esc(l.name) + '</b>' + (l.label ? '<span class="iv-code">' + esc(l.label) + '</span>' : '') + '</div>' +
            '<span class="iv-min">على النظام <b>' + U().num(l.sys) + '</b></span></div>' +
            '<div class="st-row"><input class="st-in" data-i="' + i + '" type="number" min="0" inputmode="numeric" placeholder="الفعلي">' +
            '<span class="st-d" data-d="' + i + '">-</span></div></article>').join('') + '</div>';
        body.innerHTML = '<div class="iv-bar"><p class="iv-note" style="margin:0">اكتبي الكمية الفعلية اللي عديتيها. الخانة الفاضية = ما اتعدّش. بعد الحفظ بتتعدّل الكميات وبتتسجّل حركة «جرد» لكل فرق.</p>' +
            '<div class="iv-bar-acts"><span id="st-sum" class="iv-muted"></span><button class="erp-btn primary" id="st-save">حفظ الجرد وتسوية الفروق</button></div></div>' +
          '<div class="iv-list">' + table + cards + '</div>';
        const sum = () => { let c = 0, d = 0; body.querySelectorAll('.st-in').forEach(inp => { const i = +inp.dataset.i, cell = body.querySelector('[data-d="' + i + '"]'); if (inp.value === '') { cell.textContent = '-'; cell.className = 'st-d'; return; } c++; const diff = Number(inp.value) - L[i].sys; cell.textContent = (diff > 0 ? '+' : '') + diff; cell.className = 'st-d ' + (diff < 0 ? 'inv-neg' : diff > 0 ? 'inv-pos' : ''); if (diff) d++; }); body.querySelector('#st-sum').textContent = 'اتعدّ ' + U().num(c) + ' بند، فروق في ' + U().num(d); };
        body.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('st-in')) sum(); });
        body.querySelector('#st-save').onclick = async () => {
          const lines = []; body.querySelectorAll('.st-in').forEach(inp => { if (inp.value === '') return; const l = L[+inp.dataset.i]; lines.push({ id: l.id, name: l.name, variant: l.variant, system: l.sys, counted: Math.max(0, Number(inp.value) || 0) }); });
          if (!lines.length) return U().toast('اكتبي كمية بند واحد على الأقل');
          const diffs = lines.filter(l => l.counted !== l.system);
          if (!await U().confirm('هتتسجّل ' + lines.length + ' بند وهتتعدّل الكميات في ' + diffs.length + ' منهم. تكمّلي؟', 'سجّلي')) return;
          const day = U().dayKey(), sid = rid();
          try {
            await ready(true);
            const chunks = []; for (let i = 0; i < diffs.length; i += 120) chunks.push(diffs.slice(i, i + 120));
            if (!chunks.length) chunks.push([]);
            for (let c = 0; c < chunks.length; c++) {
              const ops = moveOpsMany(chunks[c].map(l => ({ productId: l.id, variant: l.variant || undefined, qty: l.counted - l.system, type: 'stocktake', ref: 'جرد ' + day })));
              if (c === 0) ops.push({ op: 'set', col: 'stocktakes', id: sid, data: { day, lines, diffCount: diffs.length, status: 'applied' } });
              await ERP.data.batch(ops);
            }
            U().toast('اتسجّل الجرد'); S.moves = null; await load(true); go('products'); ERP.events.emit('stock:changed', {});
          } catch (err) { U().toast('فشل الجرد: ' + (err.message || err)); await ready(true); }
        };
      }

      /* ---------- التقييم ---------- */
      function drawValue() {
        const cost = ERP.canSeeCost(); let units = 0, vc = 0, vr = 0;
        const rows = S.rows.map(p => { const st = Math.max(0, Number(p.stock) || 0), ac = S.costs[p.id] ? Number(S.costs[p.id].avgCost) || 0 : 0; units += st; vc += st * ac; vr += st * (Number(p.price) || 0); return { p, st, ac }; });
        body.innerHTML = '<div class="erp-cards"><div class="erp-stat"><span>إجمالي القطع</span><b>' + U().num(units) + '</b></div>' + (cost ? '<div class="erp-stat"><span>قيمة المخزون بالتكلفة</span><b>' + U().money(vc) + '</b></div>' : '') + '<div class="erp-stat"><span>قيمته بسعر البيع</span><b>' + U().money(vr) + '</b></div>' + (ERP.canSeeProfit() ? '<div class="erp-stat"><span>الربح المتوقع</span><b>' + U().money(vr - vc) + '</b></div>' : '') + '</div>' +
          '<div class="iv-list"><div class="iv-table-wrap"><table class="iv-table"><thead><tr><th>المنتج</th><th>الكمية</th>' + (cost ? '<th>متوسط التكلفة</th><th>قيمة التكلفة</th>' : '') + '<th>سعر البيع</th><th>قيمة البيع</th></tr></thead><tbody>' +
          rows.map(r => '<tr><td><b class="iv-name">' + esc(r.p.name) + '</b></td><td>' + U().num(r.st) + '</td>' + (cost ? '<td>' + (r.ac ? U().money(r.ac) : '-') + '</td><td>' + U().money(r.st * r.ac) + '</td>' : '') + '<td class="iv-price">' + U().money(r.p.price) + '</td><td class="iv-price">' + U().money(r.st * (Number(r.p.price) || 0)) + '</td></tr>').join('') + '</tbody></table></div>' +
          '<div class="iv-cards">' + rows.map(r => '<article class="iv-card"><div class="iv-card-h"><div class="iv-cn"><b>' + esc(r.p.name) + '</b>' +
            '<span class="iv-code">' + U().num(r.st) + ' قطعة</span></div><b class="iv-price">' + U().money(r.st * (Number(r.p.price) || 0)) + '</b></div>' +
            '<div class="iv-card-m"><span class="iv-min">سعر البيع ' + U().money(r.p.price) + '</span>' +
            (cost ? '<span class="iv-min">التكلفة ' + (r.ac ? U().money(r.ac) : '—') + '</span><span class="iv-min">قيمة التكلفة ' + U().money(r.st * r.ac) + '</span>' : '') + '</div></article>').join('') + '</div></div>' +
          (cost ? '<p class="erp-muted">التكلفة بتتحدّث من فواتير الشراء (متوسط مرجّح). منتج من غير تكلفة بيتحسب بصفر.</p>' : '');
      }

      root._ivGo = go;
      drawTabs();
      body.innerHTML = '<div class="erp-empty">بيحمّل…</div>';
      load().then(draw).catch(e => { console.error(e); body.innerHTML = '<div class="erp-empty">مقدرش يحمّل المخزون</div>'; });
    }
  });
})();
