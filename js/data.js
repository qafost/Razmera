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
   - السعر بالجنيه المصري كرقم صريح، وoldPrice اختياري للعروض
   - image: null لحد ما توصل صور حقيقية (المكان جاهز في الـ UI)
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
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: null,
      tone: 'linear-gradient(160deg,#E6D3C8,#C4A68F)'
    },
    {
      id: 'sample-2',
      name: 'روب حرير بحزام',
      price: 960,
      oldPrice: 1200,
      category: 'lingerie',
      isNew: false,
      bestseller: false,
      discount: 'خصم ٢٠٪',
      image: null,
      tone: 'linear-gradient(160deg,#E2D8C8,#BBA582)'
    },
    {
      id: 'sample-3',
      name: 'قميص نوم قطن',
      price: 650,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: null,
      tone: 'linear-gradient(160deg,#DCCFC2,#B29C84)'
    },
    {
      id: 'sample-4',
      name: 'طقم دانتيل فاخر',
      price: 1450,
      oldPrice: null,
      category: 'lingerie',
      isNew: true,
      bestseller: false,
      discount: null,
      image: null,
      tone: 'linear-gradient(160deg,#E8DFD3,#C4B295)'
    },
    {
      id: 'sample-5',
      name: 'طقم سرير قطن مصري',
      price: 2400,
      oldPrice: null,
      category: 'homeware',
      isNew: false,
      bestseller: true,
      discount: null,
      image: null,
      tone: 'linear-gradient(160deg,#E4D6C9,#B89E86)'
    },
    {
      id: 'sample-6',
      name: 'بيجامة ساتان بياقة',
      price: 1100,
      oldPrice: null,
      category: 'lingerie',
      isNew: false,
      bestseller: true,
      discount: null,
      image: null,
      tone: 'linear-gradient(160deg,#E7D2C6,#B08D77)'
    },
    {
      id: 'sample-7',
      name: 'مفرش طاولة كتان',
      price: 810,
      oldPrice: 950,
      category: 'homeware',
      isNew: false,
      bestseller: true,
      discount: 'خصم ١٥٪',
      image: null,
      tone: 'linear-gradient(160deg,#E9E1D3,#BFAE8C)'
    },
    {
      id: 'sample-8',
      name: 'روب قطيفة شتوي',
      price: 1350,
      oldPrice: null,
      category: 'lingerie',
      isNew: false,
      bestseller: true,
      discount: null,
      image: null,
      tone: 'linear-gradient(160deg,#E3D5CB,#AC927E)'
    }
  ];

  /* واجهة القراءة — نفس الشكل اللي هترجعه Firestore بعدين */
  async function getNewArrivals() {
    return PLACEHOLDER_PRODUCTS.filter(p => p.isNew || p.discount).slice(0, 8);
  }

  async function getBestsellers() {
    return PLACEHOLDER_PRODUCTS.filter(p => p.bestseller).slice(0, 4);
  }

  async function getProducts(filter) {
    switch (filter) {
      case 'lingerie':   return PLACEHOLDER_PRODUCTS.filter(p => p.category === 'lingerie');
      case 'homeware':   return PLACEHOLDER_PRODUCTS.filter(p => p.category === 'homeware');
      case 'new':        return PLACEHOLDER_PRODUCTS.filter(p => p.isNew);
      case 'bestseller': return PLACEHOLDER_PRODUCTS.filter(p => p.bestseller);
      case 'sale':       return PLACEHOLDER_PRODUCTS.filter(p => p.oldPrice);
      default:           return PLACEHOLDER_PRODUCTS.slice();
    }
  }

  async function getProductById(id) {
    return PLACEHOLDER_PRODUCTS.find(p => p.id === id) || null;
  }

  return { getNewArrivals, getBestsellers, getProducts, getProductById };
})();
