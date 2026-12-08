/* ============================================
   RAZMERA — صفحة السلة.
   مفيش منطق سلة هنا: بترسم من js/v4/cart.js
   بنفس الوحدة اللي الدراور بيرسم منها.
   ============================================ */
(function () {
  'use strict';
  const body = document.getElementById('cart-page-body');
  if (!body || !window.RZ || !window.RZ.cart) return;

  window.RZ.cart.register(body, { total: 'cart-page-total', foot: 'cart-page-foot', empty: 'cart-page-empty' });

  const btn = document.getElementById('cart-page-checkout');
  if (btn) btn.addEventListener('click', () => {
    if (window.RZ.cart.count() === 0) return;
    location.href = window.RZ.cart.checkoutHref();
  });
})();
