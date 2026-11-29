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

  const rawCalc = body.calculatorContext && typeof body.calculatorContext === 'object' ? body.calculatorContext : null;
  const calculatorContext = rawCalc
    ? {
        systemType: (['hybrid', 'ongrid', 'offgrid', 'pumping'].includes(rawCalc.systemType)
          ? rawCalc.systemType
          : 'hybrid') as 'hybrid' | 'ongrid' | 'offgrid' | 'pumping',
        dailyKwh: Math.max(0, Math.min(50000, Number(rawCalc.dailyKwh) || 0)),
        monthlyKwh: Math.max(0, Math.min(1500000, Number(rawCalc.monthlyKwh) || 0)),
        sunHours: Number(rawCalc.sunHours) > 0 ? Math.min(8, Number(rawCalc.sunHours)) : 5.2,
        panelWatt: Math.max(300, Math.min(900, Number(rawCalc.panelWatt) || 720)),
        panelsCount: Math.max(1, Math.min(10000, Number(rawCalc.panelsCount) || 1)),
        estimatedKw: Math.max(1, Math.min(2000, Number(rawCalc.estimatedKw) || 5)),
        recommendedInverter:
          typeof rawCalc.recommendedInverter === 'string'
            ? rawCalc.recommendedInverter.slice(0, 140)
            : '',
        batteryKwh: Math.max(0, Math.min(5000, Number(rawCalc.batteryKwh) || 0)),
        annualSavingsIls: Math.max(0, Math.min(50000000, Number(rawCalc.annualSavingsIls) || 0)),
        paybackYears: Math.max(0, Math.min(30, Number(rawCalc.paybackYears) || 0)),
        phase: (rawCalc.phase === '1p' ? '1p' : '3p') as '1p' | '3p',
        dayKwh: Math.max(0, Math.min(2000, Number(rawCalc.dayKwh) || 0)),
        nightKwh: Math.max(0, Math.min(2000, Number(rawCalc.nightKwh) || 0)),
        backupHours: [4, 8, 12, 24].includes(Number(rawCalc.backupHours)) ? Number(rawCalc.backupHours) : 8,
        batteryCount: Math.max(0, Math.min(500, Math.floor(Number(rawCalc.batteryCount) || 0))),
        batteryRuntimeHours: Math.max(0, Math.min(240, Number(rawCalc.batteryRuntimeHours) || 0)),
        autonomyDays: Math.max(0, Math.min(30, Number(rawCalc.autonomyDays) || 0)),
        expectedDailyProductionKwh: Math.max(0, Math.min(50000, Number(rawCalc.expectedDailyProductionKwh) || 0)),
        panelRecommendation: typeof rawCalc.panelRecommendation === 'string' ? rawCalc.panelRecommendation.slice(0, 160) : '',
        batteryRecommendation: typeof rawCalc.batteryRecommendation === 'string' ? rawCalc.batteryRecommendation.slice(0, 200) : '',
        batteryReason: typeof rawCalc.batteryReason === 'string' ? rawCalc.batteryReason.slice(0, 400) : '',
        solarSizingReason: typeof rawCalc.solarSizingReason === 'string' ? rawCalc.solarSizingReason.slice(0, 400) : '',
        inverterReason: typeof rawCalc.inverterReason === 'string' ? rawCalc.inverterReason.slice(0, 400) : '',
      }
    : null;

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
    calculatorContext,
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
