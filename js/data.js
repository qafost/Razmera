/* ============================================
   RAZMERA — طبقة البيانات
   --------------------------------------------
   الملف ده هو المصدر الوحيد لبيانات الموقع.
   دلوقتي بيرجّع بيانات Placeholder مؤقتة،
   ولما Firebase Firestore يتربط، الدوال دي
   هتقرأ من قاعدة البيانات بدل المصفوفة —
   من غير أي تغيير في باقي الكود.

   البنية الجاهزة للكبر:
   - كل منتج ليه id ثابت (هيبقى هو نفسه document id في Firestore)
   - category: 'lingerie' | 'homeware'
   - السعر بالقرش/الجنيه المصري كرقم صريح
   ============================================ */

window.RAZMERA_DATA = (function () {
  'use strict';

  /* -------------------------------------------------
     ⚠️ بيانات Placeholder مؤقتة للشكل فقط.
     تتستبدل بالكتالوج الحقيقي من صاحب البراند،
     وبعدها بقراءة مباشرة من Firestore.
     ------------------------------------------------- */
  const PLACEHOLDER_PRODUCTS = [
    {
      id: 'sample-1',
      name: 'طقم ساتان كلاسيك',
      price: 850,
      category: 'lingerie',
      tag: 'قطعة الأسبوع',
      desc: 'ساتان ناعم بقصّة مريحة وتفاصيل دانتيل على الأطراف.',
      isNew: true,
      featured: true,
      image: null, /* مفيش صور حقيقية لسه — المكان جاهز */
      tone: 'linear-gradient(160deg,#E6D3C8,#BFA084)'
    },
    {
      id: 'sample-2',
      name: 'روب حرير بحزام',
      price: 1200,
      category: 'lingerie',
      isNew: true,
      featured: false,
      image: null,
      tone: 'linear-gradient(160deg,#E2D8C8,#BBA582)'
    },
    {
      id: 'sample-3',
      name: 'طقم سرير قطن مصري',
      price: 2400,
      category: 'homeware',
      isNew: false,
      featured: false,
      image: null,
      tone: 'linear-gradient(160deg,#E8DFD3,#C4B295)'
    }
  ];

  /* واجهة القراءة — نفس الشكل اللي هترجعه Firestore بعدين */
  async function getNewArrivals() {
    return PLACEHOLDER_PRODUCTS.slice();
  }

  async function getProductById(id) {
    return PLACEHOLDER_PRODUCTS.find(p => p.id === id) || null;
  }

  return { getNewArrivals, getProductById };
})();
