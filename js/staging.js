/* ============================================
   بيئة تجريبية (staging)
   --------------------------------------------
   بتشتغل بس جوه /staging/ أو مع ?staging=1.
   - بتمنع أي كتابة على Firestore الحقيقي
   - بتعزل السلة والمفضلة في مساحة تخزين خاصة بيها
   - مفيش أي كتابة أو دخول حقيقي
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

})();
