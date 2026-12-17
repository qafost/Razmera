/* Build the RAZMERA store pages: shared chrome + page bodies -> store/*.html
   Run: node store/build.mjs   (from the repo root, or from inside store/) */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('./', import.meta.url);
const R = p => readFileSync(new URL(p, root), 'utf8');

const sprite = R('assets/icons.svg');
const topbar = R('src/partials/topbar.html');
const footer = R('src/partials/footer.html');
const bbar = R('src/partials/bbar.html');

const V = 'v=1';           // bump to bust the css/js cache after a deploy

function head(title, tab) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f7f2ea">
<title>${title}</title>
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
  ['index.html', 'home.html', 'home', 'RAZMERA — المجموعة الجديدة'],
  ['shop.html', 'shop.html', 'shop', 'RAZMERA — المتجر'],
  ['product.html', 'product.html', 'product', 'RAZMERA — تفاصيل القطعة'],
  ['cart.html', 'cart.html', 'cart', 'RAZMERA — عربة التسوق'],
  ['search.html', 'search.html', 'search', 'RAZMERA — البحث']
];

for (const [out, src, tab, title] of PAGES) {
  const body = R('src/pages/' + src);
  const bar = bbar.replace(`data-tab="${tab}"`, `data-tab="${tab}" class="on"`);
  writeFileSync(new URL(out, root), head(title, tab) + body + '\n' + footer + '\n' + bar + '\n</body>\n</html>\n');
  console.log('built', out);
}
