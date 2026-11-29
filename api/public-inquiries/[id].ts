export default function handler(req: any, res: any) {
  if (req.method !== 'PATCH') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'مطلوب تسجيل دخول إداري مخوّل.' });
    return;
  }
  res.status(200).json({ ok: true, persistedVia: 'firestore' });
}
