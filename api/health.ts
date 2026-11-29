import process from 'node:process';

export default function handler(_req: any, res: any) {
  const emailConfigured = Boolean(
    (process.env.SMTP_USER && process.env.SMTP_PASS) || process.env.RESEND_API_KEY
  );
  const emailProvider =
    process.env.SMTP_USER && process.env.SMTP_PASS
      ? 'smtp'
      : process.env.RESEND_API_KEY
        ? 'resend'
        : 'none';

  const aiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
      (process.env.AI_CONSULTANT_API_URL?.trim() && process.env.AI_CONSULTANT_API_KEY?.trim())
  );

  res.status(200).json({
    ok: true,
    service: 'rawafid-erp',
    freeImageGeneration: true,
    ragConsultantReady: true,
    aiConfigured,
    emailConfigured,
    emailProvider,
  });
}
