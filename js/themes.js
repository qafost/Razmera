/* ============================================
   RAZMERA — مودات المواسم والأعياد
   --------------------------------------------
   ملف مشترك بين المتجر ولوحة التحكم.
   كل مود عبارة عن مجموعة ألوان بتتطبق على
   متغيرات CSS في :root من خلال
   html[data-theme="..."] في css/styles.css.

   المود النشط بيتحفظ في Firestore:
   settings/site ← { theme: 'winter' }
   والمتجر بيطبقه لكل الزوار على طول.
   ============================================ */

window.RAZMERA_THEMES = (function () {
  'use strict';

  const THEMES = [
    {
      id: 'default',
      name: 'الأساسي',
      desc: 'هوية رازميرا — كريمي وأسود وذهبي',
      dots: ['#EDEAE3', '#161412', '#B99B6C']
    },
    {
      id: 'winter',
      name: 'الشتاء',
      desc: 'أزرق ثلجي هادي مع لمسة فضية',
      dots: ['#E8EDF3', '#101826', '#8AA6C6']
    },
    {
      id: 'summer',
      name: 'الصيف',
      desc: 'رملي دافي بلمسة برتقالي',
      dots: ['#F6EDDD', '#1D150C', '#D59A5B']
    },
    {
      id: 'autumn',
      name: 'الخريف',
      desc: 'طيني دافي بروح الموسم',
      dots: ['#EFE7DB', '#211408', '#B8723B']
    },
    {
      id: 'spring',
      name: 'الربيع',
      desc: 'أخضر فاتح منعش',
      dots: ['#EBF1E7', '#121C10', '#8CA96F']
    },
    {
      id: 'ramadan',
      name: 'رمضان',
      desc: 'ليلي فاخر مع ذهبي — روح الشهر الكريم',
      dots: ['#151824', '#F0EBDD', '#C9A96A']
    },
    {
      id: 'eid_fitr',
      name: 'العيد الصغير',
      desc: 'أخضر فرحة مع ذهبي',
      dots: ['#EAF3EC', '#0F2016', '#C2A354']
    },
    {
      id: 'eid_adha',
      name: 'عيد الأضحى',
      desc: 'عنابي دافي مع ذهبي',
      dots: ['#F2E9E4', '#22100F', '#C08A4E']
    }
  ];

  function byId(id) {
    return THEMES.find(t => t.id === id) || THEMES[0];
  }

  /* تطبيق المود على الصفحة الحالية */
  function apply(id) {
    const t = byId(id).id;
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('rz-theme', t); } catch (e) {}
  }

  /* أول ما الملف يتحمل نطبق آخر مود اتحفظ عشان مفيش وميض */
  try { const saved = localStorage.getItem('rz-theme'); if (saved) document.documentElement.setAttribute('data-theme', byId(saved).id); } catch (e) {}

  function current() {
    return document.documentElement.getAttribute('data-theme') || 'default';
  }

  return { THEMES, byId, apply, current };
})();
