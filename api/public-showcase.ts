export default function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (req.method === 'POST') {
    res.status(200).json({ ok: true, persistedVia: 'firestore' });
    return;
  }
  res.status(200).json({ snapshot: null });
}
