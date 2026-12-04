# RAZMERA — الموقع الرسمي

لانجري وهوم وير — موقع ثابت (static) مبني للكبر: GitHub Pages للاستضافة + Firebase للحسابات + Cloudflare Workers لباك إند الواتساب.

## البنية

```
index.html          الصفحة الرئيسية + كل الشاشات المنبثقة (متجر، بحث، سلة، حسابي، تسجيل دخول)
checkout.html       إتمام الطلب (واتساب + دفع عند الاستلام + توصيل ثابت ١٠٠ ج.م)
track.html          تتبع الطلب برقم الطلب
js/checkout.js      منطق إتمام الطلب وحفظه (محلي + Firestore لو متفعّل)
js/track.js         منطق تتبع الطلب
css/styles.css      الستايل كله (موبايل أولًا، RTL، بريك بوينت للديسكتوب)
js/data.js          طبقة البيانات — المصدر الوحيد للمنتجات (Placeholder دلوقتي، Firestore بعدين)
js/app.js           العرض والتفاعل
js/auth.js          تسجيل الدخول: SMS OTP + Google + الواتساب
js/firebase-config.js   إعدادات Firebase + رقم واتساب المتجر + لينك الـ Worker
assets/             اللوجوهات وصور المنتجات المولّدة من هوية البراند
backend/worker.js   باك إند الدخول بالواتساب (Cloudflare Worker — خطة مجانية)
backend/wrangler.toml   إعدادات wrangler (اختياري — للنشر من لابتوب)
```

## قواعد مهمة

- **مفيش بيانات متناثرة في HTML.** كل المنتجات بتيجي من `js/data.js` عبر دوال async بنفس شكل واجهة Firestore، عشان الربط الحقيقي بعدين يكون تغيير في ملف واحد بس.
- **المنتجات الحالية Placeholder** لحد ما كتالوج البراند الحقيقي يجهز.
- الهوية ثابتة في متغيرات CSS أعلى `styles.css`: كريمي `#EDEAE3`، ذهبي `#B99B6C`، حبري `#161412`. الخطوط: Amiri / Marcellus / Tajawal من Google Fonts.
- **ممنوع أسرار في الريبو.** مفاتيح Firebase العامة مسموح بيها. أي حاجة سرية (مفتاح حساب الخدمة، Verify Token، App Secret) بتتحط في Cloudflare ← Worker ← Settings ← Variables and Secrets، ولا هنا ولا في الشات.

## تسجيل الدخول

- **رقم الموبايل (SMS OTP):** Firebase Phone Auth.
- **Google:** زر واحد.
- **الواتساب:** العميلة بتبعت كود لرقم المتجر، والـ Worker بيأكده وبيرجع توكن دخول Firebase. التفاصيل في `backend/worker.js`.

### نشر الباك إند (من الموبايل — الداشبورد)

1. Workers & Pages ← Create Worker ← اسم `razmera-login` ← Deploy.
2. Edit code ← الصق محتوى `backend/worker.js` ← Save and deploy.
3. Worker ← Settings ← Bindings ← KV Namespace ← Create ← اسم `razmera-codes` ← اسم المتغير `CODES`.
4. Worker ← Settings ← Variables and Secrets ← Secrets:
   - `FIREBASE_SERVICE_ACCOUNT` (محتوى ملف JSON من Firebase ← Service accounts)
   - `WHATSAPP_VERIFY_TOKEN` (أي كلمة سر من اختيارك)
5. لينك الـ Worker (`https://razmera-login.<sub>.workers.dev`) يتحط في `js/firebase-config.js` في `functionsUrl`.

أو من لابتوب: `npx wrangler deploy` من فولدر `backend/` (شوف `wrangler.toml`).

## الطلبات والتتبع

- `checkout.html` — إتمام الطلب: ملخص السلة، بيانات التوصيل، توصيل ثابت ١٠٠ ج.م لأي محافظة، دفع عند الاستلام. التأكيد بيحفظ الطلب على Firestore (بيوصل لوحة تحكم المتجر على طول) + نسخة محلية على جهاز العميلة (`rz_orders`). شاشة النجاح بتديها لينك التتبع الخاص بالطلب مع زرار نسخ ومشاركة.
- `track.html` — «طلباتي»: بتعرض كل طلبات الجهاز تلقائيًا من غير كود، وبتقرأ أحدث حالة من Firestore، وبتنمسح من الجهاز لما الطلب يتسلّم. وفيه إدخال كود يدوي لتتبع طلب من جهاز تاني (لينك التتبع `track.html?code=RZ-XXXXX` شغال من أي جهاز).


## لوحة التحكم (الأدمن)

- `admin.html` — لوحة تحكم المتجر (للموبايل برضه). الدخول بحساب Google المسموح بس (`qavento.ltd@gmail.com`). فيها:
  - **الطلبات**: إحصائيات (جديدة / الشهر / مبيعات الشهر)، قائمة كل الطلبات، تغيير الحالة (جديد ← مؤكد ← في الطريق ← تم التسليم) أو إلغاء، وزرار واتساب/اتصال بالعميلة.
  - **الفواتير**: إنشاء فاتورة من طلب موجود أو يدوي، ترقيم تلقائي (INV-1001…)، مشاركة لينك الفاتورة واتساب، وطباعة/PDF.
  - **المنتجات**: إضافة/تعديل/إخفاء منتجات، رفع صورة من الموبايل (بتتضغط وتتحفظ مع المنتج مجانًا)، بادجات «جديد» و«الأكثر مبيعًا». أول مرة فيه زرار «استيراد المنتجات الحالية» بينقل الكتالوج المؤقت لقاعدة البيانات.
  - **الأقسام**: إضافة/تعديل/حذف/ترتيب/إخفاء، مع صورة اختيارية.
  - **محتوى الموقع**: شريط الإعلان، نص وصور الهيرو، البانر، عناوين الأقسام، جملة الفوتر.
  - **المودات**: شتاء، صيف، خريف، ربيع، رمضان، العيد الصغير، عيد الأضحى، والأساسي. بتتطبق على المتجر كله بضغطة (`js/themes.js`).
  - **الإعدادات**: رسوم التوصيل ورقم الواتساب. كل الطلبات والفواتير والمنتجات فيها حذف.
  - معاينة: `admin.html?demo` بدون دخول، و`index.html?theme=winter` لمعاينة مود.
  - **قفل الوردية**: ملخص الوردية (طلبات، مبيعات، كاش)، حساب الفرق، وتقرير مقفول بيتحفظ ويتطبع. الوردية الجاية بتبدأ من وقت القفل.
  - على الكمبيوتر: سايدبار ثابت وجداول؛ على الموبايل: تبويبات سفلية وكروت. فاتورة جديدة فيها معاينة حية.
- `invoice.html?num=INV-1001` — صفحة فاتورة عامة للعميلة (قراءة فقط + طباعة).
- `js/data.js` — المتجر بيقرأ المنتجات من Firestore لو فيه منتجات متسجلة، ولو لسه فاضي بيرجع للكتالوج المؤقت تلقائيًا.

### تفعيل Firestore (خطوة واحدة من الكونسول — مطلوبة)

الطلبات مش هتوصل من غيرها، فهي الخطوة الوحيدة اللي لازم تتعمل قبل ما المتجر يستقبل طلبات حقيقية:

1. Firebase Console ← Firestore Database ← Create database ← Production mode ← اختار أقرب لوكيشن.
2. Rules ← الصق القواعد دي زي ما هي ← Publish:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() {
      return request.auth != null && request.auth.token.email_verified == true
        && request.auth.token.email == 'qavento.ltd@gmail.com';
    }
    match /orders/{code} {
      allow create: if request.resource.data.status == 'new';   // الموقع يحفظ الطلب لحظة التأكيد
      allow get, list, update, delete: if isAdmin();            // بيانات العميلة للأدمن بس
    }
    match /orders_public/{code} {
      allow get: if true;            // تتبّع الطلب برقمه: حالة وأصناف بس
      allow create: if request.resource.data.status == 'new';
      allow list, update, delete: if isAdmin();
    }
    match /products/{id} {
      allow get, list: if true;      // المتجر يقرأ الكتالوج
      allow write: if isAdmin();
    }
    match /invoices/{id} {
      allow read, write: if isAdmin();   // الفاتورة الأصلية للأدمن بس
    }
    match /invoices_public/{token} {
      allow get: if true;            // لينك الفاتورة بتوكن عشوائي مش بيتخمّن
      allow list, write: if isAdmin();
    }
    match /categories/{id} {
      allow get, list: if true;      // أقسام المتجر
      allow write: if isAdmin();
    }
    match /settings/{id} {
      allow get, list: if true;      // نصوص الموقع والمود الحالي
      allow write: if isAdmin();
    }
    match /media/{id} {
      allow get: if true;            // صور الهيرو (مضغوطة)
      allow write: if isAdmin();
    }
    match /shifts/{id} {
      allow read, write: if isAdmin();   // تقارير قفل الوردية
    }
    match /counters/{id} {
      allow read, write: if isAdmin();   // ترقيم الفواتير التسلسلي
    }
    match /users/{uid} {
      allow read: if request.auth != null && (request.auth.uid == uid || isAdmin());   // العميلة تشوف بياناتها، والأدمن يشوف صفحة الأعضاء
      allow write: if request.auth != null && request.auth.uid == uid;                 // رقم الموبايل اللي بتكتبه العميلة
    }
  }
}
```
