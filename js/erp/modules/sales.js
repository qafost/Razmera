/* ============================================================
   وحدة: sales  (فاتورة مبيعات)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: sales, customers(read), products(read; stock via ERP.api.inventory), dailyStats(write)
   العقد: شاشة الفاتورة (Trade-style) كما في erp-demo.html: بحث/باركود، جدول، لوحة جانبية، إجمالي. تحفظ في sales/{id} برقم من nextNo("sales"). عند الحفظ: batch واحد = sale + خصم مخزون (products.stock inc سالب) + stockMoves + ERP.stats.add + نقاط العميلة + حركة الخزنة. تطلق ERP.events.emit("sale:saved").
   ============================================================ */
ERP.register({
  id: 'sales', title: "فاتورة مبيعات", perm: 'sales', rail: { label: "مبيعات", icon: 'cart', order: 10 }, bar: [{ label: "فاتورة مبيعات", order: 10 }], multi: true,
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>فاتورة مبيعات</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
