import process from 'node:process';
import {
  isRealSecret,
  resolveGeminiApiKey,
  resolveOpenAiChatEndpoint,
} from '../server/energyConsultant.js';

export default function handler(_req: any, res: any) {
  const smtpConfigured = Boolean(process.env.SMTP_USER?.trim() && isRealSecret(process.env.SMTP_PASS));
  const resendConfigured = isRealSecret(process.env.RESEND_API_KEY);
  const emailConfigured = smtpConfigured || resendConfigured;
  const emailProvider = smtpConfigured ? 'smtp' : resendConfigured ? 'resend' : 'none';

  const aiConfigured = Boolean(
    resolveGeminiApiKey() ||
      (resolveOpenAiChatEndpoint(process.env.AI_CONSULTANT_API_URL) &&
        isRealSecret(process.env.AI_CONSULTANT_API_KEY) &&
        process.env.AI_CONSULTANT_MODEL?.trim())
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
