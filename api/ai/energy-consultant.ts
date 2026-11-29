import { handleEnergyConsultantRequest } from '../../server/energyConsultant';
import { buildRagConsultation } from '../../src/utils/solarKnowledgeEngine';

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  let body: Record<string, any> = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    body = {};
  }

  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (question.length < 3) {
    res.status(400).json({
      error: 'يرجى كتابة سؤالك الهندسي (3 أحرف على الأقل) للحصول على الاستشارة.',
    });
    return;
  }

  const normalizedReq = {
    question,
    language: (body.language === 'ar' || body.language === 'en' ? body.language : 'auto') as
      | 'auto'
      | 'ar'
      | 'en',
    systemPreference: (['hybrid', 'ongrid', 'offgrid', 'auto'].includes(body.systemPreference)
      ? body.systemPreference
      : 'auto') as 'hybrid' | 'ongrid' | 'offgrid' | 'auto',
    catalogSnapshot:
      body.catalogSnapshot && typeof body.catalogSnapshot === 'object' ? body.catalogSnapshot : null,
    electricityBillKwh:
      typeof body.electricityBillKwh === 'number' ? body.electricityBillKwh : undefined,
    attachmentSummary:
      typeof body.attachmentSummary === 'string' ? body.attachmentSummary.slice(0, 1000) : undefined,
  };

  try {
    const result = await handleEnergyConsultantRequest(normalizedReq, null);
    res.status(200).json(result);
  } catch (err) {
    console.warn('Vercel AI consultant unexpected error, falling back to RAG engine:', err);
    const ragOnly = buildRagConsultation(normalizedReq);
    res.status(200).json({
      ...ragOnly.result,
      aiNotice:
        ragOnly.result.language === 'ar'
          ? 'تم توليد الاستشارة مباشرة عبر قاعدة المعرفة ومنتجات الشركة بدون الحاجة لخدمة ذكاء اصطناعي خارجية.'
          : 'Generated directly via Al-Rawafid catalog & engineering knowledge base.',
    });
  }
}
