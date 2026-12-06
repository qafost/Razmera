/* ============================================================
   أدوات مشتركة: تنسيق الأرقام، الشريط العلوي، الشريط السفلي، التوست
   ============================================================ */
window.RZ = window.RZ || {};

/* أرقام عربية مشرقية */
RZ.ar = function(n){
  return String(n).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[d]; });
};

/* السعر: null يعني السعر مش متسجل */
RZ.money = function(v){
  /* السعر لسه مش متسجل: شرطة، مش رقم مخترع.
     (الصفر العربي المشرقي بيبان نقطة، فـ«٠٠٠» بتتقرأ كأنها نقاط) */
  if (v === null || v === undefined) return '— ج.م';
  return RZ.ar(v) + ' ج.م';
};

RZ.ICONS = {
  back:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="6.6"/><path d="M20 20l-3.8-3.8"/></svg>',
  bag:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l-1 12.5a1.5 1.5 0 0 1-1.5 1.4H8.5A1.5 1.5 0 0 1 7 19.5L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
  home:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1v-9.5Z"/></svg>',
  shop:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9Z"/></svg>',
  plus:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17l9-10"/></svg>',
  mono:  '<svg viewBox="0 0 40 40" fill="none"><path d="M8 33V13c0-3 2.4-5 5.4-5h7.4c4.2 0 7.2 2.9 7.2 6.9 0 4-3 6.9-7.2 6.9h-9.4" stroke="#B99B6C" stroke-width="1.7" stroke-linecap="round"/><path d="M23.5 21.5 33 33" stroke="#B99B6C" stroke-width="1.7" stroke-linecap="round"/></svg>'
};

/* الشريط العلوي: mode = 'home' | 'back' */
RZ.topbar = function(mode, title){
  var cart = RZ.cartCount();
  var start = mode === 'back'
    ? '<button class="icon-btn" onclick="history.length>1?history.back():location.href=\'index.html\'" aria-label="رجوع">' + RZ.ICONS.back + '</button>'
    : '<a class="icon-btn" href="index.html" aria-label="بحث">' + RZ.ICONS.search + '</a>';
  var center = title
    ? '<div class="top-title">' + title + '</div>'
    : '<div class="brand"><b>RAZMERA</b>' + RZ.ICONS.mono + '</div>';
  var end = '<a class="icon-btn" href="cart.html" aria-label="السلة">' + RZ.ICONS.bag +
    (cart ? '<span class="count">' + RZ.ar(cart) + '</span>' : '') + '</a>';
  return '<header class="top">' + start + center + end + '</header>';
};

/* الشريط السفلي */
RZ.navbar = function(active){
  var items = [
    { id:'home',  label:'الرئيسية', href:'index.html',  icon:'home'  },
    { id:'shop',  label:'المتجر',   href:'index.html#shop', icon:'shop' },
    { id:'fav',   label:'المفضلة',  href:'index.html',  icon:'heart' },
    { id:'cart',  label:'السلة',    href:'cart.html',   icon:'bag'   }
  ];
  var html = items.map(function(it){
    var on = it.id === active ? ' class="on"' : '';
    return '<a href="' + it.href + '"' + on + '>' + RZ.ICONS[it.icon] + '<span>' + it.label + '</span></a>';
  }).join('');
  return '<nav class="nav">' + html + '</nav>';
};

RZ.footer = function(){
  return '<footer class="foot"><div class="mark">نموذج تجريبي · روزميرا</div></footer>';
};

RZ.toast = function(msg){
  var el = document.getElementById('toast');
  if (!el){ el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  requestAnimationFrame(function(){ el.classList.add('on'); });
  clearTimeout(RZ._t);
  RZ._t = setTimeout(function(){ el.classList.remove('on'); }, 2200);
};

/* كارت منتج */
RZ.card = function(p){
  var price = p.oldPrice
    ? '<div class="price"><s>' + RZ.ar(p.oldPrice) + '</s>' + RZ.money(p.price) + '</div>'
    : '<div class="price">' + RZ.money(p.price) + '</div>';
  return '<article class="card">' +
    '<a class="ph" href="product.html?id=' + p.id + '">' +
      '<div class="inner"></div><span class="ph-label">صورة المنتج</span>' +
      (p.tag ? '<span class="tag">' + p.tag + '</span>' : '') +
      '<button class="add" data-add="' + p.id + '" aria-label="أضيفي للسلة">' + RZ.ICONS.plus + '</button>' +
    '</a>' +
    '<a class="name" href="product.html?id=' + p.id + '">' + p.name + '</a>' + price +
  '</article>';
};

/* الشل: يبني الهيدر والناف بار ويوصل أحداث الإضافة */
RZ.shell = function(opts){
  opts = opts || {};
  var top = document.getElementById('top');
  if (top) top.outerHTML = RZ.topbar(opts.mode || 'home', opts.title || '');
  var nav = document.getElementById('nav');
  if (nav) nav.outerHTML = RZ.navbar(opts.active || '');
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-add]');
    if (!b) return;
    e.preventDefault();
    RZ.addToCart(b.getAttribute('data-add'), 1);
    RZ.toast('اتضافت للسلة');
  });
};
