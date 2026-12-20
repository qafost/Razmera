/* وحدة: dashboard (الرئيسية) — التصميم الجديد (v2).
   الترتيب زي المرجع: ٣ مؤشرات فوق، بعدهم لوحة الإيراد برسم مساحي،
   وبعدهم لوحتين: تابات بإحصائيات، ونسبة الكاش بأعمدة كثيفة.
   البيانات: dailyStats لآخر ١٤ يوم (١٤ قراءة) + الأصناف للمخزون. */
ERP.register({
  id: 'dashboard', title: 'الرئيسية', perm: 'dashboard', rail: { label: 'الرئيسية', icon: 'home', order: 1 },
  async render(root) {
    const U = ERP.ui;
    const DAY = 864e5;
    const INFO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r=".9"/></svg>';
    const ARROW = up => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6') + '"/></svg>';
    const dlabel = k => { const p = String(k).split('-'); return U.num(+p[2]) + '/' + U.num(+p[1]); };
    const dfull = k => U.date(new Date(String(k) + 'T12:00:00'));

    /* اتجاه التغيير: invert = الزيادة وحشة (مصروفات/مرتجعات) */
    const trend = (now, before, invert) => {
      const a = Number(now) || 0, b = Number(before) || 0;
      if (!b) return a ? { cls: '', up: true, txt: 'جديد' } : { cls: 'flat', txt: 'مفيش حركة' };
      const pct = Math.round(((a - b) / b) * 100);
      if (!pct) return { cls: 'flat', txt: 'زي امبارح' };
      const good = invert ? pct < 0 : pct > 0;
      return { cls: good ? '' : 'down', up: pct > 0, txt: U.num(Math.abs(pct)) + '٪' };
    };
    const chip = (t, cap) => '<span class="v2-chip ' + t.cls + '">' + (t.up != null ? ARROW(t.up) : '') + t.txt + '</span>' +
      (cap ? '<span class="v2-cap">' + cap + '</span>' : '');
    const kpi = (label, value, t, cap) =>
      '<section class="v2-card v2-kpi"><span class="l">' + label + INFO + '</span>' +
      '<b class="v">' + value + '</b><div class="row">' + chip(t, cap) + '</div></section>';

    root.innerHTML = '<div class="erp-page v2-dash">' +
      '<div class="v2-kpis" id="d-kpis">' +
        kpi('مبيعات النهارده', U.money(0), { cls: 'flat', txt: '…' }, 'مقابل امبارح') +
        kpi('عدد الفواتير', U.num(0), { cls: 'flat', txt: '…' }, 'مقابل امبارح') +
        kpi('متوسط الفاتورة', U.money(0), { cls: 'flat', txt: '…' }, 'مقابل امبارح') +
      '</div>' +
      '<section class="v2-card v2-rev">' +
        '<div class="v2-ph">' +
          '<div class="v2-ph-l"><span class="v2-l">إجمالي آخر ٧ أيام' + INFO + '</span>' +
            '<b class="v2-big" id="d-week">' + U.money(0) + '</b></div>' +
          '<div class="v2-ph-r" id="d-week-chip"></div>' +
        '</div>' +
        '<div class="v2-chart" id="d-chart"></div>' +
      '</section>' +
      '<div class="v2-split">' +
        '<section class="v2-card v2-tabs-card">' +
          '<div class="v2-ph"><h3>ملخص اليوم</h3><span class="v2-sub" id="d-tabs-sub"></span></div>' +
          '<div class="v2-tabs" role="tablist" id="d-tabs">' +
            '<button class="v2-tab on" role="tab" data-tab="inv">الفواتير</button>' +
            '<button class="v2-tab" role="tab" data-tab="flow">الحركة</button>' +
            '<button class="v2-tab" role="tab" data-tab="stock">المخزون</button>' +
          '</div>' +
          '<div class="v2-stats" id="d-stats"></div>' +
        '</section>' +
        '<section class="v2-card v2-pay">' +
          '<div class="v2-ph"><h3>نسبة الكاش</h3><span class="v2-sub">من مبيعات آخر ٧ أيام</span></div>' +
          '<div class="v2-pct"><b id="d-pct">—</b><span id="d-pct-chip"></span></div>' +
          '<div class="v2-legend"><span><i></i> كاش</span><span><i class="c2"></i> فودافون كاش</span><span><i class="c3"></i> انستاباي</span></div>' +
          '<div class="v2-bars" id="d-bars"></div>' +
          '<div class="v2-bars-x" id="d-bars-x"></div>' +
        '</section>' +
      '</div>' +
    '</div>';

    /* ---------- البيانات ---------- */
    const today = U.dayKey(), yKey = U.dayKey(new Date(Date.now() - DAY));
    const from = U.dayKey(new Date(Date.now() - 13 * DAY));
    let days = [];
    try { days = await ERP.stats.range(from, today); } catch (e) { days = []; }
    const byId = {}; days.forEach(d => byId[d.id] = d);
    const t = byId[today] || {}, y = byId[yKey] || {};

    const num = v => Number(v) || 0;
    const salesToday = num(t.salesTotal), countToday = num(t.salesCount);
    const salesY = num(y.salesTotal), countY = num(y.salesCount);
    const avg = countToday ? salesToday / countToday : 0;
    const avgY = countY ? salesY / countY : 0;

    /* ---------- المؤشرات ---------- */
    root.querySelector('#d-kpis').innerHTML =
      kpi('مبيعات النهارده', U.money(salesToday), trend(salesToday, salesY), 'مقابل امبارح') +
      kpi('عدد الفواتير', U.num(countToday), trend(countToday, countY), 'مقابل امبارح') +
      kpi('متوسط الفاتورة', U.money(avg), trend(avg, avgY), 'مقابل امبارح');

    /* ---------- آخر ٧ أيام + الرسم ---------- */
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const k = U.dayKey(new Date(Date.now() - i * DAY));
      week.push({ k, label: dlabel(k), full: dfull(k), value: num((byId[k] || {}).salesTotal) });
    }
    const weekTotal = week.reduce((s, p) => s + p.value, 0);
    const prevTotal = (() => {
      let s = 0;
      for (let i = 13; i >= 7; i--) s += num((byId[U.dayKey(new Date(Date.now() - i * DAY))] || {}).salesTotal);
      return s;
    })();
    root.querySelector('#d-week').textContent = U.money(weekTotal);
    const wc = root.querySelector('#d-week-chip');
    if (wc) {
      if (prevTotal) {
        const pct = Math.round(((weekTotal - prevTotal) / prevTotal) * 100);
        wc.innerHTML = chip({ cls: pct >= 0 ? '' : 'down', up: pct >= 0, txt: U.num(Math.abs(pct)) + '٪' }, 'مقابل الأسبوع اللي فات');
      } else {
        wc.innerHTML = '<span class="v2-chip flat">' + (weekTotal ? 'أول أسبوع مسجّل' : 'مفيش مبيعات') + '</span>';
      }
    }
    const chartBox = root.querySelector('#d-chart');
    if (weekTotal > 0) {
      ERP.chart.area(chartBox, week, { series: 'المبيعات' });
    } else {
      chartBox.innerHTML = '<div class="v2-empty"><b>لسه مفيش مبيعات في آخر ٧ أيام</b><span>أول ما تسجّل فاتورة، الرسم البياني هيبدأ يظهر هنا.</span></div>';
    }

    /* ---------- لوحة التابات ---------- */
    let products = [];
    try { products = await ERP.data.list('products'); } catch (e) { products = []; }
    const prodCount = products.length;
    const lowStock = products.filter(p => num(p.stock) <= 2).length;
    const stockValue = products.reduce((s, p) => s + num(p.stock) * num(p.price), 0);
    const expenses = num(t.expensesTotal), returns = num(t.returnsTotal);

    const bar = (ratio, muted) => '<span class="bar' + (muted ? ' muted' : '') + '"><i style="width:' +
      Math.max(2, Math.min(100, Math.round((ratio || 0) * 100))) + '%"></i></span>';
    const stat = (lb, v, cap, ratio, muted) =>
      '<div class="v2-stat">' + bar(ratio, muted) + '<span class="lb">' + lb + '</span><b>' + v + '</b><small>' + cap + '</small></div>';

    const TABS = {
      inv: {
        sub: 'النهارده مقابل امبارح',
        html:
          stat('فواتير النهارده', U.num(countToday), 'امبارح: ' + U.num(countY), countToday / Math.max(1, countToday, countY)) +
          stat('متوسط الفاتورة', U.money(avg), 'امبارح: ' + U.money(avgY), avg / Math.max(1, avg, avgY), true)
      },
      flow: {
        sub: 'مصروفات ومرتجعات النهارده',
        html:
          stat('المصروفات', U.money(expenses), salesToday ? '٪ من مبيعات اليوم: ' + U.num(Math.round(expenses / salesToday * 100)) + '٪' : 'مفيش مبيعات النهارده', salesToday ? expenses / salesToday : 0, true) +
          stat('المرتجعات', U.money(returns), salesToday ? '٪ من مبيعات اليوم: ' + U.num(Math.round(returns / salesToday * 100)) + '٪' : 'مفيش مبيعات النهارده', salesToday ? returns / salesToday : 0, true)
      },
      stock: {
        sub: prodCount ? U.num(prodCount) + ' صنف في المخزن' : 'مفيش أصناف',
        html:
          stat('أصناف قربت تخلص', U.num(lowStock), 'من أصل ' + U.num(prodCount) + ' صنف', prodCount ? lowStock / prodCount : 0, true) +
          stat('قيمة المخزون', U.money(stockValue), 'بسعر البيع', 0, true)
      }
    };
    const paint = id => {
      const box = TABS[id] || TABS.inv;
      root.querySelector('#d-stats').innerHTML = box.html;
      root.querySelector('#d-tabs-sub').textContent = box.sub;
      root.querySelectorAll('#d-tabs .v2-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === id));
    };
    root.querySelectorAll('#d-tabs .v2-tab').forEach(b => b.onclick = () => paint(b.dataset.tab));
    paint('inv');

    /* ---------- نسبة الكاش + الأعمدة ---------- */
    const cash = week.reduce((s, p) => s + num((byId[p.k] || {}).pay_cash), 0);
    const vf = week.reduce((s, p) => s + num((byId[p.k] || {}).pay_vodafone), 0);
    const ip = week.reduce((s, p) => s + num((byId[p.k] || {}).pay_instapay), 0);
    const paid = cash + vf + ip;
    const pctBox = root.querySelector('#d-pct'), pctChip = root.querySelector('#d-pct-chip');
    if (paid > 0) {
      const pct = Math.round(cash / paid * 100);
      pctBox.textContent = U.num(pct) + '٪';
      let prevPct = 0, prevPaid = 0;
      for (let i = 13; i >= 7; i--) {
        const d = byId[U.dayKey(new Date(Date.now() - i * DAY))] || {};
        const p = num(d.pay_cash) + num(d.pay_vodafone) + num(d.pay_instapay);
        prevPaid += p; prevPct += num(d.pay_cash);
      }
      if (prevPaid) {
        const pp = Math.round(prevPct / prevPaid * 100), diff = pct - pp;
        pctChip.innerHTML = chip({ cls: diff >= 0 ? '' : 'down', up: diff >= 0, txt: U.num(Math.abs(diff)) + ' نقطة' }, 'مقابل الأسبوع اللي فات');
      } else {
        pctChip.innerHTML = '<span class="v2-chip flat">أول أسبوع</span>';
      }
    } else {
      pctBox.textContent = '—';
      pctChip.innerHTML = '<span class="v2-chip flat">مفيش تحصيل مسجّل</span>';
    }

    const maxPay = Math.max(1, ...week.map(p => {
      const d = byId[p.k] || {};
      return Math.max(num(d.pay_cash), num(d.pay_vodafone), num(d.pay_instapay));
    }));
    root.querySelector('#d-bars').innerHTML = week.map(p => {
      const d = byId[p.k] || {};
      const h = v => Math.max(2, Math.round((num(v) / maxPay) * 100));
      return '<div class="grp" title="' + p.full + '">' +
        '<i style="height:' + h(d.pay_cash) + '%"></i>' +
        '<i class="c2" style="height:' + h(d.pay_vodafone) + '%"></i>' +
        '<i class="c3" style="height:' + h(d.pay_instapay) + '%"></i></div>';
    }).join('');
    root.querySelector('#d-bars-x').innerHTML = week.map(p => '<span>' + p.label + '</span>').join('');
  }
});
