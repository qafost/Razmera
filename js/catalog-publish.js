/* نشر باقة المتجر: نسخة واحدة بيستخدمها الأدمن والـ ERP.
   المتجر بيقرا باقة واحدة (settings/catalog_N) بدل كل منتج لوحده، فلازم تتحدث بعد أي تعديل
   في المنتجات أو الأقسام أو إعدادات الموقع. بترجع عدد المنتجات. */
(function () {
  window.RZ_CATALOG = {
    async publish(db, fs) {
      const [ps, cs, st, old, os] = await Promise.all([
        fs.getDocs(fs.collection(db, 'products')),
        fs.getDocs(fs.collection(db, 'categories')),
        fs.getDoc(fs.doc(db, 'settings', 'site')),
        fs.getDoc(fs.doc(db, 'settings', 'catalog_0')),
        fs.getDocs(fs.collection(db, 'offers'))
      ]);
      const json = JSON.stringify({
        products: ps.docs.map(d => ({ id: d.id, ...d.data() })),
        categories: cs.docs.map(d => ({ id: d.id, ...d.data() })),
        offers: os.docs.map(d => ({ id: d.id, ...d.data() })),
        settings: st.exists() ? st.data() : {}
      });
      const SIZE = 400000, parts = Math.max(1, Math.ceil(json.length / SIZE)), v = Date.now();
      for (let i = 0; i < parts; i++) {
        await fs.setDoc(fs.doc(db, 'settings', 'catalog_' + i), { parts, v, d: json.slice(i * SIZE, (i + 1) * SIZE) });
      }
      await fs.setDoc(fs.doc(db, 'settings', 'catalog_v'), { v });   // آخر حاجة: المتاجر بتشوف النسخة الجديدة بعد ما الأجزاء تكمل
      const oldParts = old.exists() ? (old.data().parts || 1) : 0;
      for (let i = parts; i < oldParts; i++) await fs.deleteDoc(fs.doc(db, 'settings', 'catalog_' + i));
      return ps.size;
    }
  };
})();
