/* ============================================
   RAZMERA — الصفحة الرئيسية (v3)
   العرض والتفاعل فقط — البيانات جاية من js/data.js
   ============================================ */

/* تنسيق السعر بالجنيه */
function formatPrice(n) {
  return n.toLocaleString('en-EG') + ' ج.م';
}

/* بطاقة منتج واحدة (HTML) */
function productCard(p) {
  const badge = p.discount
    ? `<span class="badge sale">${p.discount}</span>`
    : (p.isNew ? '<span class="badge">جديد</span>' : '');
  const oldPrice = p.oldPrice ? `<s>${p.oldPrice.toLocaleString('en-EG')}</s>` : '';
  const img = p.image
    ? `<img class="real" src="${p.image}" alt="${p.name}" loading="lazy">`
    : `<img class="m" src="assets/logo-mark.png" alt="" aria-hidden="true">`;
  return `
    <article class="pcard reveal" data-id="${p.id}">
      ${badge}
      <button class="heart" data-wish="${p.id}" aria-label="أضيفي ${p.name} للمفضلة">
        <svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/></svg>
      </button>
      <div class="ph" style="background:${p.tone}">${img}</div>
      <div class="info">
        <b>${p.name}</b>
        <div class="row">
          <span class="price">${formatPrice(p.price)}${oldPrice}</span>
          <button class="qadd" data-add="${p.id}" aria-label="أضيفي ${p.name} للسلة">
            <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>
      </div>
    </article>`;
}

/* شريط "وصل حديثًا" */
async function renderRail() {
  const wrap = document.getElementById('rail');
  if (!wrap) return;
  const products = await window.RAZMERA_DATA.getNewArrivals();
  wrap.innerHTML = products.map(productCard).join('');
}

/* شبكة "الأكثر مبيعًا" */
async function renderGrid() {
  const wrap = document.getElementById('grid');
  if (!wrap) return;
  const products = await window.RAZMERA_DATA.getBestsellers();
  wrap.innerHTML = products.map(productCard).join('');
}

/* فلاتر الأقسام: بتغيّر محتوى الشريط حسب الاختيار */
function bindChips() {
  const chips = document.getElementById('chips');
  const rail = document.getElementById('rail');
  if (!chips || !rail) return;
  chips.addEventListener('click', async e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    chips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    const products = await window.RAZMERA_DATA.getProducts(chip.dataset.filter);
    rail.innerHTML = products.map(productCard).join('');
    rail.scrollTo({ left: 0, behavior: 'smooth' });
  });
}

/* السلة — حالة بسيطة دلوقتي، هتتربط بسيستم السلة الحقيقي */
const cart = {
  count: 0,
  add(btn) {
    this.count++;
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = this.count.toLocaleString('ar-EG');
      el.hidden = false;
    });
    if (btn) {
      btn.classList.add('added');
      setTimeout(() => btn.classList.remove('added'), 900);
    }
  }
};

/* المفضلة — تفعيل القلب محليًا لحد ما تتربط بحساب المستخدم */
function bindCardActions() {
  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) { cart.add(add); return; }
    const wish = e.target.closest('[data-wish]');
    if (wish) wish.classList.toggle('on');
  });
}

/* الظهور التدريجي عند السكرول — بينضاف للعناصر الجديدة كمان */
let revealIO = null;
function initReveal() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
    return;
  }
  revealIO = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (en.isIntersecting) {
        en.target.classList.add('in');
        revealIO.unobserve(en.target);
      }
    }
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => revealIO.observe(el));

  /* عناصر بتتبني بعدين (الفلاتر) */
  const mo = new MutationObserver(() => {
    document.querySelectorAll('.reveal:not(.in)').forEach(el => revealIO.observe(el));
  });
  mo.observe(document.body, { childList: true, subtree: true });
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
  bindCardActions();
  bindChips();
  setYear();
  await Promise.all([renderRail(), renderGrid()]);
  initReveal();
  previewMode();
}

init();
