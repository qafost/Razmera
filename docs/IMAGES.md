# صور الـERP: RZ.img (js/erp/lib/img.js)

مفيش تغيير في الداتا: `product.image` يفضل نص (مسار نسبي أو data:URL). الأصول القديمة (png) متحفوظة، وجنبها WebP.

## الملفات الجاهزة
`assets/products/pN.webp` (600x760) و `pN-thumb.webp` (240px). نفس الاسم، الامتداد بس بيتغير. نفس الشيء للوجو في assets/.

## الـAPI
- `RZ.img.html(url, {size:'thumb'|'full', w, h, alt, cls})` يرجّع `<picture>` فيه WebP + بديل، `loading=lazy`، `decoding=async`، ومربع بلون بيج خفيف لحد ما الصورة توصل. لازم w/h.
- `RZ.img.src(url, size)` الرابط بس (WebP لو المسار محلي والمتصفح بيدعمه).
- `RZ.img.observe(root)` للأماكن اللي عايزة تفضل background-image: حطي `data-bg="url"` (و`data-size`) بدل `style`، وبعد ما تكتبي الـinnerHTML نادي observe.
- `RZ.img.compress(file, {maxDim:600, maxBytes:30000})` يرجّع data:URL بصيغة WebP (JPEG لو مش مدعوم). بديل `compressImage` في admin.js.
data:URL والروابط الخارجية بترجع زي ما هي (مفيش بديل WebP ليهم).

## فين تنادي (لـ sales.js، ماتحطّيتش أنا)
1. erp.html: أضيفي `<script src="js/erp/lib/img.js?v=1"></script>` قبل core.js.
2. sales.js سطر ~93 (صف الفاتورة) بدل `<span class="ms-thumb" style="background-image:...">`:
   `'<td>' + RZ.img.html(p.image, {w:34, h:34, size:'thumb'}) + '</td>'`
3. sales.js سطر ~175 (نتايج البحث): `RZ.img.html(p.image, {w:28, h:28, size:'thumb'})`.
4. قائمة المنتجات (inventory.js): نفس النداء، `loading=lazy` بيخلي الصفوف خارج الشاشة ماتحمّلش.
5. admin.js ~1590: `bindImagePick` يستخدم `RZ.img.compress` بدل compressImage (الحد 50000 حرف حاليًا).
