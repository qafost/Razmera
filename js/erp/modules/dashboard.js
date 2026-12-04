/* وحدة: dashboard (الرئيسية). تقرا dailyStats لليوم والـ٧ أيام اللي فاتت (٨ قراءات بس). */
ERP.register({
  id: 'dashboard', title: 'الرئيسية', perm: 'dashboard', rail: { label: 'الرئيسية', icon: 'home', order: 1 },
  async render(root) {
    const U = ERP.ui;
    root.innerHTML = '<div class="m-dashboard erp-page"><h2 class="erp-h">أهلًا ' + U.esc(ERP.user.name) + '</h2><div class="erp-cards" id="d-cards"></div><div class="erp-card"><h3>آخر ٧ أيام</h3><div id="d-week" class="m-dashboard-week"></div></div></div>';
    const today = U.dayKey(), from = U.dayKey(new Date(Date.now() - 6 * 864e5));
    let days = [];
    try { days = await ERP.stats.range(from, today); } catch (e) { /* مفيش صلاحية أو مفيش بيانات */ }
    const t = days.find(d => d.id === today) || {};
    const card = (l, v) => '<div class="erp-stat"><span>' + l + '</span><b>' + v + '</b></div>';
    root.querySelector('#d-cards').innerHTML =
      card('مبيعات النهارده', U.money(t.salesTotal)) + card('عدد الفواتير', U.num(t.salesCount)) +
      card('مصروفات النهارده', U.money(t.expensesTotal)) + card('مرتجعات', U.money(t.returnsTotal));
    const max = Math.max(1, ...days.map(d => d.salesTotal || 0));
    root.querySelector('#d-week').innerHTML = days.length ? days.map(d => '<div class="bar"><i style="height:' + Math.round(((d.salesTotal || 0) / max) * 100) + '%"></i><span>' + d.id.slice(5) + '</span><small>' + U.num(d.salesTotal || 0) + '</small></div>').join('') : '<p class="erp-muted">لسه مفيش مبيعات مسجّلة.</p>';
  }
});
