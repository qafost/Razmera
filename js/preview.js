/* ============================================
   RAZMERA — بيانات مشتركة لصفحات الاتجاهات (a/b/c)
   بتقرا نفس الكاتالوج الحقيقي من Firestore، مفيش أي بيانات مخترعة
   ============================================ */
'use strict';
(function () {
  var FALLBACK = '../assets/placeholder.svg';
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return Number(n || 0).toLocaleString('en-US') + ' ج.م'; }
  function abs(u) {
    u = String(u || '');
    if (!u) return FALLBACK;
    if (/^(data:|https?:|\/)/i.test(u)) return u;
    return '../' + u.replace(/^\.\//, '');
  }
  function pic(p) { return abs((p.images && p.images[0]) ? p.images[0] : p.image); }

  async function load() {
    var D = window.DATA || window.RAZMERA_DATA;
    var out = { products: [], settings: {} };
    try { out.settings = await D.getSiteSettings(); } catch (e) { out.settings = {}; }
    try {
      var list = await D.getProducts('all');
      out.products = (list || []).filter(function (p) { return p && p.name && Number(p.price) > 0; }).slice(0, 10);
    } catch (e) { out.products = []; }
    return out;
  }

  var NAV = [
    ['../index.html', 'الرئيسية', '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-9z"/>'],
    ['../index.html#store', 'المتجر', '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'],
    ['../favorites.html', 'المفضلة', '<path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/>'],
    ['../cart.html', 'السلة', '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'],
    ['../account.html', 'حسابي', '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>']
  ];
  function nav(active) {
    return '<nav class="pnav" aria-label="التنقل">' + NAV.map(function (n, i) {
      return '<a href="' + n[0] + '"' + (i === active ? ' class="on"' : '') + '><svg viewBox="0 0 24 24">' + n[2] + '</svg><span>' + n[1] + '</span></a>';
    }).join('') + '</nav>';
  }
  function header() {
    return '<header class="phead"><a class="mark" href="../index.html" aria-label="RAZMERA"><img src="../assets/logo-mark.svg" alt="RAZMERA"></a>' +
      '<a class="bag" href="../cart.html" aria-label="السلة"><svg viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg></a></header>';
  }
  window.RZP = { load: load, esc: esc, money: money, pic: pic, nav: nav, header: header };
})();
