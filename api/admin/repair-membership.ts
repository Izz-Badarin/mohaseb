import { MembershipRecoveryError, repairBootstrapMembership } from '../../server/firebaseAdmin';

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Vary', 'Authorization');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'مطلوب تسجيل دخول Firebase صالح.', code: 'missing-id-token' });
    return;
  }

  try {
    const result = await repairBootstrapMembership(authHeader.slice(7).trim());
    res.status(200).json(result);
  } catch (error) {
    if (error instanceof MembershipRecoveryError) {
      res.status(error.statusCode).json({ error: error.message, code: error.code });
      return;
    }

    // Do not return service-account or Firestore internals to the browser.
    console.error('Bootstrap membership recovery failed:', error instanceof Error ? error.name : 'unknown-error');
    res.status(500).json({ error: 'تعذر إتمام إصلاح العضوية عبر خدمة الخادم.', code: 'membership-recovery-failed' });
  }
}
