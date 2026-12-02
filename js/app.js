/* ============================================
   RAZMERA — الصفحة الرئيسية
   العرض والتفاعل فقط — البيانات جاية من js/data.js
   ============================================ */

/* تنسيق السعر بالجنيه */
function formatPrice(n) {
  return n.toLocaleString('en-EG') + ' ج.م';
}

/* بناء قسم "وصل حديثًا" */
async function renderProducts() {
  const wrap = document.getElementById('products');
  if (!wrap) return;

  const products = await window.RAZMERA_DATA.getNewArrivals();
  const featured = products.find(p => p.featured);
  const rest = products.filter(p => !p.featured);

  let html = '';

  if (featured) {
    html += `
      <article class="feature reveal">
        <div class="ph" style="background:${featured.tone}">
          <img src="assets/logo-mark.png" alt="" aria-hidden="true">
        </div>
        <div class="finfo">
          <div class="tag">${featured.tag || 'مختار لكِ'}</div>
          <b>${featured.name}</b>
          <p>${featured.desc || ''}</p>
          <div class="row">
            <span class="price">${formatPrice(featured.price)}</span>
            <button class="add-btn" data-add="${featured.id}" aria-label="أضيفي ${featured.name} للسلة">
              <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
            </button>
          </div>
        </div>
      </article>`;
  }

  html += '<div class="prod-grid">';
  for (const p of rest) {
    html += `
      <article class="prod reveal">
        ${p.isNew ? '<span class="badge">جديد</span>' : ''}
        <div class="ph" style="background:${p.tone}">
          <img src="assets/logo-mark.png" alt="" aria-hidden="true">
        </div>
        <div class="info">
          <b>${p.name}</b>
          <span class="price">${formatPrice(p.price)}</span>
        </div>
      </article>`;
  }
  html += '</div>';

  wrap.innerHTML = html;
}

/* شريط البراند المتحرك: تكرار المحتوى للحركة المستمرة */
function buildMarquee() {
  const track = document.getElementById('marquee-track');
  if (!track) return;
  const unit = '<span>RAZMERA</span><i>✦</i><span>LINGERIE</span><i>✦</i><span>HOME WARE</span><i>✦</i>';
  track.innerHTML = unit.repeat(6);
}

/* عداد السلة — حالة بسيطة دلوقتي، هتتربط بسيستم السلة الحقيقي */
const cart = {
  count: 0,
  add(id) {
    this.count++;
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = this.count;
      el.hidden = false;
    });
  }
};

function bindAddButtons() {
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-add]');
    if (btn) cart.add(btn.dataset.add);
  });
}

/* الظهور التدريجي عند السكرول */
function initReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach(el => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (en.isIntersecting) {
        en.target.classList.add('in');
        io.unobserve(en.target);
      }
    }
  }, { threshold: 0.12 });
  els.forEach(el => io.observe(el));
}

/* السنة الحالية في الفوتر */
function setYear() {
  const el = document.getElementById('year');
  if (el) el.textContent = new Date().getFullYear().toLocaleString('ar-EG', { useGrouping: false });
}

/* وضع المعاينة: ?static-nav يخلي شريط التنقل في مكانه
   ويظهر كل العناصر فورًا من غير أنيميشن (للسكرين شوت والاختبار) */
function previewMode() {
  if (new URLSearchParams(location.search).has('static-nav')) {
    document.body.classList.add('static-nav');
    const st = document.createElement('style');
    st.textContent = '.reveal{transition:none!important;opacity:1!important;transform:none!important}';
    document.head.appendChild(st);
  }
}

async function init() {
  buildMarquee();
  bindAddButtons();
  setYear();
  await renderProducts();
  initReveal();
  previewMode();
}

init();
