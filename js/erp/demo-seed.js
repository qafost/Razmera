/* بيانات تجريبية للوضع ?demo بس (في الذاكرة). مفيش حاجة منها بتروح Firestore. */
ERP.seedDemo = function () {
  const m = ERP.data._mem, put = (c, id, d) => { (m[c] = m[c] || new Map()).set(id, Object.assign({ id }, d)); };
  [['1001', 'طقم ساتان كلاسيك', 850, 8], ['1002', 'روب حرير بحزام', 960, 3], ['1003', 'قميص نوم قطن', 650, 12], ['1005', 'طقم سرير قطن مصري', 1450, 0]]
    .forEach(([id, name, price, stock]) => put('products', id, { name, price, stock, code: id }));
  put('staff', 'cashier@example.com', { name: 'كاشير تجريبي', role: 'cashier', active: true });
  const today = ERP.ui.dayKey();
  for (let i = 6; i >= 0; i--) put('dailyStats', ERP.ui.dayKey(new Date(Date.now() - i * 864e5)), { salesTotal: 1200 + i * 310, salesCount: 3 + i, expensesTotal: 150 * (i % 3), returnsTotal: 0 });
};
