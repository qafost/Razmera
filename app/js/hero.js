/* ============================================
   RAZMERA — الهيرو: سلايدر أوتوماتيك
   --------------------------------------------
   - بيتبدّل لوحده كل ٥ ثواني (Ken Burns + fade)
   - سحب بالإصبع، نقط، شريط تقدم، أسهم الكيبورد
   - بيقف عند اللمس أو التركيز أو لما التاب يختفي
   - بيحترم prefers-reduced-motion
   الصور بتيجي من لوحة التحكم (heroMain / heroTile1 / heroTile2)
   ============================================ */
'use strict';

(function () {
  const hero = document.getElementById('hero');
  if (!hero) return;

  const track = document.getElementById('hero-track');
  const slides = Array.prototype.slice.call(hero.querySelectorAll('.hero-slide'));
  const dots = Array.prototype.slice.call(hero.querySelectorAll('.hero-dot'));
  const content = document.getElementById('hero-content');
  const bar = document.getElementById('hero-bar');
  const DELAY = 5200;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (!slides.length) return;
  hero.classList.add('anim');


  if (slides.length < 2) {
    if (content) content.classList.add('in');
    if (bar) bar.style.display = 'none';
    const d = hero.querySelector('.hero-dots');
    if (d) d.style.display = 'none';
    return;
  }

  let index = 0;
  let timer = null;
  let paused = false;

  /* لما app.js يخلص يحدد شرائح الهيرو، نعيد الرسم على الشرائح المتبقية */
  window.addEventListener('rz:hero-ready', function () { index = 0; paint(); restart(); });
  window.addEventListener('load', function () { paint(); restart(); });

  /* الشرائح اللي اتحذفت (مفيش صورة أو بانر عريض) مش بتتحسب في التقليب */
  function liveSlides() {
    return slides.filter(function (s) { return !s.hidden; });
  }

  function paint() {
    const vis = liveSlides();
    if (!vis.length) return;
    if (index >= vis.length) index = 0;
    const active = vis[index];
    slides.forEach(function (slide) {
      const on = slide === active;
      slide.classList.toggle('is-active', on);
      slide.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    dots.forEach(function (dot, i) {
      const on = slides[i] === active;
      dot.classList.toggle('is-active', on);
      dot.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (content) {
      content.classList.remove('in');
      void content.offsetWidth; /* إعادة تشغيل الحركة */
      content.classList.add('in');
    }
    if (bar) {
      bar.style.transition = 'none';
      bar.style.transform = 'scaleX(0)';
      if (!reduce.matches && !paused) {
        void bar.offsetWidth;
        bar.style.transition = 'transform ' + DELAY + 'ms linear';
        bar.style.transform = 'scaleX(1)';
      }
    }
  }

  function restart() {
    clearTimeout(timer);
    if (reduce.matches || paused || document.hidden) return;
    timer = setTimeout(function () {
      const n = liveSlides().length || 1;
      index = (index + 1) % n;
      paint();
      restart();
    }, DELAY);
  }

  function go(next) {
    const n = liveSlides().length || 1;
    index = (next + n) % n;
    paint();
    restart();
  }

  function pause() { paused = true; clearTimeout(timer); }
  function resume() { paused = false; restart(); }

  dots.forEach(function (dot, i) {
    dot.addEventListener('click', function () { go(i); });
  });

  hero.addEventListener('pointerenter', pause);
  hero.addEventListener('pointerleave', resume);
  hero.addEventListener('focusin', pause);
  hero.addEventListener('focusout', resume);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pause(); else resume();
  });

  hero.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index + 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index - 1); }
  });

  /* سحب بالإصبع */
  let sx = null, sy = null;
  if (track) {
    track.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; });
    track.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      sx = sy = null;
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
      go(dx < 0 ? index + 1 : index - 1);
    });
    track.addEventListener('pointercancel', function () { sx = null; });
  }

  reduce.addEventListener('change', function () {
    if (reduce.matches) { clearTimeout(timer); if (bar) bar.style.transform = 'scaleX(1)'; }
    else resume();
  });

  paint();
  restart();
})();
