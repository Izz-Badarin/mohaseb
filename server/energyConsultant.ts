import { GoogleGenAI, Type } from '@google/genai';
import {
  buildRagConsultation,
  type CalculatorContextPayload,
  type CompanyKnowledgeBase,
  type ConsultantLanguage,
  type ConsultantSection,
  type EnergyConsultantRequest,
  type EnergyConsultantResponse,
  type ParsedEngineeringIntent,
} from '../src/utils/solarKnowledgeEngine';

export type {
  ConsultantLanguage,
  ConsultantMatchedItem,
  ConsultantQuoteDraft,
  ConsultantSection,
  EnergyConsultantRequest,
  EnergyConsultantResponse,
} from '../src/utils/solarKnowledgeEngine';

export {
  MANDATORY_DISCLAIMER_AR,
  MANDATORY_DISCLAIMER_EN,
} from '../src/utils/solarKnowledgeEngine';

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
  attachmentSummary?: string;
  calculatorContext?: CalculatorContextPayload | null;
  kb: CompanyKnowledgeBase;
  intent: ParsedEngineeringIntent;
  ragContextPrompt: string;
  deterministicResult: EnergyConsultantResponse;
}

const localEngineeringProvider: EnergyConsultantProvider = {
  id: 'local-knowledge-engine',
  label: 'Al-Rawafid Zero-Cost RAG & Engineering Engine',
  isAvailable: () => true,
  consult: async (ctx) => ctx.deterministicResult,
};

export function isRealSecret(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length < 8) return false;
  return !/xxxx|your[-_]|placeholder|changeme/i.test(trimmed);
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

const geminiFreeTierProvider: EnergyConsultantProvider = {
  id: 'gemini-free-tier',
  label: 'Gemini Free Tier + Company Knowledge Base',
  isAvailable: () => isRealSecret(process.env.GEMINI_API_KEY),
  consult: async (ctx) => {
    const apiKey = isRealSecret(process.env.GEMINI_API_KEY)
      ? process.env.GEMINI_API_KEY.trim()
      : '';
    if (!apiKey) {
      throw new Error('NO_GEMINI_KEY');
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const langInstruction =
      ctx.language === 'ar'
        ? 'Respond in crisp, professional engineering Arabic.'
        : 'Respond in crisp, professional engineering English.';

    const resp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `You are the Senior Solar & Energy Storage Engineer AI Consultant for ${ctx.kb.companyNameAr}.`,
        langInstruction,
        'Ground every recommendation strictly in the company catalog, Deye inverters, Jinko Solar panels, LiFePO4 batteries, and accurate solar engineering math provided below. Never invent prices or false guarantees.',
        ctx.attachmentSummary ? `Uploaded Document/Bill Summary: ${ctx.attachmentSummary}` : '',
        ctx.electricityBillKwh ? `Monthly Electricity Consumption: ${ctx.electricityBillKwh} kWh/month` : '',
        ctx.calculatorContext
          ? `Visitor Smart Calculator Metrics: ${JSON.stringify(ctx.calculatorContext)}`
          : '',
        `Customer Preference: ${ctx.systemPreference}`,
        `Customer Question: ${ctx.question}`,
        `--- COMPANY RAG KNOWLEDGE BASE ---\n${ctx.ragContextPrompt}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: '2-3 sentence direct engineering answer summarizing quantities, system type, and equipment.',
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

    const parsed = JSON.parse(resp.text || '{}') as {
      summary?: string;
      sections?: ConsultantSection[];
    };

    if (!parsed.summary || !Array.isArray(parsed.sections) || parsed.sections.length === 0) {
      throw new Error('EMPTY_AI_RESPONSE');
    }

    return {
      ...ctx.deterministicResult,
      providerId: 'gemini-free-tier',
      providerLabel:
        ctx.language === 'ar'
          ? 'المستشار الذكي (Gemini مجاني + قاعدة معرفة الروافد)'
          : 'AI Energy Consultant (Gemini Free Tier + Rawafid KB)',
      summary: parsed.summary.trim(),
      sections: parsed.sections.slice(0, 5).map((sec) => ({
        title: String(sec.title || '').trim(),
        bullets: Array.isArray(sec.bullets)
          ? sec.bullets.map((b) => String(b || '').trim()).filter(Boolean).slice(0, 6)
          : [],
      })),
    };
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
      throw new Error('NO_COMPAT_CONFIG');
    }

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
                `You are the Senior Solar & Energy Storage Engineer for ${ctx.kb.companyNameAr}. ` +
                `Reply ONLY with JSON matching {"summary": string, "sections": [{"title": string, "bullets": string[]}]}. ` +
                `Language: ${ctx.language === 'ar' ? 'Arabic' : 'English'}. Base answers strictly on:\n${ctx.ragContextPrompt}`,
            },
            {
              role: 'user',
              content: ctx.question,
            },
          ],
        }),
      });
      if (!resp.ok) {
        throw new Error(`HTTP_${resp.status}`);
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
        throw new Error('EMPTY_COMPAT_RESPONSE');
      }
      return {
        ...ctx.deterministicResult,
        providerId: 'openai-compatible-free',
        providerLabel:
          ctx.language === 'ar'
            ? `المستشار الذكي (${model} + قاعدة معرفة الروافد)`
            : `AI Energy Consultant (${model} + Rawafid KB)`,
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
  if (
    configured === 'openrouter' ||
    configured === 'openai-compatible' ||
    configured === 'openai-compatible-free'
  ) {
    return [openAiCompatibleFreeProvider, geminiFreeTierProvider];
  }
  if (configured === 'gemini' || configured === 'gemini-free-tier') {
    return [geminiFreeTierProvider, openAiCompatibleFreeProvider];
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

  // Step 1: ALWAYS run Company Product Database RAG + Engineering Knowledge Base FIRST
  const ragEval = buildRagConsultation({
    ...reqBody,
    catalogSnapshot: mergedSnapshot,
  });

  const aiMode = (process.env.AI_CONSULTANT_MODE || 'rag-first').trim().toLowerCase();
  const forceExternalAi = aiMode === 'always-llm' || aiMode === 'production';

  // If RAG + Knowledge Base already covers the engineering query accurately (the common case),
  // return directly at $0 cost and zero external API reliance.
  if (ragEval.ragSufficient && !forceExternalAi) {
    return ragEval.result;
  }

  // Step 2: Only when needed (open-ended / non-standard query or explicit LLM mode),
  // attempt configured free AI provider grounded strictly on the retrieved RAG context.
  const externalCandidates = resolveExternalProviderOrder().filter((p) => p.isAvailable());
  if (externalCandidates.length === 0) {
    return {
      ...ragEval.result,
      aiNotice:
        ragEval.result.language === 'ar'
          ? 'تم توليد الإجابة عبر قاعدة بيانات المنتجات والمعرفة الهندسية للروافد (تعمل تلقائياً بدون الحاجة لمفاتيح ذكاء اصطناعي خارجية).'
          : 'Answered directly via Al-Rawafid’s internal product database & engineering knowledge base (works automatically without external AI keys).',
    };
  }

  const ctx: ConsultantContext = {
    question: String(reqBody.question || '').trim().slice(0, 1200),
    language: ragEval.result.language,
    systemPreference: reqBody.systemPreference || 'auto',
    electricityBillKwh: reqBody.electricityBillKwh,
    attachmentSummary: reqBody.attachmentSummary,
    calculatorContext: reqBody.calculatorContext || null,
    kb: ragEval.kb,
    intent: ragEval.intent,
    ragContextPrompt: ragEval.ragContextPrompt,
    deterministicResult: ragEval.result,
  };

  for (const provider of externalCandidates) {
    try {
      return await provider.consult(ctx);
    } catch (err: any) {
      console.warn(
        `AI consultant external provider "${provider.id}" unavailable; serving internal RAG engine:`,
        err?.message || err
      );
    }
  }

  const fallbackRes = await localEngineeringProvider.consult(ctx);
  return {
    ...fallbackRes,
    aiNotice:
      fallbackRes.language === 'ar'
        ? 'تم التحليل مباشرة عبر قاعدة بيانات المنتجات والمعرفة الهندسية للروافد كبديل احتياطي فوري.'
        : 'Generated via Al-Rawafid’s internal product database & engineering knowledge base fallback.',
  };
}
