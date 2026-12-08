/* فيدباك حركي فقط: البيل بيعلن إن الحاجة اتضافت، والقلب بيزهر.
   مفيش أي منطق سلة أو مفضلة هنا — الملف ده بيقرأ الحالة بعد ما الصفحة تخلص شغلها. */
(function () {
  if (window.RZ_feedback) return;
  window.RZ_feedback = 1;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function cartCount() {
    try {
      var a = JSON.parse(localStorage.getItem('rz_cart') || '[]');
      return a.reduce(function (s, k) { return s + (Number(k[1]) || 0); }, 0);
    } catch (e) { return 0; }
  }

  function stamp(btn) {
    btn.classList.add('added');
    clearTimeout(btn.__rzStamp);
    btn.__rzStamp = setTimeout(function () { btn.classList.remove('added'); }, 1500);
  }

  function bloom(btn) {
    btn.classList.add('bloom');
    if (!reduce.matches) {
      for (var i = 0; i < 7; i++) {
        var p = document.createElement('i');
        p.className = 'p';
        p.setAttribute('aria-hidden', 'true');
        var a = (Math.PI * 2 / 7) * i - Math.PI / 2;
        var d = 16 + (i % 2) * 5;
        p.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px');
        p.style.setProperty('--dy', Math.round(Math.sin(a) * d) + 'px');
        p.style.setProperty('--i', i);
        btn.appendChild(p);
      }
    }
    clearTimeout(btn.__rzBloom);
    btn.__rzBloom = setTimeout(function () {
      btn.classList.remove('bloom');
      var ps = btn.querySelectorAll('i.p');
      for (var j = 0; j < ps.length; j++) ps[j].remove();
    }, 820);
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var add = t.closest('[data-add], #pd-add');
    if (add) {
      var before = cartCount();
      var addId = add.getAttribute('data-add');
      setTimeout(function () {
        if (cartCount() <= before) return;
        var live = addId ? document.querySelectorAll('[data-add="' + addId + '"]') : [add];
        for (var i = 0; i < live.length; i++) stamp(live[i]);
      }, 90);
      return;
    }
    var wish = t.closest('[data-wish]');
    if (wish) {
      var wishId = wish.getAttribute('data-wish');
      setTimeout(function () {
        var live = wishId ? document.querySelectorAll('[data-wish="' + wishId + '"]') : [wish];
        for (var i = 0; i < live.length; i++) {
          var b = live[i];
          if (!b.classList.contains('on')) continue;
          var now = Date.now();
          if (b.__rzBloomAt && now - b.__rzBloomAt < 600) continue;
          b.__rzBloomAt = now;
          bloom(b);
        }
      }, 90);
    }
  }, true);
})();
