/* وحدة: dashboard (الرئيسية). تقرا dailyStats لليوم والـ٧ أيام اللي فاتت (٨ قراءات بس).
   فيها وصول سريع لأكتر شاشات مستخدمة (فاتورة جديدة، المبيعات، المخزون، العملاء) —
   كل اختصار بيظهر بس لو الشاشة موجودة وعندك صلاحيتها. */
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
      { mod: 'sales', label: 'فاتورة جديدة', desc: 'شاشة البيع', icon: 'cart', forceNew: true, primary: true },
      { mod: 'reports', label: 'المبيعات', desc: 'التقارير', icon: 'chart' },
      { mod: 'inventory', label: 'المخزون', desc: 'المنتجات والكميات', icon: 'box' },
      { mod: 'customers', label: 'العملاء', desc: 'البيانات والنقاط', icon: 'user' }
    ].filter(q => ERP.modules[q.mod] && (!ERP.modules[q.mod].perm || ERP.can(ERP.modules[q.mod].perm)));
    root.innerHTML = '<div class="m-dashboard erp-page"><h2 class="erp-h">أهلًا ' + U.esc(ERP.user.name) + '</h2>' +
      (QUICK.length ? '<div class="m-dashboard-quick">' + QUICK.map(q =>
        '<button class="dq' + (q.primary ? ' primary' : '') + '" data-qmod="' + q.mod + '"' + (q.forceNew ? ' data-qnew="1"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[q.icon] || ICONS.box) + '</svg>' +
        '<span><b>' + q.label + '</b><small>' + q.desc + '</small></span></button>').join('') + '</div>' : '') +
      '<div class="erp-cards" id="d-cards"></div><div class="erp-card"><h3>آخر ٧ أيام</h3><div id="d-week" class="m-dashboard-week"></div></div></div>';
    root.querySelectorAll('[data-qmod]').forEach(b => b.onclick = () => ERP.open(b.dataset.qmod, null, !!b.dataset.qnew));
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
