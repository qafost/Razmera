/* Build the RAZMERA store pages: shared chrome + page bodies -> store/*.html
   Run: node store/build.mjs   (from the repo root, or from inside store/) */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('./', import.meta.url);
const R = p => readFileSync(new URL(p, root), 'utf8');

const sprite = R('assets/icons.svg');
const topbar = R('src/partials/topbar.html');
const footer = R('src/partials/footer.html');
const bbar = R('src/partials/bbar.html');

const V = 'v=16';           // bump to bust the css/js cache after a deploy

const BASE = 'https://qafost.github.io/Razmera/store/';
const OG_IMG = BASE + 'assets/og-cover.jpg';

function head(o) {
  const { title, desc, url, type = 'website', tab, page = tab, base = '', pid = '',
          ogImg = OG_IMG, imgW = 1200, imgH = 630, imgType = 'image/jpeg' } = o;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">${base ? `<base href="${base}">` : ''}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f7f2ea">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="RAZMERA">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ogImg}">
<meta property="og:image:secure_url" content="${ogImg}">
<meta property="og:image:type" content="${imgType}">
<meta property="og:image:width" content="${imgW}">
<meta property="og:image:height" content="${imgH}">
<meta property="og:image:alt" content="RAZMERA — المجموعة الجديدة">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${ogImg}">
<link rel="icon" type="image/svg+xml" href="../assets/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400;6..96,500&family=Playfair+Display:wght@400;500&family=Amiri:wght@400;700&family=Noto+Naskh+Arabic:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/store.css?${V}">
<script src="../js/firebase-config.js"></script>
<script type="module" src="js/store.js?${V}"></script>
</head>
<body data-page="${page}"${pid ? ` data-pid="${pid}"` : ''}>
${sprite}
${topbar}
${tab === 'home' ? '' : '<div class="mast"><span class="m-r">Razmera</span><span class="m-c">مجموعة الشتاء</span><span class="m-l">Issue 01 — Winter 2026</span></div>'}
`;
}

const PAGES = [
  { out: 'index.html', src: 'home.html', tab: 'home',
    title: 'رازميرا | المجموعة الجديدة — فساتين الشتاء',
    desc: 'مجموعة الشتاء من رازميرا: فساتين ساتان وقصّات انسيابية بألوان هادئة. شحن لكل محافظات مصر ودفع عند الاستلام، والتأكيد على واتساب.',
    url: BASE },
  { out: 'shop.html', src: 'shop.html', tab: 'shop',
    title: 'رازميرا | المتجر — كل القطع',
    desc: 'كل قطع رازميرا في مكان واحد: فساتين وقمصان نوم وبودي سوت بأقمشة ناعمة ومقاسات حقيقية وأسعار واضحة.',
    url: BASE + 'shop.html' },
  { out: 'product.html', src: 'product.html', tab: 'product', type: 'product',
    title: 'رازميرا | تفاصيل القطعة',
    desc: 'تفاصيل القطعة والمقاسات والألوان المتاحة من رازميرا، مع الشحن لكل محافظات مصر والدفع عند الاستلام.',
    url: BASE + 'product.html' },
  { out: 'cart.html', src: 'cart.html', tab: 'cart',
    title: 'رازميرا | عربة التسوق',
    desc: 'عربة التسوق — راجعي قطعك قبل تأكيد الطلب. دفع عند الاستلام، والتأكيد على واتساب.',
    url: BASE + 'cart.html' },
  { out: 'about.html', src: 'about.html', tab: 'about',
    title: 'رازميرا | عن البراند',
    desc: 'رازميرا: لانجري وملابس نوم بمقاسات حقيقية وأقمشة نختارها بنفسنا. توصيل لكل محافظات مصر، فودافون كاش وإنستاباي والدفع عند الاستلام.',
    url: BASE + 'about.html' },
  { out: 'checkout.html', src: 'checkout.html', tab: 'cart', page: 'checkout',
    title: 'رازميرا | إتمام الطلب',
    desc: 'أكملي طلبك من رازميرا: بيانات التوصيل وطريقة الدفع، والتأكيد على واتساب مع فريقنا. توصيل لكل محافظات مصر.',
    url: BASE + 'checkout.html' },
  { out: 'search.html', src: 'search.html', tab: 'search',
    title: 'رازميرا | البحث في القطع',
    desc: 'دوّري في قطع رازميرا بالاسم أو الكود، وشوفي المقاسات والألوان المتاحة.',
    url: BASE + 'search.html' }
];

for (const page of PAGES) {
  const body = R('src/pages/' + page.src);
  const bar = bbar.replace(`data-tab="${page.tab}"`, `data-tab="${page.tab}" class="on"`);
  writeFileSync(new URL(page.out, root), head(page) + body + '\n' + footer + '\n' + bar + '\n</body>\n</html>\n');
  console.log('built', page.out);
}

/* ---------- static per-product pages: real previews on WhatsApp/Telegram ---------- */
let CAT = null;
try { CAT = JSON.parse(R('src/catalog.json')); } catch (e) { console.warn('no catalog snapshot — product pages skipped'); }
if (CAT && Array.isArray(CAT.products)) {
  mkdirSync(new URL('p/', root), { recursive: true });
  const prodBody = R('src/pages/product.html');
  const prodBar = bbar.replace('data-tab="product"', 'data-tab="product" class="on"');
  let made = 0;
  for (const p of CAT.products) {
    if (!p || !p.id || p.hidden) continue;
    const price = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(Number(p.price) || 0) + ' ج.م';
    const img = p.image ? BASE + 'assets/og/' + p.id + '.jpg' : OG_IMG;
    const name = String(p.name || 'قطعة').trim();
    const own = p.description && String(p.description).trim() ? String(p.description).trim() : '';
    const desc = `${price} — ${name}${own ? '. ' + own.slice(0, 90) : '. شحن لكل محافظات مصر والدفع عند الاستلام.'}`;
    const url = BASE + 'p/' + p.id + '.html';
    const h = head({ title: `${name} — رازميرا`, desc, url, type: 'product', tab: 'product',
                     base: '../', pid: p.id, ogImg: img, imgW: 600, imgH: 760 });
    writeFileSync(new URL('p/' + p.id + '.html', root), h + prodBody + '\n' + footer + '\n' + prodBar + '\n</body>\n</html>\n');
    made++;
  }
  console.log('built', made, 'product pages');
}
