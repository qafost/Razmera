# RAZMERA — الموقع الرسمي

لانجري وهوم وير — موقع ثابت (static) مبني للكبر: GitHub Pages للاستضافة + Firebase للحسابات + Cloudflare Workers لباك إند الواتساب.

## البنية

```
index.html          الصفحة الرئيسية + كل الشاشات المنبثقة (متجر، بحث، سلة، حسابي، تسجيل دخول)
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
