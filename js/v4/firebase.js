/* ============================================
   RAZMERA — إعدادات Firebase
   --------------------------------------------
   مشروع: razmera-eg (console.firebase.google.com)
   القيم دي مفاتيح عميل عامة — آمنة في الريبو،
   والحماية من قائمة الـ Authorized domains
   في إعدادات Authentication.
   ============================================ */

window.RAZMERA_FIREBASE_CONFIG = {
  apiKey:            "AIzaSyB-pq0xWIHpK4WSWfWpm6yC2WwM5md-vbw",
  authDomain:        "razmera-eg.firebaseapp.com",
  projectId:         "razmera-eg",
  storageBucket:     "razmera-eg.firebasestorage.app",
  messagingSenderId: "882635995160",
  appId:             "1:882635995160:web:95bea4852b11584923ab6d"
};

/* ============================================
   الدخول بالواتساب
   --------------------------------------------
   whatsappStoreNumber: رقم الواتساب بتاع المتجر
   بالصيغة الدولية من غير + ولا مسافات
   (مثال: 2010XXXXXXXX).

   ⚠️ للتجربة تقدر تحط الرقم التجريبي اللي Meta
   بتوّله في WhatsApp ← API Setup.
   --------------------------------------------
   functionsUrl: لينك الـ Cloudflare Worker
   (متظبط بالفعل — اللينك الحقيقي بتاعنا)
   ============================================ */
window.RAZMERA_WHATSAPP = {
  storeNumber: "201550218946",
  functionsUrl: "https://razmera-login.qavento-ltd.workers.dev"
};

/* لوحة تحكم المتجر: الحساب الوحيد المسموح ليه بالدخول.
   لازم يكون نفس الإيميل في قواعد Firestore (شوف README). */
window.RAZMERA_ADMIN = {
  email: "qavento.ltd@gmail.com"
};
