import { GoogleGenAI, Type } from '@google/genai';
import {
  buildRagConsultation,
  type CalculatorContextPayload,
  type CompanyKnowledgeBase,
  type ConsultantHistoryTurn,
  type ConsultantLanguage,
  type ConsultantSection,
  type EnergyConsultantRequest,
  type EnergyConsultantResponse,
  type ParsedEngineeringIntent,
} from '../src/utils/solarKnowledgeEngine.js';

export type {
  ConsultantLanguage,
  ConsultantMatchedItem,
  ConsultantQuoteDraft,
  ConsultantSection,
  EnergyConsultantRequest,
  EnergyConsultantResponse,
} from '../src/utils/solarKnowledgeEngine.js';

export {
  MANDATORY_DISCLAIMER_AR,
  MANDATORY_DISCLAIMER_EN,
} from '../src/utils/solarKnowledgeEngine.js';

export type AiErrorCategory =
  | 'RATE_LIMIT'
  | 'QUOTA_EXCEEDED'
  | 'AUTHENTICATION_ERROR'
  | 'INVALID_MODEL'
  | 'NETWORK_ERROR'
  | 'PARSING_ERROR'
  | 'UPSTREAM_OVERLOAD'
  | 'MISSING_API_KEY'
  | 'UNKNOWN';

export class EnergyConsultantUpstreamError extends Error {
  statusCode: number;
  errorCategory: AiErrorCategory;
  diagnosticDetail: string;
  constructor(
    message: string,
    statusCode = 502,
    errorCategory: AiErrorCategory = 'UNKNOWN',
    diagnosticDetail = ''
  ) {
    super(message);
    this.name = 'EnergyConsultantUpstreamError';
    this.statusCode = statusCode;
    this.errorCategory = errorCategory;
    this.diagnosticDetail = diagnosticDetail;
  }
}

export interface EnergyConsultantMonitorSnapshot {
  startedAtIso: string;
  totalRequests: number;
  geminiSuccessCount: number;
  cacheHitCount: number;
  fallbackCount: number;
  guardBlockedCount: number;
  cacheEntries: number;
  keyLoaded: boolean;
  keySource: 'GEMINI_API_KEY' | 'AI_CONSULTANT_API_KEY' | 'none';
  configuredProvider: string;
  plannedModels: string[];
  errorsByCategory: Record<AiErrorCategory, number>;
  lastError: {
    timestampIso: string;
    category: AiErrorCategory;
    httpStatus: number;
    model: string;
    detail: string;
  } | null;
}

const monitorState: {
  startedAtIso: string;
  totalRequests: number;
  geminiSuccessCount: number;
  cacheHitCount: number;
  fallbackCount: number;
  guardBlockedCount: number;
  errorsByCategory: Record<AiErrorCategory, number>;
  lastError: EnergyConsultantMonitorSnapshot['lastError'];
} = {
  startedAtIso: new Date().toISOString(),
  totalRequests: 0,
  geminiSuccessCount: 0,
  cacheHitCount: 0,
  fallbackCount: 0,
  guardBlockedCount: 0,
  errorsByCategory: {
    RATE_LIMIT: 0,
    QUOTA_EXCEEDED: 0,
    AUTHENTICATION_ERROR: 0,
    INVALID_MODEL: 0,
    NETWORK_ERROR: 0,
    PARSING_ERROR: 0,
    UPSTREAM_OVERLOAD: 0,
    MISSING_API_KEY: 0,
    UNKNOWN: 0,
  },
  lastError: null,
};

export function recordGuardBlockedInMonitor(): void {
  monitorState.totalRequests += 1;
  monitorState.guardBlockedCount += 1;
}

function recordMonitorError(
  category: AiErrorCategory,
  httpStatus: number,
  model: string,
  detail: string
): void {
  monitorState.errorsByCategory[category] = (monitorState.errorsByCategory[category] || 0) + 1;
  monitorState.lastError = {
    timestampIso: new Date().toISOString(),
    category,
    httpStatus,
    model,
    detail: detail.slice(0, 650),
  };
}

interface CacheEntry {
  expiresAt: number;
  response: EnergyConsultantResponse;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;
const responseCache = new Map<string, CacheEntry>();

function buildCacheKey(ctx: {
  question: string;
  language: ConsultantLanguage;
  mode: 'explain' | 'chat';
  systemPreference: string;
  calculatorContext?: CalculatorContextPayload | null;
  conversationHistory?: ConsultantHistoryTurn[];
}): string | null {
  if (ctx.conversationHistory && ctx.conversationHistory.length > 0 && ctx.mode === 'chat') {
    return null;
  }
  const normalizedQ = ctx.question.toLowerCase().replace(/\s+/g, ' ').trim();
  const c = ctx.calculatorContext;
  const calcSig = c
    ? [
        c.systemType,
        c.monthlyBillIls ?? 0,
        c.phase || '3p',
        c.monthlyKwh,
        c.nightKwh ?? 0,
        c.panelsCount,
        c.panelWatt,
        c.estimatedKw,
        c.recommendedInverter,
        c.batteryKwh,
      ].join('|')
    : 'no-calc';
  return `${ctx.language}::${ctx.mode}::${ctx.systemPreference}::${calcSig}::${normalizedQ}`;
}

function getCachedResponse(key: string | null): EnergyConsultantResponse | null {
  if (!key) return null;
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  responseCache.delete(key);
  responseCache.set(key, hit);
  return hit.response;
}

function setCachedResponse(key: string | null, response: EnergyConsultantResponse): void {
  if (!key) return;
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    response,
  });
}

export interface EnergyConsultantProvider {
  readonly id: EnergyConsultantResponse['providerId'];
  readonly label: string;
  isAvailable: () => boolean;
  consult: (ctx: ConsultantContext) => Promise<EnergyConsultantResponse>;
}

interface ConsultantContext {
  question: string;
  language: ConsultantLanguage;
  systemPreference: 'hybrid' | 'ongrid' | 'offgrid' | 'auto';
  electricityBillKwh?: number;
  calculatorContext?: CalculatorContextPayload | null;
  conversationHistory?: ConsultantHistoryTurn[];
  mode: 'explain' | 'chat';
  kb: CompanyKnowledgeBase;
  intent: ParsedEngineeringIntent;
  ragContextPrompt: string;
  deterministicResult: EnergyConsultantResponse;
}

const SOLAR_ENGINEER_SYSTEM_PROMPT = [
  'أنت مهندس طاقة شمسية تابع لشركة الروافد (الخليل - فلسطين).',
  'دورك محصور في شرح النتائج النهائية المحسوبة مسبقاً من الحاسبة الهندسية والإجابة عن أسئلة العميل التقنية حولها فقط (لا تقم بإعادة حساب المعادلات من الصفر).',
  'مهمتك:',
  '- شرح نتائج النظام المقترح بطريقة مبسطة وعملية للعميل.',
  '- شرح فوائد الطاقة الشمسية وأسباب اختيار المنظومة المقترحة.',
  '- شرح الانفرترات (Deye) وبطاريات الجهد العالي (5kWh High Voltage) ووحدات BMS وخزانات التخزين وألواح Jinko 620W.',
  '- تقديم نصائح عملية لتحسين الأداء والتشغيل الآمن.',
  'قيود صارمة:',
  '- اعتمد فقط على نتائج الحاسبة النهائية المرسلة لك، ولا تطلب أي ملفات أو صور.',
  '- لا تقدم معلومات قانونية أو مالية.',
  '- لا تعرض أو تقدّر أسعار الأجهزة أو التكاليف أو المبالغ المالية أو العملات.',
  '- عند شرح النتيجة لأول مرة، ابدأ جملتك الافتتاحية في الملخص بعبارة واضحة مثل: "استناداً إلى استهلاكك وفاتورتك الحالية، أوصينا بنظام مكوّن من ...".',
  '- إذا كان السؤال خارج نطاق الطاقة المتجددة أو الطاقة الشمسية، قم بتوجيه المستخدم بلطف للتواصل مباشرة مع فريق شركة الروافد.',
].join('\n');

export function isRealSecret(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length < 8) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  if (/\s/.test(trimmed)) return false;
  return !/xxxx|your[-_]|placeholder|changeme|google_app_password|app_password|api[-_]?keys?/i.test(
    trimmed
  );
}

export function resolveGeminiApiKeyDetails(): {
  apiKey: string;
  keySource: 'GEMINI_API_KEY' | 'AI_CONSULTANT_API_KEY' | 'none';
} {
  if (isRealSecret(process.env.GEMINI_API_KEY)) {
    return {
      apiKey: process.env.GEMINI_API_KEY.trim(),
      keySource: 'GEMINI_API_KEY',
    };
  }
  const provider = (process.env.AI_CONSULTANT_PROVIDER || 'auto').trim().toLowerCase();
  const compatKey = process.env.AI_CONSULTANT_API_KEY;
  if (
    (provider === 'gemini' || provider === 'gemini-free-tier' || provider === 'auto') &&
    isRealSecret(compatKey) &&
    !compatKey.trim().startsWith('sk-or-')
  ) {
    return {
      apiKey: compatKey.trim(),
      keySource: 'AI_CONSULTANT_API_KEY',
    };
  }
  return { apiKey: '', keySource: 'none' };
}

export function resolveGeminiApiKey(): string {
  return resolveGeminiApiKeyDetails().apiKey;
}

export function getEnergyConsultantMonitorSnapshot(): EnergyConsultantMonitorSnapshot {
  const keyInfo = resolveGeminiApiKeyDetails();
  return {
    startedAtIso: monitorState.startedAtIso,
    totalRequests: monitorState.totalRequests,
    geminiSuccessCount: monitorState.geminiSuccessCount,
    cacheHitCount: monitorState.cacheHitCount,
    fallbackCount: monitorState.fallbackCount,
    guardBlockedCount: monitorState.guardBlockedCount,
    cacheEntries: responseCache.size,
    keyLoaded: Boolean(keyInfo.apiKey),
    keySource: keyInfo.keySource,
    configuredProvider: (process.env.AI_CONSULTANT_PROVIDER || 'auto').trim().toLowerCase(),
    plannedModels: ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
    errorsByCategory: { ...monitorState.errorsByCategory },
    lastError: monitorState.lastError ? { ...monitorState.lastError } : null,
  };
}

export function resolveOpenAiChatEndpoint(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const url = new URL(rawUrl.trim());
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    if (host === 'generativelanguage.googleapis.com' && !url.pathname.includes('/openai')) {
      return null;
    }
    const cleanPath = url.pathname.replace(/\/+$/, '');
    url.pathname = cleanPath.endsWith('/chat/completions')
      ? cleanPath
      : `${cleanPath}/chat/completions`;
    return url.toString();
  } catch {
    return null;
  }
}

export function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as Record<string, unknown>;
}

function buildSanitizedFinalResultsPayload(calc?: CalculatorContextPayload | null) {
  if (!calc) return null;
  return {
    billIls: calc.monthlyBillIls ?? undefined,
    phase: calc.phase === '1p' ? 'Single Phase (1P)' : 'Three Phase (3P)',
    systemType: calc.systemType,
    monthlyKwh: calc.monthlyKwh,
    dailyKwh: calc.dailyKwh,
    nightKwh: calc.nightKwh ?? 0,
    panelsCount: calc.panelsCount,
    panelWatt: calc.panelWatt,
    actualKwp: calc.estimatedKw,
    recommendedInverter: calc.recommendedInverter,
    batteryKwh: calc.batteryKwh,
    hvModulesCount: calc.hvModulesCount ?? calc.batteryCount ?? 0,
    bmsCount: calc.bmsCount ?? 0,
    storageCabinetsCount: calc.storageCabinetsCount ?? 0,
    coveragePercent: calc.coveragePercent ?? undefined,
    expectedDailyProductionKwh: calc.expectedDailyProductionKwh ?? undefined,
    sunHours: calc.sunHours ?? 5.2,
  };
}

function classifyGeminiError(
  err: any,
  apiKey: string
): {
  category: AiErrorCategory;
  httpStatus: number;
  errCode: string;
  safeMsg: string;
  userMessageAr: string;
} {
  const status = Number(err?.status || err?.statusCode || err?.response?.status || 0);
  const rawMsg = String(err?.message || err || '');
  const safeMsg = apiKey ? rawMsg.split(apiKey).join('[REDACTED]') : rawMsg;
  const errCode = String(err?.cause?.code || err?.code || '').trim();

  if (
    errCode === 'ENOTFOUND' ||
    errCode === 'ECONNREFUSED' ||
    errCode === 'ECONNRESET' ||
    errCode === 'ETIMEDOUT' ||
    err?.name === 'AbortError' ||
    /fetch failed|network|socket hang up|eai_again/i.test(safeMsg)
  ) {
    return {
      category: 'NETWORK_ERROR',
      httpStatus: 502,
      errCode,
      safeMsg,
      userMessageAr: 'تعذر الوصول إلى خوادم Gemini بسبب خطأ شبكة مؤقت (Network Error). يرجى المحاولة بعد قليل.',
    };
  }

  if (status === 429 || /resource_exhausted|quota|rate limit|429/i.test(safeMsg)) {
    const isDailyOrZeroQuota =
      /perday|daily|limit:\s*0|quota exceeded.*free_tier|billing|project/i.test(safeMsg) &&
      !/perminute|rpm|tpm/i.test(safeMsg);
    const category: AiErrorCategory = isDailyOrZeroQuota ? 'QUOTA_EXCEEDED' : 'RATE_LIMIT';
    return {
      category,
      httpStatus: 429,
      errCode,
      safeMsg,
      userMessageAr:
        category === 'QUOTA_EXCEEDED'
          ? 'تم استهلاك الحصة اليومية المسموحة لمفتاح Gemini المجاني (Quota Exceeded). تم توفير التحليل الهندسي الآلي أدناه، ويمكن إعادة المحاولة لاحقاً.'
          : 'تم بلوغ حد سرعة الطلبات المؤقت في Gemini (Rate Limit 429). يرجى الانتظار دقيقة ثم المحاولة مجدداً.',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /api_key_invalid|api key not valid|api key expired|permission_denied|unauthenticated|unauthorized/i.test(
      safeMsg
    )
  ) {
    return {
      category: 'AUTHENTICATION_ERROR',
      httpStatus: 502,
      errCode,
      safeMsg,
      userMessageAr: `خطأ مصادقة في مفتاح Gemini على الخادم (Authentication Error · HTTP ${status || 401}). يرجى التحقق من GEMINI_API_KEY في إعدادات الخادم.`,
    };
  }

  if (status === 404 || /not_found|is no longer available|not found for api version/i.test(safeMsg)) {
    return {
      category: 'INVALID_MODEL',
      httpStatus: 502,
      errCode,
      safeMsg,
      userMessageAr: `النموذج المطلوب في Gemini غير متاح لهذا المفتاح (Invalid Model · HTTP 404).`,
    };
  }

  if (status === 503 || status === 500 || status === 502 || status === 504 || /unavailable|high demand|overloaded/i.test(safeMsg)) {
    return {
      category: 'UPSTREAM_OVERLOAD',
      httpStatus: 503,
      errCode,
      safeMsg,
      userMessageAr: `تشهد خدمة Gemini ضغطاً مرتفعاً مؤقتاً (HTTP ${status || 503}). تم تجهيز التحليل الهندسي المحلي أدناه.`,
    };
  }

  return {
    category: status === 400 ? 'AUTHENTICATION_ERROR' : 'UNKNOWN',
    httpStatus: 502,
    errCode,
    safeMsg,
    userMessageAr: `تعذر إتمام الاتصال بمستشار Gemini (${status ? `HTTP ${status}` : errCode || 'UPSTREAM'}).`,
  };
}

const geminiFreeTierProvider: EnergyConsultantProvider = {
  id: 'gemini-free-tier',
  label: 'Gemini Free Tier + Calculator Explainer',
  isAvailable: () => Boolean(resolveGeminiApiKey()),
  consult: async (ctx) => {
    const { apiKey, keySource } = resolveGeminiApiKeyDetails();
    if (!apiKey) {
      console.error('[GeminiConsultant] Missing API key:', {
        category: 'MISSING_API_KEY',
        provider: process.env.AI_CONSULTANT_PROVIDER || 'auto',
        vercelEnv: process.env.VERCEL_ENV || 'local',
        hasGeminiApiKey: isRealSecret(process.env.GEMINI_API_KEY),
        hasAiConsultantApiKey: isRealSecret(process.env.AI_CONSULTANT_API_KEY),
      });
      recordMonitorError('MISSING_API_KEY', 503, 'none', 'No valid GEMINI_API_KEY loaded on server');
      throw new EnergyConsultantUpstreamError(
        'لم يتم تحميل مفتاح GEMINI_API_KEY داخل متغيرات البيئة على الخادم.',
        503,
        'MISSING_API_KEY',
        'MISSING_GEMINI_API_KEY'
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const sanitizedCalc = buildSanitizedFinalResultsPayload(ctx.calculatorContext);
    const historyBlock =
      ctx.conversationHistory && ctx.conversationHistory.length > 0
        ? ctx.conversationHistory
            .slice(-4)
            .map((h) => `${h.role === 'user' ? 'العميل' : 'المهندس'}: ${h.text}`)
            .join('\n')
        : '';

    const langDirective =
      ctx.language === 'en'
        ? 'Language: Respond in crisp, customer-friendly engineering English.'
        : 'اللغة: أجب باللغة العربية الهندسية الواضحة والمبسطة للعميل.';

    // Lean calculator-only prompt (~85% fewer input tokens): Gemini explains pre-calculated results instead of recalculating catalog data
    const promptContents = [
      langDirective,
      `نوع الطلب: ${ctx.mode === 'explain' ? 'شرح تلقائي أولي لنتائج الحاسبة النهائية' : 'إجابة سؤال محدد للعميل حول المنظومة المحسوبة'}`,
      sanitizedCalc
        ? `نتائج الحاسبة الهندسية الجاهزة (محسوبة مسبقاً — اشرحها ولا تعِد حسابها):\n${JSON.stringify(sanitizedCalc)}`
        : ctx.electricityBillKwh
          ? `الاستهلاك الشهري المقدر: ${ctx.electricityBillKwh} kWh/شهر (نظام ${ctx.systemPreference})`
          : `نوع النظام المختار: ${ctx.systemPreference}`,
      `ملاحظة شركة الروافد التقنية: ألواح Jinko Solar 620W، انفرترات Deye (أحادي/ثلاثي الطور)، بطاريات جهد عالي LiFePO4 سعة 5kWh مع BMS وخزانات تخزين، متوسط شمس فعالة 5.2 ساعة/يوم.`,
      historyBlock ? `آخر رسائل المحادثة:\n${historyBlock}` : '',
      `سؤال العميل الحالي:\n${ctx.question}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const modelPlan: Array<{ model: string; delayBeforeMs: number }> = [
      { model: 'gemini-3.1-flash-lite', delayBeforeMs: 0 },
      { model: 'gemini-4-hydrogen', delayBeforeMs: 200 },
    ];

    console.info('[GeminiConsultant] Invocation start:', {
      aiConsultantProvider: process.env.AI_CONSULTANT_PROVIDER || 'auto',
      aiConsultantMode: process.env.AI_CONSULTANT_MODE || 'gemini-primary',
      vercelEnv: process.env.VERCEL_ENV || 'local',
      keySource,
      keyLength: apiKey.length,
      modelsPlanned: modelPlan.map((m) => m.model),
      promptChars: promptContents.length,
      mode: ctx.mode,
    });

    let usedModel = modelPlan[0].model;
    try {
      let resp: any = null;

      for (let idx = 0; idx < modelPlan.length; idx++) {
        const step = modelPlan[idx];
        if (step.delayBeforeMs > 0) {
          await new Promise((r) => setTimeout(r, step.delayBeforeMs));
        }
        const attemptController = new AbortController();
        const attemptTimer = setTimeout(() => attemptController.abort(), 8500);
        try {
          usedModel = step.model;
          resp = await ai.models.generateContent({
            model: step.model,
            contents: promptContents,
            config: {
              abortSignal: attemptController.signal,
              systemInstruction: SOLAR_ENGINEER_SYSTEM_PROMPT,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summary: {
                    type: Type.STRING,
                    description:
                      'ملخص مبسط وعملي (2-4 جمل) يشرح المنظومة المقترحة وسبب اختيارها؛ وعند التوضيح الأولي يبدأ بـ "استناداً إلى استهلاكك وفاتورتك الحالية، أوصينا بنظام مكوّن من ...". بدون ذكر أسعار.',
                  },
                  sections: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        bullets: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                      },
                      required: ['title', 'bullets'],
                    },
                  },
                },
                required: ['summary', 'sections'],
              },
            },
          });
          clearTimeout(attemptTimer);
          break;
        } catch (attemptErr: any) {
          clearTimeout(attemptTimer);
          const classifiedAttempt = classifyGeminiError(attemptErr, apiKey);
          console.warn('[GeminiConsultant] Model attempt failed:', {
            model: step.model,
            attempt: idx + 1,
            category: classifiedAttempt.category,
            httpStatus: classifiedAttempt.httpStatus,
            errCode: classifiedAttempt.errCode || undefined,
            fullErrorMessage: classifiedAttempt.safeMsg.slice(0, 700),
          });
          recordMonitorError(
            classifiedAttempt.category,
            classifiedAttempt.httpStatus,
            step.model,
            classifiedAttempt.safeMsg.slice(0, 650)
          );
          const canFailoverToSecondaryModel =
            classifiedAttempt.category === 'UPSTREAM_OVERLOAD' ||
            classifiedAttempt.category === 'RATE_LIMIT' ||
            classifiedAttempt.category === 'QUOTA_EXCEEDED' ||
            classifiedAttempt.category === 'INVALID_MODEL' ||
            classifiedAttempt.category === 'NETWORK_ERROR';
          if (idx < modelPlan.length - 1 && canFailoverToSecondaryModel) {
            continue;
          }
          throw Object.assign(attemptErr, { _alreadyRecordedInMonitor: true });
        }
      }

      const rawText = typeof resp?.text === 'string' ? resp.text : '';
      const finishReason = resp?.candidates?.[0]?.finishReason || 'unknown';
      console.info('[GeminiConsultant] Raw response received:', {
        model: usedModel,
        finishReason,
        rawLength: rawText.length,
        rawPreview: rawText.slice(0, 500),
      });

      let parsed: { summary?: string; sections?: ConsultantSection[] };
      try {
        parsed = extractJsonObject(rawText) as {
          summary?: string;
          sections?: ConsultantSection[];
        };
      } catch (parseErr: any) {
        const parseMsg = String(parseErr?.message || parseErr);
        console.error('[GeminiConsultant] Full Error Log:', {
          category: 'PARSING_ERROR',
          model: usedModel,
          finishReason,
          parseError: parseMsg,
          rawLength: rawText.length,
          rawPreview: rawText.slice(0, 400),
          rawTail: rawText.slice(-240),
        });
        recordMonitorError('PARSING_ERROR', 502, usedModel, `${parseMsg} | finish=${finishReason}`);
        throw new EnergyConsultantUpstreamError(
          `خطأ في قراءة استجابة Gemini (Parsing Error · ${usedModel} · finishReason=${finishReason}).`,
          502,
          'PARSING_ERROR',
          parseMsg
        );
      }

      if (!parsed.summary || !Array.isArray(parsed.sections) || parsed.sections.length === 0) {
        console.error('[GeminiConsultant] Full Error Log:', {
          category: 'PARSING_ERROR',
          model: usedModel,
          finishReason,
          hasSummary: Boolean(parsed?.summary),
          sectionsCount: Array.isArray(parsed?.sections) ? parsed.sections.length : -1,
          rawPreview: rawText.slice(0, 400),
        });
        recordMonitorError(
          'PARSING_ERROR',
          502,
          usedModel,
          `Incomplete schema: summary=${Boolean(parsed?.summary)}, finish=${finishReason}`
        );
        throw new EnergyConsultantUpstreamError(
          `أرجع Gemini استجابة ناقصة (${usedModel} · finishReason=${finishReason}).`,
          502,
          'PARSING_ERROR',
          `Incomplete schema (finishReason=${finishReason})`
        );
      }

      return {
        ...ctx.deterministicResult,
        providerId: 'gemini-free-tier',
        modelUsed: usedModel,
        providerLabel:
          ctx.language === 'en'
            ? `Gemini Solar Engineer Consultant (${usedModel})`
            : `مهندس الطاقة الذكي (Gemini · ${usedModel})`,
        summary: parsed.summary.trim(),
        sections: parsed.sections.slice(0, 5).map((sec) => ({
          title: String(sec.title || '').trim(),
          bullets: Array.isArray(sec.bullets)
            ? sec.bullets.map((b) => String(b || '').trim()).filter(Boolean).slice(0, 6)
            : [],
        })),
      };
    } catch (err: any) {
      if (err instanceof EnergyConsultantUpstreamError) {
        throw err;
      }
      const classified = classifyGeminiError(err, apiKey);
      console.error('[GeminiConsultant] Full Upstream Error:', {
        category: classified.category,
        httpStatus: classified.httpStatus,
        errCode: classified.errCode || undefined,
        model: usedModel,
        keySource,
        vercelEnv: process.env.VERCEL_ENV || 'local',
        fullMessage: classified.safeMsg.slice(0, 900),
      });
      if (!err?._alreadyRecordedInMonitor) {
        recordMonitorError(
          classified.category,
          classified.httpStatus,
          usedModel,
          classified.safeMsg.slice(0, 650)
        );
      }
      throw new EnergyConsultantUpstreamError(
        classified.userMessageAr,
        classified.httpStatus,
        classified.category,
        classified.safeMsg.slice(0, 520)
      );
    }
  },
};

const openAiCompatibleFreeProvider: EnergyConsultantProvider = {
  id: 'openai-compatible-free',
  label: 'OpenRouter / Custom OpenAI-Compatible Provider',
  isAvailable: () =>
    Boolean(
      resolveOpenAiChatEndpoint(process.env.AI_CONSULTANT_API_URL) &&
        isRealSecret(process.env.AI_CONSULTANT_API_KEY) &&
        process.env.AI_CONSULTANT_MODEL?.trim()
    ),
  consult: async (ctx) => {
    const endpoint = resolveOpenAiChatEndpoint(process.env.AI_CONSULTANT_API_URL);
    const apiKey = isRealSecret(process.env.AI_CONSULTANT_API_KEY)
      ? process.env.AI_CONSULTANT_API_KEY.trim()
      : '';
    const model = process.env.AI_CONSULTANT_MODEL?.trim();
    if (!endpoint || !apiKey || !model) {
      throw new EnergyConsultantUpstreamError('NO_COMPAT_CONFIG', 503);
    }

    const sanitizedCalc = buildSanitizedFinalResultsPayload(ctx.calculatorContext);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://rawafid-energy.local',
          'X-Title': process.env.APP_COMPANY?.trim() || 'Al Rawafid Energy',
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                `${SOLAR_ENGINEER_SYSTEM_PROMPT}\n` +
                `Reply ONLY with JSON matching {"summary": string, "sections": [{"title": string, "bullets": string[]}]}.\n` +
                `Language: ${ctx.language === 'en' ? 'English' : 'Arabic'}.\n` +
                (sanitizedCalc ? `Calculator Outputs:\n${JSON.stringify(sanitizedCalc)}\n` : '') +
                `Knowledge Base:\n${ctx.ragContextPrompt}`,
            },
            {
              role: 'user',
              content: ctx.question,
            },
          ],
        }),
      });
      if (!resp.ok) {
        throw new EnergyConsultantUpstreamError(
          `OpenAI-compatible upstream error HTTP ${resp.status}`,
          resp.status === 429 ? 429 : 502
        );
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data.choices?.[0]?.message?.content || '{}';
      const parsed = extractJsonObject(rawContent) as {
        summary?: string;
        sections?: ConsultantSection[];
      };
      if (!parsed.summary || !Array.isArray(parsed.sections) || parsed.sections.length === 0) {
        throw new EnergyConsultantUpstreamError('EMPTY_COMPAT_RESPONSE', 502);
      }
      return {
        ...ctx.deterministicResult,
        providerId: 'openai-compatible-free',
        modelUsed: model,
        providerLabel:
          ctx.language === 'en'
            ? `AI Energy Consultant (${model} + Rawafid KB)`
            : `مهندس الطاقة الذكي (${model} + الروافد)`,
        summary: parsed.summary.trim(),
        sections: parsed.sections.slice(0, 5),
      };
    } finally {
      clearTimeout(timer);
    }
  },
};

function resolveExternalProviderOrder(): EnergyConsultantProvider[] {
  const configured = (process.env.AI_CONSULTANT_PROVIDER || 'auto').trim().toLowerCase();
  if (configured === 'local' || configured === 'local-knowledge-engine' || configured === 'rag-only') {
    return [];
  }
  if (configured === 'gemini' || configured === 'gemini-free-tier') {
    return [geminiFreeTierProvider];
  }
  if (
    configured === 'openrouter' ||
    configured === 'openai-compatible' ||
    configured === 'openai-compatible-free'
  ) {
    return [openAiCompatibleFreeProvider, geminiFreeTierProvider];
  }
  return [geminiFreeTierProvider, openAiCompatibleFreeProvider];
}

export async function handleEnergyConsultantRequest(
  reqBody: EnergyConsultantRequest,
  persistedShowcase?: Record<string, unknown> | null
): Promise<EnergyConsultantResponse & { cacheHit?: boolean; fallbackResponse?: EnergyConsultantResponse }> {
  monitorState.totalRequests += 1;

  const mergedSnapshot =
    persistedShowcase && typeof persistedShowcase === 'object'
      ? persistedShowcase
      : reqBody.catalogSnapshot;

  const ragEval = buildRagConsultation({
    ...reqBody,
    catalogSnapshot: mergedSnapshot,
  });

  const aiMode = (process.env.AI_CONSULTANT_MODE || 'gemini-primary').trim().toLowerCase();
  if (aiMode === 'rag-only') {
    monitorState.fallbackCount += 1;
    return { ...ragEval.result, cacheHit: false };
  }

  const cacheKey = buildCacheKey({
    question: String(reqBody.question || ''),
    language: ragEval.result.language,
    mode: reqBody.mode === 'explain' ? 'explain' : 'chat',
    systemPreference: reqBody.systemPreference || 'auto',
    calculatorContext: reqBody.calculatorContext || null,
    conversationHistory: reqBody.conversationHistory,
  });
  const cached = getCachedResponse(cacheKey);
  if (cached) {
    monitorState.cacheHitCount += 1;
    console.info('[GeminiConsultant] Cache Hit served without consuming Gemini quota:', {
      mode: reqBody.mode === 'explain' ? 'explain' : 'chat',
      cacheEntries: responseCache.size,
    });
    return {
      ...cached,
      cacheHit: true,
      aiNotice:
        cached.language === 'ar'
          ? 'تم استرجاع الإجابة الهندسية فوراً من الذاكرة المؤقتة (Cache).'
          : 'Served instantly from engineer response cache.',
    };
  }

  const externalCandidates = resolveExternalProviderOrder().filter((p) => p.isAvailable());
  if (externalCandidates.length === 0) {
    monitorState.fallbackCount += 1;
    console.warn('[GeminiConsultant] No external AI provider key configured on server; serving Fallback Response.', {
      vercelEnv: process.env.VERCEL_ENV || 'local',
      configuredProvider: process.env.AI_CONSULTANT_PROVIDER || 'auto',
      hasGeminiApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
    return {
      ...ragEval.result,
      cacheHit: false,
      aiNotice:
        ragEval.result.language === 'ar'
          ? 'مفتاح GEMINI_API_KEY غير محمّل في متغيرات الخادم حالياً؛ تم عرض التحليل الهندسي البديل (Fallback) من حاسبة الروافد.'
          : 'GEMINI_API_KEY is not configured on the server; showing deterministic fallback engineering analysis.',
    };
  }

  const ctx: ConsultantContext = {
    question: String(reqBody.question || '').trim().slice(0, 600),
    language: ragEval.result.language,
    systemPreference: reqBody.systemPreference || 'auto',
    electricityBillKwh: reqBody.electricityBillKwh,
    calculatorContext: reqBody.calculatorContext || null,
    conversationHistory: reqBody.conversationHistory,
    mode: reqBody.mode === 'explain' ? 'explain' : 'chat',
    kb: ragEval.kb,
    intent: ragEval.intent,
    ragContextPrompt: ragEval.ragContextPrompt,
    deterministicResult: ragEval.result,
  };

  let lastUpstreamError: EnergyConsultantUpstreamError | null = null;
  for (const provider of externalCandidates) {
    try {
      const result = await provider.consult(ctx);
      monitorState.geminiSuccessCount += 1;
      setCachedResponse(cacheKey, result);
      return { ...result, cacheHit: false };
    } catch (err: any) {
      if (err instanceof EnergyConsultantUpstreamError) {
        lastUpstreamError = err;
      } else {
        lastUpstreamError = new EnergyConsultantUpstreamError(
          String(err?.message || 'Upstream AI service unavailable'),
          502,
          'UNKNOWN',
          String(err?.message || '')
        );
      }
      console.warn(
        `[GeminiConsultant] Provider "${provider.id}" failed (${lastUpstreamError.errorCategory}):`,
        lastUpstreamError.message
      );
    }
  }

  if (lastUpstreamError) {
    monitorState.fallbackCount += 1;
    throw Object.assign(lastUpstreamError, {
      fallbackResponse: {
        ...ragEval.result,
        aiNotice:
          ragEval.result.language === 'ar'
            ? `تعذر الاتصال بـ Gemini (${lastUpstreamError.errorCategory})؛ تم عرض التوصية الهندسية البديلة (Fallback) للنظام المقترح.`
            : `Gemini unavailable (${lastUpstreamError.errorCategory}); showing deterministic fallback analysis.`,
      },
    });
  }

  monitorState.fallbackCount += 1;
  return { ...ragEval.result, cacheHit: false };
}
