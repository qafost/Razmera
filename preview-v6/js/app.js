/* ============================================================
   RAZMERA v6 — تشغيل السكيليتون.
   بيثبت إن الداتا بتوصل للصفحة. مفيش تصميم هنا.
   ============================================================ */
import { getCatalogue } from './data.js';

const num = n => Number(n).toLocaleString('en-EG');

async function main() {
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

  const count = document.getElementById('catalogue-count');
  const list = document.getElementById('catalogue');
  try {
    const { products } = await getCatalogue();
    if (count) count.textContent = `${num(products.length)} موديل في الكتالوج`;
    if (list) {
      list.innerHTML = products.map(p =>
        `<li data-product="${p.id}">${p.name} — ${num(p.price)}</li>`).join('');
    }
  } catch (err) {
    if (count) count.textContent = 'الكتالوج مش راجع: ' + err.message;
  }
}

main();
