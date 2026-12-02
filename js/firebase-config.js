/* ============================================
   RAZMERA — إعدادات Firebase
   --------------------------------------------
   ⚠️ المكان الوحيد اللي بيتحط فيه إعدادات مشروعك.

   الخطوات:
   1) افتح console.firebase.google.com واعمل مشروع جديد (اسم: razmera)
   2) Build ← Authentication ← Get started ← Sign-in method:
      فعّل Phone و Google
   3) Project settings ← Your apps ← Web app (</>) ← سجّل تطبيق
      وانسخ كود firebaseConfig
   4) الصق القيم مكان الـ PASTE_HERE تحت
   5) Authentication ← Settings ← Authorized domains:
      ضيف qafost.github.io
   6) فعّل خطة Blaze (الدفع حسب الاستخدام) — مطلوبة لرسائل SMS
      وتكلفتها قروش لكل رسالة.

   طالما القيم PASTE_HERE، الموقع هيشتغل عادي
   وتسجيل الدخول هيظهر رسالة إنه لسه مش متربط.
   ============================================ */

window.RAZMERA_FIREBASE_CONFIG = {
  apiKey:            "PASTE_HERE",
  authDomain:        "PASTE_HERE",   /* مثال: razmera-12345.firebaseapp.com */
  projectId:         "PASTE_HERE",
  storageBucket:     "PASTE_HERE",
  messagingSenderId: "PASTE_HERE",
  appId:             "PASTE_HERE"
};
