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
  for (let i = 6; i >= 0; i--) put('dailyStats', ERP.ui.dayKey(new Date(Date.now() - i * 864e5)), { salesTotal: 1200 + i * 310, salesCount: 3 + i, expensesTotal: 150 * (i % 3), returnsTotal: 0 });
};
