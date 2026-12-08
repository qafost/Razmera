/* رقم الواتساب في صفحة التواصل: نفس اللي في إعدادات الموقع، ولو مفيش بيفضل المكتوب. */
(async function () {
  const el = document.getElementById('contact-wa');
  const D = window.RAZMERA_DATA;
  if (!el || !D || !D.getSiteSettings) return;
  try {
    const s = await D.getSiteSettings();
    const w = s && s.whatsapp ? String(s.whatsapp).replace(/\D/g, '') : '';
    if (w) { el.href = 'https://wa.me/' + w; el.textContent = '+' + w; }
  } catch (e) {}
})();
