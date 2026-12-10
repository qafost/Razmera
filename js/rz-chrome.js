/* RAZMERA — قشرة الموقع: الدرج، شريط الإعلان من الإعدادات، رقم المتجر، اختفاء الشريط السفلي */
(function () {
  'use strict';

  /* --- الدرج --- */
  var drawer = document.getElementById('rz-drawer');
  var opener = null;
  function openDrawer(btn) {
    if (!drawer) return;
    opener = btn || null;
    drawer.hidden = false;
    requestAnimationFrame(function () { drawer.classList.add('open'); });
    document.body.style.overflow = 'hidden';
    if (btn) btn.setAttribute('aria-expanded', 'true');
    var first = drawer.querySelector('.drawer-panel a, .drawer-panel button');
    if (first) first.focus({ preventScroll: true });
  }
  function closeDrawer() {
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove('open');
    document.body.style.overflow = '';
    if (opener) opener.setAttribute('aria-expanded', 'false');
    setTimeout(function () { drawer.hidden = true; }, 260);
    if (opener) opener.focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    var o = e.target.closest('[data-drawer-open]');
    if (o) { e.preventDefault(); openDrawer(o); return; }
    if (e.target.closest('[data-drawer-close]')) { e.preventDefault(); closeDrawer(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeDrawer();
  });

  /* --- شريط الإعلان ورقم المتجر من إعدادات المتجر --- */
  function applySettings() {
    var D = window.RAZMERA_DATA;
    if (!D || !D.getSiteSettings) return;
    D.getSiteSettings().then(function (s) {
      if (!s) return;
      var a = document.querySelector('[data-announce]');
      if (a && Array.isArray(s.announce) && s.announce[0]) a.textContent = s.announce[0];
      if (s.brandName) {
        document.querySelectorAll('[data-brand-name]').forEach(function (el) { el.textContent = s.brandName; });
      }
      if (s.whatsapp) {
        var digits = String(s.whatsapp).replace(/[^0-9]/g, '');
        document.querySelectorAll('[data-wa-link]').forEach(function (el) { el.href = 'https://wa.me/' + digits; });
        document.querySelectorAll('[data-wa-num]').forEach(function (el) { el.textContent = '+' + digits; });
      }
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applySettings);
  else applySettings();

  /* --- الشريط السفلي: يختفي مع النزول، ويختفي كليًا وقت ظهور زر الشراء الثابت --- */
  var nav = document.querySelector('.bnav');
  if (nav) {
    var last = window.scrollY || 0, ticking = false;
    function apply() {
      var y = window.scrollY || 0;
      var goingDown = y > last + 4, goingUp = y < last - 4;
      if (document.body.classList.contains('buy-sticky')) nav.classList.add('is-hidden');
      else if (goingDown && y > 160) nav.classList.add('is-hidden');
      else if (goingUp || y <= 160) nav.classList.remove('is-hidden');
      last = y; ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(apply); }
    }, { passive: true });
    apply();
  }
})();
