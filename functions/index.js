/* ============================================
   RAZMERA — باك إند الدخول بالواتساب
   --------------------------------------------
   3 Cloud Functions:

   1) startWhatsAppLogin  — الموقع بينده عليها،
      بتعمل كود مؤقت وتحفظه في Firestore.

   2) whatsappWebhook     — Meta بتناديه:
      GET  للتحقق الأول (verify token)
      POST لما العميلة تبعت الكود على واتساب.

   3) claimWhatsAppLogin  — الموقع بيسأل كل شوية:
      لو الكود اتأكد من واتساب، بيرجع
      Firebase custom token والموقع يسجّل دخول.

   الإعدادات (ملف .env جنب الملف ده — مش في الريبو):
     WHATSAPP_VERIFY_TOKEN = أي كلمة سر تختارها
       (نفسها هتتحط في إعدادات الـ webhook في Meta)
     WHATSAPP_APP_SECRET = اختياري — App Secret من
       إعدادات تطبيق Meta، للتحقق من توقيع الرسايل.
   ============================================ */
'use strict';

const { onRequest } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const crypto = require('crypto');

initializeApp();
const db = getFirestore();

const COLLECTION = 'whatsappLogins';
const CODE_TTL_MS = 5 * 60 * 1000; /* الكود صالح ٥ دقايق */

/* ---------- أدوات ---------- */
function makeCode() {
  /* ٨ حروف/أرقام سهلة القراءة */
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) code += chars[bytes[i] % chars.length];
  return code;
}

function cors(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
}

/* ============================================
   1) بدء الدخول — إنشاء كود
   ============================================ */
exports.startWhatsAppLogin = onRequest({ region: 'us-central1' }, async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }

  const code = makeCode();
  await db.collection(COLLECTION).doc(code).set({
    status: 'pending',
    phone: null,
    createdAt: FieldValue.serverTimestamp()
  });
  res.json({ code, expiresInSeconds: CODE_TTL_MS / 1000 });
});

/* ============================================
   2) Webhook بتاع Meta
   ============================================ */
exports.whatsappWebhook = onRequest({ region: 'us-central1' }, async (req, res) => {

  /* --- التحقق الأول من Meta --- */
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
      res.status(200).send(challenge);
    } else {
      res.status(403).send('Forbidden');
    }
    return;
  }

  /* --- استقبال الرسايل --- */
  if (req.method === 'POST') {

    /* تحقق من التوقيع لو App Secret متظبط */
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (appSecret) {
      const signature = req.get('X-Hub-Signature-256') || '';
      const expected = 'sha256=' + crypto
        .createHmac('sha256', appSecret)
        .update(req.rawBody || Buffer.from(''))
        .digest('hex');
      const valid = signature.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
      if (!valid) { res.status(403).send('Bad signature'); return; }
    }

    try {
      const entries = (req.body && req.body.entry) || [];
      for (const entry of entries) {
        for (const change of entry.changes || []) {
          const messages = (change.value && change.value.messages) || [];
          for (const msg of messages) {
            if (msg.type !== 'text') continue;
            const text = (msg.text && msg.text.body || '').trim();
            const match = text.match(/RAZMERA[-\s]?([A-Z0-9]{8})/i);
            if (!match) continue;
            const code = match[1].toUpperCase();
            const phone = '+' + String(msg.from).replace(/\D/g, '');

            const ref = db.collection(COLLECTION).doc(code);
            const snap = await ref.get();
            if (!snap.exists) continue;
            const data = snap.data();
            const age = Date.now() - (data.createdAt?.toMillis?.() || 0);
            if (data.status === 'pending' && age < CODE_TTL_MS) {
              await ref.update({ status: 'verified', phone });
            }
          }
        }
      }
    } catch (e) {
      console.error('webhook error', e);
    }
    /* لازم 200 دايمًا عشان Meta مترجعش تبعت */
    res.status(200).send('EVENT_RECEIVED');
    return;
  }

  res.status(405).send('Method not allowed');
});

/* ============================================
   3) الموقع بيسحب النتيجة
   ============================================ */
exports.claimWhatsAppLogin = onRequest({ region: 'us-central1' }, async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }

  const code = String((req.body && req.body.code) || '').toUpperCase().trim();
  if (!/^[A-Z0-9]{8}$/.test(code)) {
    res.status(400).json({ status: 'invalid' });
    return;
  }

  const ref = db.collection(COLLECTION).doc(code);
  const snap = await ref.get();
  if (!snap.exists) { res.json({ status: 'expired' }); return; }

  const data = snap.data();
  const age = Date.now() - (data.createdAt?.toMillis?.() || 0);
  if (age > CODE_TTL_MS || data.status === 'consumed') {
    await ref.delete().catch(() => {});
    res.json({ status: 'expired' });
    return;
  }

  if (data.status !== 'verified') { res.json({ status: 'pending' }); return; }

  /* اتأكد — اعمل توكن دخول وامسح الكود (استخدام مرة واحدة) */
  const phone = data.phone;
  const token = await getAuth().createCustomToken(phone, { provider: 'whatsapp', phone });
  await ref.update({ status: 'consumed' });
  await ref.delete().catch(() => {});
  res.json({ status: 'verified', token, phone });
});
