/* ============================================
   RAZMERA — الفوتر ينزل لآخر الشاشة في الصفحات القصيرة.
   بيحسب الفرق بين طول الصفحة وطول الشاشة مرة واحدة ويزوّده على
   min-height بتاع main. الصفحات اللي أطول من الشاشة ما بتتلمسش خالص.
   ============================================ */
(function () {
  'use strict';

  function fit() {
    const main = document.querySelector('.page-main');
    const foot = document.querySelector('.site-footer');
    if (!main || !foot) return;

    main.style.minHeight = '';
    const nat = main.getBoundingClientRect().height;
    const cs = getComputedStyle(foot);
    const mt = parseFloat(cs.marginTop) || 0;
    const mb = parseFloat(cs.marginBottom) || 0;
    const fh = foot.getBoundingClientRect().height;
    const need = window.innerHeight - (nat + mt + fh + mb);

    if (need > 0) main.style.minHeight = (nat + need) + 'px';
  }

  window.RZ_fitFooter = fit;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fit);
  else fit();
  window.addEventListener('load', fit);

  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fit, 120); });
})();
