/* RZ.img: مساعد الصور للـERP (WebP + بديل PNG/JPEG + تحميل كسول + لون مؤقت لحد ما الصورة توصل).
   مفيش تغيير في شكل البيانات: حقل product.image يفضل نص (مسار أو data:URL).
   الاستخدام: انظر docs/IMAGES.md */
(function () {
  const RZ = (window.RZ = window.RZ || {});
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isData = u => /^data:/i.test(u);
  const isLocal = u => u && !isData(u) && !/^https?:|^blob:/i.test(u);   // مسار نسبي داخل الموقع
  const webpOk = (function () { try { return document.createElement('canvas').toDataURL('image/webp').indexOf('data:image/webp') === 0; } catch (e) { return false; } })();

  /* نسخ WebP الجاهزة جنب الأصل: p1.png -> p1.webp (كبيرة) و p1-thumb.webp (مصغّرة 240px) */
  function variant(url, size) {
    if (!isLocal(url) || !webpOk) return url;
    const m = /^(.*)\.(png|jpe?g)$/i.exec(url);
    return m ? m[1] + (size === 'thumb' ? '-thumb' : '') + '.webp' : url;
  }

  /* src(url, 'thumb'|'full'): الرابط المناسب. data:URL والروابط الخارجية بترجع زي ما هي */
  RZ.img = {
    webpOk,
    src: (url, size) => url ? variant(url, size || 'full') : '',

    /* html(url, {size, alt, cls, w, h}): <picture> فيه WebP + بديل، loading=lazy، decoding=async،
       وخلفية لون خفيف (class rz-img) بتختفي لما الصورة تكمل. لازم w/h عشان الصفحة ماتتهزش. */
    html(url, o) {
      o = o || {}; const size = o.size || 'thumb';
      if (!url) return '<span class="rz-img ' + esc(o.cls || '') + '" style="width:' + (o.w || 34) + 'px;height:' + (o.h || 34) + 'px"></span>';
      const m = isLocal(url) && /^(.*)\.(png|jpe?g)$/i.exec(url);
      const img = '<img src="' + esc(url) + '" alt="' + esc(o.alt || '') + '" width="' + (o.w || 34) + '" height="' + (o.h || 34) + '" loading="lazy" decoding="async" onload="this.parentNode.classList.add(\'ok\')">';
      const inner = m ? '<source type="image/webp" srcset="' + esc(variant(url, size)) + '">' + img : img;
      return '<picture class="rz-img ' + esc(o.cls || '') + '" style="width:' + (o.w || 34) + 'px;height:' + (o.h || 34) + 'px">' + inner + '</picture>';
    },

    /* lazyBg(el): للأماكن اللي لسه بتستخدم background-image. حطي data-bg="url" بدل style، وبعدين RZ.img.observe(root) */
    observe(root) {
      const els = (root || document).querySelectorAll('[data-bg]:not([data-bgdone])');
      if (!('IntersectionObserver' in window)) { els.forEach(load); return; }
      const io = RZ.img._io || (RZ.img._io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { io.unobserve(x.target); load(x.target); } }), { rootMargin: '200px' }));
      els.forEach(el => io.observe(el));
    },

    /* compress(file|blob, {maxDim=600, maxBytes=30000}) -> Promise<dataURL> WebP لو المتصفح بيدعمه، وإلا JPEG.
       بديل compressImage في admin.js (نفس الشكل: نص data:URL، حقل image نفسه). */
    compress(file, o) {
      o = o || {}; const maxDim = o.maxDim || 600, maxBytes = o.maxBytes || 30000;
      return new Promise((res, rej) => {
        const url = URL.createObjectURL(file), img = new Image();
        img.onload = () => {
          const k = Math.min(1, maxDim / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
          const type = webpOk ? 'image/webp' : 'image/jpeg'; let q = 0.8, d = c.toDataURL(type, q);
          while (d.length > maxBytes && q > 0.3) { q -= 0.1; d = c.toDataURL(type, q); }
          res(d);
        };
        img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
        img.src = url;
      });
    }
  };
  function load(el) { el.setAttribute('data-bgdone', '1'); const u = el.getAttribute('data-bg'); if (!u) return; const i = new Image(); i.onload = () => { el.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; el.classList.add('ok'); }; i.src = RZ.img.src(u, el.getAttribute('data-size') || 'thumb'); }

  const st = document.createElement('style');
  st.textContent = '.rz-img{display:inline-block;background:var(--accent-soft);border-radius:8px;overflow:hidden;vertical-align:middle;flex:none}.rz-img img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .2s}.rz-img.ok img{opacity:1}[data-bg]{background:#efe6d6 center/cover no-repeat}';
  document.head.appendChild(st);
})();
