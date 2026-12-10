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
  /* -------------------------------------------------
     ⚠️ منتجات تجريبية قديمة (Placeholder) — متسابة هنا
     كمرجع بس، ومش بتتعرض في المتجر خلاص.
     ------------------------------------------------- */
  const SAMPLE_PRODUCTS = [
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

  /* -------------------------------------------------
     الكتالوج الحقيقي: ١١ موديل من صور المورّد
     (٥٧ صورة، كل لون له صورته، المنتج = كل ألوان نفس الكود).
     الأسعار لسه مش واصلة، فـ price = null، وأي منتج من غير
     سعر مش بيتعرض في المتجر لحد ما يتحدد سعره.
     ------------------------------------------------- */
  const PLACEHOLDER_PRODUCTS = [
    {
      id: 'rz-4485',
      code: '4485',
      name: 'فستان ساتان طويل بقصة كاول وفتحة جانبية',
      price: 1250,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/4485-01-blue.webp',
      images: [
        'assets/products/4485-01-blue.webp',
        'assets/products/4485-02-navy.webp',
        'assets/products/4485-03-purple.webp',
        'assets/products/4485-04-mauve.webp',
        'assets/products/4485-05-red.webp',
        'assets/products/4485-06-burgundy.webp',
        'assets/products/4485-07-green.webp',
        'assets/products/4485-08-black.webp',
      ],
      tone: 'linear-gradient(160deg,#E9E2D6,#C9B79C)'
    },
    {
      id: 'rz-358',
      code: '358',
      name: 'فستان سواريه ترتر بأكمام ريش ورقبة شيفون',
      price: 2450,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/358-01-burgundy.webp',
      images: [
        'assets/products/358-01-burgundy.webp',
        'assets/products/358-02-green.webp',
        'assets/products/358-03-brown.webp',
        'assets/products/358-04-navy.webp',
        'assets/products/358-05-black.webp',
      ],
      tone: 'linear-gradient(160deg,#E5E0D8,#B9B0A2)'
    },
    {
      id: 'rz-577',
      code: '577',
      name: 'بودي سوت فيش نت مرصّع بشراشيب',
      price: 750,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/577-01-white.webp',
      images: [
        'assets/products/577-01-white.webp',
        'assets/products/577-02-black.webp',
        'assets/products/577-03-red.webp',
        'assets/products/577-05-white-b.webp',
        'assets/products/577-06-black-b.webp',
        'assets/products/577-07-white-c.webp',
      ],
      tone: 'linear-gradient(160deg,#E9E2D6,#C9B79C)'
    },
    {
      id: 'rz-340',
      code: '340',
      name: 'فستان طويل مطبوع بياقة وأكمام قصيرة',
      price: 1650,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/340-01-purple.webp',
      images: [
        'assets/products/340-01-purple.webp',
        'assets/products/340-02-grey.webp',
        'assets/products/340-03-brown.webp',
        'assets/products/340-04-grey-b.webp',
      ],
      tone: 'linear-gradient(160deg,#E5E0D8,#B9B0A2)'
    },
    {
      id: 'rz-4835',
      code: '4835',
      name: 'فستان ساتان بحبات حمرا وتنورة شيفون',
      price: 950,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/4835-01-white.webp',
      images: [
        'assets/products/4835-01-white.webp',
        'assets/products/4835-02-white-b.webp',
        'assets/products/4835-03-white-c.webp',
        'assets/products/4835-04-black.webp',
        'assets/products/4835-05-black-b.webp',
      ],
      tone: 'linear-gradient(160deg,#E9E2D6,#C9B79C)'
    },
    {
      id: 'rz-333',
      code: '333',
      name: 'قميص نوم طويل دانتيل أسود بمطبوع ورد',
      price: 1050,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/333-01.webp',
      images: [
        'assets/products/333-01.webp',
        'assets/products/333-02.webp',
        'assets/products/333-03.webp',
        'assets/products/333-04.webp',
      ],
      tone: 'linear-gradient(160deg,#E5E0D8,#B9B0A2)'
    },
    {
      id: 'rz-533',
      code: '533',
      name: 'فستان قصير تول منقّط بريش على الأكتاف',
      price: 850,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/533-01.webp',
      images: [
        'assets/products/533-01.webp',
        'assets/products/533-02.webp',
        'assets/products/533-03.webp',
        'assets/products/533-04.webp',
        'assets/products/533-05.webp',
        'assets/products/533-06.webp',
        'assets/products/533-07.webp',
        'assets/products/533-08.webp',
        'assets/products/533-09.webp',
        'assets/products/533-10.webp',
        'assets/products/533-11.webp',
        'assets/products/533-12.webp',
      ],
      tone: 'linear-gradient(160deg,#E9E2D6,#C9B79C)'
    },
    {
      id: 'rz-429',
      code: '429',
      name: 'بودي سوت شبكة كريستال',
      price: 700,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/429-01-nude.webp',
      images: [
        'assets/products/429-01-nude.webp',
        'assets/products/429-02-nude-b.webp',
        'assets/products/429-03-silver.webp',
        'assets/products/429-04-silver-b.webp',
        'assets/products/429-05-silver.webp',
      ],
      tone: 'linear-gradient(160deg,#E5E0D8,#B9B0A2)'
    },
    {
      id: 'rz-4910',
      code: '4910',
      name: 'فستان شيفون طويل بأكمام واسعة ومطبوع ورد',
      price: 1950,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/4910-01-pink.webp',
      images: [
        'assets/products/4910-01-pink.webp',
        'assets/products/4910-02-cream.webp',
        'assets/products/4910-03-cream-b.webp',
        'assets/products/4910-04-cream-c.webp',
      ],
      tone: 'linear-gradient(160deg,#E9E2D6,#C9B79C)'
    },
    {
      id: 'rz-309',
      code: '309',
      name: 'فستان طويل بأكمام شيفون منقوشة على شكل أصداف',
      price: 2200,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: 'assets/products/309-01-navy.webp',
      images: [
        'assets/products/309-01-navy.webp',
        'assets/products/309-02-olive.webp',
        'assets/products/309-03-navy-b.webp',
        'assets/products/309-04-purple.webp',
      ],
      tone: 'linear-gradient(160deg,#E5E0D8,#B9B0A2)'
    }
  ];

  /* واجهة القراءة — نفس الشكل اللي هترجعه Firestore بعدين */
  /* -------------------------------------------------
     الكتالوج الحي: لو فيه منتجات متسجلة في Firestore
     (من لوحة تحكم المتجر) بنقرأها، ولو لأ أو حصل خطأ
     بنرجع للـ Placeholder. النتيجة بتتخزن في الذاكرة
     لمدة تحميل الصفحة بس.
     ------------------------------------------------- */
  /* كاش على الجهاز ١٥ دقيقة: كل صفحة كانت بتقرا المنتجات والأقسام
     والإعدادات وصور الهيرو من Firestore من الأول، وده بيستهلك
     الحصة المجانية بسرعة مع زيارات كتير. الأدمن مش بيستخدم الكاش. */
  const CACHE_MS = 15 * 60 * 1000;   // للصور بس (الهيرو)
  const CACHE_ON = !/admin/i.test(location.pathname);
  /* المنتجات والأقسام والإعدادات بتتخزن مع رقم نسخة، وكل صفحة بتسأل
     مستند صغير (settings/catalog_v = قراءة واحدة) — لو الرقم اتغير بتجيب
     الجديد فورًا. السؤال بيتكرر بحد أقصى كل ٢٠ ثانية بين الصفحات. */
  const VER_MS = 20 * 1000;
  function cacheGet(key, ver) {
    if (!CACHE_ON) return null;
    try {
      const o = JSON.parse(localStorage.getItem('rz_c_' + key));
      if (!o) return null;
      if (key.startsWith('media_')) return Date.now() - o.t < CACHE_MS ? o.v : null;
      if (ver === undefined) return o.v;            // مقدرناش نسأل (أوفلاين): الأحدث المتاح
      return ver && o.ver === ver ? o.v : null;      // null = مفيش باقة منشورة، يبقى من غير كاش
    } catch (e) { return null; }
  }
  function cacheSet(key, v, ver) {
    if (!CACHE_ON) return;
    try { localStorage.setItem('rz_c_' + key, JSON.stringify({ t: Date.now(), v, ver: ver || null })); } catch (e) { /* التخزين ممتلي */ }
  }
  let _verP = null;
  function getVersion() {
    if (!CACHE_ON) return Promise.resolve(null);
    if (_verP) return _verP;
    _verP = (async () => {
      try {
        const last = JSON.parse(localStorage.getItem('rz_c_ver'));
        if (last && Date.now() - last.t < VER_MS) return last.v;
      } catch (e) { /* نسأل */ }
      try {
        const { db, fs } = await getDb();
        const snap = await withTimeout(fs.getDoc(fs.doc(db, 'settings', 'catalog_v')), 6000);
        const v = snap.exists() ? String(snap.data().v) : null;
        try { localStorage.setItem('rz_c_ver', JSON.stringify({ t: Date.now(), v })); } catch (e) {}
        return v;
      } catch (e) { return undefined; }
    })();
    return _verP;
  }

  /* الباقة: الأدمن بينشر المنتجات والأقسام والإعدادات في مستند واحد
     أو كذا جزء (settings/catalog_0..n) فالزيارة الأولى بتقرا ٣-٤ مستندات
     بدل ٤٠+. لو الباقة مش موجودة أو ناقصة بنرجع للقراءة القديمة. */
  let _bundleP = null;
  function loadBundle() {
    if (_bundleP) return _bundleP;
    _bundleP = (async () => {
      try {
        const { db, fs } = await getDb();
        const get = i => withTimeout(fs.getDoc(fs.doc(db, 'settings', 'catalog_' + i)), 9000);
        const first = await get(0);
        if (!first.exists()) return null;
        const f = first.data();
        const docs = [f];
        if (f.parts > 1) {
          const rest = await Promise.all(Array.from({ length: f.parts - 1 }, (_, i) => get(i + 1)));
          for (const sn of rest) { if (!sn.exists()) return null; docs.push(sn.data()); }
        }
        if (docs.some(d => d.v !== f.v)) return null; // نشر شغال في نفس اللحظة
        const out = JSON.parse(docs.map(d => d.d).join(''));
        out.__v = String(f.v);
        return out;
      } catch (e) { return null; }
    })();
    return _bundleP;
  }

  let _catalog = null; // null = لسه مش متجرب، [] = فشل أو فاضي
  let _offers = [];    // عروض الـ ERP (من الباقة)، بتتفلتر بالتاريخ وقت العرض

  /* عرض فعّال لمنتج: نفس منطق الـ ERP (منتج أو قسم، بين startsAt و endsAt شامل يوم النهاية) */
  function offerPctFor(p, offers, now) {
    now = now || Date.now();
    /* لو أكتر من عرض فعّال على نفس المنتج: بناخد الأعمق خصمًا (نفس قاعدة الـ ERP) */
    let best = 0;
    (offers || []).forEach(o => {
      if (!o || o.active === false || !(Number(o.pct) > 0)) return;
      if (o.startsAt && now < o.startsAt) return;
      if (o.endsAt && now > o.endsAt + 864e5) return;
      if ((o.scope === 'product' && o.targetId === p.id) || (o.scope === 'category' && o.targetId === p.category)) best = Math.max(best, Math.min(90, Number(o.pct)));
    });
    return best;
  }
  function priceWithPct(price, pct) { return Math.round(Number(price) * (1 - pct / 100) * 100) / 100; }
  function withOffer(p) {
    const pct = offerPctFor(p, _offers);
    if (!pct || typeof p.price !== 'number') return p;
    return Object.assign({}, p, { price: priceWithPct(p.price, pct), oldPrice: p.price, offerPct: pct, offerRaw: { price: p.price, oldPrice: p.oldPrice } });
  }

  async function fetchCatalog() {
    if (_catalog !== null) return _catalog;
    const ver = await getVersion();
    const hit = cacheGet('catalog', ver);
    if (hit) { _catalog = hit; _offers = cacheGet('offers', ver) || []; return _catalog; }
    const bun = await loadBundle();
    if (bun && Array.isArray(bun.products) && bun.products.length) {
      _catalog = bun.products.filter(p => !p.hidden);
      _offers = Array.isArray(bun.offers) ? bun.offers : [];
      if (_catalog.length) { cacheSet('catalog', _catalog, bun.__v); cacheSet('offers', _offers, bun.__v); return _catalog; }
    }
    try {
      const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
      const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
      const app = appMod.getApps().length
        ? appMod.getApp()
        : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
      const db = fsMod.getFirestore(app);
      const snap = await withTimeout(fsMod.getDocs(fsMod.collection(db, 'products')), 8000);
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
    return live.length ? live.map(withOffer) : PLACEHOLDER_PRODUCTS.filter(p => typeof p.price === 'number');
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

  /* -------------------------------------------------
     محتوى الموقع + الأقسام + المود
     ---------------------------------------------
     بتتسجل من لوحة التحكم في Firestore:
       settings/site   → النصوص والإعدادات والمود النشط
       categories/{id} → أقسام المتجر
       media/{key}     → صور الهيرو (مضغوطة data URL)
     لو القاعدة فاضية أو حصل خطأ، بنرجع للافتراضي
     اللي تحت — المتجر يفضل شغال زي ما هو.
     ------------------------------------------------- */
  const DEFAULT_SETTINGS = {
    announce: ['توصيل لكل المحافظات', 'الدفع عند الاستلام', 'تغليف سري'],
    heroCaption: 'مجموعة الموسم الجديدة',
    heroCta: 'تسوّقي الآن ←',
    heroMain: null, heroTile1: null, heroTile2: null,
    bannerTitle: 'قطع تُقتنى',
    bannerText: 'خامات مختارة وتفاصيل مدروسة، من أول غرزة لآخر تغليف.',
    bannerCta: 'اكتشفي قصة رازميرا',
    secNew: 'وصل حديثًا',
    secCats: 'تسوّقي حسب القسم',
    secBest: 'الأكثر مبيعًا',
    footerTagline: 'صُنع بحب في القاهرة',
    promises: ['تغليف سري', 'توصيل لكل المحافظات', 'الدفع عند الاستلام'],
    whatsapp: (window.RAZMERA_WHATSAPP || {}).storeNumber || '201550218946',
    deliveryFee: 100,
    theme: 'default',
    /* خانات فاضية لحد ما بيانات المتجر الحقيقية توصل — مفيش نص مخترع */
    sizeChart: null,        /* { head: ['المقاس','الصدر','الوسط','الأرداف'], rows: [['S','80','62','88']] } */
    shippingNote: null,     /* نص مدة التوصيل لكل محافظة */
    payMethods: null,       /* ['الدفع عند الاستلام', ...] */
    returnsNote: null,      /* ملخص سياسة الاستبدال والاسترجاع */
    collectionName: null,   /* اسم المجموعة */
    collectionLine: null    /* سطر واحد عن المجموعة */
  };

  const DEFAULT_CATEGORIES = [
    { id: 'lingerie', name: 'لانجري', subtitle: 'قطع ناعمة بتفاصيل فاخرة', order: 1, hidden: false, image: null },
    { id: 'homeware', name: 'هوم وير', subtitle: 'لمسة دفء لبيتك', order: 2, hidden: false, image: null }
  ];

  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms || 4000))]);
  let _db = null;
  function getDb() { return withTimeout(_getDb(), 6000); }
  async function _getDb() {
    if (_db) return _db;
    const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const app = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
    _db = { db: fsMod.getFirestore(app), fs: fsMod };
    return _db;
  }

  let _settings = null;
  async function getSiteSettings() {
    if (_settings) return _settings;
    _settings = { ...DEFAULT_SETTINGS };
    const ver = await getVersion();
    const hit = cacheGet('settings', ver);
    if (hit) { Object.assign(_settings, hit); return _settings; }
    const bun = await loadBundle();
    if (bun && bun.settings) {
      const d = bun.settings;
      for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (d[k] !== undefined && d[k] !== null && d[k] !== '') _settings[k] = d[k];
      }
      if (Array.isArray(d.announce) && d.announce.some(x => x && x.trim())) _settings.announce = d.announce;
      cacheSet('settings', _settings, bun.__v);
      return _settings;
    }
    try {
      const { db, fs } = await getDb();
      const snap = await withTimeout(fs.getDoc(fs.doc(db, 'settings', 'site')));
      if (snap.exists()) {
        const d = snap.data();
        for (const k of Object.keys(DEFAULT_SETTINGS)) {
          if (d[k] !== undefined && d[k] !== null && d[k] !== '') _settings[k] = d[k];
        }
        if (Array.isArray(d.announce) && d.announce.some(x => x && x.trim())) {
          _settings.announce = d.announce;
        }
      }
    } catch (e) { /* الافتراضي شغال */ }
    return _settings;
  }

  let _categories = null;
  async function getCategories() {
    if (_categories) return _categories;
    _categories = DEFAULT_CATEGORIES;
    const ver = await getVersion();
    const hit = cacheGet('categories', ver);
    if (hit) { _categories = hit; return _categories; }
    const bun = await loadBundle();
    if (bun && Array.isArray(bun.categories) && bun.categories.length) {
      const live = bun.categories.filter(c => !c.hidden).sort((a, b) => (a.order || 99) - (b.order || 99));
      if (live.length) { _categories = live; cacheSet('categories', live, bun.__v); return _categories; }
    }
    try {
      const { db, fs } = await getDb();
      const snap = await withTimeout(fs.getDocs(fs.collection(db, 'categories')));
      const live = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(c => !c.hidden)
        .sort((a, b) => (a.order || 99) - (b.order || 99));
      if (live.length) { _categories = live; }
    } catch (e) { /* الافتراضي شغال */ }
    return _categories;
  }

  async function categoryName(id) {
    const c = (await getCategories()).find(x => x.id === id);
    return c ? c.name : (DEFAULT_CATEGORIES.find(x => x.id === id) || {}).name || '';
  }

  const _mediaCache = {};
  async function getMedia(key) {
    if (!key) return null;
    if (key in _mediaCache) return _mediaCache[key];
    let data = cacheGet('media_' + key);
    if (data) { _mediaCache[key] = data; return data; }
    try {
      const { db, fs } = await getDb();
      const snap = await withTimeout(fs.getDoc(fs.doc(db, 'media', key)), 8000);
      if (snap.exists()) { data = snap.data().data || null; if (data) cacheSet('media_' + key, data); }
    } catch (e) { /* مفيش صورة */ }
    _mediaCache[key] = data;
    return data;
  }

  return {
    getNewArrivals, getBestsellers, getProducts, searchProducts, getProductById,
    getSiteSettings, getCategories, categoryName, getMedia,
    offerPctFor, priceWithPct,
    DEFAULT_SETTINGS, DEFAULT_CATEGORIES
  };
})();
