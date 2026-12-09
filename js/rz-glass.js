/* زجاج المكتبة (liquidglass.dev) على الهيدر والشريط السفلي بس.
   بنستخدم createGlass بتاعة المكتبة نفسها بإعداداتها المنشورة.
   ليه مش Surface؟ لأن Surface بتحط الزجاج جوّه الهيدر، وكروم مابيسحبش الـ backdrop هناك
   فمكانش بيبان أي انكسار. طبقة ثابتة لوحدها في البادي بتشتغل صح.
   ?glassdebug=1 بيطلع لوحة تشخيص مؤقتة فوق الصفحة. */
import { createGlass } from './vendor/components.js?v=1';

const DEBUG = /[?&]glassdebug=1\b/.test(location.search);
const ERRORS = [];
addEventListener('error', (e) => ERRORS.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => ERRORS.push('promise: ' + String(e.reason)));

const BARS = [
  { sel: '.site-header', bleed: 8, tint: 'rgb(255 255 255 / .60)',
    optics: { refraction: 26, bezel: 0.95, curvature: 3, chroma: 0.1, blur: 0, specular: 0.7, specularWidth: 1.5 } },
  { sel: '.bottomnav', bleed: 5, tint: 'rgb(255 255 255 / .62)',
    optics: { refraction: 30, bezel: 0.85, curvature: 4, chroma: 0.1, blur: 0, specular: 0.65, specularWidth: 2 } },
];

const lenses = [];

function mount(bar) {
  const el = document.querySelector(bar.sel);
  if (!el || el.dataset.glass) return;
  const cs = getComputedStyle(el);
  const radius = (parseFloat(cs.borderTopLeftRadius) || 24) + bar.bleed;
  const z = (parseInt(cs.zIndex, 10) || 50) - 1;
  const layer = document.createElement('div');
  layer.className = 'rz-lens rz-lens' + bar.sel.replace(/\W/g, '');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;pointer-events:none;background:' + bar.tint + ';border-radius:' + radius + 'px;z-index:' + z;
  document.body.appendChild(layer);
  try {
    const r = el.getBoundingClientRect();
    const w = r.width + bar.bleed * 2;
    const h = r.height + bar.bleed * 2;
    const glass = createGlass(layer, Object.assign({}, bar.optics, {
      mode: 'backdrop', clip: true, fallback: 'blur(2px) saturate(180%)',
      width: w, height: h, radius: radius,
    }));
    lenses.push({ el, layer, glass, bar, radius, last: '' });
    el.dataset.glass = 'library';
  } catch (e) { ERRORS.push(bar.sel + ': ' + (e && e.message)); layer.remove(); }
}

/* الهيدر ثابت لكنه بيتحرك مع شريط العنوان في أندرويد، فبنعيد القياس كل فريم
   بدل ما نعتمد على قيمة قديمة (دي اللي كانت بتسيب الزجاج عايم في نص الشاشة) */
const root = document.documentElement;

function sync() {
  for (const L of lenses) {
    const r = L.el.getBoundingClientRect();
    if (!r.height || !r.width) { L.layer.style.visibility = 'hidden'; continue; }
    L.layer.style.visibility = '';
    const w = Math.round(r.width + L.bar.bleed * 2);
    const h = Math.round(r.height + L.bar.bleed * 2);
    const l = Math.round(r.left - L.bar.bleed);
    const t = Math.round(r.top - L.bar.bleed);
    const key = [l, t, w, h].join('|');
    if (key === L.last) continue;
    L.last = key;
    const s = L.layer.style;
    s.left = l + 'px'; s.top = t + 'px'; s.width = w + 'px'; s.height = h + 'px';
    try { L.glass.update({ x: 0, y: 0, width: w, height: h, radius: L.radius }); } catch (e) { ERRORS.push('update: ' + e.message); }
  }
}

let raf = 0;
const kick = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; sync(); }); };

/* سكرول سريع: بنشيل العدسة لحظياً ونخلي الشريطين لون صلب،
   عشان كروم مابيسيبش الصفحة فاضية ورا فلتر الـ backdrop-filter وقت القفزات الكبيرة */
let lastY = window.scrollY, lastT = performance.now(), idle = 0;
const onScroll = () => {
  const now = performance.now();
  const v = Math.abs(window.scrollY - lastY) / Math.max(1, now - lastT);
  lastY = window.scrollY; lastT = now;
  if (v > 1.2) root.classList.add('rz-fast');
  clearTimeout(idle);
  idle = setTimeout(() => { root.classList.remove('rz-fast'); kick(); }, 170);
  if (!root.classList.contains('rz-fast')) kick();
};
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', kick);
if (window.visualViewport) { visualViewport.addEventListener('resize', kick); visualViewport.addEventListener('scroll', kick); }

const scan = () => {
  if (!document.querySelector('.site-header') && !document.querySelector('.bottomnav')) return;
  BARS.forEach(mount);
  sync();
  if (DEBUG) debugPanel();
};
scan();
const mo = new MutationObserver(scan);
mo.observe(document.body, { childList: true });
setTimeout(() => mo.disconnect(), 15000);
setInterval(kick, 400);

/* لوحة التشخيص: بتوريك اللي المتصفح بيعمله فعلاً */
function debugPanel() {
  if (document.getElementById('glassdbg')) return;
  const box = document.createElement('div');
  box.id = 'glassdbg';
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;max-height:62vh;overflow:auto;' +
    'background:#0b0b0c;color:#e8e6e1;font:11px/1.45 ui-monospace,Menlo,monospace;padding:10px 12px;' +
    'direction:ltr;text-align:left;white-space:pre-wrap;word-break:break-word;border-top:2px solid #c8a96a';
  document.body.appendChild(box);
  const sup = (v) => { try { return CSS.supports('backdrop-filter', v) ? 'yes' : 'NO'; } catch (e) { return 'error'; } };
  const paint = () => {
    const rows = [];
    rows.push('UA  ' + navigator.userAgent);
    rows.push('brands ' + JSON.stringify((navigator.userAgentData && navigator.userAgentData.brands) || null));
    rows.push('dpr ' + devicePixelRatio + ' | ' + innerWidth + 'x' + innerHeight);
    rows.push('supports url() ' + sup('url(#x)') + ' | blur() ' + sup('blur(2px)'));
    for (const L of lenses) {
      const b = L.layer.getBoundingClientRect();
      rows.push(L.bar.sel + ' lens ' + getComputedStyle(L.layer).backdropFilter + ' | ' +
        Math.round(b.width) + 'x' + Math.round(b.height) + ' @' + Math.round(b.left) + ',' + Math.round(b.top));
    }
    if (!lenses.length) rows.push('no lens mounted');
    rows.push('filters ' + [...document.querySelectorAll('filter')].map((f) => f.id).join(','));
    rows.push('errors ' + (ERRORS.length ? ERRORS.join(' ; ') : 'none'));
    box.textContent = rows.join('\n');
  };
  paint();
  let n = 0;
  const t = setInterval(() => { paint(); if (++n > 40) clearInterval(t); }, 500);
  box.addEventListener('click', paint);
}
