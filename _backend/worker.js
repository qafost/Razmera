/* ============================================
   RAZMERA — باك إند الدخول بالواتساب
   Cloudflare Worker (الخطة المجانية — بدون بطاقة)
   --------------------------------------------
   3 مسارات:

   POST /startWhatsAppLogin
     الموقع بينده عليها — بتعمل كود مؤقت
     وتحفظه في Firestore لمدة ٥ دقايق.

   GET|POST /whatsappWebhook
     Meta بتناديه:
     GET  للتحقق الأول (verify token)
     POST لما العميلة تبعت الكود على واتساب.

   POST /claimWhatsAppLogin
     الموقع بيسأل كل ٣ ثواني — لو الكود اتأكد،
     بيرجع Firebase custom token.

   v2: حالة الكود بتتخزن في Firestore (collection: loginCodes)
   بدل KV — لأن KV ممكن يرجّع نسخة قديمة لحد دقيقة.
   الوصول بحساب الخدمة (بيتخطى قواعد Firestore، والعميل مش
   بيقدر يقرأ المجموعة دي أصلًا).

   الإعدادات (Worker ← Settings):
     Variables and Secrets:
       FIREBASE_SERVICE_ACCOUNT  = محتوى ملف الـ JSON
         بتاع حساب الخدمة من Firebase (سري — سرّي)
       WHATSAPP_VERIFY_TOKEN     = أي كلمة سر تختارها
       WHATSAPP_APP_SECRET       = إجباري: توقيع رسايل Meta. من غيره
         الووركر بيرفض كل الرسايل الجاية (عشان محدش يزوّر رسالة
         ويكمّل دخول برقم مش بتاعه).
       WHATSAPP_TOKEN            = اختياري: Access Token من Meta (WhatsApp ← API Setup).
         لو موجود، بعد ما الكود يتأكد الووركر يبعت رد على واتساب فيه لينك
         بيرجّعها لصفحة الدخول (login.html?wa=الكود). من غيره الدخول شغال عادي.
       SITE_URL                  = اختياري، الافتراضي https://qafost.github.io/Razmera
     (مفيش KV خلاص — مش محتاج Binding)
   ============================================ */

const CODE_TTL_SECONDS = 300; /* الكود صالح ٥ دقايق */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/* ---------- أدوات ---------- */
function makeCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 8; i++) code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  return code;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

/* ---------- Firebase custom token (JWT بتوقيع حساب الخدمة) ---------- */
function pemToDer(pem) {
  const b64 = pem
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  return der.buffer;
}

function b64url(data) {
  let s;
  if (typeof data === 'string') {
    s = btoa(unescape(encodeURIComponent(data)));
  } else {
    const bytes = new Uint8Array(data);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    s = btoa(bin);
  }
  return s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let cachedKey = null;
async function signingKey(env) {
  if (cachedKey) return cachedKey;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  cachedKey = {
    email: sa.client_email,
    key: await crypto.subtle.importKey(
      'pkcs8',
      pemToDer(sa.private_key),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    )
  };
  return cachedKey;
}

async function createCustomToken(env, phone) {
  const { email, key } = await signingKey(env);
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: email,
    sub: email,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: now,
    exp: now + 3600,
    uid: phone,
    claims: { provider: 'whatsapp', phone }
  }));
  const unsigned = header + '.' + payload;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned)
  );
  return unsigned + '.' + b64url(signature);
}


/* ---------- Firestore (REST) بحساب الخدمة ---------- */
const COLLECTION = 'loginCodes';
let cachedAccess = null; /* { token, exp } */

async function accessToken(env) {
  const nowMs = Date.now();
  if (cachedAccess && cachedAccess.exp - 60000 > nowMs) return cachedAccess.token;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const { key } = await signingKey(env);
  const now = Math.floor(nowMs / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + '.' + payload;
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') +
      '&assertion=' + encodeURIComponent(unsigned + '.' + b64url(sig))
  });
  if (!res.ok) throw new Error('oauth ' + res.status);
  const data = await res.json();
  cachedAccess = { token: data.access_token, exp: nowMs + (data.expires_in || 3600) * 1000 };
  return cachedAccess.token;
}

function docUrl(env, code) {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  return 'https://firestore.googleapis.com/v1/projects/' + sa.project_id +
    '/databases/(default)/documents/' + COLLECTION + '/' + code;
}

async function fsGet(env, code) {
  const token = await accessToken(env);
  const res = await fetch(docUrl(env, code), { headers: { Authorization: 'Bearer ' + token } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('fs get ' + res.status);
  const doc = await res.json();
  const f = doc.fields || {};
  const data = {
    status: f.status && f.status.stringValue,
    phone: f.phone && f.phone.stringValue,
    expiresAt: f.expiresAt && Number(f.expiresAt.integerValue)
  };
  if (data.expiresAt && data.expiresAt < Date.now()) return null; /* انتهت */
  return data;
}

async function fsSet(env, code, data) {
  const token = await accessToken(env);
  const fields = {
    status: { stringValue: data.status },
    expiresAt: { integerValue: String(data.expiresAt) }
  };
  if (data.phone) fields.phone = { stringValue: data.phone };
  const res = await fetch(docUrl(env, code), {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) throw new Error('fs set ' + res.status);
}

async function fsDelete(env, code) {
  const token = await accessToken(env);
  await fetch(docUrl(env, code), { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
}

/* ---------- رد واتساب فيه لينك الرجوع (اختياري، محتاج WHATSAPP_TOKEN) ---------- */
async function sendLoginLink(env, metadata, to, code) {
  if (!env.WHATSAPP_TOKEN) return;
  const phoneId = (metadata && metadata.phone_number_id) || env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneId) return;
  const site = (env.SITE_URL || 'https://qafost.github.io/Razmera').replace(/\/+$/, '');
  const link = site + '/login.html?wa=' + encodeURIComponent(code);
  const res = await fetch('https://graph.facebook.com/v21.0/' + phoneId + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.WHATSAPP_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: String(to).replace(/\D/g, ''),
      type: 'text',
      text: { preview_url: false, body: 'تمام ✅ استلمنا رسالتك.\nكمّلي تسجيل الدخول من هنا:\n' + link }
    })
  });
  if (!res.ok) console.log('send link failed', res.status);
}

/* ---------- توقيع رسايل Meta (إجباري) ----------
   من غير السر مفيش طريقة نتأكد إن الرسالة جاية من Meta فعلاً —
   فأي حد يعرف رابط الووركر يقدر يبعت رسالة مزوّرة ويكمّل دخول
   بأي رقم. عشان كده: مفيش سر = مفيش استقبال. */
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function validSignature(env, request, rawBody) {
  if (!env.WHATSAPP_APP_SECRET) return false; /* السر مش متظبط — نرفض */
  const signature = request.headers.get('X-Hub-Signature-256') || '';
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.WHATSAPP_APP_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  const expected = 'sha256=' + [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, '0')).join('');
  return safeEqual(signature, expected);
}

/* ---------- حدود المعدّل + تنضيف الأكواد القديمة ----------
   كل عداد بيتخزن في Firestore (rateLimits/<key>) وبيتزوّد
   زيادة ذرّية في طلب واحد. لو Firestore وقع، بنعدّي
   (الدخول أهم من الحماية في اللحظة دي) وبنكتب في اللوج. */
async function bumpLimit(env, key, ttlSec) {
  try {
    const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
    const token = await accessToken(env);
    const doc = 'projects/' + sa.project_id + '/databases/(default)/documents/rateLimits/' + key;
    const res = await fetch('https://firestore.googleapis.com/v1/projects/' + sa.project_id + '/databases/(default)/documents:commit', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        writes: [{
          transform: {
            document: doc,
            fieldTransforms: [
              { fieldPath: 'n', increment: 1 },
              { fieldPath: 'expiresAt', setTo: { integerValue: String(Date.now() + ttlSec * 1000) } }
            ]
          }
        }]
      })
    });
    if (!res.ok) return 0;
    const data = await res.json();
    const out = data.writeResults && data.writeResults[0];
    const tr = out && out.transformResults && out.transformResults[0];
    return tr ? Number(tr.integerValue || 0) : 0;
  } catch (e) {
    console.log('limit error', String(e));
    return 0; /* مش عارفين نعدّ — منقفلش الباب في وش العميلة */
  }
}

/* عداد جوه نافذة زمنية محددة: المفتاح فيه رقم النافذة، فكل
   نافذة بتبدأ من صفر بدل ما العداد يفضل يزيد للأبد. */
function windowKey(name, id, windowSec) {
  return name + ':' + id + ':' + Math.floor(Date.now() / (windowSec * 1000));
}

/* علامة بتتاخد مرة واحدة كل فترة (للتنضيف) */
async function claimOnce(env, key, ttlSec) {
  try {
    const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
    const token = await accessToken(env);
    const url = 'https://firestore.googleapis.com/v1/projects/' + sa.project_id +
      '/databases/(default)/documents/rateLimits/' + key;
    const g = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (g.ok) {
      const d = await g.json();
      const exp = d.fields && d.fields.expiresAt && Number(d.fields.expiresAt.integerValue || 0);
      if (exp && exp > Date.now()) return false;
    }
    const p = await fetch(url + '?updateMask.fieldPaths=expiresAt', {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { expiresAt: { integerValue: String(Date.now() + ttlSec * 1000) } } })
    });
    return p.ok;
  } catch (e) {
    return false;
  }
}

function clientIp(request) {
  return (request.headers.get('CF-Connecting-IP') || 'unknown').replace(/[^0-9a-fA-F:.]/g, '').slice(0, 45) || 'unknown';
}

/* أكواد منتهية بتفضل في loginCodes للأبد — بنمسح دفعة صغيرة
   كل ٥ دقايق (علامة في rateLimits عشان ميتعملش مع كل طلب). */
async function sweepExpired(env) {
  try {
    if (!(await claimOnce(env, 'sweep', 300))) return;
    const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
    const token = await accessToken(env);
    const base = 'https://firestore.googleapis.com/v1/projects/' + sa.project_id + '/databases/(default)/documents';
    for (const collection of [COLLECTION, 'rateLimits']) {
      const q = await fetch(base + ':runQuery', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: collection }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'expiresAt' },
                op: 'LESS_THAN',
                value: { integerValue: String(Date.now()) }
              }
            },
            limit: 25
          }
        })
      });
      if (!q.ok) continue;
      const rows = await q.json();
      for (const row of rows) {
        const name = row && row.document && row.document.name;
        if (!name) continue;
        await fetch('https://firestore.googleapis.com/v1/' + name, {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + token }
        }).catch(() => null);
      }
    }
  } catch (e) {
    console.log('sweep error', String(e));
  }
}

/* ---------- المسارات ---------- */
async function handleStart(env, request) {
  const ip = clientIp(request);
  const short = await bumpLimit(env, windowKey('start', ip, 600), 3600);
  if (short > 6) return json({ error: 'rate_limited', message: 'حاول تاني بعد شوية' }, 429);
  const daily = await bumpLimit(env, windowKey('startday', ip, 86400), 172800);
  if (daily > 40) return json({ error: 'rate_limited', message: 'حاول تاني بكرة' }, 429);
  await sweepExpired(env);
  const code = makeCode();
  await fsSet(env, code, { status: 'pending', expiresAt: Date.now() + CODE_TTL_SECONDS * 1000 });
  return json({ code, expiresInSeconds: CODE_TTL_SECONDS });
}

async function handleClaim(env, request) {
  /* الموقع بيسأل كل ٣ ثواني — فالحد هنا واسع عن قصد
     (٤٠٠ في ١٠ دقايق) وكفاية عشان يوقف أي حد بيحاول يخمّن. */
  const ip = clientIp(request);
  const hits = await bumpLimit(env, windowKey('claim', ip, 600), 3600);
  if (hits > 400) return json({ error: 'rate_limited' }, 429);
  const body = await request.json().catch(() => ({}));
  const code = String(body.code || '').toUpperCase().trim();
  if (!/^[A-Z0-9]{8}$/.test(code)) return json({ status: 'invalid' }, 400);

  const data = await fsGet(env, code);
  if (!data) return json({ status: 'expired' });
  if (data.status !== 'verified') return json({ status: 'pending' });

  /* اتأكد — توكن استخدام مرة واحدة */
  const token = await createCustomToken(env, data.phone);
  await fsDelete(env, code);
  return json({ status: 'verified', token, phone: data.phone });
}

async function handleWebhook(env, request) {
  /* التحقق الأول من Meta */
  if (request.method === 'GET') {
    const url = new URL(request.url);
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    if (mode === 'subscribe' && token === env.WHATSAPP_VERIFY_TOKEN) {
      return new Response(challenge, { status: 200 });
    }
    return new Response('Forbidden', { status: 403 });
  }

  /* استقبال الرسايل */
  const rawBody = await request.text();
  if (!(await validSignature(env, request, rawBody))) {
    return new Response('Bad signature', { status: 403 });
  }

  try {
    const payload = JSON.parse(rawBody);
    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        for (const msg of (change.value && change.value.messages) || []) {
          if (msg.type !== 'text') continue;
          const text = ((msg.text && msg.text.body) || '').trim();
          const match = text.match(/RAZMERA[-\s]?([A-Z0-9]{8})/i);
          if (!match) continue;
          const code = match[1].toUpperCase();
          const phone = '+' + String(msg.from).replace(/\D/g, '');

          const data = await fsGet(env, code);
          if (!data) continue;
          if (data.status === 'pending') {
            await fsSet(env, code, { status: 'verified', phone, expiresAt: data.expiresAt });
            try { await sendLoginLink(env, change.value.metadata, msg.from, code); } catch (e) { console.log('link error', String(e)); }
          }
        }
      }
    }
  } catch (e) {
    console.log('webhook error', String(e));
    /* أي خطأ — لازم نرد 200 عشان Meta متعيدش الإرسال */
  }
  return new Response('EVENT_RECEIVED', { status: 200 });
}

/* ---------- مشاركة المنتجات والسلة (معاينة غنية في واتساب) ----------
   واتساب مبيشغّلش جافاسكريبت — فبيقرا وسوم og من الـ HTML مباشرة.
   المسارات:
     GET /p/:id        صفحة معاينة منتج (وبعدها بتحوّل للمتجر)
     GET /c?i=id:qty,  صفحة معاينة السلة
     GET /img/:id      صورة المنتج (بتفك الصورة المخزّنة base64)
   بتقرا باقة الكتالوج (settings/catalog_N) من Firestore قراءة عامة،
   وبتخزّنها ٥ دقايق عشان تقلّل القراءات. */
const SITE_URL = 'https://qafost.github.io/Razmera/';
const PROJECT_ID = 'razmera-eg';
let shareCache = { at: 0, products: null };

function fsVal(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  return null;
}

async function loadShareCatalog() {
  if (shareCache.products && Date.now() - shareCache.at < 300000) return shareCache.products;
  const base = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents/settings/catalog_';
  const get = async i => {
    const r = await fetch(base + i);
    if (!r.ok) return null;
    const f = (await r.json()).fields || {};
    return { parts: fsVal(f.parts) || 1, v: fsVal(f.v), d: fsVal(f.d) || '' };
  };
  const first = await get(0);
  if (!first) return shareCache.products || [];
  const docs = [first];
  for (let i = 1; i < first.parts; i++) {
    const d = await get(i);
    if (!d) return shareCache.products || [];
    docs.push(d);
  }
  let list = [];
  try { list = JSON.parse(docs.map(d => d.d).join('')).products || []; } catch (e) { list = []; }
  shareCache = { at: Date.now(), products: list.filter(p => !p.hidden) };
  return shareCache.products;
}

function escH(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const egp = n => Number(n || 0).toLocaleString('en-EG') + ' ج.م';

function absImage(p, origin) {
  if (!p || !p.image) return origin + '/img/_logo';
  if (/^https?:\/\//i.test(p.image)) return p.image;
  if (p.image.startsWith('data:')) return origin + '/img/' + encodeURIComponent(p.id);
  return SITE_URL + p.image.replace(/^\.?\//, '');
}

function ogPage(o) {
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<title>' + escH(o.title) + '</title>' +
    '<meta property="og:type" content="website">' +
    '<meta property="og:site_name" content="RAZMERA">' +
    '<meta property="og:locale" content="ar_EG">' +
    '<meta property="og:title" content="' + escH(o.title) + '">' +
    '<meta property="og:description" content="' + escH(o.desc) + '">' +
    '<meta property="og:image" content="' + escH(o.image) + '">' +
    '<meta property="og:url" content="' + escH(o.url) + '">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta http-equiv="refresh" content="0;url=' + escH(o.go) + '">' +
    '</head><body style="font-family:sans-serif;text-align:center;padding:40px">' +
    '<p><a href="' + escH(o.go) + '">افتحي المتجر</a></p>' +
    '<script>location.replace(' + JSON.stringify(o.go) + ')</script></body></html>';
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}

async function handleShare(url) {
  const origin = url.origin;
  const parts = url.pathname.split('/').filter(Boolean);
  const list = await loadShareCatalog();

  if (parts[0] === 'img') {
    const id = decodeURIComponent(parts[1] || '');
    const p = list.find(x => x.id === id);
    if (!p || !p.image) return Response.redirect(SITE_URL + 'assets/logo-mark.png', 302);
    if (/^https?:\/\//i.test(p.image)) return Response.redirect(p.image, 302);
    const m = /^data:([^;,]+);base64,(.*)$/s.exec(p.image);
    if (!m) return Response.redirect(SITE_URL + 'assets/logo-mark.png', 302);
    const bin = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
    return new Response(bin, { headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=86400' } });
  }

  if (parts[0] === 'p') {
    const id = decodeURIComponent(parts[1] || '');
    const p = list.find(x => x.id === id);
    const go = SITE_URL + '?p=' + encodeURIComponent(id);
    if (!p) return ogPage({ title: 'RAZMERA', desc: 'لانجري وهوم وير', image: SITE_URL + 'assets/logo-mark.png', url: url.href, go: SITE_URL });
    const price = egp(p.price) + (p.oldPrice ? ' (بدل ' + egp(p.oldPrice) + ')' : '');
    return ogPage({ title: p.name + ' — RAZMERA', desc: price + ' · الدفع عند الاستلام · تغليف سري', image: absImage(p, origin), url: url.href, go });
  }

  if (parts[0] === 'c') {
    const items = (url.searchParams.get('i') || '').split(',').map(s => s.split(':')).filter(a => a[0]).slice(0, 30);
    let n = 0, total = 0, first = null;
    for (const [id, q] of items) {
      const p = list.find(x => x.id === id);
      const qty = Math.max(1, Math.min(99, parseInt(q, 10) || 1));
      if (!p) continue;
      n += qty; total += p.price * qty;
      if (!first) first = p;
    }
    const go = SITE_URL + '?cart=' + encodeURIComponent(items.map(a => a[0] + ':' + (a[1] || 1)).join(','));
    if (!n) return ogPage({ title: 'RAZMERA', desc: 'لانجري وهوم وير', image: SITE_URL + 'assets/logo-mark.png', url: url.href, go: SITE_URL });
    return ogPage({ title: 'سلتي في RAZMERA (' + n + ' قطع)', desc: 'الإجمالي ' + egp(total) + ' · الدفع عند الاستلام', image: absImage(first, origin), url: url.href, go });
  }
  return null;
}

/* ---------- نقطة الدخول ---------- */

/* ==========================================================================
   إنشاء الطلب من المتجر — السعر والخصم والتوصيل بيتحسبوا هنا على السيرفر
   العميلة بتبعت المنتجات والكميات بس. أي سعر جاي من المتصفح بيتشال.
   ========================================================================== */
const ORDER_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية',
  'الغربية', 'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد',
  'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط',
  'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد',
  'مطروح', 'شمال سيناء', 'جنوب سيناء'
];

function r2(n) { return Math.round(Number(n) * 100) / 100; }
function newOrderCode() {
  const b = new Uint8Array(5);
  crypto.getRandomValues(b);
  return 'RZ-' + Array.from(b).map(x => ORDER_CODE_CHARS[x % ORDER_CODE_CHARS.length]).join('');
}

function fsBase(env) {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  return 'https://firestore.googleapis.com/v1/projects/' + sa.project_id +
    '/databases/(default)/documents/';
}
function fromVal(v) {
  if (!v || typeof v !== 'object') return null;
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.nullValue !== undefined) return null;
  if (v.arrayValue) return (v.arrayValue.values || []).map(fromVal);
  if (v.mapValue) return fromFields(v.mapValue.fields || {});
  return null;
}
function fromFields(f) {
  const out = {};
  for (const k of Object.keys(f)) out[k] = fromVal(f[k]);
  return out;
}
function toVal(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toVal) } };
  return { mapValue: { fields: toFields(v) } };
}
function toFields(obj) {
  const f = {};
  for (const k of Object.keys(obj)) f[k] = toVal(obj[k]);
  return f;
}
async function fsRead(env, path) {
  const token = await accessToken(env);
  const res = await fetch(fsBase(env) + path, { headers: { Authorization: 'Bearer ' + token } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('fs read ' + res.status);
  const j = await res.json();
  return fromFields(j.fields || {});
}
async function fsWriteDoc(env, path, obj) {
  const token = await accessToken(env);
  const res = await fetch(fsBase(env) + path, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFields(obj) })
  });
  if (!res.ok) throw new Error('fs write ' + res.status);
}

/* نفس منطق js/data.js بالحرف: العروض من الباقة، والأعمق خصمًا بيفوز */
function offerPctFor(p, offers, now) {
  let best = 0;
  (offers || []).forEach(o => {
    if (!o || o.active === false || !(Number(o.pct) > 0)) return;
    if (o.startsAt && now < o.startsAt) return;
    if (o.endsAt && now > o.endsAt + 864e5) return;
    if ((o.scope === 'product' && o.targetId === p.id) || (o.scope === 'category' && o.targetId === p.category)) {
      best = Math.max(best, Math.min(90, Number(o.pct)));
    }
  });
  return best;
}
function priceWithPct(price, pct) { return Math.round(Number(price) * (1 - pct / 100) * 100) / 100; }

async function loadCatalog(env) {
  const first = await fsRead(env, 'settings/catalog_0');
  if (!first) return { products: [], offers: [] };
  const docs = [first];
  const parts = Number(first.parts || 1);
  for (let i = 1; i < parts; i++) {
    const d = await fsRead(env, 'settings/catalog_' + i);
    if (!d) return { products: [], offers: [] };
    docs.push(d);
  }
  try {
    const out = JSON.parse(docs.map(d => d.d).join(''));
    return {
      products: Array.isArray(out.products) ? out.products : [],
      offers: Array.isArray(out.offers) ? out.offers : []
    };
  } catch (e) { return { products: [], offers: [] }; }
}

function shopFees(d) {
  const f = d && d.deliveryFees;
  if (!f || typeof f !== 'object') return null;
  const byGov = {};
  Object.keys(f.byGov || {}).forEach(g => { if (typeof f.byGov[g] === 'number' && f.byGov[g] >= 0) byGov[g] = f.byGov[g]; });
  return { def: (typeof f.default === 'number' && f.default >= 0) ? f.default : null, byGov };
}
function feeFor(gov, fees, base) {
  if (fees) {
    const v = gov && fees.byGov ? fees.byGov[gov] : undefined;
    if (typeof v === 'number' && v >= 0) return v;
    if (typeof fees.def === 'number' && fees.def >= 0) return fees.def;
  }
  return base;
}
function checkCoupon(c, sub) {
  const now = Date.now();
  if (!c || c.active === false) return { ok: false, msg: 'الكود ده مش موجود أو مش شغّال.' };
  if (c.startsAt && now < c.startsAt) return { ok: false, msg: 'الكود ده لسه ما بدأش.' };
  if (c.endsAt && now > c.endsAt + 864e5 - 1) return { ok: false, msg: 'الكود ده خلص.' };
  if (c.maxUses && (Number(c.uses) || 0) >= c.maxUses) return { ok: false, msg: 'الكود ده خلّص عدد مرات الاستخدام.' };
  if (c.minSubtotal && sub < c.minSubtotal) return { ok: false, msg: 'الكود ده بيشتغل على طلبات من ' + Number(c.minSubtotal) + ' ج.م فأكتر.' };
  if (!(Number(c.value) > 0) || (c.kind !== 'pct' && c.kind !== 'amount')) return { ok: false, msg: 'الكود ده مش متظبّط.' };
  return { ok: true, c: { code: c.id || c.code, kind: c.kind, value: Number(c.value) } };
}
function discountFor(sub, coupon) {
  if (!coupon) return 0;
  const d = coupon.kind === 'pct' ? Math.round(sub * coupon.value) / 100 : Math.min(coupon.value, sub);
  return Math.max(0, Math.min(d, sub));
}

const BAD = (msg, status) => json({ error: 'invalid', message: msg }, status || 400);

async function handleCreateOrder(env, request) {
  const ip = clientIp(request);
  const hits = await bumpLimit(env, windowKey('order', ip, 3600), 7200);
  if (hits > 12) return json({ error: 'rate_limited', message: 'حاولي تاني بعد شوية.' }, 429);

  const raw = await request.text();
  if (!raw || raw.length > 12000) return BAD('الطلب كبير أوي.');
  let body;
  try { body = JSON.parse(raw); } catch (e) { return BAD('الطلب مش مظبوط.'); }

  /* ---- بيانات العميلة ---- */
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').replace(/\s+/g, '');
  const gov = String(body.gov || '').trim();
  const address = String(body.address || '').trim();
  const notes = String(body.notes || '').trim();
  const payMethod = String(body.payMethod || 'cash').trim();
  const couponCode = String(body.coupon || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');

  if (name.length < 2 || name.length > 80) return BAD('الاسم ناقص.');
  if (!/^01[0-9]{9}$/.test(phone)) return BAD('رقم الموبايل مش مظبوط.');
  if (GOVERNORATES.indexOf(gov) === -1) return BAD('اختاري المحافظة.');
  if (address.length < 10 || address.length > 300) return BAD('العنوان ناقص.');
  if (notes.length > 300) return BAD('الملاحظات طويلة.');
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) return BAD('السلة فاضية.');

  const wanted = [];
  for (const it of body.items) {
    const id = String(it && it.id || '').trim();
    const qty = Number(it && it.qty);
    const variant = it && it.variant != null ? String(it.variant).trim().slice(0, 60) : '';
    if (!id || id.length > 60) return BAD('صنف مش مظبوط.');
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) return BAD('كمية مش مظبوطة.');
    wanted.push({ id, qty, variant });
  }

  /* ---- الكتالوج والإعدادات من السيرفر ---- */
  const cat = await loadCatalog(env);
  const byId = {};
  cat.products.forEach(p => { if (p && p.id) byId[p.id] = p; });
  const site = await fsRead(env, 'settings/site').catch(() => null);
  const shop = await fsRead(env, 'settings/shop').catch(() => null);
  const baseFee = site && Number(site.deliveryFee) >= 0 && site.deliveryFee !== '' && site.deliveryFee != null
    ? Number(site.deliveryFee) : 100;
  const fees = shopFees(shop);

  const items = [];
  const now = Date.now();
  for (const w of wanted) {
    const p = byId[w.id];
    if (!p || p.hidden) return BAD('فيه صنف مش متاح دلوقتي، حدّثي السلة.');
    const vars = Array.isArray(p.variants) ? p.variants.filter(v => v && (v.key != null || v.label)) : [];
    if (vars.length) {
      const v = vars.find(x => String(x.key != null ? x.key : x.label) === w.variant);
      if (!v) return BAD('اختاري المقاس لـ «' + String(p.name || '') + '».');
      if (typeof v.stock === 'number' && v.stock < w.qty) return BAD('المتاح من «' + String(p.name || '') + '» أقل من الكمية.');
    } else if (typeof p.stock === 'number' && p.stock < w.qty) {
      return BAD('المتاح من «' + String(p.name || '') + '» أقل من الكمية.');
    }
    const pct = offerPctFor({ id: p.id, category: p.category }, cat.offers, now);
    const unit = pct ? priceWithPct(p.price, pct) : Number(p.price);
    if (!(unit >= 0)) return BAD('سعر صنف مش مظبوط.');
    items.push({ id: p.id, name: String(p.name || '').slice(0, 120), price: r2(unit), qty: w.qty, variant: w.variant || null });
  }

  const subtotal = r2(items.reduce((s, it) => s + it.price * it.qty, 0));
  if (!(subtotal > 0)) return BAD('الإجمالي مش مظبوط.');

  let coupon = null;
  if (couponCode) {
    const c = await fsRead(env, 'coupons/' + couponCode).catch(() => null);
    const r = checkCoupon(c, subtotal);
    if (!r.ok) return json({ error: 'coupon', message: r.msg }, 400);
    coupon = r.c;
  }
  const discount = r2(discountFor(subtotal, coupon));
  const delivery = r2(feeFor(gov, fees, baseFee));
  const total = r2(subtotal - discount + delivery);

  /* طريقة الدفع: كاش، أو طريقة مفعّلة في الإعدادات ولها حساب */
  if (payMethod !== 'cash') {
    const list = shop && Array.isArray(shop.payMethods) ? shop.payMethods : [];
    const ok = list.some(m => m && m.id === payMethod && String(m.account || '').trim());
    if (!ok) return BAD('طريقة الدفع مش متاحة.');
  }

  /* فحص جاف: بيحسب كل حاجة وبيرجّع الأرقام من غير ما يكتب أي مستند.
     بيستخدمه الفحص بعد النشر عشان نتأكد إن السيرفر بيحسب نفس اللي الشاشة بتحسبه. */
  if (body.dryRun === true) {
    return json({ ok: true, dryRun: true, subtotal, discount, delivery, total,
      coupon: coupon ? coupon.code : null, items: items.map(it => ({ id: it.id, price: it.price, qty: it.qty })) });
  }

  /* ---- الكتابة ---- */
  const code = newOrderCode();
  const createdAt = new Date().toISOString();
  const order = {
    code, createdAt, createdAtMs: now, status: 'new',
    items: items.map(it => ({ id: it.id, name: it.name, price: it.price, qty: it.qty, variant: it.variant })),
    subtotal, delivery, total,
    coupon: coupon ? { code: coupon.code, discount } : null,
    payMethod, name, phone, gov, address
  };
  if (notes) order.notes = notes;

  await fsWriteDoc(env, 'orders/' + code, order);
  await fsWriteDoc(env, 'orders_public/' + code, {
    code, createdAt, status: 'new',
    items: items.map(it => ({ name: it.name, price: it.price, qty: it.qty })),
    subtotal, delivery, total
  });

  return json({ ok: true, code, subtotal, discount, delivery, total, items: items.length });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    /* CORS preflight — لازم 204 من غير body (رد json هنا بيرمي خطأ) */
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400'
        }
      });
    }

    try {
      if (url.pathname === '/startWhatsAppLogin' && request.method === 'POST') {
        return await handleStart(env, request);
      }
      if (url.pathname === '/claimWhatsAppLogin' && request.method === 'POST') {
        return await handleClaim(env, request);
      }
      if (url.pathname === '/createOrder' && request.method === 'POST') {
        return await handleCreateOrder(env, request);
      }
      if (url.pathname === '/whatsappWebhook') {
        return await handleWebhook(env, request);
      }
      if (request.method === 'GET' && /^\/(p|c|img)(\/|$)/.test(url.pathname)) {
        const r = await handleShare(url);
        if (r) return r;
      }
      if (url.pathname === '/') {
        return new Response('RAZMERA WhatsApp login worker — شغال ✓', { status: 200 });
      }
      if (url.pathname === '/health') {
        /* فحص بسيط: شغال ولا لأ. مفيش أي تفاصيل عن الإعدادات —
           اللي بيسأل مش محتاج يعرف أي سر متظبط وأي مش. */
        return json({ ok: true });
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: 'internal' }, 500);
    }
  },

  /* كرون (اختياري): لو فيه Cron Trigger في Cloudflare بينضّف
     الأكواد المنتهية كل ربع ساعة حتى لو مفيش حد بيدخل. */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(sweepExpired(env));
  }
};

