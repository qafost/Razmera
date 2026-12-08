/* حركة الدايرة بين أيقونات الشريط السفلي + fade للصفحة لو المتصفح مش بيدعم View Transitions */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nativeVT = !!(window.CSS && CSS.supports && CSS.supports('view-transition-name: navdot'));
  if (!nativeVT && !reduce) document.documentElement.classList.add('rz-novt');

  function setup(nav) {
    var dot = nav.querySelector('.nav-dot');
    if (!dot) return;

    function place(anim) {
      var act = nav.querySelector('.item.active');
      if (!act) return;
      if (!anim) dot.style.transition = 'none';
      dot.style.transform = 'translate(' + (act.offsetLeft - nav.clientLeft) + 'px,' + (act.offsetTop - nav.clientTop) + 'px)';
      if (!anim) { void dot.offsetWidth; dot.style.transition = ''; }
    }
    place(false);
    [0, 50, 120, 250, 500, 900, 1500].forEach(function (t) { setTimeout(function () { place(false); }, t); });
    if (window.ResizeObserver) { new ResizeObserver(function () { place(false); }).observe(nav); }
    window.addEventListener('resize', function () { place(false); });
    window.addEventListener('pageshow', function () { place(false); });
    window.addEventListener('load', function () { place(false); });

    if (!nativeVT && !reduce) {
      nav.addEventListener('click', function (e) {
        var item = e.target.closest('.item');
        if (!item || item.tagName === 'BUTTON') return;
        var href = item.getAttribute('href');
        if (!href || href.charAt(0) === '#') return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        nav.querySelectorAll('.item.active').forEach(function (el) { el.classList.remove('active'); });
        item.classList.add('active');
        place(true);
        setTimeout(function () { location.href = href; }, 200);
      });
    }
  }

  var nav = document.querySelector('.bottomnav');
  if (nav) { setup(nav); return; }
  var mo = new MutationObserver(function () {
    var n = document.querySelector('.bottomnav');
    if (n) { mo.disconnect(); setup(n); }
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(function () { mo.disconnect(); }, 5000);
})();
