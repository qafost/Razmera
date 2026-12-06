/* ============================================================
   بيانات النموذج
   الأسعار والأسماء فاضية عن قصد: مفيش أسعار ولا أسماء منتجات
   حقيقية متسجلة لحد دلوقتي، والنموذج مش بيخترعها.
   السعر null = «٠٠٠ ج.م» في كل الشاشات.
   ============================================================ */
window.RZ = window.RZ || {};

RZ.CATEGORIES = [
  { id: 'all',      label: 'الكل' },
  { id: 'lingerie', label: 'لانجيري' },
  { id: 'pajama',   label: 'بيجامات' },
  { id: 'home',     label: 'مفارش' }
];

RZ.PRODUCTS = [
  { id:'p1', name:'اسم المنتج', price:null, oldPrice:null, cat:'lingerie', tag:'جديد',  sizes:['S','M','L','XL'], colors:['كريمي','أسود'] },
  { id:'p2', name:'اسم المنتج', price:null, oldPrice:null, cat:'pajama',   tag:null,     sizes:['S','M','L'],      colors:['كريمي','ذهبي'] },
  { id:'p3', name:'اسم المنتج', price:null, oldPrice:null, cat:'lingerie', tag:null,     sizes:['M','L','XL'],     colors:['أسود'] },
  { id:'p4', name:'اسم المنتج', price:null, oldPrice:null, cat:'home',     tag:null,     sizes:['مقاس واحد'],      colors:['كريمي'] },
  { id:'p5', name:'اسم المنتج', price:null, oldPrice:null, cat:'pajama',   tag:'جديد',  sizes:['S','M','L','XL'], colors:['كريمي','أسود','ذهبي'] },
  { id:'p6', name:'اسم المنتج', price:null, oldPrice:null, cat:'lingerie', tag:null,     sizes:['S','M'],          colors:['كريمي'] }
];

RZ.GOVS = ['القاهرة','الجيزة','الإسكندرية','القليوبية','الدقهلية','الشرقية','المنوفية','الغربية','البحيرة','كفر الشيخ',
'دمياط','بورسعيد','الإسماعيلية','السويس','شمال سيناء','جنوب سيناء','الفيوم','بني سويف','المنيا','أسيوط',
'سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح'];

RZ.getProduct = function(id){
  return RZ.PRODUCTS.find(function(p){ return p.id === id; }) || null;
};
