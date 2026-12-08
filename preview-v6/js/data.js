/* ============================================================
   RAZMERA v6 — طبقة البيانات.
   الكتالوج بيتقرأ كداتا وخلاص: مفيش HTML ومفيش كلاسات ومفيش قرار بصري هنا.
   ============================================================ */
const PROJECT = 'razmera-eg';
const KEY = 'AIzaSyB-pq0xWIHpK4WSWfWpm6yC2WwM5md-vbw';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

/* قيم Firestore بتيجي مغلّفة بنوعها — نفكها لشكل عادي */
function decode(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)]));
  return v;
}

async function getDoc(path) {
  const res = await fetch(`${BASE}/${path}?key=${KEY}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  const json = await res.json();
  return Object.fromEntries(Object.entries(json.fields || {}).map(([k, v]) => [k, decode(v)]));
}

/* منتج واحد بشكل ثابت: الحقول اللي أي واجهة محتاجاها، وبس */
/* المسارات في الكتالوج جذرية (assets/...) والبناء ده ساكن في مجلد تحته، فبنرفعها خطوة */
const asset = u => (typeof u === 'string' && u.startsWith('assets/')) ? '../' + u : u;

export const CATEGORIES = [
  { id: 'lingerie', name: 'لانجري', subtitle: 'قطع ناعمة بتفاصيل فاخرة' },
  { id: 'homeware', name: 'هوم وير', subtitle: 'لمسة دفء لبيتك' }
];

export function normaliseProduct(p) {
  const images = (Array.isArray(p.images) && p.images.length ? p.images : [p.image]).filter(Boolean).map(asset);
  return {
    id: String(p.id || ''),
    code: p.code || '',
    name: p.name || '',
    price: Number(p.price) || 0,
    oldPrice: Number(p.oldPrice) || 0,
    images,
    image: images[0] || '',
    category: p.category || '',
    isNew: !!p.isNew,
    bestseller: !!p.bestseller,
    description: p.description || '',
    variants: Array.isArray(p.variants) ? p.variants : []
  };
}

let _catalogue = null;

export async function getCatalogue() {
  if (_catalogue) return _catalogue;
  const bundle = await getDoc('settings/catalog_0');
  /* الحقل d هو JSON كنص، وparts بيقول هل مقسوم على أكتر من حقل */
  const raw = JSON.parse(bundle.d || '{}');
  const products = (raw.products || []).filter(p => p && !p.hidden).map(normaliseProduct);
  _catalogue = {
    products,
    categories: raw.categories || [],
    settings: raw.settings || {},
    version: String(bundle.v || '')
  };
  return _catalogue;
}

export async function getSite() {
  return getDoc('settings/site');
}
