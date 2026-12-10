/* وحدة: dashboard (الرئيسية). تقرا dailyStats لليوم والـ٧ أيام اللي فاتت (٨ قراءات بس).
   الترتيب: رقم النهارده البطل، بعدين ٤ أرقام تشغيلية، بعدين الرسم والتفاصيل،
   وأخيرًا صف وصول سريع مضغوط. التفاصيل الكاملة في design/DASHBOARD.md. */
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
      { mod: 'reports', label: 'المبيعات', icon: 'chart' },
      { mod: 'inventory', label: 'المخزون', icon: 'box' },
      { mod: 'customers', label: 'العملاء', icon: 'user' }
    ].filter(q => ERP.modules[q.mod] && (!ERP.modules[q.mod].perm || ERP.can(ERP.modules[q.mod].perm)));

    root.innerHTML = '<div class="m-dashboard erp-page">' +
      '<section class="dash-hero">' +
        '<div class="dh-main"><span class="dh-l">مبيعات النهارده</span>' +
          '<b class="dh-v" id="d-hero">' + U.money(0) + '</b>' +
          '<span class="dh-t" id="d-hero-t"></span></div>' +
        '<span class="dh-date">' + U.date(new Date()) + '</span>' +
        ((ERP.modules.sales && ERP.can('sales')) ? '<button class="dh-new" data-newsale type="button">+ فاتورة جديدة</button>' : '') +
      '</section>' +
      '<div class="dash-kpis" id="d-cards"></div>' +
      '<div class="dash-grid">' +
        '<section class="erp-card dash-chart"><header class="card-h"><div class="ch-t"><h3>آخر ٧ أيام</h3>' +
          '<span class="card-sub">إجمالي المبيعات اليومي</span></div><b class="dash-week-total" id="d-week-total"></b></header>' +
          '<div id="d-week" class="m-dashboard-week"></div></section>' +
        '<section class="erp-card dash-side"><header class="card-h"><h3>النهارده</h3><span class="card-sub">أرقام اليوم بالتفصيل</span></header>' +
          '<ul class="dash-list" id="d-list"></ul></section>' +
      '</div>' +
      (QUICK.length ? '<div class="dash-quick">' + QUICK.map(q =>
        '<button class="dq' + (q.primary ? ' primary' : '') + '" data-qmod="' + q.mod + '"' + (q.forceNew ? ' data-qnew="1"' : '') + ' type="button">' +
        '<span class="dq-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[q.icon] || ICONS.box) + '</svg></span>' +
        '<span class="dq-t">' + q.label + '</span></button>').join('') + '</div>' : '') +
      '</div>';
    root.querySelectorAll('[data-qmod]').forEach(b => b.onclick = () => ERP.open(b.dataset.qmod, null, !!b.dataset.qnew));
    /* زرار «+ فاتورة جديدة» بيتعالج في shell.js (مستمع واحد على document).
       كان هنا onclick كمان، فالضغطة الواحدة كانت بتفتح فاتورتين. */

    const today = U.dayKey(), from = U.dayKey(new Date(Date.now() - 6 * 864e5));
    let days = [];
    try { days = await ERP.stats.range(from, today); } catch (e) { /* مفيش صلاحية أو مفيش بيانات */ }
    const t = days.find(d => d.id === today) || {};
    const y = days.find(d => d.id === U.dayKey(new Date(Date.now() - 864e5))) || {};

    /* invert = المؤشر اللي زيادته وحشة (مصروفات، مرتجعات): اللون يتبع الفايدة مش اتجاه السهم */
    const trend = (now, before, invert) => {
      const a = Number(now) || 0, b = Number(before) || 0;
      if (!b) return a ? '<span class="kpi-t flat">جديد النهارده</span>' : '<span class="kpi-t flat">مفيش حركة</span>';
      const pct = Math.round(((a - b) / b) * 100);
      if (!pct) return '<span class="kpi-t flat">زي امبارح</span>';
      const good = invert ? pct < 0 : pct > 0;
      return '<span class="kpi-t ' + (good ? 'up' : 'down') + '">' + (pct > 0 ? '▲ ' : '▼ ') + U.num(Math.abs(pct)) + '٪ عن امبارح</span>';
    };
    const kpi = (label, value, now, before, invert) =>
      '<div class="kpi"><span class="kpi-l">' + label + '</span><b class="kpi-v">' + value + '</b>' + trend(now, before, invert) + '</div>';

    const salesToday = Number(t.salesTotal) || 0;
    const hero = root.querySelector('#d-hero');
    if (hero) hero.textContent = U.money(salesToday);
    const heroT = root.querySelector('#d-hero-t');
    if (heroT) heroT.innerHTML = trend(t.salesTotal, y.salesTotal);

    const avg = t.salesCount ? salesToday / Number(t.salesCount) : 0;
    const yCount = Number(y.salesCount) || 0;
    const yAvg = yCount ? (Number(y.salesTotal) || 0) / yCount : 0;

    root.querySelector('#d-cards').innerHTML =
      kpi('عدد الفواتير', U.num(t.salesCount || 0), t.salesCount, y.salesCount) +
      kpi('متوسط الفاتورة', U.money(avg), avg, yAvg) +
      kpi('مصروفات النهارده', U.money(t.expensesTotal || 0), t.expensesTotal, y.expensesTotal, true) +
      kpi('مرتجعات', U.money(t.returnsTotal || 0), t.returnsTotal, y.returnsTotal, true);

    const weekTotal = days.reduce((sum, d) => sum + (Number(d.salesTotal) || 0), 0);
    const wt = root.querySelector('#d-week-total');
    if (wt) wt.textContent = weekTotal ? U.money(weekTotal) : '';
    const max = Math.max(1, ...days.map(d => Number(d.salesTotal) || 0));
    const anySales = days.some(d => (Number(d.salesTotal) || 0) > 0);
    root.querySelector('#d-week').innerHTML = anySales
      ? days.map(d => {
          const v = Number(d.salesTotal) || 0;
          return '<div class="bar" title="' + U.money(v) + '"><span class="bar-plot"><i style="height:' + Math.max(3, Math.round((v / max) * 100)) + '%"></i></span>' +
            '<small>' + (function () { const md = d.id.slice(5).split('-'); return U.num(+md[1]) + '/' + U.num(+md[0]); })() + '</small></div>';
        }).join('')
      : '<div class="dash-empty"><b>لسه مفيش مبيعات في آخر ٧ أيام</b><span>أول ما تسجّل فاتورة، الرسم البياني هيبدأ يظهر هنا.</span></div>';

    const cash = Number(t.pay_cash) || 0;
    const row = (l, v, cls) => '<li' + (cls ? ' class="' + cls + '"' : '') + '><span>' + l + '</span><b>' + v + '</b></li>';
    const active = (Number(t.salesCount) || 0) > 0 || salesToday > 0 ||
      (Number(t.expensesTotal) || 0) > 0 || (Number(t.returnsTotal) || 0) > 0;
    root.querySelector('#d-list').innerHTML = active
      ? row('كاش', U.money(cash)) +
        row('فودافون كاش', U.money(Number(t.pay_vodafone) || 0)) +
        row('انستاباي', U.money(Number(t.pay_instapay) || 0)) +
        row('صافي اليوم', U.money(salesToday - (Number(t.expensesTotal) || 0) - (Number(t.returnsTotal) || 0)), 'net')
      : '<li class="dash-none">لسه مفيش حركة النهارده. أول فاتورة هتظهر هنا.</li>';
  }
});
