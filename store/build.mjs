/* Build the RAZMERA store pages: shared chrome + page bodies -> store/*.html
   Run: node store/build.mjs   (from the repo root, or from inside store/) */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('./', import.meta.url);
const R = p => readFileSync(new URL(p, root), 'utf8');

const sprite = R('assets/icons.svg');
const topbar = R('src/partials/topbar.html');
const footer = R('src/partials/footer.html');
const bbar = R('src/partials/bbar.html');

const V = 'v=4';           // bump to bust the css/js cache after a deploy

const BASE = 'https://qafost.github.io/Razmera/store/';
const OG_IMG = BASE + 'assets/og-cover.jpg';

function head(o) {
  const { title, desc, url, type = 'website', tab } = o;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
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
<meta property="og:image" content="${OG_IMG}">
<meta property="og:image:secure_url" content="${OG_IMG}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="RAZMERA — المجموعة الجديدة">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${OG_IMG}">
<link rel="icon" type="image/svg+xml" href="../assets/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400;6..96,500&family=Playfair+Display:wght@400;500&family=Amiri:wght@400;700&family=Noto+Naskh+Arabic:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/store.css?${V}">
<script src="../js/firebase-config.js"></script>
<script type="module" src="js/store.js?${V}"></script>
</head>
<body data-page="${tab}">
${sprite}
${topbar}
`;
}

const PAGES = [
  { out: 'index.html', src: 'home.html', tab: 'home',
    title: 'رازميرا | المجموعة الجديدة — فساتين الشتاء',
    desc: 'مجموعة الشتاء من رازميرا: فساتين ساتان وقصّات انسيابية بألوان هادئة. شحن لكل محافظات مصر، دفع عند الاستلام، واسترجاع ١٤ يوم.',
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
    desc: 'عربة التسوق — راجعي قطعك قبل تأكيد الطلب. دفع عند الاستلام واسترجاع ١٤ يوم.',
    url: BASE + 'cart.html' },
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
