/* ============================================================
   وحدة: reports  (التقارير)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: قراءة بس: dailyStats, sales, costs, products
   العقد: مبيعات يومي/أسبوعي/شهري برسم، أكتر المنتجات مبيعًا والراكدة، ربحية المنتج والقسم (للمالك والمحاسب بس: perm profit.view)، تقرير مخزون، تصدير CSV. تقرا dailyStats مش الفواتير.
   ============================================================ */
ERP.register({
  id: 'reports', title: "التقارير", perm: 'reports', rail: { label: "تقارير", icon: 'chart', order: 60 },
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>التقارير</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
