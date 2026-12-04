/* وحدة: dashboard (الرئيسية). تقرا dailyStats لليوم والـ٧ أيام اللي فاتت (٨ قراءات بس).
   وصول سريع لأكتر الشاشات استخدامًا + مؤشرات اليوم مع مقارنة بامبارح. */
ERP.register({
  id: 'dashboard', title: 'الرئيسية', perm: 'dashboard', rail: { label: 'الرئيسية', icon: 'home', order: 1 },
  async render(root) {
    const U = ERP.ui;
    const ICONS = {
      cart: '<path d="M6 8h12l-1 12H7L6 8zM9 8a3 3 0 0 1 6 0"/>',
      chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
      box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'
    };
    const QUICK = [
      { mod: 'sales', label: 'فاتورة جديدة', desc: 'ابدئي بيع', icon: 'cart', forceNew: true, primary: true },
      { mod: 'reports', label: 'المبيعات', desc: 'التقارير', icon: 'chart' },
      { mod: 'inventory', label: 'المخزون', desc: 'المنتجات والكميات', icon: 'box' },
      { mod: 'customers', label: 'العملاء', desc: 'البيانات والنقاط', icon: 'user' }
    ].filter(q => ERP.modules[q.mod] && (!ERP.modules[q.mod].perm || ERP.can(ERP.modules[q.mod].perm)));

    root.innerHTML = '<div class="m-dashboard erp-page">' +
      (QUICK.length ? '<div class="dash-quick">' + QUICK.map(q =>
        '<button class="dq' + (q.primary ? ' primary' : '') + '" data-qmod="' + q.mod + '"' + (q.forceNew ? ' data-qnew="1"' : '') + '>' +
        '<span class="dq-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[q.icon] || ICONS.box) + '</svg></span>' +
        '<span class="dq-t"><b>' + q.label + '</b><small>' + q.desc + '</small></span></button>').join('') + '</div>' : '') +
      '<div class="dash-kpis" id="d-cards"></div>' +
      '<div class="dash-grid">' +
        '<section class="erp-card dash-chart"><header class="card-h"><h3>آخر ٧ أيام</h3><span class="card-sub">إجمالي المبيعات اليومي</span></header>' +
          '<div id="d-week" class="m-dashboard-week"></div></section>' +
        '<section class="erp-card dash-side"><header class="card-h"><h3>النهارده</h3></header>' +
          '<ul class="dash-list" id="d-list"></ul></section>' +
      '</div></div>';
    root.querySelectorAll('[data-qmod]').forEach(b => b.onclick = () => ERP.open(b.dataset.qmod, null, !!b.dataset.qnew));

    const today = U.dayKey(), from = U.dayKey(new Date(Date.now() - 6 * 864e5));
    let days = [];
    try { days = await ERP.stats.range(from, today); } catch (e) { /* مفيش صلاحية أو مفيش بيانات */ }
    const t = days.find(d => d.id === today) || {};
    const y = days.find(d => d.id === U.dayKey(new Date(Date.now() - 864e5))) || {};

    const trend = (now, before) => {
      const a = Number(now) || 0, b = Number(before) || 0;
      if (!b) return a ? '<span class="kpi-t up">جديد النهارده</span>' : '<span class="kpi-t flat">مفيش حركة</span>';
      const pct = Math.round(((a - b) / b) * 100);
      if (!pct) return '<span class="kpi-t flat">زي امبارح</span>';
      return '<span class="kpi-t ' + (pct > 0 ? 'up' : 'down') + '">' + (pct > 0 ? '▲ ' : '▼ ') + U.num(Math.abs(pct)) + '٪ عن امبارح</span>';
    };
    const kpi = (label, value, now, before) =>
      '<div class="kpi"><span class="kpi-l">' + label + '</span><b class="kpi-v">' + value + '</b>' + trend(now, before) + '</div>';

    root.querySelector('#d-cards').innerHTML =
      kpi('مبيعات النهارده', U.money(t.salesTotal || 0), t.salesTotal, y.salesTotal) +
      kpi('عدد الفواتير', U.num(t.salesCount || 0), t.salesCount, y.salesCount) +
      kpi('مصروفات النهارده', U.money(t.expensesTotal || 0), t.expensesTotal, y.expensesTotal) +
      kpi('مرتجعات', U.money(t.returnsTotal || 0), t.returnsTotal, y.returnsTotal);

    const max = Math.max(1, ...days.map(d => Number(d.salesTotal) || 0));
    root.querySelector('#d-week').innerHTML = days.length
      ? days.map(d => {
          const v = Number(d.salesTotal) || 0;
          return '<div class="bar"><i style="height:' + Math.max(4, Math.round((v / max) * 100)) + '%"></i>' +
            '<small>' + d.id.slice(5).replace('-', '/') + '</small></div>';
        }).join('')
      : '<div class="erp-empty">لسه مفيش مبيعات مسجّلة.</div>';

    const avg = t.salesCount ? (Number(t.salesTotal) || 0) / Number(t.salesCount) : 0;
    const cash = Number(t.pay_cash) || 0;
    const row = (l, v) => '<li><span>' + l + '</span><b>' + v + '</b></li>';
    root.querySelector('#d-list').innerHTML =
      row('متوسط الفاتورة', U.money(avg)) +
      row('كاش', U.money(cash)) +
      row('فودافون كاش', U.money(Number(t.pay_vodafone) || 0)) +
      row('انستاباي', U.money(Number(t.pay_instapay) || 0)) +
      row('صافي اليوم', U.money((Number(t.salesTotal) || 0) - (Number(t.expensesTotal) || 0) - (Number(t.returnsTotal) || 0)));
  }
});
