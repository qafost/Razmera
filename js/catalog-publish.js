/* نشر باقة المتجر: نسخة واحدة بيستخدمها الأدمن والـ ERP.
   المتجر بيقرا باقة واحدة (settings/catalog_N) بدل كل منتج لوحده، فلازم تتحدث بعد أي تعديل
   في المنتجات أو الأقسام أو إعدادات الموقع. بترجع عدد المنتجات.

   حارس النشر: المخزون بيوصل للمتجر من الباقة، فأي منتج مخزونه صفر أو بالسالب بيظهر
   «نفد المخزون». عشان نشر غلط ما يفضّيش المتجر من غير ما حد ياخد باله، النشر بيتوقف
   وبيطلب تأكيد لو ٣ منتجات أو أكتر هيظهروا ناقصين (أو لو كل المتجر هينقص). */
(function () {
  const OUT_WARN = 3;   // أكتر من كده مش «شوية»

  /* المنتج ناقص لما كل المقاسات صفر، أو مخزونه صفر/سالب لو مفيش مقاسات */
  function soldOut(p) {
    const vs = Array.isArray(p.variants) ? p.variants.filter(v => v && (v.key != null || v.label)) : [];
    if (vs.length) return vs.every(v => (Number(v.stock) || 0) <= 0);
    return typeof p.stock === 'number' && p.stock <= 0;
  }
  function stockOf(p) {
    const vs = Array.isArray(p.variants) ? p.variants.filter(v => v && (v.key != null || v.label)) : [];
    if (vs.length) return vs.reduce((a, v) => a + (Number(v.stock) || 0), 0);
    return typeof p.stock === 'number' ? p.stock : null;
  }

  window.RZ_CATALOG = {
    async publish(db, fs, opts) {
      opts = opts || {};
      const [ps, cs, st, old, os] = await Promise.all([
        fs.getDocs(fs.collection(db, 'products')),
        fs.getDocs(fs.collection(db, 'categories')),
        fs.getDoc(fs.doc(db, 'settings', 'site')),
        fs.getDoc(fs.doc(db, 'settings', 'catalog_0')),
        fs.getDocs(fs.collection(db, 'offers'))
      ]);
      const products = ps.docs.map(d => ({ id: d.id, ...d.data() }));

      /* حارس: كام منتج هيظهر ناقص في المتجر بعد النشر ده؟ */
      const out = products.filter(p => !p.hidden && soldOut(p));
      const neg = out.filter(p => { const s = stockOf(p); return s != null && s < 0; });
      const wouldEmpty = products.length > 0 && out.length === products.length;
      if (!opts.confirmed && out.length > 0 && (out.length >= OUT_WARN || wouldEmpty)) {
        const names = out.slice(0, 6).map(p => '«' + (p.name || p.id) + '»' + (stockOf(p) != null ? ' (' + stockOf(p) + ')' : '')).join('، ');
        return {
          needConfirm: true, outCount: out.length, negCount: neg.length, total: products.length,
          message: 'النشر هيخلي ' + out.length + ' منتج من ' + products.length + ' يظهروا «نفد المخزون» في المتجر: ' +
            names + (out.length > 6 ? ' وغيرهم' : '') + '.' +
            (neg.length ? ' منهم ' + neg.length + ' مخزونهم بالسالب — يعني غالبًا أرقام المخزون محتاجة تتظبط الأول.' : '') +
            ' تنشر برضه؟'
        };
      }

      const json = JSON.stringify({
        products,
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
      return { published: true, products: ps.size, outCount: out.length };
    }
  };
})();
