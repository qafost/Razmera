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
       WHATSAPP_APP_SECRET       = اختياري (توقيع الرسايل)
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

/* ---------- توقيع رسايل Meta (اختياري) ---------- */
async function validSignature(env, request, rawBody) {
  if (!env.WHATSAPP_APP_SECRET) return true; /* مش متظبط — عدّي */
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
  return signature === expected;
}

/* ---------- المسارات ---------- */
async function handleStart(env) {
  const code = makeCode();
  await fsSet(env, code, { status: 'pending', expiresAt: Date.now() + CODE_TTL_SECONDS * 1000 });
  return json({ code, expiresInSeconds: CODE_TTL_SECONDS });
}

async function handleClaim(env, request) {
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

/* ---------- نقطة الدخول ---------- */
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
        return await handleStart(env);
      }
      if (url.pathname === '/claimWhatsAppLogin' && request.method === 'POST') {
        return await handleClaim(env, request);
      }
      if (url.pathname === '/whatsappWebhook') {
        return await handleWebhook(env, request);
      }
      if (url.pathname === '/') {
        return new Response('RAZMERA WhatsApp login worker — شغال ✓', { status: 200 });
      }
      if (url.pathname === '/health') {
        /* فحص الإعدادات — بيرجع صح/غلط بس، من غير ما يكشف أي سر */
        let serviceAccountOk = false;
        try {
          const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT || '');
          serviceAccountOk = Boolean(sa && sa.client_email && sa.private_key);
        } catch (e) { /* JSON مش سليم */ }
        return json({
          ok: true,
          store: 'firestore',
          firebaseServiceAccount: serviceAccountOk,
          whatsappVerifyToken: Boolean(env.WHATSAPP_VERIFY_TOKEN),
          whatsappAppSecret: Boolean(env.WHATSAPP_APP_SECRET),
          whatsappToken: Boolean(env.WHATSAPP_TOKEN)
        });
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: 'internal' }, 500);
    }
  }
};

