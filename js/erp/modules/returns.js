/* ============================================================
   وحدة: returns (مرتجع مبيعات وتبديلات). بتملك: salesReturns.
   مرتجع/تبديل من فاتورة sales/{id}: يرجّع المخزون (inventory.moveOps)، يرد/يحصّل فرق من خزنة (accounts.cashOp)،
   ERP.stats returnsTotal، ويطلق return:saved. التبديل: أصناف راجعة + أصناف جديدة، والفرق = صافي.
   ============================================================ */
(function () {
  ERP.register({
    id: 'returns', title: 'مرتجع مبيعات وتبديلات', perm: 'returns',
    bar: [{ label: 'مرتجع مبيعات', order: 20, params: { kind: 'return' } }, { label: 'تبديلات', order: 25, params: { kind: 'exchange' } }], multi: true,
    render(root, ctx) {
      const U = ERP.ui, E = U.esc, kind = (ctx.params && ctx.params.kind) || 'return', isEx = kind === 'exchange';
      ctx.setTitle && ctx.setTitle(isEx ? 'تبديل' : 'مرتجع');
      let sale = null, prior = {}, newLines = [], saving = false;
      const lineKey = (l, i) => i;
      root.innerHTML = '<div class="m-returns erp-page"><h2 class="erp-h">' + (isEx ? 'تبديل من فاتورة' : 'مرتجع مبيعات') + '</h2>' +
        '<div class="erp-card"><h3>1. اختاري الفاتورة</h3><div class="erp-row"><label>رقم الفاتورة أو اسم العميلة<input class="mr-q" placeholder="مثال: 12"></label><button class="erp-btn" id="mr-go">بحث</button></div><div class="mr-res"></div></div>' +
        '<div class="mr-work"></div></div>';
      const res = root.querySelector('.mr-res'), work = root.querySelector('.mr-work');

      async function loadSales() {
        if (ERP.demo && !(await ERP.data.list('sales')).length) {
          await ERP.data.save('sales', 'demo-1', { no: 12, lines: [{ id: '1001', name: 'طقم ساتان كلاسيك', qty: 2, unit: 'قطعة', price: 850, disc: 10, total: 1530 }, { id: '1003', name: 'قميص نوم قطن', qty: 1, unit: 'قطعة', price: 650, disc: 0, total: 650 }], subtotal: 2350, discount: 170, net: 2180, pay: 'cash', box: 'main', customerName: 'منى علي', status: 'done', createdAt: Date.now() });
        }
        return ERP.data.list('sales', { orderBy: ['createdAt', 'desc'], max: 150 });
      }
      async function search() {
        const q = root.querySelector('.mr-q').value.trim().toLowerCase();
        const rows = (await loadSales()).filter(s => !q || String(s.no) === q || String(s.customerName || '').toLowerCase().includes(q)).slice(0, 12);
        res.innerHTML = rows.length ? '<table class="erp-table"><thead><tr><th>#</th><th>العميلة</th><th>التاريخ</th><th>الإجمالي</th><th></th></tr></thead><tbody>' + rows.map(s => '<tr><td>#' + U.num(s.no) + '</td><td>' + E(s.customerName || 'عميل نقدي') + '</td><td>' + U.date(s.createdAt, true) + '</td><td>' + U.money(s.net) + '</td><td><button class="erp-btn primary" data-s="' + E(s.id) + '">اختيار</button></td></tr>').join('') + '</tbody></table>' : '<p class="erp-muted">مفيش فاتورة بالرقم ده.</p>';
        res.querySelectorAll('[data-s]').forEach(b => b.onclick = () => pick(rows.find(s => s.id === b.dataset.s)));
      }
      async function pick(s) {
        sale = s; newLines = []; prior = {};
        const rets = await ERP.data.list('salesReturns', { where: ['saleId', '==', s.id], force: true });
        rets.forEach(r => (r.lines || []).forEach(l => { const k = l.idx; prior[k] = (prior[k] || 0) + l.qty; }));
        res.innerHTML = '<p>فاتورة <b>#' + U.num(s.no) + '</b> · ' + E(s.customerName || 'عميل نقدي') + ' · ' + U.money(s.net) + '</p>';
        draw();
      }
      function unit(l) { return (Number(l.total) || 0) / (Number(l.qty) || 1); }
      function totals() {
        let back = 0; work.querySelectorAll('[data-q]').forEach(i => { const l = sale.lines[+i.dataset.q]; back += (Number(i.value) || 0) * unit(l); });
        const add = newLines.reduce((t, l) => t + l.qty * l.price, 0);
        return { back, add, net: back - add };
      }
      function paintTotals() {
        const t = totals(), el = work.querySelector('.mr-tot'); if (!el) return;
        el.innerHTML = '<div><span>قيمة المرتجع</span><b>' + U.money(t.back) + '</b></div>' + (isEx ? '<div><span>الأصناف الجديدة</span><b>' + U.money(t.add) + '</b></div>' : '') +
          '<div class="g"><span>' + (t.net >= 0 ? 'تُرد للعميلة' : 'تدفع العميلة') + '</span><b>' + U.money(Math.abs(t.net)) + '</b></div>';
      }
      function draw() {
        work.innerHTML = '<div class="erp-card"><h3>2. الأصناف الراجعة</h3><table class="erp-table"><thead><tr><th>المنتج</th><th>اتباع</th><th>رجع قبل كده</th><th>سعر الوحدة</th><th>كمية المرتجع</th></tr></thead><tbody>' +
          sale.lines.map((l, i) => { const left = l.qty - (prior[i] || 0); return '<tr><td>' + E(l.name) + (l.variant ? ' (' + E(l.variant) + ')' : '') + '</td><td>' + U.num(l.qty) + '</td><td>' + U.num(prior[i] || 0) + '</td><td>' + U.money(unit(l)) + '</td><td><input type="number" min="0" max="' + left + '" value="0" data-q="' + i + '" ' + (left <= 0 ? 'disabled' : '') + ' style="width:80px"></td></tr>'; }).join('') + '</tbody></table></div>' +
          (isEx ? '<div class="erp-card"><h3>3. الأصناف الجديدة</h3><div class="erp-row"><label>ابحثي بالاسم أو الكود<input class="mr-p"></label></div><div class="mr-pr"></div><div class="mr-nl"></div></div>' : '') +
          '<div class="erp-card"><h3>' + (isEx ? '4' : '3') + '. التفاصيل</h3><div class="erp-row"><label>السبب<select id="mr-why"><option>عيب في المنتج</option><option>مقاس غير مناسب</option><option>غيرت رأيها</option><option>المنتج مختلف عن الصورة</option><option>أخرى</option></select></label>' +
          '<label>الخزنة<input id="mr-box" value="' + E(sale.box || 'main') + '" dir="ltr"></label><label>ملاحظات<input id="mr-note"></label></div><div class="mr-tot"></div>' +
          '<div class="erp-row" style="margin-top:12px"><button class="erp-btn primary" id="mr-save">حفظ ' + (isEx ? 'التبديل' : 'المرتجع') + '</button></div></div>';
        work.querySelectorAll('[data-q]').forEach(i => i.oninput = () => { const mx = +i.max; if (+i.value > mx) i.value = mx; if (+i.value < 0) i.value = 0; paintTotals(); });
        if (isEx) {
          const pin = work.querySelector('.mr-p'), pr = work.querySelector('.mr-pr');
          pin.oninput = async () => {
            const q = pin.value.trim().toLowerCase(); if (!q) { pr.innerHTML = ''; return; }
            const ps = (await ERP.data.list('products')).filter(p => (p.name + ' ' + (p.code || '')).toLowerCase().includes(q)).slice(0, 6);
            pr.innerHTML = ps.map(p => '<button class="erp-btn" data-p="' + E(p.id) + '">' + E(p.name) + ' · ' + U.money(p.price) + '</button>').join(' ');
            pr.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const p = ps.find(x => x.id === b.dataset.p); const ex = newLines.find(x => x.id === p.id); if (ex) ex.qty++; else newLines.push({ id: p.id, name: p.name, price: Number(p.price) || 0, qty: 1 }); paintNew(); });
          };
        }
        work.querySelector('#mr-save').onclick = save;
        paintNew(); paintTotals();
      }
      function paintNew() {
        const el = work.querySelector('.mr-nl'); if (el) {
          el.innerHTML = newLines.length ? '<table class="erp-table"><tbody>' + newLines.map((l, i) => '<tr><td>' + E(l.name) + '</td><td>' + U.money(l.price) + '</td><td><input type="number" min="1" value="' + l.qty + '" data-n="' + i + '" style="width:70px"></td><td><button class="erp-btn" data-x="' + i + '">حذف</button></td></tr>').join('') + '</tbody></table>' : '';
          el.querySelectorAll('[data-n]').forEach(i => i.oninput = () => { newLines[+i.dataset.n].qty = Math.max(1, +i.value || 1); paintTotals(); });
          el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { newLines.splice(+b.dataset.x, 1); paintNew(); });
        }
        paintTotals();
      }
      async function save() {
        if (saving) return;
        const back = [];
        work.querySelectorAll('[data-q]').forEach(i => { const q = Number(i.value) || 0; if (q > 0) { const l = sale.lines[+i.dataset.q]; back.push({ idx: +i.dataset.q, id: l.id, name: l.name, variant: l.variant || null, qty: q, price: unit(l), total: q * unit(l) }); } });
        if (!back.length) return U.toast('اختاري كمية راجعة');
        const t = totals(), mv = ERP.api.inventory && ERP.api.inventory.moveOps, cash = ERP.api.accounts && ERP.api.accounts.cashOp;
        if (!ERP.demo && (!mv || !cash)) return U.toast('المخزون أو الحسابات لسه مش جاهزين');
        if (isEx && !newLines.length) return U.toast('ضيفي الصنف الجديد');
        if (!(await U.confirm((t.net >= 0 ? 'هتتردّ ' : 'هتتحصّل ') + U.money(Math.abs(t.net)) + '. تأكيد الحفظ؟', 'حفظ'))) return;
        saving = true;
        try {
          const no = await ERP.data.nextNo('returns'), id = 'RT-' + no, ref = 'return:' + id, box = work.querySelector('#mr-box').value.trim() || 'main', ops = [];
          back.forEach(l => { if (mv) ops.push(...mv({ productId: l.id, variant: l.variant, qty: l.qty, type: 'return', ref })); });
          newLines.forEach(l => { if (mv) ops.push(...mv({ productId: l.id, qty: -l.qty, type: 'sale', ref })); });
          if (cash && Math.abs(t.net) > 0.001) ops.push(...cash({ box, amount: -t.net, type: 'return', ref }));
          ops.push({ op: 'set', col: 'salesReturns', id, data: { no, kind, saleId: sale.id, saleNo: sale.no, customerId: sale.customerId || null, customerName: sale.customerName || null, lines: back, exchangeLines: newLines, back: t.back, added: t.add, net: t.net, reason: work.querySelector('#mr-why').value, box, notes: work.querySelector('#mr-note').value.trim() } });
          await ERP.data.batch(ops);
          await ERP.stats.add(U.dayKey(), { returnsTotal: t.back });
          ERP.events.emit('return:saved', { id, kind, net: t.net }); ERP.events.emit('stock:changed', {});
          U.toast('اتحفظ ✓'); work.innerHTML = '<div class="erp-card mr-done"><h3>اتسجّل ' + (isEx ? 'التبديل' : 'المرتجع') + ' <span dir="ltr">' + id + '</span></h3><p>' + (t.net >= 0 ? 'اتردّ للعميلة ' : 'اتحصّل منها ') + U.money(Math.abs(t.net)) + '</p></div>';
          res.innerHTML = '';
        } catch (e) { console.error(e); U.toast('حصلت مشكلة ومتحفظش'); }
        saving = false;
      }
      root.querySelector('#mr-go').onclick = search;
      root.querySelector('.mr-q').addEventListener('keydown', e => { if (e.key === 'Enter') search(); });
      search();
    }
  });
})();
