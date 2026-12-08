/* RAZMERA — شريط الرئيسية السفلي: عدّاد السلة + ورقة المزيد. قراءة فقط من rz_cart */
(function () {
  'use strict';
  function count() {
    var n = 0;
    try {
      (JSON.parse(localStorage.getItem('rz_cart') || '[]') || []).forEach(function (r) {
        n += Number(r && r[1]) || 0;
      });
    } catch (e) {}
    return n;
  }
  function paint() {
    var n = count();
    Array.prototype.forEach.call(document.querySelectorAll('[data-cart-count]'), function (el) {
      if (n > 0) { el.hidden = false; el.textContent = n > 99 ? '99+' : String(n); }
      else { el.hidden = true; }
    });
  }
  function boot() {
    paint();
    window.addEventListener('storage', paint);
    document.addEventListener('click', function (e) {
      var sheet = document.getElementById('more-sheet');
      if (!sheet) return;
      if (e.target.closest('[data-more-open]')) { sheet.hidden = false; requestAnimationFrame(function () { sheet.classList.add('on'); }); return; }
      if (e.target.closest('[data-more-close]')) { sheet.classList.remove('on'); setTimeout(function () { sheet.hidden = true; }, 200); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
