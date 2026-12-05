/* بيانات تجريبية للوضع ?demo بس (في الذاكرة). مفيش حاجة منها بتروح Firestore. */
ERP.seedDemo = function () {
  const m = ERP.data._mem, put = (c, id, d) => { (m[c] = m[c] || new Map()).set(id, Object.assign({ id }, d)); };
  [['1001', 'طقم ساتان كلاسيك', 850, 8], ['1002', 'روب حرير بحزام', 960, 3], ['1003', 'قميص نوم قطن', 650, 12], ['1005', 'طقم سرير قطن مصري', 1450, 0]]
    .forEach(([id, name, price, stock]) => put('products', id, { name, price, stock, code: id }));
  /* صور ومقاسات للعرض التجريبي بس (البوستات والمعاينات محتاجة منتج كامل) */
  const DEMO_EXTRA = {
    '1001': { image: 'assets/products/p1.png', category: 'أطقم', oldPrice: 1050, sizes: ['S', 'M', 'L'], colors: ['شمبانيا', 'أسود'], desc: 'ساتان واقع تقيل، بيتكوي بسهولة، والقصة واسعة شوية على الجسم.',
      variants: [{ key: 'S', label: 'S / شمبانيا', stock: 2 }, { key: 'M', label: 'M / شمبانيا', stock: 3 }, { key: 'L', label: 'L / أسود', stock: 3 }] },
    '1002': { image: 'assets/products/p2.png', category: 'روب', sizes: ['M', 'L'], colors: ['بيج'], desc: 'حرير بارد على الجسم، بحزام وسيور.',
      variants: [{ key: 'M', label: 'M / بيج', stock: 2 }, { key: 'L', label: 'L / بيج', stock: 1 }] },
    '1003': { image: 'assets/products/p3.png', category: 'قمصان نوم', sizes: ['S', 'M', 'L'], colors: ['أبيض', 'لبني'], desc: 'قطن مصري ١٠٠٪، مريح للنوم وللبيت.',
      variants: [{ key: 'S', label: 'S / أبيض', stock: 4 }, { key: 'M', label: 'M / أبيض', stock: 5 }, { key: 'L', label: 'L / لبني', stock: 3 }] },
    '1005': { image: 'assets/products/p4.png', category: 'مفروشات', desc: 'قطن مصري، غطا وملاءة وكيسين مخدة.' }
  };
  Object.keys(DEMO_EXTRA).forEach(id => { const m0 = ERP.data._mem.products.get(id); if (m0) Object.assign(m0, DEMO_EXTRA[id]); });
  put('categories', 'أطقم', { name: 'أطقم' }); put('categories', 'روب', { name: 'روب' });
  put('categories', 'قمصان نوم', { name: 'قمصان نوم' }); put('categories', 'مفروشات', { name: 'مفروشات' });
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
  /* مشتريات وأوامر شراء للعرض التجريبي بس */
  const day = n => Date.now() - n * 864e5;
  const P = [
    { id: 'pu1', no: 1, kind: 'invoice', supplierId: 's1', supplierName: 'مصنع النيل للملابس الداخلية', total: 4500, paid: 2000, box: 'main', createdAt: day(3), notes: 'دفعة مقدمة ٢٠٠٠',
      lines: [{ id: '1001', name: 'طقم ساتان كلاسيك', variant: 'M', qty: 4, cost: 700, total: 2800 }, { id: '1002', name: 'روب حرير بحزام', variant: 'L', qty: 2, cost: 850, total: 1700 }] },
    { id: 'pu2', no: 2, kind: 'invoice', supplierId: 's2', supplierName: 'الأمل للأقمشة', total: 1860, paid: 1860, box: 'main', createdAt: day(9),
      lines: [{ id: '1003', name: 'قميص نوم قطن', variant: 'S', qty: 3, cost: 620, total: 1860 }] },
    { id: 'pu3', no: 1, kind: 'return', supplierId: 's1', supplierName: 'مصنع النيل للملابس الداخلية', total: 700, paid: 0, box: 'main', createdAt: day(1), notes: 'قطعة فيها عيب خياطة',
      lines: [{ id: '1001', name: 'طقم ساتان كلاسيك', variant: 'M', qty: 1, cost: 700, total: 700 }] }
  ];
  P.forEach(d => put('purchases', d.id, d));
  put('purchaseOrders', 'po1', { no: 1, status: 'open', supplierId: 's2', supplierName: 'الأمل للأقمشة', total: 3100, createdAt: day(2),
    lines: [{ id: '1003', name: 'قميص نوم قطن', variant: 'M', qty: 5, cost: 620, total: 3100 }] });
  put('purchaseOrders', 'po2', { no: 2, status: 'received', supplierId: 's1', supplierName: 'مصنع النيل للملابس الداخلية', total: 1700, createdAt: day(12),
    lines: [{ id: '1002', name: 'روب حرير بحزام', variant: 'L', qty: 2, cost: 850, total: 1700 }] });
};
