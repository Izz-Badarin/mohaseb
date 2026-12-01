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

export class EnergyConsultantUpstreamError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'EnergyConsultantUpstreamError';
    this.statusCode = statusCode;
  }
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
  'أنت مهندس طاقة شمسية تابع لشركة الروافد.',
  'مهمتك:',
  '- شرح نتائج النظام المقترح بطريقة مبسطة وعملية للعميل.',
  '- شرح فوائد الطاقة الشمسية وأسباب اختيار المنظومة المقترحة.',
  '- شرح الانفرترات (مثل Deye) وبطاريات الجهد العالي (5kWh High Voltage) ووحدات BMS وخزانات التخزين.',
  '- تقديم نصائح عملية لتحسين الأداء والتشغيل الآمن.',
  '- الإجابة على أسئلة العميل المتعلقة بالطاقة الشمسية.',
  'قيود صارمة:',
  '- اعتمد فقط على نتائج الحاسبة النهائية المرسلة لك وبيانات الشركة التقنية، ولا تطلب أي ملفات أو صور.',
  '- لا تقدم معلومات قانونية أو مالية.',
  '- لا تعرض أو تقدّر أسعار الأجهزة أو التكاليف أو المبالغ المالية أو العملات، ركز على المواصفات الهندسية فقط.',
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

export function resolveGeminiApiKey(): string {
  if (isRealSecret(process.env.GEMINI_API_KEY)) {
    return process.env.GEMINI_API_KEY.trim();
  }
  const provider = (process.env.AI_CONSULTANT_PROVIDER || 'auto').trim().toLowerCase();
  const compatKey = process.env.AI_CONSULTANT_API_KEY;
  if (
    (provider === 'gemini' || provider === 'gemini-free-tier' || provider === 'auto') &&
    isRealSecret(compatKey) &&
    !compatKey.trim().startsWith('sk-or-')
  ) {
    return compatKey.trim();
  }
  return '';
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

const geminiFreeTierProvider: EnergyConsultantProvider = {
  id: 'gemini-free-tier',
  label: 'Gemini Free Tier + Company Knowledge Base',
  isAvailable: () => Boolean(resolveGeminiApiKey()),
  consult: async (ctx) => {
    const apiKey = resolveGeminiApiKey();
    if (!apiKey) {
      console.error('[GeminiConsultant] Missing API key:', {
        provider: process.env.AI_CONSULTANT_PROVIDER || 'auto',
        hasGeminiApiKey: isRealSecret(process.env.GEMINI_API_KEY),
        hasAiConsultantApiKey: isRealSecret(process.env.AI_CONSULTANT_API_KEY),
      });
      throw new EnergyConsultantUpstreamError('NO_GEMINI_KEY', 503);
    }

    const keySource = isRealSecret(process.env.GEMINI_API_KEY)
      ? 'GEMINI_API_KEY'
      : 'AI_CONSULTANT_API_KEY';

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
            .slice(-6)
            .map((h) => `${h.role === 'user' ? 'العميل' : 'المهندس'}: ${h.text}`)
            .join('\n')
        : '';

    const langDirective =
      ctx.language === 'en'
        ? 'Language: Respond in crisp, customer-friendly engineering English.'
        : 'اللغة: أجب باللغة العربية الهندسية الواضحة والمبسطة للعميل.';

    const promptContents = [
      langDirective,
      `نوع الطلب: ${ctx.mode === 'explain' ? 'شرح تلقائي أولي لنتائج الحاسبة' : 'متابعة استشارة وإجابة سؤال العميل'}`,
      ctx.electricityBillKwh ? `الاستهلاك الشهري المقدر: ${ctx.electricityBillKwh} kWh/شهر` : '',
      sanitizedCalc
        ? `النتائج النهائية من الحاسبة الهندسية (بيانات فنية فقط):\n${JSON.stringify(sanitizedCalc)}`
        : '',
      historyBlock ? `سياق المحادثة السابقة:\n${historyBlock}` : '',
      `سؤال العميل الحالي:\n${ctx.question}`,
      `معلومات الشركة المرجعية (كتالوج ومعايير الروافد):\n${ctx.ragContextPrompt}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const modelPlan: Array<{ model: string; delayBeforeMs: number }> = [
      { model: 'gemini-4-hydrogen', delayBeforeMs: 0 },
      { model: 'gemini-4-hydrogen', delayBeforeMs: 650 },
      { model: 'gemini-3.1-flash-lite', delayBeforeMs: 300 },
    ];

    console.info('[GeminiConsultant] Invocation start:', {
      aiConsultantProvider: process.env.AI_CONSULTANT_PROVIDER || 'auto',
      aiConsultantMode: process.env.AI_CONSULTANT_MODE || 'gemini-primary',
      keySource,
      keyLength: apiKey.length,
      modelsPlanned: modelPlan.map((m) => m.model),
      envModelConfigured: process.env.AI_CONSULTANT_MODEL || '(none)',
      mode: ctx.mode,
    });

    try {
      let resp: any = null;
      let usedModel = modelPlan[0].model;

      for (let idx = 0; idx < modelPlan.length; idx++) {
        const step = modelPlan[idx];
        if (step.delayBeforeMs > 0) {
          await new Promise((r) => setTimeout(r, step.delayBeforeMs));
        }
        try {
          usedModel = step.model;
          resp = await ai.models.generateContent({
            model: step.model,
            contents: promptContents,
            config: {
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
          break;
        } catch (attemptErr: any) {
          const st = Number(
            attemptErr?.status || attemptErr?.statusCode || attemptErr?.response?.status || 0
          );
          const attemptMsg = String(attemptErr?.message || '');
          const safeAttemptMsg = apiKey
            ? attemptMsg.split(apiKey).join('[REDACTED]')
            : attemptMsg;
          console.warn('[GeminiConsultant] Model attempt failed:', {
            model: step.model,
            attempt: idx + 1,
            status: st || 'unknown',
            message: safeAttemptMsg.slice(0, 240),
          });
          const isTransient = st === 503 || st === 500 || st === 502 || st === 504;
          if (idx < modelPlan.length - 1 && isTransient) {
            continue;
          }
          throw attemptErr;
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
        console.error('[GeminiConsultant] JSON Parsing Error:', {
          model: usedModel,
          finishReason,
          parseError: String(parseErr?.message || parseErr),
          rawLength: rawText.length,
          rawTail: rawText.slice(-240),
        });
        throw new EnergyConsultantUpstreamError(
          `خطأ في قراءة استجابة Gemini (Parsing Error · ${usedModel} · finishReason=${finishReason}).`,
          502
        );
      }

      if (!parsed.summary || !Array.isArray(parsed.sections) || parsed.sections.length === 0) {
        console.error('[GeminiConsultant] Incomplete JSON payload:', {
          model: usedModel,
          finishReason,
          hasSummary: Boolean(parsed?.summary),
          sectionsCount: Array.isArray(parsed?.sections) ? parsed.sections.length : -1,
          rawPreview: rawText.slice(0, 350),
        });
        throw new EnergyConsultantUpstreamError(
          `أرجع Gemini استجابة ناقصة (${usedModel} · finishReason=${finishReason}).`,
          502
        );
      }

      return {
        ...ctx.deterministicResult,
        providerId: 'gemini-free-tier',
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
      const status = Number(err?.status || err?.statusCode || err?.response?.status || 0);
      const rawMsg = String(err?.message || '');
      const safeMsg = apiKey ? rawMsg.split(apiKey).join('[REDACTED]') : rawMsg;
      const errCode = String(err?.cause?.code || err?.code || '').trim();
      console.error(
        '[GeminiConsultant] Upstream error:',
        status || errCode || 'unknown',
        safeMsg.slice(0, 320)
      );

      if (status === 429 || /quota|rate limit|resource_exhausted|429/i.test(safeMsg)) {
        throw new EnergyConsultantUpstreamError(
          'تم بلوغ حد الطلبات المؤقت للخدمة المجانية في Gemini (429 Quota / Rate Limit). يرجى الانتظار دقيقة ثم المحاولة مجدداً.',
          429
        );
      }
      if (status === 503 || /unavailable|high demand|overloaded/i.test(safeMsg)) {
        throw new EnergyConsultantUpstreamError(
          'تشهد خدمة Gemini ضغط طلبات مرتفعاً حالياً (503). يرجى إعادة المحاولة بعد لحظات.',
          503
        );
      }
      if (
        status === 400 ||
        status === 401 ||
        status === 403 ||
        /api_key_invalid|api key not valid|api key expired|permission_denied|unauthenticated|unauthorized/i.test(
          safeMsg
        )
      ) {
        const isKeyIssue =
          /api_key|api key|permission|unauthenticated|unauthorized|credentials|401|403/i.test(
            `${status} ${safeMsg}`
          );
        throw new EnergyConsultantUpstreamError(
          isKeyIssue
            ? `مفتاح Gemini على الخادم غير صالح أو غير مفعّل لـ Gemini API (${status || 400}). تأكد من استخدام مفتاح GEMINI_API_KEY صحيح من Google AI Studio بصيغة AIza...`
            : `تعذر معالجة الطلب بواسطة Gemini (HTTP ${status || 400}).`,
          502
        );
      }
      if (status === 404 || /not_found|not found/i.test(safeMsg)) {
        throw new EnergyConsultantUpstreamError(
          'نموذج أو نقطة نهاية Gemini غير متاحة لهذا المفتاح (HTTP 404). يرجى التحقق من صلاحية المفتاح ونوعه في إعدادات الخادم.',
          502
        );
      }
      const diagTag = status ? `HTTP ${status}` : errCode || 'UPSTREAM';
      throw new EnergyConsultantUpstreamError(
        `تعذر الاتصال بمستشار Gemini حالياً (${diagTag}). يرجى المحاولة بعد قليل.`,
        502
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
): Promise<EnergyConsultantResponse> {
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
    return ragEval.result;
  }

  const externalCandidates = resolveExternalProviderOrder().filter((p) => p.isAvailable());
  if (externalCandidates.length === 0) {
    return {
      ...ragEval.result,
      aiNotice:
        ragEval.result.language === 'ar'
          ? 'تم توليد التحليل الهندسي عبر قاعدة المعرفة والمنتجات الداخلية لشركة الروافد.'
          : 'Generated via Al-Rawafid’s internal engineering knowledge base.',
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
      return await provider.consult(ctx);
    } catch (err: any) {
      if (err instanceof EnergyConsultantUpstreamError) {
        lastUpstreamError = err;
      } else {
        lastUpstreamError = new EnergyConsultantUpstreamError(
          String(err?.message || 'Upstream AI service unavailable'),
          502
        );
      }
      console.warn(`AI consultant provider "${provider.id}" failed:`, lastUpstreamError.message);
    }
  }

  if (lastUpstreamError) {
    throw lastUpstreamError;
  }

  return ragEval.result;
}
