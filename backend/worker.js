/* ============================================
   RAZMERA — باك إند الدخول بالواتساب
   Cloudflare Worker (الخطة المجانية — بدون بطاقة)
   --------------------------------------------
   3 مسارات:

   POST /startWhatsAppLogin
     الموقع بينده عليها — بتعمل كود مؤقت
     وتحفظه في KV لمدة ٥ دقايق.

   GET|POST /whatsappWebhook
     Meta بتناديه:
     GET  للتحقق الأول (verify token)
     POST لما العميلة تبعت الكود على واتساب.

   POST /claimWhatsAppLogin
     الموقع بيسأل كل ٣ ثواني — لو الكود اتأكد،
     بيرجع Firebase custom token.

   الإعدادات (Worker ← Settings):
     Variables and Secrets:
       FIREBASE_SERVICE_ACCOUNT  = محتوى ملف الـ JSON
         بتاع حساب الخدمة من Firebase (سري — سرّي)
       WHATSAPP_VERIFY_TOKEN     = أي كلمة سر تختارها
       WHATSAPP_APP_SECRET       = اختياري (توقيع الرسايل)
     Bindings ← KV Namespace:
       CODES = namespace اسمه razmera-codes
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
  await env.CODES.put('code:' + code, JSON.stringify({ status: 'pending' }), {
    expirationTtl: CODE_TTL_SECONDS
  });
  return json({ code, expiresInSeconds: CODE_TTL_SECONDS });
}

async function handleClaim(env, request) {
  const body = await request.json().catch(() => ({}));
  const code = String(body.code || '').toUpperCase().trim();
  if (!/^[A-Z0-9]{8}$/.test(code)) return json({ status: 'invalid' }, 400);

  const raw = await env.CODES.get('code:' + code);
  if (!raw) return json({ status: 'expired' });

  const data = JSON.parse(raw);
  if (data.status !== 'verified') return json({ status: 'pending' });

  /* اتأكد — توكن استخدام مرة واحدة */
  const token = await createCustomToken(env, data.phone);
  await env.CODES.delete('code:' + code);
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

          const key = 'code:' + code;
          const raw = await env.CODES.get(key);
          if (!raw) continue;
          const data = JSON.parse(raw);
          if (data.status === 'pending') {
            /* نحط الكود تاني بنفس مدة الصلاحية المتبقية تقريبًا */
            await env.CODES.put(key, JSON.stringify({ status: 'verified', phone }), {
              expirationTtl: CODE_TTL_SECONDS
            });
          }
        }
      }
    }
  } catch (e) {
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
          kvBinding: Boolean(env.CODES),
          firebaseServiceAccount: serviceAccountOk,
          whatsappVerifyToken: Boolean(env.WHATSAPP_VERIFY_TOKEN),
          whatsappAppSecret: Boolean(env.WHATSAPP_APP_SECRET)
        });
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: 'internal' }, 500);
    }
  }
};
