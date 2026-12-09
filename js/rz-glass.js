/* زجاج المكتبة (liquidglass.dev) على الهيدر والشريط السفلي بس.
   بنستخدم Surface نفسها اللي <lg-navbar> و <lg-dock> مبنيين عليها، بإعداداتها المنشورة.
   على كروم بترسم انكسار حقيقي، وباقي المتصفحات بتاخد fallback المكتبة (بلور 2px بتاعنا). */
import { Surface } from './vendor/components.js?v=1';

const PRESETS = {
  '.site-header': { bleed: 8, optics: { refraction: 16, bezel: 0.8, curvature: 3, chroma: 0.1, blur: 1, specular: 0.55, specularWidth: 1.5 } },
  '.bottomnav': { bleed: 4, optics: { refraction: 18, bezel: 0.5, curvature: 4, chroma: 0.1, blur: 2, specular: 0.5, specularWidth: 2 } },
};

/* ستايلات المكتبة بتتحقن أول ما عنصر من عناصرها يتوصل بالصفحة، فبنوصّل واحد مخفي ونشيله */
function primeStyles() {
  if (document.getElementById('liquid-glass-components')) return;
  const primer = document.createElement('lg-dock');
  primer.setAttribute('aria-hidden', 'true');
  primer.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  document.body.appendChild(primer);
  requestAnimationFrame(() => primer.remove());
}

const attach = (sel) => {
  const el = document.querySelector(sel);
  if (!el || el.dataset.glass) return;
  try {
    new Surface(el, Object.assign({ radius: Infinity }, PRESETS[sel])).attach();
    el.dataset.glass = 'library';
  } catch (e) { /* سيبها من غير زجاج بدل ما نكسر الصفحة */ }
};

const scan = () => {
  if (!document.querySelector('.site-header') && !document.querySelector('.bottomnav')) return;
  primeStyles();
  Object.keys(PRESETS).forEach(attach);
};
scan();
const mo = new MutationObserver(scan);
mo.observe(document.body, { childList: true });
setTimeout(() => mo.disconnect(), 15000);
