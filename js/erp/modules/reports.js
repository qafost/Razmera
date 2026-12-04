/* ============================================================
   وحدة: reports  (التقارير)
   الملف ده بتاع الوحدة لوحدها. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: قراءة بس: dailyStats, sales, costs, products
   العقد: مبيعات يومي/أسبوعي/شهري برسم، أكتر المنتجات مبيعًا والراكدة، ربحية المنتج
   (perm profit.view للمالك والمحاسب)، تقرير مخزون، تصدير CSV. تقرا dailyStats مش الفواتير.
   ============================================================ */
(function () {
  const U = ERP.ui;

  ERP.register({
    id: 'reports', title: 'التقارير', perm: 'reports', rail: { label: 'تقارير', icon: 'chart', order: 60 },
    async render(root) {
      try { await draw(root); } catch (e) { console.error(e); root.innerHTML = '<div class="erp-empty"><h2>التقارير</h2><p>حصل خطأ في تحميل الشاشة.</p></div>'; }
    }
  });

  function csv(name, head, rows) {
    const esc = c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"';
    const text = '﻿' + [head.map(esc).join(',')].concat(rows.map(r => r.map(esc).join(','))).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name + '.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  async function draw(root) {
    const today = U.dayKey();
    const ago = n => U.dayKey(new Date(Date.now() - n * 864e5));
    root.innerHTML = '<div class="m-reports erp-page">' +
      '<h2 class="erp-h">التقارير</h2>' +
      '<div class="erp-row m-reports-range">' +
      '  <button class="erp-btn" data-r="0">النهارده</button><button class="erp-btn on" data-r="7">٧ أيام</button><button class="erp-btn" data-r="30">٣٠ يوم</button>' +
      '  <label>من<input type="date" id="r-from" value="' + ago(6) + '"></label><label>إلى<input type="date" id="r-to" value="' + today + '"></label>' +
      '  <button class="erp-btn primary" id="r-apply">عرض</button>' +
      '</div>' +
      '<div class="m-reports-tabs" id="r-tabs">' +
      '  <button class="on" data-t="sales">المبيعات</button><button data-t="products">المنتجات</button><button data-t="stock">المخزون</button>' +
      '</div>' +
      '<div id="r-body"><p class="erp-muted">بيحمّل…</p></div>' +
      '</div>';
    const $ = s => root.querySelector(s);
    let tab = 'sales', from = ago(6), to = today;

    /* بيانات مشتركة بتتقرا مرة وتتخبّأ أثناء الجلسة */
    let products = null, costs = null;
    async function getProducts() { if (!products) products = await ERP.data.list('products', { max: 1000 }).catch(() => []); return products; }
    async function getCosts() { if (!costs) { costs = {}; (await ERP.data.list('costs', { max: 1000 }).catch(() => [])).forEach(c => costs[c.id] = Number(c.avgCost) || 0); } return costs; }
    const stockOf = p => Array.isArray(p.variants) && p.variants.length ? p.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0) : (Number(p.stock) || 0);

    async function show() {
      const body = $('#r-body');
      body.innerHTML = '<p class="erp-muted">بيحمّل…</p>';
      const days = await ERP.stats.range(from, to);
      if (tab === 'sales') return showSales(body, days);
      if (tab === 'products') return showProducts(body, days);
      return showStock(body, days);
    }

    /* ---- تقرير المبيعات ---- */
    function showSales(body, days) {
      const sum = f => days.reduce((s, d) => s + (Number(d[f]) || 0), 0);
      const sales = sum('salesTotal'), count = sum('salesCount'), disc = sum('salesDiscount'),
        ret = sum('returnsTotal'), exp = sum('expensesTotal'), pur = sum('purchasesTotal');
      const pays = [['كاش', 'pay_cash'], ['فودافون كاش', 'pay_vodafone'], ['إنستاباي', 'pay_instapay'], ['أخرى', 'pay_other']];
      const card = (l, v, cls) => '<div class="erp-stat"><span>' + l + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></div>';
      const max = Math.max(1, ...days.map(d => d.salesTotal || 0));
      body.innerHTML =
        '<div class="erp-cards">' +
        card('إجمالي المبيعات', U.money(sales)) + card('عدد الفواتير', U.num(count)) + card('الخصومات', U.money(disc)) +
        card('المرتجعات', U.money(ret), 'm-reports-neg') + card('المصروفات', U.money(exp), 'm-reports-neg') + card('المشتريات', U.money(pur)) +
        '</div>' +
        '<div class="erp-card"><h3>طرق الدفع</h3><div class="erp-cards">' + pays.map(([l, f]) => card(l, U.money(sum(f)))).join('') + '</div></div>' +
        '<div class="erp-card"><h3>المبيعات باليوم</h3><div class="m-reports-chart">' +
        (days.length ? days.map(d => '<div class="bar"><i style="height:' + Math.round(((d.salesTotal || 0) / max) * 100) + '%"></i><span>' + d.id.slice(5) + '</span><small>' + U.num(d.salesTotal || 0) + '</small></div>').join('') : '<p class="erp-muted">مفيش مبيعات في الفترة دي.</p>') +
        '</div></div>' +
        '<div class="erp-card"><div class="m-reports-cardh"><h3>الأيام بالتفصيل</h3><button class="erp-btn" id="r-csv">تصدير CSV</button></div>' +
        '<table class="erp-table"><thead><tr><th>اليوم</th><th>الفواتير</th><th>المبيعات</th><th>الخصومات</th><th>المرتجعات</th><th>المصروفات</th></tr></thead><tbody>' +
        (days.length ? days.map(d => '<tr><td>' + d.id + '</td><td>' + U.num(d.salesCount) + '</td><td>' + U.money(d.salesTotal) + '</td><td>' + U.money(d.salesDiscount) + '</td><td>' + U.money(d.returnsTotal) + '</td><td>' + U.money(d.expensesTotal) + '</td></tr>').join('') : '<tr><td colspan="6" class="erp-muted">مفيش بيانات.</td></tr>') +
        '</tbody></table></div>';
      $('#r-csv').onclick = () => csv('sales-' + from + '_' + to, ['اليوم', 'الفواتير', 'المبيعات', 'الخصومات', 'المرتجعات', 'المصروفات'],
        days.map(d => [d.id, d.salesCount || 0, d.salesTotal || 0, d.salesDiscount || 0, d.returnsTotal || 0, d.expensesTotal || 0]));
    }

    /* ---- تقرير المنتجات: الأكتر مبيعًا + الراكد + الربحية ---- */
    async function showProducts(body, days) {
      const sold = {}; /* pid -> {units, rev} */
      days.forEach(d => Object.keys(d).forEach(k => {
        if (k.startsWith('units_')) { const pid = k.slice(6); (sold[pid] = sold[pid] || { units: 0, rev: 0 }).units += Number(d[k]) || 0; }
        else if (k.startsWith('rev_')) { const pid = k.slice(4); (sold[pid] = sold[pid] || { units: 0, rev: 0 }).rev += Number(d[k]) || 0; }
      }));
      const prods = await getProducts();
      const pmap = {}; prods.forEach(p => pmap[p.id] = p);
      const profit = ERP.canSeeProfit();
      const cmap = profit ? await getCosts() : {};
      const list = Object.keys(sold).map(pid => {
        const s = sold[pid], c = cmap[pid] || 0;
        return { pid, name: (pmap[pid] && pmap[pid].name) || pid, units: s.units, rev: s.rev, cost: s.units * c, profit: s.rev - s.units * c };
      }).sort((a, b) => b.units - a.units);
      const slow = prods.filter(p => !sold[p.id] && stockOf(p) > 0);
      const totProfit = list.reduce((s, r) => s + r.profit, 0);
      const headCols = profit ? '<th>المنتج</th><th>الكمية</th><th>الإيراد</th><th>التكلفة</th><th>الربح</th>' : '<th>المنتج</th><th>الكمية</th><th>الإيراد</th>';
      body.innerHTML =
        (profit ? '<div class="erp-cards"><div class="erp-stat m-reports-total"><span>إجمالي ربح الفترة (تقديري)</span><b class="' + (totProfit < 0 ? 'm-reports-neg' : 'm-reports-pos') + '">' + U.money(totProfit) + '</b></div></div>' : '') +
        '<div class="erp-card"><div class="m-reports-cardh"><h3>الأكتر مبيعًا</h3><button class="erp-btn" id="r-csv">تصدير CSV</button></div>' +
        '<table class="erp-table"><thead><tr>' + headCols + '</tr></thead><tbody>' +
        (list.length ? list.slice(0, 50).map(r => '<tr><td>' + U.esc(r.name) + '</td><td>' + U.num(r.units) + '</td><td>' + U.money(r.rev) + '</td>' + (profit ? '<td>' + U.money(r.cost) + '</td><td class="' + (r.profit < 0 ? 'm-reports-neg' : 'm-reports-pos') + '">' + U.money(r.profit) + '</td>' : '') + '</tr>').join('') : '<tr><td colspan="5" class="erp-muted">مفيش مبيعات في الفترة دي.</td></tr>') +
        '</tbody></table></div>' +
        '<div class="erp-card"><h3>منتجات راكدة (مخزون موجود ومباعتش في الفترة)</h3>' +
        '<table class="erp-table"><thead><tr><th>المنتج</th><th>الكود</th><th>المخزون</th><th>سعر البيع</th></tr></thead><tbody>' +
        (slow.length ? slow.map(p => '<tr><td>' + U.esc(p.name) + '</td><td>' + U.esc(p.code || p.id) + '</td><td>' + U.num(stockOf(p)) + '</td><td>' + U.money(p.price) + '</td></tr>').join('') : '<tr><td colspan="4" class="erp-muted">مفيش منتجات راكدة، كله بيتحرك.</td></tr>') +
        '</tbody></table></div>';
      $('#r-csv').onclick = () => csv('products-' + from + '_' + to,
        profit ? ['المنتج', 'الكمية', 'الإيراد', 'التكلفة', 'الربح'] : ['المنتج', 'الكمية', 'الإيراد'],
        list.map(r => profit ? [r.name, r.units, r.rev, r.cost, r.profit] : [r.name, r.units, r.rev]));
    }

    /* ---- تقرير المخزون ---- */
    async function showStock(body) {
      const prods = await getProducts();
      const seeCost = ERP.canSeeCost();
      const cmap = seeCost ? await getCosts() : {};
      const rows = prods.map(p => {
        const st = stockOf(p), c = cmap[p.id] || 0;
        return { p, st, val: st * c, low: (Number(p.minStock) || 0) > 0 && st <= Number(p.minStock) };
      }).sort((a, b) => a.st - b.st);
      const totalVal = rows.reduce((s, r) => s + r.val, 0);
      body.innerHTML =
        (seeCost ? '<div class="erp-cards"><div class="erp-stat m-reports-total"><span>قيمة المخزون (بالتكلفة)</span><b>' + U.money(totalVal) + '</b></div>' +
          '<div class="erp-stat"><span>أصناف تحت الحد الأدنى</span><b>' + U.num(rows.filter(r => r.low).length) + '</b></div></div>' : '') +
        '<div class="erp-card"><div class="m-reports-cardh"><h3>المخزون الحالي</h3><button class="erp-btn" id="r-csv">تصدير CSV</button></div>' +
        '<table class="erp-table"><thead><tr><th>المنتج</th><th>الكود</th><th>المخزون</th><th>الحد الأدنى</th>' + (seeCost ? '<th>متوسط التكلفة</th><th>القيمة</th>' : '') + '<th>سعر البيع</th></tr></thead><tbody>' +
        (rows.length ? rows.map(r => '<tr' + (r.low ? ' class="m-reports-low"' : '') + '><td>' + U.esc(r.p.name) + '</td><td>' + U.esc(r.p.code || r.p.id) + '</td><td>' + U.num(r.st) + '</td><td>' + (r.p.minStock ? U.num(r.p.minStock) : '—') + '</td>' + (seeCost ? '<td>' + U.money(cmap[r.p.id] || 0) + '</td><td>' + U.money(r.val) + '</td>' : '') + '<td>' + U.money(r.p.price) + '</td></tr>').join('') : '<tr><td colspan="7" class="erp-muted">مفيش منتجات.</td></tr>') +
        '</tbody></table></div>';
      $('#r-csv').onclick = () => csv('stock-' + U.dayKey(),
        seeCost ? ['المنتج', 'الكود', 'المخزون', 'الحد الأدنى', 'متوسط التكلفة', 'القيمة', 'سعر البيع'] : ['المنتج', 'الكود', 'المخزون', 'الحد الأدنى', 'سعر البيع'],
        rows.map(r => seeCost ? [r.p.name, r.p.code || r.p.id, r.st, r.p.minStock || '', cmap[r.p.id] || 0, r.val, r.p.price] : [r.p.name, r.p.code || r.p.id, r.st, r.p.minStock || '', r.p.price]));
    }

    /* ---- التنقل ---- */
    $('#r-tabs').addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      tab = b.dataset.t;
      root.querySelectorAll('#r-tabs button').forEach(x => x.classList.toggle('on', x === b));
      show();
    });
    root.querySelector('.m-reports-range').addEventListener('click', e => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      root.querySelectorAll('.m-reports-range [data-r]').forEach(x => x.classList.toggle('on', x === b));
      const n = Number(b.dataset.r);
      $('#r-from').value = n ? ago(n - 1) : today; $('#r-to').value = today;
      from = $('#r-from').value; to = $('#r-to').value; show();
    });
    $('#r-apply').onclick = () => {
      from = $('#r-from').value; to = $('#r-to').value;
      if (!from || !to || from > to) return U.toast('راجعي التواريخ');
      root.querySelectorAll('.m-reports-range [data-r]').forEach(x => x.classList.remove('on'));
      show();
    };
    show();
  }
})();
