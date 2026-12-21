const admin = require('firebase-admin');

function getAdminApp() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT 환경변수가 설정되지 않았습니다.');
  }
  const serviceAccount = JSON.parse(raw);
  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const app = getAdminApp();
    const db = admin.firestore(app);

    const {
      appId = 'graceqt-app',
      senderId = '',
      senderName = '모임원',
      type = 'qt',
      preview = '',
    } = req.body || {};

    const tokensCol = db
      .collection('artifacts')
      .doc(appId)
      .collection('public')
      .doc('data')
      .collection('fcm_tokens');

    const snap = await tokensCol.get();
    const tokenDocs = [];
    const seen = new Set();

    snap.forEach((docSnap) => {
      const data = docSnap.data() || {};
      if (!data.token) return;
      if (senderId && data.memberId === senderId) return;
      if (seen.has(data.token)) return;
      seen.add(data.token);
      tokenDocs.push({ id: docSnap.id, token: data.token });
    });

    if (tokenDocs.length === 0) {
      return res.status(200).json({ ok: true, sent: 0 });
    }

    const title = type === 'word' ? '📖 새 말씀 묵상 나눔' : '🙏 새 QT 묵상 나눔';
    const cleanPreview = String(preview || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const body = cleanPreview
      ? `${senderName}님: "${cleanPreview}${String(preview || '').trim().length > 60 ? '...' : ''}"`
      : `${senderName}님이 오늘의 묵상을 올렸습니다.`;

    let totalSent = 0;
    const invalidDocIds = [];

    for (let i = 0; i < tokenDocs.length; i += 500) {
      const chunk = tokenDocs.slice(i, i + 500);
      const response = await admin.messaging(app).sendEachForMulticast({
        tokens: chunk.map((t) => t.token),
        notification: { title, body },
        webpush: {
          notification: {
            title,
            body,
            icon: '/icon.svg',
            badge: '/icon.svg',
            silent: true,
          },
          fcmOptions: {
            link: '/',
          },
        },
      });

      totalSent += response.successCount;
      response.responses.forEach((r, idx) => {
        if (!r.success && r.error) {
          const code = r.error.code || '';
          if (
            code === 'messaging/registration-token-not-registered' ||
            code === 'messaging/invalid-registration-token'
          ) {
            invalidDocIds.push(chunk[idx].id);
          }
        }
      });
    }

    // 만료된 토큰 자동 정리
    if (invalidDocIds.length > 0) {
      const batch = db.batch();
      invalidDocIds.forEach((id) => batch.delete(tokensCol.doc(id)));
      await batch.commit().catch(() => {});
    }

    return res.status(200).json({ ok: true, sent: totalSent });
  } catch (err) {
    console.error('Push notify error:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
};
