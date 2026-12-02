# RAZMERA — الموقع الرسمي

لانجري وهوم وير — موقع ثابت (static) مبني للكبر: GitHub Pages للاستضافة + Firebase للحسابات وقاعدة البيانات.

## البنية

```
index.html          الصفحة الرئيسية + كل الشاشات المنبثقة (متجر، بحث، سلة، حسابي، تسجيل دخول)
css/styles.css      الستايل كله (موبايل أولًا، RTL، بريك بوينت للديسكتوب)
js/data.js          طبقة البيانات — المصدر الوحيد للمنتجات (Placeholder دلوقتي، Firestore بعدين)
js/app.js           العرض والتفاعل
js/auth.js          تسجيل الدخول: SMS OTP + Google + الواتساب
js/firebase-config.js   إعدادات Firebase + رقم واتساب المتجر (المكان الوحيد اللي بيتعدل)
assets/             اللوجوهات وصور المنتجات المولّدة من هوية البراند
functions/          باك إند الدخول بالواتساب (Cloud Functions)
firebase.json       إعدادات نشر الـ Functions وقواعد Firestore
firestore.rules     قواعد قاعدة البيانات (مغلقة — كل حاجة خلف الباك إند)
```

## قواعد مهمة

- **مفيش بيانات متناثرة في HTML.** كل المنتجات بتيجي من `js/data.js` عبر دوال async بنفس شكل واجهة Firestore، عشان الربط الحقيقي بعدين يكون تغيير في ملف واحد بس.
- **المنتجات الحالية Placeholder** لحد ما كتالوج البراند الحقيقي يجهز.
- الهوية ثابتة في متغيرات CSS أعلى `styles.css`: كريمي `#EDEAE3`، ذهبي `#B99B6C`، حبري `#161412`. الخطوط: Amiri / Marcellus / Tajawal من Google Fonts.
- **ممنوع أسرار في الريبو.** مفاتيح Firebase العامة مسموح بيها، لكن `WHATSAPP_VERIFY_TOKEN` وأي App Secret بيتحطوا في `functions/.env` (مستثنى من git).

## تسجيل الدخول

- **رقم الموبايل (SMS OTP):** Firebase Phone Auth — جاهز.
- **Google:** زر واحد — جاهز.
- **الواتساب:** العميلة بتبعت كود لرقم المتجر، وCloud Function بتأكده وبترجع توكن دخول. التفاصيل في `functions/index.js` والإعداد في `functions/.env.example`.

نشر الباك إند (من فولدر الريبو):

```bash
npm i -g firebase-tools
firebase login
firebase use razmera-eg
firebase deploy --only functions,firestore:rules
```

بعدها الـ webhook URL بتاع Meta هو:
`https://us-central1-razmera-eg.cloudfunctions.net/whatsappWebhook`
