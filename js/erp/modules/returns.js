/* ============================================================
   وحدة: returns (مرتجع مبيعات وتبديلات). بتملك: salesReturns.
   مرتجع/تبديل من فاتورة sales/{id}: يرجّع المخزون (inventory.moveOps)، يرد/يحصّل فرق من خزنة (accounts.cashOp)،
   ERP.stats returnsTotal، ويطلق return:saved. التبديل: أصناف راجعة + أصناف جديدة، والفرق = صافي.
   الشكل: شريط البحث فوق، عمود بيانات المرتجع على اليمين، جدول الأصناف، وشريط الإجمالي أسفل.
   ============================================================ */
(function () {
  ERP.register({
    id: 'returns', title: 'مرتجع مبيعات وتبديلات', perm: 'returns',
    bar: [{ label: 'مرتجع مبيعات', order: 20, params: { kind: 'return' } }, { label: 'تبديلات', order: 25, params: { kind: 'exchange' } }], multi: true,
    render(root, ctx) {
      const U = ERP.ui, E = U.esc, kind = (ctx.params && ctx.params.kind) || 'return', isEx = kind === 'exchange';
      ctx.setTitle && ctx.setTitle(isEx ? 'تبديل' : 'مرتجع');
      let sale = null, prior = {}, newLines = [], saving = false;
      const $ = s => root.querySelector(s);
      root.innerHTML = '<div class="m-returns is-empty">' +
        '<div class="mr-entry"><div class="mr-find">' +
          '<label class="mr-lab">رقم الفاتورة أو اسم العميلة<input class="mr-q" placeholder="مثال: 12"></label>' +
          '<button class="erp-btn primary mr-go" id="mr-go">بحث</button>' +
        '</div><div class="mr-picked"></div></div>' +
        '<aside class="mr-side"></aside>' +
        '<div class="mr-main"></div>' +
        '<footer class="mr-bar"></footer>' +
      '</div>';
      const wrap = $('.m-returns'), main = $('.mr-main'), side = $('.mr-side'), bar = $('.mr-bar');

      async function loadSales() {
        if (ERP.demo && !(await ERP.data.list('sales')).length) {
          await ERP.data.save('sales', 'demo-1', { no: 12, lines: [{ id: '1001', name: 'طقم ساتان كلاسيك', variant: 'S', qty: 2, unit: 'قطعة', price: 850, disc: 10, total: 1530 }, { id: '1003', name: 'قميص نوم قطن', variant: 'M', qty: 1, unit: 'قطعة', price: 650, disc: 0, total: 650 }], subtotal: 2350, discount: 170, net: 2180, pay: 'cash', box: 'main', customerName: 'منى علي', status: 'done', createdAt: Date.now() });
        }
        return ERP.data.list('sales', { orderBy: ['createdAt', 'desc'], max: 150 });
      }
      function idle() { wrap.classList.add('is-empty'); side.innerHTML = ''; bar.innerHTML = ''; $('.mr-picked').innerHTML = ''; sale = null; newLines = []; prior = {}; }
      async function search() {
        const q = $('.mr-q').value.trim().toLowerCase();
        const rows = (await loadSales()).filter(s => !q || String(s.no) === q || String(s.customerName || '').toLowerCase().includes(q)).slice(0, 12);
        showResults(rows, q);
      }
      function showResults(rows, q) {
        idle();
        main.innerHTML = '<div class="mr-card mr-res-card"><div class="mr-card-h"><h3>1. اختار الفاتورة</h3>' +
          '<span class="mr-hint">' + (rows.length ? rows.length + ' فاتورة' : '') + '</span></div>' +
          (rows.length
            ? '<div class="mr-tbl-wrap"><table class="mr-tbl"><thead><tr><th>#</th><th>العميلة</th><th>التاريخ</th><th>الإجمالي</th><th></th></tr></thead><tbody>' +
              rows.map(s => '<tr><td>#' + U.num(s.no) + '</td><td>' + E(s.customerName || 'عميل نقدي') + '</td><td>' + U.date(s.createdAt, true) + '</td><td>' + U.money(s.net) + '</td><td><button class="erp-btn primary" data-s="' + E(s.id) + '">اختيار</button></td></tr>').join('') +
              '</tbody></table></div>'
            : '<p class="mr-empty">مفيش فاتورة بالرقم ده' + (q ? ' — جرّب رقم تاني أو اسم العميلة' : '') + '.</p>') +
          '</div>';
        main.querySelectorAll('[data-s]').forEach(b => b.onclick = () => pick(rows.find(s => s.id === b.dataset.s)));
      }
      async function pick(s) {
        sale = s; newLines = []; prior = {};
        const rets = await ERP.data.list('salesReturns', { where: ['saleId', '==', s.id], force: true });
        rets.forEach(r => (r.lines || []).forEach(l => { const k = l.idx; prior[k] = (prior[k] || 0) + l.qty; }));
        wrap.classList.remove('is-empty');
        $('.mr-picked').innerHTML = '<span class="mr-chip">فاتورة <b>#' + U.num(s.no) + '</b><i>' + E(s.customerName || 'عميل نقدي') + '</i><i>' + U.money(s.net) + '</i></span>' +
          '<button class="mr-change" id="mr-change">تغيير الفاتورة</button>';
        $('#mr-change').onclick = () => search();
        draw();
      }
      function unit(l) { return (Number(l.total) || 0) / (Number(l.qty) || 1); }
      function totals() {
        let back = 0; main.querySelectorAll('[data-q]').forEach(i => { const l = sale.lines[+i.dataset.q]; back += (Number(i.value) || 0) * unit(l); });
        const add = newLines.reduce((t, l) => t + l.qty * l.price, 0);
        return { back, add, net: back - add };
      }
      function paintTotals() {
        const t = totals(), el = root.querySelector('.mr-bar .mr-tot'); if (!el) return;
        el.innerHTML = '<div class="t"><span>قيمة المرتجع</span><b>' + U.money(t.back) + '</b></div>' +
          (isEx ? '<div class="t"><span>الأصناف الجديدة</span><b>' + U.money(t.add) + '</b></div>' : '');
        const nb = root.querySelector('.mr-bar .mr-net b'), ns = root.querySelector('.mr-bar .mr-net span');
        if (nb) nb.textContent = U.money(Math.abs(t.net));
        if (ns) ns.textContent = t.net >= 0 ? 'تُرد للعميلة' : 'تدفع العميلة';
      }
      function draw() {
        main.innerHTML = '<div class="mr-card mr-lines"><div class="mr-card-h"><h3>2. الأصناف الراجعة</h3>' +
          '<span class="mr-hint">' + U.num(sale.lines.length) + ' صنف</span></div><div class="mr-tbl-wrap"><table class="mr-tbl"><thead><tr>' +
          '<th>المنتج</th><th>اتباع</th><th>رجع قبل كده</th><th>سعر الوحدة</th><th>كمية المرتجع</th></tr></thead><tbody>' +
          sale.lines.map((l, i) => { const left = l.qty - (prior[i] || 0); return '<tr><td>' + E(l.name) + (l.variant ? ' <span class="mr-unit">' + E(l.variant) + '</span>' : '') + '</td><td>' + U.num(l.qty) + '</td><td>' + U.num(prior[i] || 0) + '</td><td>' + U.money(unit(l)) + '</td><td><input type="number" min="0" max="' + left + '" value="0" data-q="' + i + '"' + (left <= 0 ? ' disabled' : '') + '></td></tr>'; }).join('') +
          '</tbody></table></div></div>' +
          (isEx ? '<div class="mr-card mr-new"><div class="mr-card-h"><h3>3. الأصناف الجديدة</h3></div>' +
            '<div class="mr-new-in"><label class="mr-lab">ابحث بالاسم أو الكود<input class="mr-p" placeholder="اسم الصنف"></label></div>' +
            '<div class="mr-pr"></div><div class="mr-nl"></div></div>' : '');
        side.innerHTML = '<div class="mr-card"><div class="mr-card-h"><h3>بيانات المرتجع</h3></div><div class="mr-fields">' +
          '<label>السبب<select id="mr-why"><option>عيب في المنتج</option><option>مقاس غير مناسب</option><option>غيرت رأيها</option><option>المنتج مختلف عن الصورة</option><option>أخرى</option></select></label>' +
          '<label>الخزنة<input id="mr-box" value="' + E(sale.box || 'main') + '" dir="ltr"></label>' +
          '<label class="wide">ملاحظات<input id="mr-note"></label>' +
          '</div></div>';
        bar.innerHTML = '<div class="mr-tot"></div><div class="mr-net"><span></span><b></b></div>' +
          '<button class="erp-btn primary mr-save" id="mr-save">حفظ ' + (isEx ? 'التبديل' : 'المرتجع') + '</button>';
        main.querySelectorAll('[data-q]').forEach(i => i.oninput = () => { const mx = +i.max; if (+i.value > mx) i.value = mx; if (+i.value < 0) i.value = 0; paintTotals(); });
        if (isEx) {
          const pin = main.querySelector('.mr-p'), pr = main.querySelector('.mr-pr');
          pin.oninput = async () => {
            const q = pin.value.trim().toLowerCase(); if (!q) { pr.innerHTML = ''; return; }
            const ps = (await ERP.data.list('products')).filter(p => (p.name + ' ' + (p.code || '')).toLowerCase().includes(q)).slice(0, 6);
            pr.innerHTML = ps.map(p => '<button class="erp-btn" data-p="' + E(p.id) + '">' + E(p.name) + ' · ' + U.money(p.price) + '</button>').join(' ');
            pr.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const p = ps.find(x => x.id === b.dataset.p); const ex = newLines.find(x => x.id === p.id); if (ex) ex.qty++; else newLines.push({ id: p.id, name: p.name, price: Number(p.price) || 0, qty: 1 }); paintNew(); });
          };
        }
        root.querySelector('#mr-save').onclick = save;
        paintNew(); paintTotals();
      }
      function paintNew() {
        const el = main.querySelector('.mr-nl'); if (el) {
          el.innerHTML = newLines.length ? '<table class="mr-tbl mr-nl-tbl"><tbody>' + newLines.map((l, i) => '<tr><td>' + E(l.name) + '</td><td>' + U.money(l.price) + '</td><td><input type="number" min="1" value="' + l.qty + '" data-n="' + i + '"></td><td><button class="erp-btn" data-x="' + i + '">حذف</button></td></tr>').join('') + '</tbody></table>' : '';
          el.querySelectorAll('[data-n]').forEach(i => i.oninput = () => { newLines[+i.dataset.n].qty = Math.max(1, +i.value || 1); paintTotals(); });
          el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { newLines.splice(+b.dataset.x, 1); paintNew(); });
        }
        paintTotals();
      }
      /* الفواتير القديمة (أو المستوردة) ممكن يكون بندها من غير مقاس والمنتج ليه مقاسات.
         المخزون بيرفض يتحرك من غير مقاس، فبنسأله يختار قبل الحفظ — وبنرجّع اللي اختاره
         في سطر المرتجع نفسه عشان الحركة تتسجل على المقاس الصح. */
      async function ensureVariants(back) {
        const inv = ERP.api.inventory;
        if (!inv || !inv.product) return true;
        try { if (inv.ready) await inv.ready(); } catch (e) { /* */ }
        for (const l of back) {
          if (l.variant) continue;
          const p = inv.product(l.id);
          if (!p || !Array.isArray(p.variants) || !p.variants.length) continue;
          const chosen = await new Promise(res => {
            const box = document.createElement('div');
            box.innerHTML = '<p class="mr-var-h"><b>' + E(l.name) + '</b> ليه أكتر من مقاس/لون — اختار اللي رجع.</p>' +
              '<div class="mr-var-list">' + p.variants.map(v =>
                '<button class="erp-btn" data-v="' + E(v.key || v.label) + '">' + E(v.label || v.key) +
                (typeof v.stock === 'number' ? ' (' + U.num(v.stock) + ')' : '') + '</button>').join('') + '</div>';
            const m = U.modal({ title: 'اختار المقاس الراجع', body: box, actions: [{ label: 'إلغاء', onClick: () => res(null) }] });
            box.onclick = ev => { const b = ev.target.closest('[data-v]'); if (b) { m.close(); res(b.dataset.v); } };
          });
          if (!chosen) { U.toast('لازم تحدد مقاس «' + l.name + '» قبل الحفظ'); return false; }
          l.variant = chosen;
        }
        return true;
      }
      async function save() {
        if (saving) return;
        const back = [];
        main.querySelectorAll('[data-q]').forEach(i => { const q = Number(i.value) || 0; if (q > 0) { const l = sale.lines[+i.dataset.q]; back.push({ idx: +i.dataset.q, id: l.id, name: l.name, variant: l.variant || null, qty: q, price: unit(l), total: q * unit(l) }); } });
        if (!back.length) return U.toast('اختار كمية راجعة');
        const t = totals(), mv = ERP.api.inventory && ERP.api.inventory.moveOps, cash = ERP.api.accounts && ERP.api.accounts.cashOp;
        if (!ERP.demo && (!mv || !cash)) return U.toast('المخزون أو الحسابات لسه مش جاهزين');
        if (isEx && !newLines.length) return U.toast('ضيف الصنف الجديد');
        if (!(await ensureVariants(back))) return;
        if (!(await U.confirm((t.net >= 0 ? 'هتتردّ ' : 'هتتحصّل ') + U.money(Math.abs(t.net)) + '. تأكيد الحفظ؟', 'حفظ'))) return;
        saving = true;
        try {
          const no = await ERP.data.nextNo('returns'), id = 'RT-' + no, ref = 'return:' + id, box = root.querySelector('#mr-box').value.trim() || 'main', ops = [];
          back.forEach(l => { if (mv) ops.push(...mv({ productId: l.id, variant: l.variant, qty: l.qty, type: 'return', ref })); });
          newLines.forEach(l => { if (mv) ops.push(...mv({ productId: l.id, qty: -l.qty, type: 'sale', ref })); });
          if (cash && Math.abs(t.net) > 0.001) ops.push(...cash({ box, amount: -t.net, type: 'return', ref }));
          ops.push({ op: 'set', col: 'salesReturns', id, data: { no, kind, saleId: sale.id, saleNo: sale.no, customerId: sale.customerId || null, customerName: sale.customerName || null, lines: back, exchangeLines: newLines, back: t.back, added: t.add, net: t.net, reason: root.querySelector('#mr-why').value, box, notes: root.querySelector('#mr-note').value.trim() } });
          await ERP.data.batch(ops);
          await ERP.stats.add(U.dayKey(), { returnsTotal: t.back });
          ERP.events.emit('return:saved', { id, kind, net: t.net }); ERP.events.emit('stock:changed', {});
          U.toast('اتحفظ ✓');
          wrap.classList.add('is-empty'); side.innerHTML = ''; bar.innerHTML = '';
          main.innerHTML = '<div class="mr-card mr-done"><h3>اتسجّل ' + (isEx ? 'التبديل' : 'المرتجع') + ' <span dir="ltr">' + id + '</span></h3>' +
            '<p>' + (t.net >= 0 ? 'اتردّ للعميلة ' : 'اتحصّل منها ') + U.money(Math.abs(t.net)) + '</p>' +
            '<button class="erp-btn" id="mr-again">مرتجع تاني</button></div>';
          const ag = root.querySelector('#mr-again'); if (ag) ag.onclick = () => search();
        } catch (e) { console.error(e); U.toast('المرتجع مااتحفظش: ' + ((e && e.message) || 'حاول تاني')); }
        saving = false;
      }
      root.querySelector('#mr-go').onclick = search;
      root.querySelector('.mr-q').addEventListener('keydown', e => { if (e.key === 'Enter') search(); });
      search();
    }
  });
})();
