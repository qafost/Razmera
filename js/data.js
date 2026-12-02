/* ============================================
   RAZMERA — طبقة البيانات
   --------------------------------------------
   الملف ده هو المصدر الوحيد لبيانات الموقع.
   دلوقتي بيرجّع بيانات Placeholder مؤقتة،
   ولما Firebase Firestore يتربط، الدوال دي
   هتقرأ من قاعدة البيانات بدل المصفوفة —
   من غير أي تغيير في باقي الكود.

   البنية الجاهزة للكبر:
   - كل منتج ليه id ثابت (هيبقى هو نفسه document id في Firestore)
   - category: 'lingerie' | 'homeware'
   - السعر بالجنيه المصري كرقم صريح، وoldPrice اختياري للعروض
   - image: null لحد ما توصل صور حقيقية (المكان جاهز في الـ UI)
   ============================================ */

window.RAZMERA_DATA = (function () {
  'use strict';

  /* -------------------------------------------------
     ⚠️ بيانات Placeholder مؤقتة للشكل فقط.
     تتستبدل بالكتالوج الحقيقي من صاحب البراند،
     وبعدها بقراءة مباشرة من Firestore.
     ------------------------------------------------- */
  const PLACEHOLDER_PRODUCTS = [
    {
      id: 'sample-1',
      name: 'طقم ساتان كلاسيك',
      price: 850,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/p1.png',
      tone: 'linear-gradient(160deg,#E6D3C8,#C4A68F)'
    },
    {
      id: 'sample-2',
      name: 'روب حرير بحزام',
      price: 960,
      oldPrice: 1200,
      category: 'lingerie',
      isNew: false,
      bestseller: false,
      discount: 'خصم ٢٠٪',
      image: 'assets/products/p2.png',
      tone: 'linear-gradient(160deg,#E2D8C8,#BBA582)'
    },
    {
      id: 'sample-3',
      name: 'قميص نوم قطن',
      price: 650,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/p3.png',
      tone: 'linear-gradient(160deg,#DCCFC2,#B29C84)'
    },
    {
      id: 'sample-4',
      name: 'طقم دانتيل فاخر',
      price: 1450,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/p4.png',
      tone: 'linear-gradient(160deg,#E8DFD3,#C4B295)'
    },
    {
      id: 'sample-5',
      name: 'طقم سرير قطن مصري',
      price: 2400,
      oldPrice: null,
      category: 'homeware',
      isNew: false,
      bestseller: true,
      discount: null,
      image: 'assets/products/p5.png',
      tone: 'linear-gradient(160deg,#E4D6C9,#B89E86)'
    },
    {
      id: 'sample-6',
      name: 'بيجامة ساتان بياقة',
      price: 1100,
      oldPrice: null,
      category: 'lingerie',
      isNew: false,
      bestseller: true,
      discount: null,
      image: 'assets/products/p6.png',
      tone: 'linear-gradient(160deg,#E7D2C6,#B08D77)'
    },
    {
      id: 'sample-7',
      name: 'مفرش طاولة كتان',
      price: 810,
      oldPrice: 950,
      category: 'homeware',
      isNew: false,
      bestseller: true,
      discount: 'خصم ١٥٪',
      image: 'assets/products/p7.png',
      tone: 'linear-gradient(160deg,#E9E1D3,#BFAE8C)'
    },
    {
      id: 'sample-8',
      name: 'روب قطيفة شتوي',
      price: 1350,
      oldPrice: null,
      category: 'lingerie',
      isNew: false,
      bestseller: true,
      discount: null,
      image: 'assets/products/p8.png',
      tone: 'linear-gradient(160deg,#E3D5CB,#AC927E)'
    }
  ];

  /* واجهة القراءة — نفس الشكل اللي هترجعه Firestore بعدين */
  /* -------------------------------------------------
     الكتالوج الحي: لو فيه منتجات متسجلة في Firestore
     (من لوحة تحكم المتجر) بنقرأها، ولو لأ أو حصل خطأ
     بنرجع للـ Placeholder. النتيجة بتتخزن في الذاكرة
     لمدة تحميل الصفحة بس.
     ------------------------------------------------- */
  let _catalog = null; // null = لسه مش متجرب، [] = فشل أو فاضي

  async function fetchCatalog() {
    if (_catalog !== null) return _catalog;
    try {
      const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
      const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
      const app = appMod.getApps().length
        ? appMod.getApp()
        : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
      const db = fsMod.getFirestore(app);
      const snap = await fsMod.getDocs(fsMod.collection(db, 'products'));
      const live = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(p => !p.hidden);
      _catalog = live.length ? live : [];
    } catch (e) {
      _catalog = [];
    }
    return _catalog;
  }

  async function catalog() {
    const live = await fetchCatalog();
    return live.length ? live : PLACEHOLDER_PRODUCTS;
  }

  async function getNewArrivals() {
    return (await catalog()).filter(p => p.isNew || p.discount).slice(0, 8);
  }

  async function getBestsellers() {
    return (await catalog()).filter(p => p.bestseller).slice(0, 4);
  }

  async function getProducts(filter) {
    const list = await catalog();
    switch (filter) {
      case 'lingerie':   return list.filter(p => p.category === 'lingerie');
      case 'homeware':   return list.filter(p => p.category === 'homeware');
      case 'new':        return list.filter(p => p.isNew);
      case 'bestseller': return list.filter(p => p.bestseller);
      case 'sale':       return list.filter(p => p.oldPrice);
      default:           return list.slice();
    }
  }

  /* بحث بسيط بالاسم — مؤقت لحد ما يتربط بحث فعلي */
  async function searchProducts(q) {
    if (!q || !q.trim()) return [];
    const needle = q.trim();
    return (await catalog()).filter(p =>
      p.name.includes(needle) ||
      (needle === 'لانجري' && p.category === 'lingerie') ||
      (needle.includes('هوم') || needle.includes('بيت')) && p.category === 'homeware'
    );
  }

  async function getProductById(id) {
    return (await catalog()).find(p => p.id === id) || null;
  }

  return { getNewArrivals, getBestsellers, getProducts, searchProducts, getProductById };
})();
