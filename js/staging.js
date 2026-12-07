/* ============================================
   بيئة تجريبية (staging)
   --------------------------------------------
   بتشتغل بس جوه /staging/ أو مع ?staging=1.
   - بتمنع أي كتابة على Firestore الحقيقي
   - بتعزل السلة والمفضلة في مساحة تخزين خاصة بيها
   - بتحط علامة واضحة إن دي مش النسخة الحقيقية
   ============================================ */
(function () {
  'use strict';
  var on = location.pathname.indexOf('/staging/') === 0 ||
           new URLSearchParams(location.search).has('staging') ||
           window.self !== window.top;
  if (!on) return;
  window.__STAGING__ = true;

  /* منع الفهرسة */
  var m = document.createElement('meta');
  m.name = 'robots';
  m.content = 'noindex, nofollow';
  document.head.appendChild(m);

  /* عزل التخزين: كل مفاتيح rz_ بتروح على stg_rz_ */
  try {
    var P = 'stg_';
    var g = Storage.prototype.getItem, s = Storage.prototype.setItem, r = Storage.prototype.removeItem;
    Storage.prototype.getItem = function (k) { return g.call(this, typeof k === 'string' && k.indexOf('rz_') === 0 ? P + k : k); };
    Storage.prototype.setItem = function (k, v) { return s.call(this, typeof k === 'string' && k.indexOf('rz_') === 0 ? P + k : k, v); };
    Storage.prototype.removeItem = function (k) { return r.call(this, typeof k === 'string' && k.indexOf('rz_') === 0 ? P + k : k); };
  } catch (e) { /* */ }

  /* شريط واضح */
  function banner() {
    if (document.getElementById('stg-bar')) return;
    var b = document.createElement('div');
    b.id = 'stg-bar';
    b.setAttribute('dir', 'rtl');
    b.innerHTML = '<b>نسخة تجريبية</b><span>مش المتجر الحقيقي — مفيش طلبات ولا دفع ولا تسجيل دخول</span>';
    b.style.cssText = 'position:fixed;z-index:2147483000;inset-inline:0;top:0;display:flex;gap:8px;align-items:center;' +
      'justify-content:center;flex-wrap:wrap;padding:8px 12px;background:#B99B6C;color:#141210;' +
      'font:600 12px/1.4 Tajawal,system-ui,sans-serif;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.4)';
    b.querySelector('span').style.cssText = 'font-weight:400;opacity:.85';
    document.body.appendChild(b);
    var h = b.offsetHeight || 34;
    document.documentElement.style.setProperty('--stg-h', h + 'px');
    var st = document.createElement('style');
    st.textContent = 'body{padding-top:' + h + 'px !important}' +
      '.site-header{top:calc(8px + ' + h + 'px) !important}' +
      '@media(min-width:900px){.site-header{top:calc(12px + ' + h + 'px) !important}}';
    document.head.appendChild(st);
  }
  /* جوه الإطار بنعتمد على شريط الصفحة الأم، مفيش داعي لشريطين */
  if (window.self === window.top) {
    if (document.body) banner(); else document.addEventListener('DOMContentLoaded', banner);
  }
})();
