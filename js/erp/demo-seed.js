/* بيانات تجريبية للوضع ?demo بس (في الذاكرة). مفيش حاجة منها بتروح Firestore. */
ERP.seedDemo = function () {
  const m = ERP.data._mem, put = (c, id, d) => { (m[c] = m[c] || new Map()).set(id, Object.assign({ id }, d)); };
  [['1001', 'طقم ساتان كلاسيك', 850, 8], ['1002', 'روب حرير بحزام', 960, 3], ['1003', 'قميص نوم قطن', 650, 12], ['1005', 'طقم سرير قطن مصري', 1450, 0]]
    .forEach(([id, name, price, stock]) => put('products', id, { name, price, stock, code: id }));
  put('staff', 'cashier@example.com', { name: 'كاشير تجريبي', role: 'cashier', active: true });
  put('customers', 'c1', { name: 'عميلة تجريبية', phone: '01000000001', type: 'retail', points: 12, totalSpent: 2400, tags: ['VIP'], notes: '', lastPurchaseAt: Date.now() - 5 * 864e5 });
  put('customers', 'c2', { name: 'محل جملة تجريبي', phone: '01000000002', type: 'wholesale', points: 0, totalSpent: 9000, tags: [], notes: '', lastPurchaseAt: Date.now() - 80 * 864e5 });
  put('coupons', 'RAZ10', { code: 'RAZ10', kind: 'pct', value: 10, minSubtotal: 500, uses: 0, active: true });
  const today = ERP.ui.dayKey();
  /* أيام مش متساوية: فيه يوم قوي، ويوم ضعيف، ويوم مرتجع، ويوم مصروف كبير */
  const D = [
    { s: 1840, c: 6, e: 120, r: 0, cash: 900, vf: 640, ip: 300 },
    { s: 950, c: 4, e: 0, r: 120, cash: 600, vf: 200, ip: 150 },
    { s: 2310, c: 8, e: 300, r: 0, cash: 1400, vf: 610, ip: 300 },
    { s: 1620, c: 5, e: 90, r: 0, cash: 820, vf: 500, ip: 300 },
    { s: 1180, c: 3, e: 200, r: 60, cash: 700, vf: 280, ip: 200 },
    { s: 2650, c: 9, e: 0, r: 0, cash: 1500, vf: 700, ip: 450 },
    { s: 2920, c: 10, e: 180, r: 0, cash: 1700, vf: 800, ip: 420 }
  ];
  for (let i = 6; i >= 0; i--) {
    const d = D[6 - i];
    put('dailyStats', ERP.ui.dayKey(new Date(Date.now() - i * 864e5)),
      { salesTotal: d.s, salesCount: d.c, expensesTotal: d.e, returnsTotal: d.r, pay_cash: d.cash, pay_vodafone: d.vf, pay_instapay: d.ip });
  }
};
