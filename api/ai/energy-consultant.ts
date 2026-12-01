import {
  EnergyConsultantUpstreamError,
  handleEnergyConsultantRequest,
  recordGuardBlockedInMonitor,
} from '../../server/energyConsultant.js';
import {
  evaluateEnergyConsultantGuard,
  sanitizeCalculatorContextForAi,
} from '../../server/energyConsultantGuard.js';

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
    res.status(400).json({ error: 'تنسيق الطلب غير صالح.' });
    return;
  }

  let guard: ReturnType<typeof evaluateEnergyConsultantGuard> | null = null;
  try {
    guard = evaluateEnergyConsultantGuard(req, body);
    if (guard.ok === false) {
      recordGuardBlockedInMonitor();
      if (guard.retryAfterSeconds) {
        res.setHeader('Retry-After', String(guard.retryAfterSeconds));
      }
      res.status(guard.httpStatus).json({
        ok: false,
        error: guard.error,
        status: guard.status,
        retryAfterSeconds: guard.retryAfterSeconds,
        usageMeta: guard.usageMeta,
      });
      return;
    }

    const normalizedReq = {
      question: guard.question,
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
        typeof body.electricityBillKwh === 'number' && Number.isFinite(body.electricityBillKwh)
          ? Math.max(0, Math.min(1500000, body.electricityBillKwh))
          : undefined,
      calculatorContext: sanitizeCalculatorContextForAi(
        body.calculatorContext && typeof body.calculatorContext === 'object'
          ? body.calculatorContext
          : null
      ),
      conversationHistory: guard.history,
      clientSessionId: guard.userKey,
      mode: guard.mode,
    };

    const result = await handleEnergyConsultantRequest(normalizedReq, null);
    res.status(200).json({
      ...result,
      usageMeta: {
        charCount: guard.charCount,
        requestCountInHour: guard.hourCount,
        dailyRequestCount: guard.dailyCount,
        status: result.providerId === 'local-knowledge-engine' ? 'fallback' : 'success',
        userKey: guard.userKey,
        modelUsed:
          result.modelUsed ||
          (result.providerId === 'gemini-free-tier' ? 'gemini-4-hydrogen' : result.providerId),
        mode: guard.mode,
        cacheHit: Boolean(result.cacheHit),
      },
    });
  } catch (err: any) {
    console.error('[Vercel /api/ai/energy-consultant] Handler error:', {
      name: err?.name || 'Error',
      statusCode: err?.statusCode || 502,
      errorCategory: err?.errorCategory || 'UNKNOWN',
      diagnosticDetail: String(err?.diagnosticDetail || '').slice(0, 400),
      message: String(err?.message || err).slice(0, 320),
    });

    const fallbackMeta = {
      charCount: guard?.ok ? guard.charCount : String(body?.question || '').length,
      requestCountInHour: guard?.ok ? guard.hourCount : 0,
      dailyRequestCount: guard?.ok ? guard.dailyCount : 0,
      userKey: guard?.ok ? guard.userKey : 'unknown',
      modelUsed: 'gemini-4-hydrogen',
      mode: (body?.mode === 'explain' ? 'explain' : 'chat') as 'explain' | 'chat',
    };

    if (err instanceof EnergyConsultantUpstreamError) {
      const mappedStatus = err.statusCode === 429 ? 'rate_limited' : 'error';
      res.status(err.statusCode).json({
        ok: false,
        error: err.message,
        errorCategory: err.errorCategory,
        diagnosticDetail: err.diagnosticDetail,
        status: mappedStatus,
        fallbackResponse: (err as any).fallbackResponse || null,
        usageMeta: {
          ...fallbackMeta,
          status: mappedStatus,
        },
      });
      return;
    }

    res.status(502).json({
      ok: false,
      error: `تعذر إتمام الاستشارة الهندسية على الخادم (${String(err?.message || 'Internal Error').slice(0, 120)}).`,
      errorCategory: 'UNKNOWN',
      status: 'error',
      usageMeta: {
        ...fallbackMeta,
        status: 'error',
      },
    });
  }
}
