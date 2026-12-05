/* ============================================================
   وحدة: purchases (المشتريات)
   collections: purchases (kind: invoice|return|payment)، purchaseOrders، costs(write)
   params.kind: invoice | return | order  => نموذج. من غير params => قايمة المشتريات.
   params.fromOrder: id أمر شراء => يفتح فاتورة معبّاة منه.
   الفاتورة = batch واحد: مستند + مخزون (inventory.moveOpsMany) + costs.avgCost (متوسط مرجّح) + رصيد المورد + خزنة (accounts.cashOp لو موجودة).
   ============================================================ */
(function () {
  const U = () => ERP.ui, esc = s => ERP.ui.esc(s);
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const KL = { invoice: 'فاتورة شراء', return: 'مرتجع مشتريات', order: 'أمر شراء' };
  const canCreate = () => ERP.user && (ERP.user.role === 'owner' || ERP.user.role === 'warehouse');

  async function boxes() {
    try { const r = await ERP.data.list('cashboxes'); if (r.length) return r; } catch (e) { /* مفيش صلاحية */ }
    return [{ id: 'main', name: 'الخزنة الرئيسية' }];
  }

  ERP.register({
    id: 'purchases', title: 'المشتريات', perm: 'purchases', rail: { label: 'مشتريات', icon: 'bag', order: 30 },
    bar: [{ label: 'فاتورة مشتريات', order: 30, params: { kind: 'invoice' } }, { label: 'مرتجع مشتريات', order: 35, params: { kind: 'return' } }], multi: true,
    render(root, ctx) {
      const p = ctx.params || {};
      if (p.kind === 'invoice' || p.kind === 'return' || p.kind === 'order') return form(root, ctx, p);
      ctx.setTitle('المشتريات'); return list(root, ctx);
    }
  });

  /* ---------------- القايمة ---------------- */
  function list(root, ctx) {
    root.innerHTML = '<div class="m-purchases erp-page">' +
      '<div class="pu-top"><div class="pu-title"><h2>المشتريات</h2>' +
        '<p class="erp-muted">فواتير الشراء وأوامر الشراء والمرتجعات، والمستحق للموردين.</p></div>' +
        '<div class="pu-tabs" id="pu-tabs"></div></div>' +
      '<div id="pu-body"></div></div>';
    const body = root.querySelector('#pu-body'), tabsEl = root.querySelector('#pu-tabs');
    let sec = 'invoice', docs = [], orders = [], q = '', flt = 'all';
    const TABS = [['invoice', 'فواتير الشراء'], ['order', 'أوامر الشراء'], ['return', 'المرتجعات']];

    async function load(force) {
      docs = (await ERP.data.list('purchases', { orderBy: ['createdAt', 'desc'], max: 150, force: !!force })).filter(d => d.kind === 'invoice' || d.kind === 'return');
      try { orders = (await ERP.data.list('purchaseOrders', { orderBy: ['createdAt', 'desc'], max: 100, force: !!force })); } catch (e) { orders = []; }
      draw();
    }
    function counts() {
      return { invoice: docs.filter(d => d.kind === 'invoice').length, return: docs.filter(d => d.kind === 'return').length, order: orders.length };
    }
    function drawTabs() {
      const c = counts();
      tabsEl.innerHTML = TABS.map(([k, l]) => '<button class="pu-tab' + (sec === k ? ' on' : '') + '" data-s="' + k + '">' + l + '<i>' + U().num(c[k]) + '</i></button>').join('');
    }
    const chip = (k, l, n) => '<button class="pu-chip' + (flt === k ? ' on' : '') + '" data-f="' + k + '">' + l + '<i>' + U().num(n) + '</i></button>';

    function draw() {
      drawTabs();
      const m0 = U().dayKey().slice(0, 7);
      const inv = docs.filter(d => d.kind === 'invoice');
      const month = inv.filter(d => U().dayKey(d.createdAt).slice(0, 7) === m0).reduce((a, d) => a + (Number(d.total) || 0), 0);
      const due = inv.reduce((a, d) => a + Math.max(0, (Number(d.total) || 0) - (Number(d.paid) || 0)), 0);
      const openOrders = orders.filter(o => o.status === 'open').length;
      const note = '<p class="pu-note">مشتريات الشهر <b>' + U().money(month) + '</b> · آجل على فواتير الشراء <b>' + U().money(due) + '</b> · أوامر مفتوحة <b>' + U().num(openOrders) + '</b></p>';

      const btns = canCreate()
        ? '<button class="erp-btn" data-new="order">+ أمر شراء</button><button class="erp-btn" data-new="return">+ مرتجع</button><button class="erp-btn primary" data-new="invoice">+ فاتورة مشتريات</button>'
        : '';
      let rows, chipsHtml, head, tableRows, cards;

      if (sec === 'order') {
        const src = orders.filter(o => (!q || ((String(o.no || '') + ' ' + (o.supplierName || '')).toLowerCase().includes(q))) && (flt === 'all' || (flt === 'open' ? o.status === 'open' : o.status !== 'open')));
        rows = src;
        chipsHtml = chip('all', 'الكل', orders.length) + chip('open', 'مفتوح', openOrders) + chip('done', 'اتسلّم', orders.length - openOrders);
        head = '<tr><th>#</th><th>التاريخ</th><th>المورد</th><th>الإجمالي المتوقع</th><th>الحالة</th><th></th></tr>';
        tableRows = rows.length ? rows.map(o => '<tr><td>' + U().num(o.no) + '</td><td>' + U().date(o.createdAt) + '</td><td>' + esc(o.supplierName) + '</td><td class="pu-money">' + U().money(o.total) + '</td><td>' + (o.status === 'open' ? '<span class="pu-badge open">مفتوح</span>' : '<span class="pu-badge">اتسلّم</span>') + '</td><td class="pu-acts"><button class="erp-btn" data-v="o:' + esc(o.id) + '">عرض</button>' + (o.status === 'open' && canCreate() ? '<button class="erp-btn primary" data-recv="' + esc(o.id) + '">استلام كفاتورة</button>' : '') + '</td></tr>').join('') : '<tr><td colspan="6" class="erp-muted">مفيش أوامر شراء مطابقة.</td></tr>';
        cards = rows.map(o => '<article class="pu-card"><div class="pu-card-h"><b>#' + U().num(o.no) + ' · ' + esc(o.supplierName || '') + '</b><span class="pu-badge' + (o.status === 'open' ? ' open' : '') + '">' + (o.status === 'open' ? 'مفتوح' : 'اتسلّم') + '</span></div>' +
          '<div class="pu-card-m"><span>' + U().date(o.createdAt) + '</span><span class="pu-money">' + U().money(o.total) + '</span></div>' +
          '<div class="pu-card-a"><button class="erp-btn" data-v="o:' + esc(o.id) + '">عرض</button>' + (o.status === 'open' && canCreate() ? '<button class="erp-btn primary" data-recv="' + esc(o.id) + '">استلام</button>' : '') + '</div></article>').join('');
      } else {
        const all = docs.filter(d => d.kind === sec);
        const src = all.filter(d => (!q || ((String(d.no || '') + ' ' + (d.supplierName || '')).toLowerCase().includes(q))) && (flt === 'all' || (flt === 'due' ? (Number(d.total) || 0) - (Number(d.paid) || 0) > 0.009 : (Number(d.total) || 0) - (Number(d.paid) || 0) <= 0.009)));
        rows = src;
        const nDue = all.filter(d => (Number(d.total) || 0) - (Number(d.paid) || 0) > 0.009).length;
        chipsHtml = chip('all', 'الكل', all.length) + chip('due', sec === 'return' ? 'ليه باقي' : 'عليها باقي', nDue) + chip('paid', 'مسددة', all.length - nDue);
        head = '<tr><th>#</th><th>التاريخ</th><th>المورد</th><th>الإجمالي</th><th>' + (sec === 'invoice' ? 'المدفوع' : 'المسترد') + '</th><th>الباقي</th><th></th></tr>';
        tableRows = rows.length ? rows.map(d => {
          const rest = (Number(d.total) || 0) - (Number(d.paid) || 0);
          return '<tr><td>' + U().num(d.no) + '</td><td>' + U().date(d.createdAt, true) + '</td><td>' + esc(d.supplierName) + '</td><td class="pu-money">' + U().money(d.total) + '</td><td>' + U().money(d.paid) + '</td><td class="' + (rest > 0.009 ? 'pu-due' : '') + '">' + U().money(rest) + '</td><td class="pu-acts"><button class="erp-btn" data-v="p:' + esc(d.id) + '">عرض</button></td></tr>';
        }).join('') : '<tr><td colspan="7" class="erp-muted">مفيش مستندات مطابقة.</td></tr>';
        cards = rows.map(d => {
          const rest = (Number(d.total) || 0) - (Number(d.paid) || 0);
          return '<article class="pu-card"><div class="pu-card-h"><b>#' + U().num(d.no) + ' · ' + esc(d.supplierName || '') + '</b><span class="pu-money">' + U().money(d.total) + '</span></div>' +
            '<div class="pu-card-m"><span>' + U().date(d.createdAt, true) + '</span><span>' + (sec === 'invoice' ? 'مدفوع ' : 'مسترد ') + U().money(d.paid) + '</span>' + (rest > 0.009 ? '<span class="pu-due">باقي ' + U().money(rest) + '</span>' : '<span class="pu-ok">مسددة</span>') + '</div>' +
            '<div class="pu-card-a"><button class="erp-btn" data-v="p:' + esc(d.id) + '">عرض</button></div></article>';
        }).join('');
      }

      body.innerHTML = '<div class="pu-bar">' +
          '<div class="pu-search"><input class="pu-q" id="pu-q" placeholder="رقم المستند أو اسم المورد" value="' + esc(q) + '"></div>' +
          '<div class="pu-filters">' + chipsHtml + '</div>' +
          (btns ? '<div class="pu-bar-acts">' + btns + '</div>' : '') + '</div>' +
        note +
        '<div class="pu-list">' + (rows.length
          ? '<div class="pu-table-wrap"><table class="pu-table"><thead>' + head + '</thead><tbody>' + tableRows + '</tbody></table></div><div class="pu-cards">' + cards + '</div>'
          : '<div class="erp-empty">مفيش حاجة مطابقة للبحث ده.</div>') + '</div>';

      const bar = body.querySelector('.pu-bar');
      if (bar) body.style.setProperty('--pu-barh', bar.offsetHeight + 'px');
      const qi = body.querySelector('#pu-q');
      qi.oninput = e => { q = e.target.value.trim().toLowerCase(); const pos = e.target.selectionStart; draw(); const n = body.querySelector('#pu-q'); n.focus(); n.setSelectionRange(pos, pos); };
      body.querySelectorAll('.pu-chip').forEach(b => b.onclick = () => { flt = b.dataset.f; draw(); });
    }

    root.addEventListener('click', e => {
      const n = e.target.closest('[data-new]'); if (n) return ERP.open('purchases', { kind: n.dataset.new }, true);
      const t = e.target.closest('[data-s]'); if (t) { sec = t.dataset.s; flt = 'all'; return draw(); }
      const r = e.target.closest('[data-recv]'); if (r) return ERP.open('purchases', { kind: 'invoice', fromOrder: r.dataset.recv }, true);
      const v = e.target.closest('[data-v]'); if (v) {
        const [k, id] = v.dataset.v.split(':'), d = (k === 'o' ? orders : docs).find(x => x.id === id); if (!d) return;
        U().modal({ title: (KL[d.kind || 'order']) + ' #' + U().num(d.no) + ' — ' + d.supplierName, body: '<table class="erp-table"><thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead><tbody>' + (d.lines || []).map(l => '<tr><td>' + esc(l.name) + (l.variant ? ' (' + esc(l.variant) + ')' : '') + '</td><td>' + U().num(l.qty) + '</td><td>' + U().money(l.cost) + '</td><td>' + U().money(l.total) + '</td></tr>').join('') + '</tbody></table><p><b>الإجمالي: ' + U().money(d.total) + '</b></p>' + (d.notes ? '<p class="erp-muted">' + esc(d.notes) + '</p>' : '') });
      }
    });
    ERP.events.on('purchase:saved', () => load(true));
    load();
  }

  /* ---------------- النموذج ---------------- */
  async function form(root, ctx, p) {
    const kind = p.kind;
    if (!canCreate()) { root.innerHTML = '<div class="erp-empty"><h2>' + KL[kind] + '</h2><p>التسجيل للمالك وموظف المخزن بس.</p></div>'; return; }
    ctx.setTitle(KL[kind]);
    const S = { supplier: null, lines: [], paid: '', box: '', notes: '', fromOrder: p.fromOrder || null };
    const seeCost = ERP.canSeeCost();
    root.innerHTML = '<div class="m-purchases erp-page"><h2 class="erp-h">' + KL[kind] + '</h2><div class="erp-card"><div class="erp-row"><div class="pur-sup"><span class="erp-muted">المورد</span><button class="erp-btn" id="pf-sup">اختيار مورد</button></div><label style="flex:1">ملاحظات<input id="pf-n"></label></div></div>' +
      '<div class="erp-card"><div class="pur-search"><input id="pf-q" placeholder="ابحثي باسم المنتج أو الكود أو الباركود ثم Enter"><div id="pf-r" class="pur-res" hidden></div></div><div class="pur-scroll"><table class="erp-table"><thead><tr><th>المنتج</th><th>المقاس</th><th>الكمية</th><th>' + (kind === 'order' ? 'سعر متوقع' : 'سعر الوحدة') + '</th><th>الإجمالي</th><th></th></tr></thead><tbody id="pf-l"></tbody></table></div></div>' +
      '<div class="erp-card pur-foot"><div class="pur-tot">الإجمالي <b id="pf-t">٠</b></div>' + (kind === 'order' ? '' : '<label>' + (kind === 'invoice' ? 'المدفوع الآن' : 'المسترد نقدًا') + '<input id="pf-paid" type="number" min="0" step="0.01" placeholder="٠"></label><label>الخزنة<select id="pf-box"></select></label><div class="pur-tot">الباقي <b id="pf-d">٠</b></div>') + '<button class="erp-btn primary" id="pf-save">حفظ ' + KL[kind] + '</button></div></div>';
    const $ = s => root.querySelector(s);
    const [prods] = await Promise.all([ERP.data.list('products'), ERP.api.inventory ? ERP.api.inventory.ready() : 0]);
    let costs = {}; if (seeCost) { try { (await ERP.data.list('costs')).forEach(c => { costs[c.id] = c; }); } catch (e) { /* */ } }
    if (kind !== 'order') { const bx = await boxes(); $('#pf-box').innerHTML = bx.map(b => '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>').join(''); }
    const pf = id => prods.find(x => x.id === id);

    function setSupplier(s) { S.supplier = s; $('#pf-sup').textContent = s ? s.name + (Number(s.balance) ? ' (مستحق ' + U().money(s.balance) + ')' : '') : 'اختيار مورد'; }
    $('#pf-sup').onclick = () => { if (!ERP.api.suppliers) return U().toast('شاشة الموردين مش متاحة'); ERP.api.suppliers.pick(setSupplier); };
    function addLine(prod, variant) {
      const vs = Array.isArray(prod.variants) ? prod.variants : [], v = variant !== undefined ? variant : (vs.length ? (vs[0].key || vs[0].label) : '');
      const ex = S.lines.find(l => l.id === prod.id && l.variant === v);
      if (ex) ex.qty += 1; else S.lines.push({ id: prod.id, name: prod.name, variant: v, qty: 1, cost: Number((costs[prod.id] || {}).lastCost) || 0 });
      drawLines();
    }
    function total() { return r2(S.lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.cost) || 0), 0)); }
    function totals() {
      const t = total(); $('#pf-t').textContent = U().money(t);
      if (kind !== 'order') { const paid = Number($('#pf-paid').value) || 0; $('#pf-d').textContent = U().money(t - paid); }
      S.lines.forEach((l, i) => { const c = root.querySelector('[data-tl="' + i + '"]'); if (c) c.textContent = U().money((Number(l.qty) || 0) * (Number(l.cost) || 0)); });
    }
    function drawLines() {
      $('#pf-l').innerHTML = S.lines.length ? S.lines.map((l, i) => { const pr = pf(l.id) || {}, vs = Array.isArray(pr.variants) ? pr.variants : [];
        return '<tr><td>' + esc(l.name) + (kind === 'return' ? ' <small class="erp-muted">(متاح ' + U().num(pr.stock) + ')</small>' : '') + '</td><td>' + (vs.length ? '<select data-v="' + i + '">' + vs.map(v => '<option value="' + esc(v.key || v.label) + '"' + ((v.key || v.label) === l.variant ? ' selected' : '') + '>' + esc(v.label) + '</option>').join('') + '</select>' : '-') + '</td><td><input class="pur-n" type="number" min="1" step="1" data-q="' + i + '" value="' + l.qty + '"></td><td><input class="pur-n" type="number" min="0" step="0.01" data-c="' + i + '" value="' + (l.cost || '') + '"></td><td data-tl="' + i + '"></td><td><button class="erp-btn" data-rm="' + i + '">×</button></td></tr>'; }).join('') : '<tr><td colspan="6" class="erp-muted">ابحثي عن منتج وضيفيه.</td></tr>';
      totals();
    }
    root.addEventListener('input', e => { const t = e.target; if (t.dataset.q !== undefined) S.lines[+t.dataset.q].qty = Number(t.value); else if (t.dataset.c !== undefined) S.lines[+t.dataset.c].cost = Number(t.value); else if (t.id !== 'pf-paid') return; totals(); });
    root.addEventListener('change', e => { const t = e.target; if (t.dataset.v !== undefined) { const l = S.lines[+t.dataset.v]; l.variant = t.value; const dup = S.lines.find(x => x !== l && x.id === l.id && x.variant === l.variant); if (dup) { dup.qty += l.qty; S.lines.splice(S.lines.indexOf(l), 1); drawLines(); } } });
    root.addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r) { S.lines.splice(+r.dataset.rm, 1); drawLines(); } const pk = e.target.closest('[data-pick]'); if (pk) { addLine(pf(pk.dataset.pick)); $('#pf-q').value = ''; $('#pf-r').hidden = true; $('#pf-q').focus(); } });
    const found = () => { const q = $('#pf-q').value.trim().toLowerCase(); return q ? prods.filter(x => ((x.name || '') + ' ' + (x.code || '') + ' ' + (x.barcode || '')).toLowerCase().includes(q)).slice(0, 8) : []; };
    $('#pf-q').oninput = () => { const f = found(); $('#pf-r').hidden = !f.length; $('#pf-r').innerHTML = f.map(x => '<button data-pick="' + esc(x.id) + '"><b>' + esc(x.name) + '</b> <small>' + esc(x.code || '') + ' · مخزون ' + U().num(x.stock) + '</small></button>').join(''); };
    $('#pf-q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const f = found(); if (f[0]) { addLine(f[0]); $('#pf-q').value = ''; $('#pf-r').hidden = true; } } };

    if (p.fromOrder) { const o = await ERP.data.get('purchaseOrders', p.fromOrder); if (o) { setSupplier(await ERP.data.get('suppliers', o.supplierId)); S.lines = (o.lines || []).map(l => ({ id: l.id, name: l.name, variant: l.variant || '', qty: l.qty, cost: l.cost })); ctx.setTitle('استلام أمر #' + o.no); } }
    drawLines();

    $('#pf-save').onclick = async () => {
      const btn = $('#pf-save'); if (btn.disabled) return;
      if (!S.supplier) return U().toast('اختاري المورد');
      if (!S.lines.length) return U().toast('ضيفي منتج واحد على الأقل');
      for (const l of S.lines) { if (!(l.qty > 0) || l.qty !== Math.floor(l.qty)) return U().toast('الكمية لازم تكون رقم صحيح أكبر من صفر: ' + l.name); if (!(l.cost >= 0) || (kind !== 'return' && !(l.cost > 0))) return U().toast('اكتبي سعر الوحدة: ' + l.name); }
      if (S.lines.length > 120) return U().toast('الفاتورة كبيرة، قسّميها');
      const t = total(), paid = kind === 'order' ? 0 : r2($('#pf-paid').value); if (paid < 0 || paid > t) return U().toast('المبلغ لازم يكون بين صفر والإجمالي');
      const box = kind === 'order' ? '' : $('#pf-box').value, notes = $('#pf-n').value.trim(), day = U().dayKey();
      btn.disabled = true;
      try {
        const lines = S.lines.map(l => ({ id: l.id, name: l.name, variant: l.variant || '', qty: l.qty, cost: r2(l.cost), total: r2(l.qty * l.cost) }));
        const base = { supplierId: S.supplier.id, supplierName: S.supplier.name, lines, total: t, notes };
        if (kind === 'order') {
          const no = await ERP.data.nextNo('purchaseOrders');
          await ERP.data.batch([{ op: 'set', col: 'purchaseOrders', id: rid(), data: Object.assign({ no, status: 'open' }, base) }]);
          U().toast('اتسجّل أمر الشراء #' + no); ERP.events.emit('purchase:saved', { kind }); return ctx.close();
        }
        await ERP.api.inventory.ready(true);
        const pidList = [...new Set(lines.map(l => l.id))];
        if (kind === 'return') for (const l of lines) { const pr = ERP.api.inventory.product(l.id) || {}; const av = l.variant ? ((pr.variants || []).find(v => (v.key || v.label) === l.variant) || {}).stock : pr.stock; if (l.qty > (Number(av) || 0)) { btn.disabled = false; return U().toast('الكمية أكبر من المتاح: ' + l.name); } }
        const costOps = [];
        if (kind === 'invoice') pidList.forEach(pid => {
          const ls = lines.filter(l => l.id === pid), q = ls.reduce((a, l) => a + l.qty, 0), c = ls.reduce((a, l) => a + l.total, 0), pr = ERP.api.inventory.product(pid) || {};
          const st = Math.max(0, Number(pr.stock) || 0), old = Number((costs[pid] || {}).avgCost) || 0;
          const avg = st > 0 && old > 0 ? r2((st * old + c) / (st + q)) : r2(c / q);
          costOps.push({ op: 'update', col: 'costs', id: pid, data: { avgCost: avg, lastCost: r2(c / q) } });
        });
        const no = await ERP.data.nextNo(kind === 'return' ? 'purchaseReturns' : 'purchases'), id = rid(), sign = kind === 'return' ? -1 : 1;
        const ops = ERP.api.inventory.moveOpsMany(lines.map(l => ({ productId: l.id, variant: l.variant || undefined, qty: sign * l.qty, type: kind === 'return' ? 'return' : 'purchase', ref: (kind === 'return' ? 'م.ش ' : 'ش ') + no })));
        ops.push(...costOps);
        ops.push({ op: 'set', col: 'purchases', id, data: Object.assign({ no, kind, paid, box }, base) });
        ops.push({ op: 'update', col: 'suppliers', id: S.supplier.id, data: { balance: ERP.inc(sign * (t - paid)) } });
        if (paid > 0 && ERP.api.accounts && ERP.api.accounts.cashOp) ops.push(...ERP.api.accounts.cashOp({ box, amount: kind === 'return' ? paid : -paid, type: kind === 'return' ? 'purchase-return' : 'purchase', ref: (kind === 'return' ? 'م.ش ' : 'ش ') + no }));
        if (S.fromOrder) ops.push({ op: 'update', col: 'purchaseOrders', id: S.fromOrder, data: { status: 'received', receivedAs: id } });
        await ERP.data.batch(ops);
        try { await ERP.stats.add(day, { purchasesTotal: sign * t }); } catch (e) { console.warn('stats', e); }
        U().toast('اتسجّلت ' + KL[kind] + ' #' + no);
        ERP.events.emit('purchase:saved', { purchase: Object.assign({ id, no, kind, paid, box }, base) }); ERP.events.emit('stock:changed', {});
        ctx.close();
      } catch (err) { console.error(err); btn.disabled = false; U().toast('فشل الحفظ: ' + (err.message || err)); if (ERP.api.inventory) ERP.api.inventory.ready(true); }
    };
  }
})();
