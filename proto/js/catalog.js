/* ============================================================
   البيانات — قراءة فقط من نفس كتالوج المتجر (Firestore).
   مفيش أي كتابة، ومفيش تعديل على بيانات حد.
   لو النت واقف أو القراءة فشلت، بيرجع لكتالوج تجريبي محلي
   عشان النموذج يفضل شغال.
   ============================================================ */
window.RZ = window.RZ || {};

RZ.catalog = (function () {
  'use strict';

  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
  const TIMEOUT = 7000;

  /* كتالوج احتياطي — نفس شكل حقول المنتج الحقيقي */
  const FALLBACK = [
    { id: 'p1', name: 'طقم ساتان كلاسيك', price: 850, category: 'lingerie', image: '../assets/products/p1.png', isNew: true, code: '1001' },
    { id: 'p2', name: 'روب حرير بحزام', price: 960, oldPrice: 1200, category: 'lingerie', image: '../assets/products/p2.png', code: '1002' },
    { id: 'p3', name: 'موديل قطيفة', price: 350, category: 'lingerie', image: '../assets/products/p3.png', code: '1003' },
    { id: 'p4', name: 'قميص نوم قطني', price: 650, category: 'lingerie', image: '../assets/products/p4.png', code: '1004' },
    { id: 'p5', name: 'مفارش طاولة كتان', price: 810, category: 'homeware', image: '../assets/products/p5.png', code: '1005' },
    { id: 'p6', name: 'طقم دانتيل فاخر', price: 1450, category: 'lingerie', image: '../assets/products/p6.png', code: '1006' }
  ];

  let cache = null;

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  }

  async function fetchLive() {
    const cfg = window.RAZMERA_FIREBASE_CONFIG;
    if (!cfg) throw new Error('no config');
    const appMod = await import(SDK + '/firebase-app.js');
    const fsMod = await import(SDK + '/firebase-firestore.js');
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
    const db = fsMod.getFirestore(app);
    const snap = await withTimeout(fsMod.getDocs(fsMod.collection(db, 'products')), TIMEOUT);
    return snap.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(p => !p.hidden);
  }

  async function list() {
    if (cache) return cache;
    try {
      const live = await fetchLive();
      cache = live.length ? live : FALLBACK;
    } catch (e) {
      cache = FALLBACK;
    }
    return cache;
  }

  async function get(id) {
    const all = await list();
    return all.find(p => String(p.id) === String(id)) || null;
  }

  async function byCategory(cat) {
    const all = await list();
    if (!cat || cat === 'all') return all;
    if (cat === 'new') return all.filter(p => p.isNew || p.discount);
    if (cat === 'sale') return all.filter(p => p.oldPrice || p.discount);
    return all.filter(p => p.category === cat);
  }

  return { list, get, byCategory, FALLBACK };
})();
