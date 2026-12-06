/* ============================================================
   البيانات — قراءة فقط من نفس كتالوج المتجر على Firestore.
   بنقرا عبر REST (مفتاح العميل العام من إعدادات المتجر)، من غير
   SDK: أسرع على الموبايل ومفيش أي كتابة. لو القراءة فشلت،
   بيرجع كتالوج تجريبي محلي عشان الصفحات تفضل شغالة.
   ============================================================ */
window.RZ = window.RZ || {};

RZ.catalog = (function () {
  'use strict';

  const PROJECT = 'razmera-eg';
  const COLLECTION = 'products';
  const TIMEOUT = 9000;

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

  /* فك قيم Firestore REST لأشكال جافاسكربت عادية */
  function value(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('nullValue' in v) return null;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(value);
    if ('mapValue' in v) return decode(v.mapValue.fields || {});
    return null;
  }
  function decode(fields) {
    const out = {};
    Object.keys(fields || {}).forEach(k => { out[k] = value(fields[k]); });
    return out;
  }

  async function fetchLive() {
    const cfg = window.RAZMERA_FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey) throw new Error('no config');
    const url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT +
      '/databases/(default)/documents/' + COLLECTION +
      '?pageSize=300&key=' + encodeURIComponent(cfg.apiKey);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    let res;
    try {
      res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error('http ' + res.status);
    const data = await res.json();
    return (data.documents || []).map(d => {
      const id = d.name.split('/').pop();
      return Object.assign({ id: id }, decode(d.fields));
    }).filter(p => !p.hidden);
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
