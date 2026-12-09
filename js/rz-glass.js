/* زجاج منكسر للهيدر والشريط السفلي بس (liquid-glass.js، MIT). كروم بيرسم انكسار حقيقي،
   باقي المتصفحات بتاخد نفس الـ CSS الحالي (blur 2px). أي فشل = الـ CSS الحالي يفضل زي ما هو.
   الهيدر والشريط بيتبنوا من js/shop.js بعد التحميل، فبنستنى ظهورهم. */
import { createGlass, engine } from './vendor/liquid-glass.js';

if (engine === 'blink' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const OPT = { mode: 'backdrop', fit: true, refraction: 18, bezel: 0.6, curvature: 4, mapScale: 1,
    chroma: 0, blur: 2, specular: 0.3, specularWidth: 1.5, fallback: 'blur(2px) saturate(170%)' };
  const attach = (el) => {
    if (!el || el.hasAttribute('data-glass')) return;
    el.setAttribute('data-glass', 'refract');
    try {
      const g = createGlass(el, Object.assign({ radius: (el.offsetHeight || 54) / 2 }, OPT));
      new ResizeObserver(() => { if (el.offsetHeight) g.update({ radius: el.offsetHeight / 2 }); }).observe(el);
    } catch (e) { el.removeAttribute('data-glass'); }
  };
  const scan = () => { attach(document.querySelector('.site-header')); attach(document.querySelector('.bottomnav')); };
  scan();
  const mo = new MutationObserver(scan);
  mo.observe(document.body, { childList: true });
  setTimeout(() => mo.disconnect(), 15000);
}
