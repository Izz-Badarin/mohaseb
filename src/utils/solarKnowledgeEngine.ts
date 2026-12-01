export type ConsultantLanguage = 'ar' | 'en';

export interface CalculatorContextPayload {
  systemType: 'hybrid' | 'ongrid' | 'offgrid' | 'pumping';
  monthlyBillIls?: number;
  kwhPrice?: number;
  dailyKwh: number;
  monthlyKwh: number;
  sunHours?: number;
  panelWatt: number;
  panelsCount: number;
  estimatedKw: number;
  recommendedInverter: string;
  batteryKwh: number;
  voltageClass?: 'LV' | 'HV' | 'None';
  selectedBatteryModel?: string;
  batteryUnitKwh?: number;
  hvModulesCount?: number;
  bmsCount?: number;
  storageCabinetsCount?: number;
  adjustedMonthlyBillIls?: number;
  coveragePercent?: number;
  annualSavingsIls?: number;
  paybackYears?: number;
  phase?: '1p' | '3p';
  dayKwh?: number;
  nightKwh?: number;
  backupHours?: number;
  batteryCount?: number;
  batteryRuntimeHours?: number;
  autonomyDays?: number;
  expectedDailyProductionKwh?: number;
  panelRecommendation?: string;
  batteryRecommendation?: string;
  batteryReason?: string;
  solarSizingReason?: string;
  inverterReason?: string;
}

export interface ConsultantMatchedItem {
  id: string;
  kind: 'product' | 'system' | 'service' | 'project' | 'faq';
  title: string;
  subtitle: string;
  badge?: string;
}

export interface ConsultantSection {
  title: string;
  bullets: string[];
}

export interface ConsultantQuoteDraft {
  suggestedSystemType: 'hybrid' | 'ongrid' | 'offgrid' | 'pumping';
  estimatedKw: number;
  estimatedPanelsCount: number;
  panelModelLabel: string;
  estimatedBatteryKwh: number;
  recommendedInverter: string;
  annualSavingsIls?: number;
  paybackYears?: number;
  summaryItems: string[];
}

export interface ConsultantHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface KbArticleInput {
  id?: string;
  category?: string;
  title: string;
  content: string;
  keywords?: string[];
}

export interface EnergyConsultantRequest {
  question: string;
  language?: 'auto' | 'ar' | 'en';
  systemPreference?: 'hybrid' | 'ongrid' | 'offgrid' | 'auto';
  catalogSnapshot?: Record<string, unknown> | null;
  electricityBillKwh?: number;
  calculatorContext?: CalculatorContextPayload | null;
  conversationHistory?: ConsultantHistoryTurn[];
  kbArticles?: KbArticleInput[];
  clientSessionId?: string;
  mode?: 'explain' | 'chat';
}

export interface EnergyConsultantUsageMeta {
  charCount: number;
  requestCountInHour: number;
  dailyRequestCount: number;
  status: 'success' | 'fallback';
  userKey: string;
  modelUsed: string;
  mode: 'explain' | 'chat';
  cacheHit?: boolean;
}

export interface EnergyConsultantResponse {
  ok: true;
  language: ConsultantLanguage;
  providerId:
    | 'local-knowledge-engine'
    | 'gemini-free-tier'
    | 'groq'
    | 'openai-compatible-free';
  providerLabel: string;
  modelUsed?: string;
  summary: string;
  sections: ConsultantSection[];
  matchedItems: ConsultantMatchedItem[];
  quoteDraft: ConsultantQuoteDraft;
  disclaimer: string;
  aiNotice?: string;
  cacheHit?: boolean;
  fallbackUsed?: boolean;
  fallbackErrorCode?: string;
  responseTimeMs?: number;
  usageMeta?: EnergyConsultantUsageMeta;
  capabilities: {
    supportsPdfAnalysisReady: boolean;
    supportsBillAnalysisReady: boolean;
    supportsQuoteConversion: boolean;
    zeroCostMode: boolean;
  };
}

export interface NormalizedProduct {
  id: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  specs: string;
  unit: string;
  stockStatus: string;
  connectionType?: string;
  stockAvailability?: string;
}

export interface NormalizedSystem {
  id: string;
  name: string;
  capacityKW: number;
  description: string;
  components: string[];
  warrantyYears: number;
  targetAudience: string;
}

export interface NormalizedService {
  id: string;
  tag: string;
  title: string;
  description: string;
}

export interface NormalizedProject {
  id: string;
  projectName: string;
  status: string;
  summary: string;
  equipmentHighlights: string[];
}

export interface NormalizedFaq {
  id: string;
  question: string;
  answer: string;
}

export interface CompanyKnowledgeBase {
  companyNameAr: string;
  companyNameEn: string;
  locationAr: string;
  whatsappNumber: string;
  aiKnowledgeNotes: string;
  products: NormalizedProduct[];
  solarSystems: NormalizedSystem[];
  services: NormalizedService[];
  projects: NormalizedProject[];
  faqs: NormalizedFaq[];
}

export interface ParsedEngineeringIntent {
  targetKw: number | null;
  panelWatts: number;
  dailyKwh: number | null;
  monthlyKwh: number | null;
  asksDeye: boolean;
  asksJinko: boolean;
  asksBattery: boolean;
  asksHybrid: boolean;
  asksOffGrid: boolean;
  asksOnGrid: boolean;
  asksPump: boolean;
  asksSavings: boolean;
  asksSpecificProduct: boolean;
}

export interface RagEvaluationOutput {
  result: EnergyConsultantResponse;
  ragSufficient: boolean;
  ragContextPrompt: string;
  kb: CompanyKnowledgeBase;
  intent: ParsedEngineeringIntent;
}

export const MANDATORY_DISCLAIMER_AR =
  'الاستشارات المقدمة هي معلومات أولية لأغراض إرشادية، أما التصميم النهائي والاعتماد الهندسي للمشاريع فيتم من خلال الدراسة الفنية والتنفيذية المعتمدة من الشركة.';

export const MANDATORY_DISCLAIMER_EN =
  'Preliminary advisory information only; final engineering design, sizing approval, and execution specifications are confirmed through Al-Rawafid Energy’s formal technical site study.';

export const CURATED_TECHNICAL_KB = [
  'ألواح Jinko Solar N-Type المتوفرة: لوح Jinko 585W N-Type ولوح Jinko 720W N-Type ثنائي الوجه (Bifacial) بكفاءة عالية وأداء ممتاز في الأجواء الحارة والغائمة وكفالة إنتاج خطية 25 سنة.',
  'أجهزة Deye المتوفرة: انفرترات هجينة 1 فاز (5kW, 8kW) و3 فاز (12kW, 15kW, 20kW, 30kW, 50kW) تدعم التحول الفوري UPS < 4ms وربط بطاريات الليثيوم والمولد الكهربائي مع مراقبة Wi-Fi.',
  'بطاريات التخزين LiFePO4: بطارية Deye 6.14kWh (51.2V) وبطاريات Deye SE-F16 بسعة 16kWh وحزم 32kWh و64kWh بعمر تشغيلي 6000 دورة شحن عند عمق تفريغ 85%–90% ونظام BMS مدمج.',
  'معايير التصميم في فلسطين / الخليل: متوسط ساعات الذروة الشمسية الفعالة PSH = 5.2 ساعة/يوم، ومعامل الأداء الكلي للنظام PR ≈ 0.82، وعند حساب الألواح لقوة انفرتر معينة مثل 100kW يؤخذ DC/AC ratio بين 1.0 إلى 1.15 حسب المساحة وعدد الألواح.',
].join('\n');

export function normalizeDigits(text: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternArabic = '۰۱۲۳۴۵۶۷۸۹';
  return text
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternArabic.indexOf(d)));
}

export function detectConsultantLanguage(
  question: string,
  requested?: 'auto' | 'ar' | 'en'
): ConsultantLanguage {
  if (requested === 'ar' || requested === 'en') return requested;
  const arabicChars = (question.match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (question.match(/[A-Za-z]/g) || []).length;
  if (latinChars > 0 && arabicChars === 0) return 'en';
  if (latinChars > arabicChars * 2 && arabicChars < 4) return 'en';
  return 'ar';
}

export function extractCompanyKnowledge(snapshot?: Record<string, unknown> | null): CompanyKnowledgeBase {
  const raw = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const company = (raw.company && typeof raw.company === 'object' ? raw.company : {}) as Record<string, any>;
  const siteConfig = (raw.siteConfig && typeof raw.siteConfig === 'object'
    ? raw.siteConfig
    : {}) as Record<string, any>;

  const rawProducts = Array.isArray(raw.products) ? raw.products : [];
  const rawSystems = Array.isArray(raw.solarSystems) ? raw.solarSystems : [];
  const rawServices = Array.isArray(siteConfig.servicesCards) ? siteConfig.servicesCards : [];
  const rawProjects = Array.isArray(raw.projects) ? raw.projects : [];
  const rawFaqs = Array.isArray(siteConfig.faqs) ? siteConfig.faqs : [];

  const products: NormalizedProduct[] = rawProducts
    .slice(0, 100)
    .map((p: any, idx: number) => ({
      id: String(p?.id || `prod-${idx}`),
      name: String(p?.name || '').trim(),
      category: String(p?.category || 'accessories'),
      brand: String(p?.brand || '').trim(),
      model: String(p?.model || '').trim(),
      specs: String(p?.specs || '').trim(),
      unit: String(p?.unit || 'قطعة'),
      stockStatus: String(p?.stockStatus || 'available'),
      connectionType: typeof p?.connectionType === 'string' ? p.connectionType.trim() : undefined,
      stockAvailability:
        typeof p?.stockAvailability === 'string' ? p.stockAvailability.trim() : undefined,
    }))
    .filter((p) => Boolean(p.name));

  const solarSystems: NormalizedSystem[] = rawSystems
    .slice(0, 35)
    .map((s: any, idx: number) => ({
      id: String(s?.id || `sys-${idx}`),
      name: String(s?.name || '').trim(),
      capacityKW: Number(s?.capacityKW) || 0,
      description: String(s?.description || '').trim(),
      components: Array.isArray(s?.components) ? s.components.map(String) : [],
      warrantyYears: Number(s?.warrantyYears) || 25,
      targetAudience: String(s?.targetAudience || 'سكني'),
    }))
    .filter((s) => Boolean(s.name));

  const services: NormalizedService[] = rawServices
    .slice(0, 15)
    .map((sv: any, idx: number) => ({
      id: String(sv?.id || `svc-${idx}`),
      tag: String(sv?.tag || '').trim(),
      title: String(sv?.title || '').trim(),
      description: String(sv?.description || '').trim(),
    }))
    .filter((sv) => Boolean(sv.title));

  const projects: NormalizedProject[] = rawProjects
    .slice(0, 20)
    .map((pr: any, idx: number) => ({
      id: String(pr?.id || `proj-${idx}`),
      projectName: String(pr?.projectName || '').trim(),
      status: String(pr?.status || 'installed').trim(),
      summary: String(pr?.summary || '').trim(),
      equipmentHighlights: Array.isArray(pr?.equipmentHighlights)
        ? pr.equipmentHighlights.map(String)
        : [],
    }))
    .filter((pr) => Boolean(pr.projectName));

  const faqs: NormalizedFaq[] = rawFaqs
    .slice(0, 15)
    .map((f: any, idx: number) => ({
      id: String(f?.id || `faq-${idx}`),
      question: String(f?.question || '').trim(),
      answer: String(f?.answer || '').trim(),
    }))
    .filter((f) => Boolean(f.question && f.answer));

  return {
    companyNameAr: String(company.companyNameAr || 'شركة الروافد لحلول الطاقة البديلة'),
    companyNameEn: String(company.companyNameEn || 'RAWAFED ENERGY SOLUTIONS'),
    locationAr: String(company.locationAr || 'الخليل - فلسطين'),
    whatsappNumber: String(siteConfig.whatsappNumber || '0599973304'),
    aiKnowledgeNotes: String(siteConfig.aiKnowledgeNotes || ''),
    products,
    solarSystems,
    services,
    projects,
    faqs,
  };
}

export function parseEngineeringIntent(
  question: string,
  electricityBillKwh?: number
): ParsedEngineeringIntent {
  const normalized = normalizeDigits(question).toLowerCase();

  const wattMatch = normalized.match(/(\d{3,4}(?:\.\d+)?)\s*(?:w|watt|watts|واط|وات)(?!\s*h|\s*ساع)/i);
  const parsedWatts = wattMatch ? Number(wattMatch[1]) : 0;
  const panelWatts = parsedWatts >= 300 && parsedWatts <= 850 ? parsedWatts : 720;

  let dailyKwh: number | null = null;
  let monthlyKwh: number | null = null;

  const dailyMatch = normalized.match(
    /(\d+(?:\.\d+)?)\s*(?:kwh\/day|kwh\s*(?:per\s*day|daily)|كيلو\s*واط\s*ساع[ةه]?\s*(?:يوم|يومي|يوميا|يومياً))/i
  );
  if (dailyMatch) {
    dailyKwh = Number(dailyMatch[1]);
  }

  if (dailyKwh === null) {
    const monthlyMatch = normalized.match(
      /(\d+(?:\.\d+)?)\s*(?:kwh\/month|kwh\s*(?:per\s*month|monthly)|كيلو\s*واط\s*ساع[ةه]?\s*(?:شهر|شهري|شهريا|شهرياً))/i
    );
    if (monthlyMatch) {
      monthlyKwh = Number(monthlyMatch[1]);
      dailyKwh = Number((monthlyKwh / 30).toFixed(1));
    }
  }

  if (dailyKwh === null && typeof electricityBillKwh === 'number' && electricityBillKwh > 0) {
    monthlyKwh = electricityBillKwh;
    dailyKwh = Number((electricityBillKwh / 30).toFixed(1));
  }

  if (dailyKwh === null && /(?:يستهلك|استهلاك|consumes|consumption|load|يومي|daily)/i.test(normalized)) {
    const consumeNum = normalized.match(
      /(?:يستهلك|استهلاك|consumes|consumption)\s*(?:حوالي|نحو|approximately|about)?\s*(\d+(?:\.\d+)?)\s*(?:kwh|kw|كيلو\s*واط|كيلوواط)/i
    );
    if (consumeNum) {
      const val = Number(consumeNum[1]);
      if (val > 0 && val <= 1500) {
        dailyKwh = /شهر|month/i.test(normalized) ? Number((val / 30).toFixed(1)) : val;
      }
    }
  }

  let targetKw: number | null = null;
  const kwMatches = Array.from(
    normalized.matchAll(/(\d+(?:\.\d+)?)\s*(?:kwp|kw|كيلو\s*واط|كيلوواط|كيلو)(?!\s*(?:ساع|h))/gi)
  );
  for (const m of kwMatches) {
    const candidate = Number(m[1]);
    if (candidate > 0 && candidate <= 2000) {
      if (dailyKwh !== null && candidate === dailyKwh && /يستهلك|استهلاك|consumes/i.test(normalized)) {
        continue;
      }
      targetKw = candidate;
      break;
    }
  }

  const asksDeye = /deye|داي|ديي|انفيرتر|انفرتر|عاكس|inverter/i.test(normalized);
  const asksJinko = /jinko|جينكو|جنكو|لوح|الواح|ألواح|panel/i.test(normalized);
  const asksBattery = /بطاري|تخزين|ليثيوم|lithium|lifepo4|battery|batteries|storage/i.test(normalized);
  const asksHybrid = /هجين|hybrid/i.test(normalized);
  const asksOffGrid = /معزول|بدون شبكة|اوف جريد|أوف جريد|off[- ]?grid/i.test(normalized);
  const asksOnGrid = /شبكة|اون جريد|أون جريد|on[- ]?grid/i.test(normalized);
  const asksPump = /مضخ|بئر|زراع|غاطس|vfd|pump|farm|agri/i.test(normalized);
  const asksSavings = /توفير|كفاءة|فاتور|تخفيض|save|saving|efficiency|bill/i.test(normalized);

  return {
    targetKw,
    panelWatts,
    dailyKwh,
    monthlyKwh,
    asksDeye,
    asksJinko,
    asksBattery,
    asksHybrid,
    asksOffGrid,
    asksOnGrid,
    asksPump,
    asksSavings,
    asksSpecificProduct:
      asksDeye || asksJinko || asksBattery || /قاطع|كابل|هيكل|توربين|رياح|spd|mppt|cable|breaker|wind/i.test(normalized),
  };
}

function chooseRecommendedInverter(
  kw: number,
  preferHybrid: boolean,
  asksPump: boolean,
  lang: ConsultantLanguage
): string {
  if (asksPump) {
    const pumpSize = kw <= 7.5 ? 7.5 : kw <= 15 ? 15 : kw <= 22 ? 22 : 30;
    return lang === 'ar'
      ? `انفرتر ضخ شمسي VFD بقدرة ${pumpSize}kW ثلاثي الطور مع MPPT`
      : `VFD Solar Pumping Inverter ${pumpSize}kW (3-Phase with fast MPPT)`;
  }
  const typeLabelAr = preferHybrid ? 'هجين' : 'متصل بالشبكة / هجين';
  const typeLabelEn = preferHybrid ? 'Hybrid' : 'Grid-Tied / Hybrid';

  if (kw <= 5) return lang === 'ar' ? `انفرتر Deye ${typeLabelAr} 5kW أحادي الطور (1 فاز)` : `Deye ${typeLabelEn} 5kW Single-Phase`;
  if (kw <= 8) return lang === 'ar' ? `انفرتر Deye ${typeLabelAr} 8kW أحادي الطور (1 فاز)` : `Deye ${typeLabelEn} 8kW Single-Phase`;
  if (kw <= 12) return lang === 'ar' ? `انفرتر Deye ${typeLabelAr} 12kW ثلاثي الطور (3 فاز)` : `Deye ${typeLabelEn} 12kW Three-Phase`;
  if (kw <= 15) return lang === 'ar' ? `انفرتر Deye ${typeLabelAr} 15kW ثلاثي الطور (3 فاز)` : `Deye ${typeLabelEn} 15kW Three-Phase`;
  if (kw <= 20) return lang === 'ar' ? `انفرتر Deye ${typeLabelAr} 20kW ثلاثي الطور (3 فاز)` : `Deye ${typeLabelEn} 20kW Three-Phase`;
  if (kw <= 30) return lang === 'ar' ? `انفرتر Deye ${typeLabelAr} 30kW ثلاثي الطور (3 فاز)` : `Deye ${typeLabelEn} 30kW Three-Phase`;
  if (kw <= 50) return lang === 'ar' ? `انفرتر Deye ${typeLabelAr} 50kW ثلاثي الطور (3 فاز)` : `Deye ${typeLabelEn} 50kW Three-Phase`;
  const units50 = Math.ceil(kw / 50);
  return lang === 'ar'
    ? `${units50} × انفرتر Deye صناعي 50kW ثلاثي الطور على التوازي (${units50 * 50}kW إجمالي)`
    : `${units50} × Deye 50kW Three-Phase Inverters in Parallel (${units50 * 50}kW total)`;
}

function mapSystemKeyToArabicConnection(
  sysKey: 'hybrid' | 'ongrid' | 'offgrid' | 'pumping'
): string {
  if (sysKey === 'ongrid') return 'أون-جريد';
  if (sysKey === 'offgrid' || sysKey === 'pumping') return 'أوف-جريد';
  return 'هجين';
}

function matchCatalogRag(
  kb: CompanyKnowledgeBase,
  question: string,
  intent: ParsedEngineeringIntent,
  estimatedKw: number,
  targetConnectionAr: string,
  lang: ConsultantLanguage
): { items: ConsultantMatchedItem[]; topScore: number; outOfStockMentions: string[] } {
  const qNorm = normalizeDigits(question).toLowerCase();
  const tokens = qNorm
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const stockLabels: Record<string, { ar: string; en: string }> = {
    available: { ar: 'متوفر بالمخزون', en: 'In Stock' },
    low: { ar: 'كمية محدودة', en: 'Low Stock' },
    on_order: { ar: 'طلب مسبق / بالتوريد', en: 'Pre-Order' },
    out_of_stock: { ar: 'غير متوفر حالياً بالمخزن', en: 'Out of Stock' },
  };

  const isProdUnavailable = (p: NormalizedProduct) =>
    p.stockStatus === 'out_of_stock' || p.stockAvailability === 'غير متوفر';

  const rankedAll = kb.products.map((p) => {
    const hay = `${p.name} ${p.brand} ${p.model} ${p.specs} ${p.category} ${p.connectionType || ''}`.toLowerCase();
    let score = 0;
    if (intent.asksJinko && /jinko|جينكو|panel|لوح/.test(hay)) score += 6;
    if (intent.asksDeye && /deye|داي|inverter|انفرتر|انفيرتر|عاكس/.test(hay)) score += 6;
    if (intent.asksBattery && /batter|بطاري|lifepo4|ليثيوم/.test(hay)) score += 6;
    if (intent.asksPump && /pump|vfd|ضخ|مضخ/.test(hay)) score += 5;
    if (p.connectionType && p.connectionType === targetConnectionAr) score += 4;
    if (p.category === 'panels' && (intent.targetKw || intent.dailyKwh || estimatedKw > 0)) score += 3;
    if (p.category === 'inverters' && (intent.targetKw || intent.dailyKwh || estimatedKw > 0)) score += 3;
    if (
      p.category === 'batteries' &&
      (intent.asksBattery || intent.asksHybrid || intent.asksOffGrid || targetConnectionAr === 'هجين' || targetConnectionAr === 'أوف-جريد')
    ) {
      score += 3;
    }
    if (qNorm.includes(String(intent.panelWatts)) && hay.includes(String(intent.panelWatts))) score += 5;
    for (const token of tokens) {
      if (token.length >= 3 && hay.includes(token)) score += 2;
    }
    return { p, score };
  });

  const outOfStockMentions = rankedAll
    .filter((x) => isProdUnavailable(x.p) && x.score >= 6)
    .slice(0, 2)
    .map((x) => x.p.name);

  const inStockRanked = rankedAll
    .filter((x) => !isProdUnavailable(x.p) && x.score > 0)
    .sort((a, b) => b.score - a.score);

  const scoredProducts = inStockRanked.slice(0, 3).map(({ p }): ConsultantMatchedItem => {
    const st = stockLabels[p.stockStatus] || stockLabels.available;
    const arBadge = p.stockAvailability || st.ar;
    return {
      id: p.id,
      kind: 'product',
      title: p.name,
      subtitle: [p.connectionType, p.brand, p.model, p.specs].filter(Boolean).join(' · '),
      badge: lang === 'ar' ? arBadge : st.en,
    };
  });

  const rankedSystems = kb.solarSystems
    .map((s) => {
      let score = 0;
      const diff = Math.abs((s.capacityKW || 0) - estimatedKw);
      if (diff <= 5) score += 5;
      else if (diff <= 15) score += 3;
      if (intent.asksPump && s.targetAudience === 'زراعي') score += 5;
      if (estimatedKw >= 25 && s.targetAudience === 'تجاري') score += 4;
      if (estimatedKw <= 16 && s.targetAudience === 'سكني') score += 3;
      const sHay = `${s.name} ${s.description} ${s.components.join(' ')}`.toLowerCase();
      for (const token of tokens) {
        if (token.length >= 3 && sHay.includes(token)) score += 2;
      }
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const scoredSystems = rankedSystems.slice(0, 2).map(({ s }): ConsultantMatchedItem => ({
    id: s.id,
    kind: 'system',
    title: s.name,
    subtitle: s.description.slice(0, 140),
    badge: `${s.capacityKW} kW`,
  }));

  const rankedServices = kb.services
    .map((sv) => {
      const hay = `${sv.tag} ${sv.title} ${sv.description}`.toLowerCase();
      let score = 1;
      if (targetConnectionAr === 'هجين' && /هجين|بطاري|تخزين|hybrid/.test(hay)) score += 5;
      if (targetConnectionAr === 'أون-جريد' && /تجار|صناع|شبك|on-grid/.test(hay)) score += 4;
      if (intent.asksPump && /زراع|رياح|ضخ|مزارع/.test(hay)) score += 5;
      for (const token of tokens) {
        if (token.length >= 3 && hay.includes(token)) score += 2;
      }
      return { sv, score };
    })
    .sort((a, b) => b.score - a.score);

  const scoredServices = rankedServices.slice(0, 1).map(({ sv }): ConsultantMatchedItem => ({
    id: sv.id,
    kind: 'service',
    title: sv.title,
    subtitle: sv.description.slice(0, 140),
    badge: lang === 'ar' ? sv.tag || 'خدمات الروافد' : 'Company Service',
  }));

  const rankedProjects = kb.projects
    .map((pr) => {
      const hay = `${pr.projectName} ${pr.summary} ${pr.equipmentHighlights.join(' ')}`.toLowerCase();
      let score = 0;
      if (intent.asksDeye && /deye/.test(hay)) score += 3;
      if (intent.asksJinko && /jinko/.test(hay)) score += 3;
      for (const token of tokens) {
        if (token.length >= 3 && hay.includes(token)) score += 2;
      }
      return { pr, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const scoredProjects = rankedProjects.slice(0, 1).map(({ pr }): ConsultantMatchedItem => ({
    id: pr.id,
    kind: 'project',
    title: pr.projectName,
    subtitle: pr.summary || pr.equipmentHighlights.slice(0, 3).join(' · '),
    badge: lang === 'ar' ? 'مشروع منفّذ' : 'Reference Project',
  }));

  const rankedFaqs = kb.faqs
    .map((f) => {
      const hay = `${f.question} ${f.answer}`.toLowerCase();
      let score = 0;
      if (intent.asksBattery && /بطاري|lifepo4/.test(hay)) score += 4;
      if ((intent.asksHybrid || intent.asksOnGrid || intent.asksOffGrid) && /hybrid|هجين|شبكة/.test(hay)) score += 4;
      if (intent.asksJinko && /jinko|لوح|الغيوم/.test(hay)) score += 3;
      for (const token of tokens) {
        if (token.length >= 3 && hay.includes(token)) score += 2;
      }
      return { f, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedFaq = rankedFaqs.slice(0, 2).map(({ f }): ConsultantMatchedItem => ({
    id: f.id,
    kind: 'faq',
    title: f.question,
    subtitle: f.answer.slice(0, 150),
    badge: lang === 'ar' ? 'قاعدة المعرفة' : 'Company FAQ',
  }));

  const topScore = Math.max(
    inStockRanked[0]?.score || 0,
    rankedSystems[0]?.score || 0,
    rankedFaqs[0]?.score || 0
  );

  return {
    items: [
      ...scoredProducts,
      ...scoredSystems,
      ...scoredServices,
      ...scoredProjects,
      ...matchedFaq,
    ].slice(0, 6),
    topScore,
    outOfStockMentions,
  };
}

export function buildRagConsultation(req: EnergyConsultantRequest): RagEvaluationOutput {
  const question = String(req.question || '').trim().slice(0, 1200);
  const language = detectConsultantLanguage(question, req.language || 'auto');
  const calcCtx = req.calculatorContext && typeof req.calculatorContext === 'object' ? req.calculatorContext : null;
  const systemPreference =
    req.systemPreference && req.systemPreference !== 'auto'
      ? req.systemPreference
      : calcCtx?.systemType === 'ongrid' || calcCtx?.systemType === 'offgrid' || calcCtx?.systemType === 'hybrid'
        ? calcCtx.systemType
        : 'auto';

  const kb = extractCompanyKnowledge(req.catalogSnapshot);
  const intent = parseEngineeringIntent(question, req.electricityBillKwh || calcCtx?.monthlyKwh);

  const preferOffGrid =
    systemPreference === 'offgrid' ||
    intent.asksOffGrid ||
    (systemPreference === 'auto' && calcCtx?.systemType === 'offgrid');
  const preferOnGrid =
    systemPreference === 'ongrid' ||
    (intent.asksOnGrid && !intent.asksHybrid && !intent.asksBattery) ||
    (systemPreference === 'auto' && calcCtx?.systemType === 'ongrid' && !intent.asksBattery);
  const preferHybrid = systemPreference === 'hybrid' || (!preferOffGrid && !preferOnGrid);

  const PSH = calcCtx?.sunHours && calcCtx.sunHours >= 3 && calcCtx.sunHours <= 7.5 ? calcCtx.sunHours : 5.2;
  const PR = 0.82;
  let estimatedKw = intent.targetKw || (calcCtx?.estimatedKw && calcCtx.estimatedKw > 0 ? calcCtx.estimatedKw : 0);
  let dailyKwh = intent.dailyKwh ?? (calcCtx?.dailyKwh && calcCtx.dailyKwh > 0 ? calcCtx.dailyKwh : null);

  if (!estimatedKw && dailyKwh) {
    estimatedKw = Number((dailyKwh / (PSH * PR)).toFixed(1));
    if (estimatedKw < 3) estimatedKw = 3;
  } else if (!estimatedKw) {
    estimatedKw = intent.asksPump ? 15 : intent.asksBattery ? 8 : 10;
  }

  if (!dailyKwh) {
    dailyKwh = Math.round(estimatedKw * PSH * PR);
  }

  const hasExplicitWatt = /(\d{3,4})\s*(?:w|watt|واط|وات)/i.test(normalizeDigits(question));
  const panelWatts = hasExplicitWatt
    ? intent.panelWatts
    : calcCtx?.panelWatt && calcCtx.panelWatt >= 400
      ? calcCtx.panelWatt
      : intent.panelWatts || 720;

  const minPanelsExact = Math.ceil((estimatedKw * 1000) / panelWatts);
  const recommendedPanelsOversized = Math.max(
    Math.ceil((estimatedKw * 1080) / panelWatts),
    Number(calcCtx?.panelsCount) || 0
  );

  const nightBackupRatio = preferOffGrid ? 0.85 : 0.6;
  const dodEfficiency = 0.85;
  const targetBatteryKwh = calcCtx
    ? Math.max(0, Number(calcCtx.batteryKwh) || 0)
    : preferOnGrid && !intent.asksBattery
      ? 0
      : Number(((dailyKwh * nightBackupRatio) / dodEfficiency).toFixed(1));

  let recommendedBatteryModulesLabel = calcCtx?.batteryRecommendation || '';
  let snappedBatteryKwh = calcCtx ? targetBatteryKwh : 0;
  if (targetBatteryKwh > 0 && !recommendedBatteryModulesLabel) {
    if (targetBatteryKwh <= 7) {
      snappedBatteryKwh = 6.14;
      recommendedBatteryModulesLabel =
        language === 'ar'
          ? '1 × بطارية Deye LiFePO4 بسعة 6.14 kWh (حتى 6000 دورة)'
          : '1 × Deye LiFePO4 Battery 6.14 kWh (6000 cycles)';
    } else if (targetBatteryKwh <= 17) {
      snappedBatteryKwh = 16;
      recommendedBatteryModulesLabel =
        language === 'ar'
          ? '1 × بطارية Deye SE-F16 بسعة 16 kWh (ليثيوم LiFePO4)'
          : '1 × Deye SE-F16 Lithium Battery 16 kWh (LiFePO4)';
    } else if (targetBatteryKwh <= 34) {
      snappedBatteryKwh = 32;
      recommendedBatteryModulesLabel =
        language === 'ar'
          ? '2 × بطارية Deye SE-F16 (إجمالي 32 kWh تخزين فعلي)'
          : '2 × Deye SE-F16 Batteries (32 kWh total storage)';
    } else {
      const packs16 = Math.ceil(targetBatteryKwh / 16);
      snappedBatteryKwh = packs16 * 16;
      recommendedBatteryModulesLabel =
        language === 'ar'
          ? `${packs16} × بطارية Deye SE-F16 بسعة 16 kWh (إجمالي ${snappedBatteryKwh} kWh)`
          : `${packs16} × Deye SE-F16 16 kWh Packs (${snappedBatteryKwh} kWh total)`;
    }
  }

  const inverterRec = calcCtx?.recommendedInverter || chooseRecommendedInverter(
    estimatedKw,
    preferHybrid || preferOffGrid,
    intent.asksPump || calcCtx?.systemType === 'pumping',
    language
  );

  const systemTypeKey: ConsultantQuoteDraft['suggestedSystemType'] =
    intent.asksPump || calcCtx?.systemType === 'pumping'
      ? 'pumping'
      : preferOffGrid
        ? 'offgrid'
        : preferOnGrid
          ? 'ongrid'
          : 'hybrid';

  const targetConnectionAr = mapSystemKeyToArabicConnection(systemTypeKey);
  const ragMatch = matchCatalogRag(
    kb,
    question,
    intent,
    estimatedKw,
    targetConnectionAr,
    language
  );
  const matchedProducts = ragMatch.items.filter((i) => i.kind === 'product');

  const pvKwExact = ((minPanelsExact * panelWatts) / 1000).toFixed(2);
  const pvKwRecommended = ((recommendedPanelsOversized * panelWatts) / 1000).toFixed(2);
  const expectedDailyProduction = Number(calcCtx?.expectedDailyProductionKwh ?? 0);
  const estDailyGen = expectedDailyProduction > 0
    ? Math.round(expectedDailyProduction)
    : Math.round(Number(pvKwRecommended) * PSH * PR);
  const annualYieldKwh = estDailyGen * 340;
  const usingCalcBaseline = Boolean(calcCtx && !intent.targetKw);

  let result: EnergyConsultantResponse;
  if (language === 'en') {
    const catalogHighlight =
      matchedProducts.length > 0
        ? `Matched Catalog Items: ${matchedProducts.map((m) => `${m.title} (${m.badge})`).join(' | ')}.`
        : 'Protection Standard: Dual DC/AC SPD surge arresters, copper earthing, and wind-rated aluminum mounting.';

    const stockNote =
      ragMatch.outOfStockMentions.length > 0
        ? `Note: "${ragMatch.outOfStockMentions.join(', ')}" is currently marked Out of Stock in our warehouse; please check available equivalents above.`
        : '';

    const calcPrefix = usingCalcBaseline && calcCtx
      ? `Based on your Smart Calculator sizing (day ${calcCtx.dayKwh ?? '-'} kWh, night ${calcCtx.nightKwh ?? '-'} kWh, ${calcCtx.dailyKwh} kWh/day design load, ${calcCtx.backupHours ?? '-'} h backup, ~${calcCtx.estimatedKw} kWp array): `
      : '';

    const summary = intent.targetKw
      ? `For a ${estimatedKw} kW solar project using Jinko ${panelWatts}W panels and Deye inverter architecture, you need approximately ${minPanelsExact} to ${recommendedPanelsOversized} panels (${pvKwExact}–${pvKwRecommended} kWp) producing ~${estDailyGen} kWh/day.`
      : intent.dailyKwh || usingCalcBaseline
        ? `${calcPrefix}We recommend a ~${estimatedKw} kW ${systemTypeKey.toUpperCase()} system (${minPanelsExact}–${recommendedPanelsOversized} × Jinko ${panelWatts}W panels) paired with ${snappedBatteryKwh > 0 ? `${snappedBatteryKwh} kWh of Deye LiFePO4 storage` : 'grid-tied net-metering'}, generating ~${estDailyGen} kWh/day (~${annualYieldKwh.toLocaleString()} kWh/year).`
        : matchedProducts.length > 0
          ? `Based on Al-Rawafid Energy’s product database (${matchedProducts[0].title}) and engineering sizing standards (~${estimatedKw} kW reference), here is your tailored technical catalog & system guide:`
          : `Based on Al-Rawafid Energy’s engineering knowledge base with Jinko N-Type panels and Deye equipment, here is your preliminary technical sizing guide (~${estimatedKw} kW reference).`;

    result = {
      ok: true,
      language: 'en',
      providerId: 'local-knowledge-engine',
      providerLabel: 'Al-Rawafid Catalog & Engineering KB (RAG · Technical)',
      summary,
      sections: [
        {
          title: '1. Preliminary Sizing & Quantity Calculation',
          bullets: [
            `Target Inverter / System Capacity: ${estimatedKw} kW (${estimatedKw > 10 ? 'Three-Phase 380V' : 'Single-Phase 230V'}).`,
            `Minimum Jinko ${panelWatts}W Panels (1.0 DC/AC ratio): ${minPanelsExact} panels = ${pvKwExact} kWp.`,
            `Recommended Optimal Array (~1.08 DC/AC ratio for thermal & cable losses): ${recommendedPanelsOversized} panels = ${pvKwRecommended} kWp.`,
            `Estimated Daily Solar Yield (${PSH} Peak Sun Hours × 82% PR): ~${estDailyGen} kWh/day.`,
            ...(calcCtx?.dayKwh !== undefined ? [`Design Day load ${calcCtx.dayKwh} kWh/day; night load ${calcCtx.nightKwh ?? 0} kWh/day; total ${calcCtx.dailyKwh} kWh/day.`] : []),
            ...(calcCtx?.solarSizingReason ? [calcCtx.solarSizingReason] : []),
          ],
        },
        {
          title: '2. Recommended Equipment from Catalog & Storage',
          bullets: [
            `Recommended Inverter: ${inverterRec}.`,
            snappedBatteryKwh > 0
              ? `Recommended Storage Bank: ${recommendedBatteryModulesLabel} (calculated for ${calcCtx?.nightKwh ?? dailyKwh} kWh/day night load, ${calcCtx?.backupHours ?? 'standard'} backup hours; ${calcCtx?.batteryRuntimeHours ?? '-'} estimated runtime hours).`
              : 'Operation Mode: Grid-Tied (On-Grid) without batteries for maximum daytime generation.',
            ...(calcCtx?.batteryReason ? [calcCtx.batteryReason] : []),
            ...(calcCtx?.inverterReason ? [calcCtx.inverterReason] : []),
            catalogHighlight,
            ...(stockNote ? [stockNote] : []),
          ],
        },
        {
          title: '3. Expected Yield, Protection & Operating Efficiency',
          bullets: [
            `Estimated Solar Generation: ~${estDailyGen} kWh/day (~${(estDailyGen * 30).toLocaleString()} kWh/month · ~${annualYieldKwh.toLocaleString()} kWh/year).`,
            'Standard Protection Architecture: DC/AC SPD surge protection, isolated breakers, and certified copper earthing.',
            'Shift heavy daytime loads (water heaters, HVAC, industrial motors) to peak solar hours (10:00 AM – 3:30 PM) to maximize direct self-consumption.',
            'For a tailored site engineering study, please contact the Al-Rawafid Renewable Energy engineering team.',
          ],
        },
        ...(Array.isArray(req.kbArticles) && req.kbArticles.length > 0
          ? [
              {
                title: '4. Al-Rawafid Solar Knowledge Base',
                bullets: req.kbArticles
                  .slice(0, 2)
                  .map((a) => `${a.title}: ${a.content.slice(0, 260)}`),
              },
            ]
          : []),
      ],
      matchedItems: ragMatch.items,
      quoteDraft: {
        suggestedSystemType: systemTypeKey,
        estimatedKw,
        estimatedPanelsCount: recommendedPanelsOversized,
        panelModelLabel: `Jinko ${panelWatts}W N-Type`,
        estimatedBatteryKwh: snappedBatteryKwh,
        recommendedInverter: inverterRec,
        annualSavingsIls: calcCtx?.annualSavingsIls,
        paybackYears: calcCtx?.paybackYears,
        summaryItems: [
          `Smart Energy Center — ${systemTypeKey.toUpperCase()} (~${estimatedKw} kW)`,
          `${minPanelsExact}–${recommendedPanelsOversized} × Jinko ${panelWatts}W N-Type Panels`,
          inverterRec,
          ...(recommendedBatteryModulesLabel ? [recommendedBatteryModulesLabel] : []),
          `Expected Yield: ~${estDailyGen} kWh/day (~${annualYieldKwh.toLocaleString()} kWh/year)`,
        ],
      },
      disclaimer: MANDATORY_DISCLAIMER_EN,
      capabilities: {
        supportsPdfAnalysisReady: true,
        supportsBillAnalysisReady: true,
        supportsQuoteConversion: true,
        zeroCostMode: true,
      },
    };
  } else {
    const catalogHighlight =
      matchedProducts.length > 0
        ? `معدات مطابقة متوفرة من مستودع الروافد (${targetConnectionAr}): ${matchedProducts.map((m) => `${m.title} (${m.badge})`).join(' | ')}.`
        : 'تُجهز المنظومة بلوحة حماية كاملة DC/AC ومانعات صواعق SPD ونظام تأريض نحاسي مطابق للمواصفات.';

    const stockNote =
      ragMatch.outOfStockMentions.length > 0
        ? `تنبيه توفر المخزون: الصنف "${ragMatch.outOfStockMentions.join('، ')}" موسوم حالياً بـ "غير متوفر بالمخزن"، ويُرجى مراجعة البدائل المتوفرة في القائمة أدناه.`
        : '';

    const calcPrefixAr = usingCalcBaseline && calcCtx
      ? `استناداً إلى استهلاكك وفاتورتك الحالية${calcCtx.monthlyBillIls ? ` (${calcCtx.monthlyBillIls.toLocaleString()} ₪${calcCtx.adjustedMonthlyBillIls && calcCtx.adjustedMonthlyBillIls > calcCtx.monthlyBillIls ? ` ← تصميم +25% على ${calcCtx.adjustedMonthlyBillIls.toLocaleString()} ₪` : ''})` : ''} وتصميم التوسع الهندسي (${calcCtx.monthlyKwh} kWh/شهر): `
      : '';

    const isExplainMode = req.mode === 'explain';
    const qNormFallback = normalizeDigits(question).toLowerCase();
    const hasAnySolarDomainTerm =
      Boolean(
        intent.targetKw ||
          intent.dailyKwh ||
          intent.monthlyKwh ||
          intent.asksDeye ||
          intent.asksJinko ||
          intent.asksBattery ||
          intent.asksHybrid ||
          intent.asksOffGrid ||
          intent.asksOnGrid ||
          intent.asksPump ||
          intent.asksSavings
      ) ||
      /شمس|طاقة|كهرباء|فاتور|فاز|واط|كيلو|نظام|منظوم|تخزين|شحن|صيان|كفال|solar|pv|kwh|kw|watt|inverter|panel|battery|phase|bill|roof|grid/i.test(
        qNormFallback
      );

    const calcBatteryLabelAr = (() => {
      if (snappedBatteryKwh <= 0) return '';
      if (calcCtx?.voltageClass === 'LV') {
        const units = calcCtx.batteryCount ?? 1;
        const unitCap = calcCtx.batteryUnitKwh ? ` × ${calcCtx.batteryUnitKwh} kWh` : '';
        const modelText = calcCtx.selectedBatteryModel ? ` (${calcCtx.selectedBatteryModel})` : ' جهد منخفض LV';
        return `${units} بطارية${modelText}${unitCap} بسعة إجمالية ${snappedBatteryKwh} kWh (BMS مدمج)`;
      }
      const hvCount = calcCtx?.hvModulesCount ?? calcCtx?.batteryCount ?? Math.max(1, Math.ceil(snappedBatteryKwh / 5));
      return `${hvCount} بطارية High Voltage (${snappedBatteryKwh} kWh)${calcCtx?.bmsCount ? ` + ${calcCtx.bmsCount} BMS` : ''}${calcCtx?.storageCabinetsCount ? ` + ${calcCtx.storageCabinetsCount} خزانة تخزين` : ''}`;
    })();

    let summary: string;
    if (!isExplainMode && question.length >= 3 && !hasAnySolarDomainTerm) {
      summary =
        'هذا المستشار متخصص في شرح نتائج منظومات الطاقة الشمسية (الألواح، الانفرترات، والبطاريات) لشركة الروافد. للاستفسارات العامة خارج نطاق الطاقة المتجددة أو لطلبات الدراسة الميدانية، يُرجى التواصل مباشرة مع فريق شركة الروافد.';
    } else if (!isExplainMode && usingCalcBaseline && calcCtx && intent.asksBattery && !intent.asksDeye && !intent.asksJinko) {
      summary =
        snappedBatteryKwh > 0
          ? `بخصوص التخزين الليلي في منظومتك المقترحة: تم تخصيص ${calcBatteryLabelAr} لتغطية استهلاكك الليلي البالغ ${calcCtx.nightKwh ?? 0} kWh/يوم بكفاءة وأمان.`
          : `وفق معطيات الحاسبة الحالية تم اختيار نظام متصل بالشبكة On-Grid (بدون بطاريات). إذا كنت ترغب بتغطية أحمال ليلية أو الحماية من انقطاع الكهرباء، ننصح بالتحويل إلى نظام هجين (Hybrid) مع بطاريات LiFePO4 المناسبة للقدرة (LV أو HV).`;
    } else if (!isExplainMode && usingCalcBaseline && calcCtx && intent.asksDeye && !intent.asksBattery) {
      summary = `بخصوص الانفرتر المقترح في نتيجتك: تم ترشيح ${inverterRec} ليتوافق مع تغذية (${calcCtx.phase === '1p' ? 'فاز واحد 230V' : '3 فاز 380V'}) ومع ${calcCtx.panelsCount} لوح Jinko Solar ${panelWatts}W (${calcCtx.estimatedKw} kWp)، مع دعم المراقبة الذكية والتحول الفوري للنظام الهجين.`;
    } else if (!isExplainMode && usingCalcBaseline && calcCtx && (intent.asksJinko || /شتاء|غيم|غيوم|غبار|سطح|مساح/i.test(qNormFallback))) {
      summary = `بخصوص الألواح الشمسية في نتيجتك: تعتمد المنظومة على ${calcCtx.panelsCount} لوح Jinko Solar ${panelWatts}W N-Type بقدرة إجمالية ${calcCtx.estimatedKw} kWp (محسوبة على متوسط 5.2 ساعة شمس فعالة يومياً)، وتتميز ألواح N-Type بأداء مستقر في الحرارة العالية والأجواء الغائمة الجزئية.`;
    } else if (!isExplainMode && usingCalcBaseline && calcCtx && (intent.asksSavings || /توفير|فاتور|استهلاك/i.test(qNormFallback))) {
      summary = `بخصوص التوفير في فاتورتك (${calcCtx.monthlyBillIls ? `${calcCtx.monthlyBillIls.toLocaleString()} ₪` : `${calcCtx.monthlyKwh} kWh/شهر`}): تُنتج المنظومة المقترحة (${calcCtx.estimatedKw} kWp) ما يقارب ${estDailyGen} kWh يومياً لتغطية نحو ${calcCtx.coveragePercent ?? 90}% من استهلاكك (شامل التوسع +25%) وتخفيض الفاتورة الشهرية بالكامل.`;
    } else if (usingCalcBaseline && calcCtx) {
      summary = `${calcPrefixAr}أوصينا بنظام ${targetConnectionAr} مكوّن من ${calcCtx.panelsCount} لوح Jinko Solar ${panelWatts}W (${calcCtx.estimatedKw} kWp) مع انفرتر ${inverterRec}${snappedBatteryKwh > 0 ? ` و${calcBatteryLabelAr}` : ''}${calcCtx.coveragePercent ? ` ليغطي نحو ${calcCtx.coveragePercent}% من احتياجك التصميمي.` : '.'}`;
    } else if (intent.targetKw) {
      summary = `لمشروع بقدرة ${estimatedKw} كيلوواط (${targetConnectionAr}) باستخدام ألواح جينكو ${panelWatts} واط وانفرترات Deye، يلزم كحد أدنى ${minPanelsExact} لوحاً (${pvKwExact} kWp)، ويُوصى هندسياً بتركيب ${recommendedPanelsOversized} لوحاً (${pvKwRecommended} kWp) بإنتاج متوقع ~${estDailyGen} kWh/يوم.`;
    } else if (intent.dailyKwh) {
      summary = `يُنصح بمنظومة شمسية بقدرة تقارب ${estimatedKw} كيلوواط (${minPanelsExact}–${recommendedPanelsOversized} لوح Jinko ${panelWatts}W) مع ${snappedBatteryKwh > 0 ? `بنك بطاريات ليثيوم بسعة ${snappedBatteryKwh} kWh` : 'ربط شبكي On-Grid'}، بإنتاج شمسي متوقع ~${estDailyGen} kWh/يوم (~${annualYieldKwh.toLocaleString()} kWh/سنة).`;
    } else if (matchedProducts.length > 0) {
      summary = `اعتماداً على قاعدة بيانات المنتجات في شركة الروافد (${matchedProducts[0].title}) والمعايير الهندسية المعتمدة، إليك التوصية الفنية المبدئية (لقدرة مرجعية ${estimatedKw} كيلوواط):`;
    } else {
      summary = `وفق قاعدة المعرفة الهندسية لشركة الروافد ومنتجات Deye وJinko المعتمدة، إليك التوصية الهندسية الأولية وحساب الكميات المبدئي لقدرة مرجعية ${estimatedKw} كيلوواط:`;
    }

    result = {
      ok: true,
      language: 'ar',
      providerId: 'local-knowledge-engine',
      providerLabel: 'محرك المعرفة الهندسي للروافد (Fallback الآمن)',
      summary,
      sections: [
        {
          title: '1. الحساب الهندسي للكميات والألواح المطلوبة',
          bullets: [
            `القدرة المستهدفة للمنظومة: ${estimatedKw} كيلوواط (${estimatedKw > 10 ? 'ثلاثية الطور 3 فاز' : 'أحادية الطور 1 فاز'}) — تصنيف: ${targetConnectionAr}.`,
            `العدد الأدنى لألواح Jinko ${panelWatts}W (نسبة DC/AC = 1.0): ${minPanelsExact} لوح شمسي بقدرة إجمالية ${pvKwExact} kWp.`,
            `العدد المُوصى به عملياً (نسبة تحميل ~1.08 لتعويض الحرارة والغبار): ${recommendedPanelsOversized} لوح شمسي بقدرة ${pvKwRecommended} kWp.`,
            `الإنتاج اليومي المتوقع (${PSH} ساعة ذروة × كفاءة 82%): قرابة ${estDailyGen} كيلوواط ساعة/يوم.`,
            ...(calcCtx?.dayKwh !== undefined ? [`الاستهلاك التصميمي النهاري ${calcCtx.dayKwh} kWh، والليلي ${calcCtx.nightKwh ?? 0} kWh، بإجمالي ${calcCtx.dailyKwh} kWh/يوم.`] : []),
            ...(calcCtx?.solarSizingReason ? [calcCtx.solarSizingReason] : []),
          ],
        },
        {
          title: '2. اختيار الانفرتر المناسب ونظام التخزين (البطاريات)',
          bullets: [
            `الانفرتر المقترح: ${inverterRec}.`,
            snappedBatteryKwh > 0
              ? `سعة البطاريات المقترحة: ${recommendedBatteryModulesLabel} (للاستهلاك الليلي ${calcCtx?.nightKwh ?? dailyKwh} kWh/يوم واحتياطي ${calcCtx?.backupHours ?? 'مناسب'} ساعة؛ زمن التشغيل المتوقع ${calcCtx?.batteryRuntimeHours ?? '-'} ساعة).`
              : 'نمط التشغيل المقترح: منظومة On-Grid متصلة بالشبكة بدون بطاريات لتحقيق أعلى إنتاج نهاري مباشر.',
            ...(calcCtx?.batteryReason ? [calcCtx.batteryReason] : []),
            ...(calcCtx?.inverterReason ? [calcCtx.inverterReason] : []),
            catalogHighlight,
            ...(stockNote ? [stockNote] : []),
          ],
        },
        {
          title: '3. الإنتاج المتوقع وكفاءة التشغيل والحماية',
          bullets: [
            `الإنتاج المتوقع للمنظومة: نحو ${estDailyGen} kWh/يوم (~${(estDailyGen * 30).toLocaleString()} kWh/شهر · ~${annualYieldKwh.toLocaleString()} kWh/سنة).`,
            'تُجهز المنظومة بحماية كاملة DC/AC وقواطع عزل ومانعات صواعق SPD ونظام تأريض هندسي معتمد.',
            'جدولة الأحمال الثقيلة (سخانات المياه، التكييف، المضخات) نهاراً خلال ذروة الشمس (10 صباحاً – 3:30 عصراً) يرفع الكفاءة ويقلل الضغط على البطاريات.',
            'للحصول على دراسة هندسية تفصيلية ومعاينة ميدانية مجانية، يرجى التواصل مع فريق شركة الروافد للطاقة المتجددة.',
          ],
        },
        ...(Array.isArray(req.kbArticles) && req.kbArticles.length > 0
          ? [
              {
                title: '4. معلومات إضافية من قاعدة المعرفة الهندسية للروافد',
                bullets: req.kbArticles
                  .slice(0, 2)
                  .map((a) => `${a.title}: ${a.content.slice(0, 280)}`),
              },
            ]
          : []),
      ],
      matchedItems: ragMatch.items,
      quoteDraft: {
        suggestedSystemType: systemTypeKey,
        estimatedKw,
        estimatedPanelsCount: recommendedPanelsOversized,
        panelModelLabel: `Jinko ${panelWatts}W N-Type`,
        estimatedBatteryKwh: snappedBatteryKwh,
        recommendedInverter: inverterRec,
        annualSavingsIls: calcCtx?.annualSavingsIls,
        paybackYears: calcCtx?.paybackYears,
        summaryItems: [
          `مركز الطاقة الذكي — نظام ${targetConnectionAr} بقدرة ~${estimatedKw} kW`,
          `الألواح: ${minPanelsExact} إلى ${recommendedPanelsOversized} × لوح Jinko ${panelWatts}W N-Type`,
          `الانفرتر: ${inverterRec}`,
          ...(recommendedBatteryModulesLabel ? [`البطاريات: ${recommendedBatteryModulesLabel}`] : []),
          `الإنتاج المتوقع: ~${estDailyGen} kWh/يوم (~${annualYieldKwh.toLocaleString()} kWh/سنة)`,
        ],
      },
      disclaimer: MANDATORY_DISCLAIMER_AR,
      capabilities: {
        supportsPdfAnalysisReady: true,
        supportsBillAnalysisReady: true,
        supportsQuoteConversion: true,
        zeroCostMode: true,
      },
    };
  }

  const hasSizingNumbers = Boolean(intent.targetKw || intent.dailyKwh || intent.monthlyKwh || calcCtx);
  const hasStrongCatalogHit = ragMatch.topScore >= 6 || ragMatch.items.length >= 2;
  const hasCoreDomainIntent =
    intent.asksDeye ||
    intent.asksJinko ||
    intent.asksBattery ||
    intent.asksHybrid ||
    intent.asksOffGrid ||
    intent.asksOnGrid ||
    intent.asksPump;

  const ragSufficient = hasSizingNumbers || hasStrongCatalogHit || hasCoreDomainIntent;

  const productLines = kb.products
    .slice(0, 35)
    .map(
      (p) =>
        `- [${p.id}] ${p.name} | Type: ${p.connectionType || 'هجين'} | Brand: ${p.brand} | Model: ${p.model} | Stock: ${p.stockAvailability || p.stockStatus}${
          p.specs ? ` | Specs: ${p.specs}` : ''
        }`
    )
    .join('\n');

  const systemLines = kb.solarSystems
    .slice(0, 15)
    .map(
      (s) =>
        `- [${s.id}] ${s.name} (${s.capacityKW}kW, ${s.targetAudience}): ${s.description} | Components: ${s.components.join(' ; ')}`
    )
    .join('\n');

  const serviceLines = kb.services
    .slice(0, 10)
    .map((sv) => `- [${sv.id}] ${sv.title} (${sv.tag}): ${sv.description}`)
    .join('\n');

  const faqLines = kb.faqs
    .slice(0, 10)
    .map((f) => `- Q: ${f.question}\n  A: ${f.answer}`)
    .join('\n');

  const ragContextPrompt = [
    `Company: ${kb.companyNameAr} (${kb.companyNameEn}), Location: ${kb.locationAr}, WhatsApp: ${kb.whatsappNumber}`,
    kb.aiKnowledgeNotes ? `Admin Engineering Notes:\n${kb.aiKnowledgeNotes}` : '',
    calcCtx ? `Visitor Smart Calculator Context:\n${JSON.stringify(calcCtx)}` : '',
    `Standard Technical Specs:\n${CURATED_TECHNICAL_KB}`,
    productLines ? `Live Warehouse Products:\n${productLines}` : '',
    systemLines ? `Company Turnkey Solar Systems:\n${systemLines}` : '',
    serviceLines ? `Company Services:\n${serviceLines}` : '',
    faqLines ? `Company FAQs:\n${faqLines}` : '',
    `Reference Deterministic Calculations:\n${JSON.stringify({
      estimatedKw: result.quoteDraft.estimatedKw,
      recommendedPanels: result.quoteDraft.estimatedPanelsCount,
      panelModel: result.quoteDraft.panelModelLabel,
      estimatedBatteryKwh: result.quoteDraft.estimatedBatteryKwh,
      recommendedInverter: result.quoteDraft.recommendedInverter,
      summary: result.summary,
    })}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    result,
    ragSufficient,
    ragContextPrompt,
    kb,
    intent,
  };
}
