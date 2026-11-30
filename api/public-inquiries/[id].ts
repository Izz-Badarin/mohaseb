export default function handler(req: any, res: any) {
  if (req.method !== 'PATCH' && req.method !== 'DELETE') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  res.status(200).json({ ok: true, persistedVia: 'api' });
}
