/* ============================================
   RAZMERA — الكتالوج: شكل كارت المنتج في مكان واحد.
   الرئيسية وصفحة المتجر وصفحات تانية بتستخدم نفس الدالة من هنا،
   فأي تعديل على شكل الكارت بيحصل في الملف ده وخلاص.
   ============================================ */
(function () {
  'use strict';

  const FALLBACK_IMG = 'assets/products/p1.png';
  const IMG_OK = /^(assets\/|data:image\/|blob:|https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/razmera-eg[.\/]|https:\/\/[a-z0-9-]+\.firebasestorage\.app\/)/i;

  function safeImg(u) {
    return (typeof u === 'string' && IMG_OK.test(u.trim())) ? u.trim() : FALLBACK_IMG;
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function formatPrice(n) { return n.toLocaleString('en-EG') + ' ج.م'; }

  function pVars(p) { return Array.isArray(p.variants) ? p.variants.filter(v => v && (v.key != null || v.label)) : []; }
  function vKeyOf(v) { return String(v.key != null ? v.key : v.label); }
  function vStock(v) { return Number(v.stock) || 0; }
  function pSoldOut(p) {
    if (!p) return false;
    const vs = pVars(p);
    if (vs.length) return vs.every(v => vStock(v) <= 0);
    return typeof p.stock === 'number' && p.stock <= 0;
  }

  function productCard(p) {
    const sold = pSoldOut(p);
    const oldPrice = p.oldPrice ? `<s>${p.oldPrice.toLocaleString('en-EG')}</s>` : '';
    const img = p.image
      ? `<img class="real" src="${esc(safeImg(p.image))}" alt="${esc(p.name)}" loading="lazy">`
      : '';
    /* السعر: الرقم كبير وأرقامه متساوية العرض، والعملة شيب صغيرة على خط الأساس. */
    const priceHtml = sold
      ? '<span class="price out">نفد المخزون</span>'
      : `<span class="price"><span class="pn">${p.price.toLocaleString('en-EG')}</span><span class="cur">ج.م</span>${oldPrice}</span>
          <button class="qadd" data-add="${p.id}" aria-label="أضيفي ${esc(p.name)} للسلة">
            <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>أضيفي</span>
          </button>`;
    return `
    <div class="pcard reveal${sold ? ' sold' : ''}" data-open-product="${p.id}">
      <div class="ph" style="background:${p.tone}">${img}</div>
      <div class="info">
        <b>${esc(p.name)}</b>
        <div class="row">${priceHtml}</div>
      </div>
    </div>`;
  }

  let revealIO = null;
  if ('IntersectionObserver' in window) {
    revealIO = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (en.isIntersecting) { en.target.classList.add('in'); revealIO.unobserve(en.target); }
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  }
  function reveal(scope) {
    const els = (scope || document).querySelectorAll('.reveal:not(.in)');
    if (!revealIO) { els.forEach(el => el.classList.add('in')); return; }
    els.forEach(el => revealIO.observe(el));
  }

  document.addEventListener('error', e => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && !t.dataset.fb && !t.closest('.site-header, footer')) {
      t.dataset.fb = '1'; t.src = FALLBACK_IMG;
    }
  }, true);

  window.RZ = { safeImg, esc, formatPrice, pVars, vKeyOf, vStock, pSoldOut, productCard, reveal, FALLBACK_IMG };
})();
