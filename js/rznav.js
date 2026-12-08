/* ============================================================================
   RAZMERA — الشريط السفلي
   كبسولة للصفحة اللي انت واقف عليها (أيقونة + اسم)، والباقي أيقونات بس،
   ودائرة سلة منفصلة ببادج عدد. تصميم بس — مفيش أي لمس لمنطق السلة.
   ========================================================================== */
(function () {
  'use strict';
  var SKIP = ['checkout.html', 'login.html', 'privacy.html', 'terms.html', 'data-deletion.html'];
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  if (SKIP.indexOf(page) > -1) return;
  /* الصفحة الرئيسية عندها شريطها السفلي في الـHTML — مفيش حقن وقت التشغيل */
  if (page === 'index.html' || page === '') return;

  var ICON = {
    home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-9z"/>',
    store: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    heart: '<path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>',
    bag: '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'
  };

  var wrap = document.createElement('div');
  wrap.className = 'pnav-wrap';
  var pill = document.createElement('nav');
  pill.className = 'pnav';
  pill.setAttribute('aria-label', 'التنقل الرئيسي');

  var old = document.querySelector('.bottomnav');

  if (old) {
    /* خُد عناصر الشريط القديم زي ما هي — عشان أي زرار/لينك يفضل شغال بنفس منطقه */
    var kids = Array.prototype.slice.call(old.children);
    kids.forEach(function (el) {
      var href = (el.getAttribute('href') || '').toLowerCase();
      if (href.indexOf('cart.html') > -1) return;          /* السلة بتتنقل للدايرة */
      if (!el.classList.contains('item')) el.classList.add('item');
      pill.appendChild(el);
    });
    old.parentNode.removeChild(old);
  } else {
    var active = page === 'favorites.html' ? 'favorites.html'
               : page === 'account.html' ? 'account.html'
               : page === 'index.html' ? 'index.html' : 'store';
    var items = [
      ['index.html', 'الرئيسية', 'home', 'index.html'],
      ['index.html#store', 'المتجر', 'store', 'store'],
      ['favorites.html', 'المفضلة', 'heart', 'favorites.html'],
      ['account.html', 'حسابي', 'user', 'account.html']
    ];
    items.forEach(function (it) {
      var a = document.createElement('a');
      a.className = 'item' + (it[3] === active ? ' active' : '');
      a.href = it[0];
      a.setAttribute('aria-label', it[1]);
      if (it[3] === active) a.setAttribute('aria-current', 'page');
      a.innerHTML = '<svg viewBox="0 0 24 24">' + ICON[it[2]] + '</svg><span>' + it[1] + '</span>';
      pill.appendChild(a);
    });
  }

  var bag = document.createElement('a');
  bag.className = 'pbag';
  bag.href = 'cart.html';
  bag.setAttribute('aria-label', 'السلة');
  bag.innerHTML = '<svg viewBox="0 0 24 24">' + ICON.bag + '</svg>' +
                  '<span class="bagdot" data-cart-count hidden>0</span>';
  if (page === 'cart.html') bag.className = 'pbag on';

  wrap.appendChild(pill);
  wrap.appendChild(bag);
  document.body.appendChild(wrap);

  function count() {
    var n = 0;
    try {
      (JSON.parse(localStorage.getItem('rz_cart') || '[]') || []).forEach(function (r) {
        n += Number(r && r[1]) || 0;
      });
    } catch (e) { /* تجاهل */ }
    return n;
  }
  function paint() {
    var n = count();
    Array.prototype.forEach.call(document.querySelectorAll('.pbag [data-cart-count]'), function (el) {
      if (n > 0) { el.textContent = n > 9 ? '9+' : String(n); el.hidden = false; }
      else { el.hidden = true; }
    });
  }
  paint();
  window.addEventListener('storage', paint);
  window.addEventListener('focus', paint);
  document.addEventListener('visibilitychange', paint);
  document.addEventListener('click', function () { setTimeout(paint, 80); }, true);
})();
