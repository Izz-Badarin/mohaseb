import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BatteryCharging,
  Bot,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Cpu,
  Download,
  Languages,
  Loader2,
  Mail,
  MessageCircle,
  Minimize2,
  Package,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
  TrendingUp,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { COMPANY_INFO } from '../../mockData';
import { submitPublicInquiry } from '../../services/publicCatalogSync';
import { PublicShowcaseSnapshot } from '../../types';
import { exportA4PagesToPdf } from '../../utils/pdfExport';
import {
  buildRagConsultation,
  type CalculatorContextPayload,
  type EnergyConsultantResponse,
} from '../../utils/solarKnowledgeEngine';
import { RawafidLogo } from '../RawafidLogo';

export type SmartCenterPanelTab = 'calculator' | 'consultant' | 'lead';
export type SmartSystemType = 'hybrid' | 'ongrid' | 'offgrid' | 'pumping';
export interface SmartCalculatorState {
  dayKwh: number;
  nightKwh: number;
  backupHours: 4 | 8 | 12 | 24;
  panelWatt: number;
  systemType: SmartSystemType;
  phase: '1p' | '3p';
}

export const DEFAULT_SMART_CALC_STATE: SmartCalculatorState = {
  dayKwh: 35,
  nightKwh: 25,
  backupHours: 8,
  panelWatt: 720,
  systemType: 'hybrid',
  phase: '3p',
};

const SYSTEM_TYPE_META: Record<
  SmartSystemType,
  { ar: string; connectionAr: string; desc: string }
> = {
  hybrid: {
    ar: 'هجين (Hybrid + بطاريات)',
    connectionAr: 'هجين',
    desc: 'توفير الفاتورة نهاراً + تخزين ليلي وحماية من الانقطاع',
  },
  ongrid: {
    ar: 'أون-جريد (On-Grid)',
    connectionAr: 'أون-جريد',
    desc: 'ربط مباشر مع الشبكة بدون بطاريات بأسرع عائد استثماري',
  },
  offgrid: {
    ar: 'أوف-جريد (مستقل)',
    connectionAr: 'أوف-جريد',
    desc: 'استقلالية كاملة للمناطق غير المخدومة بالشبكة',
  },
  pumping: {
    ar: 'ضخ زراعي (VFD)',
    connectionAr: 'أوف-جريد',
    desc: 'تشغيل الآبار والمضخات الزراعية مباشرة من الطاقة الشمسية',
  },
};

const QUICK_PROMPTS: Array<{ label: string; question: string; lang: 'ar' | 'en' }> = [
  {
    label: 'ما النظام المناسب لي؟',
    question: 'ما النظام المناسب لي بناءً على استهلاكي وحساباتي الحالية؟',
    lang: 'ar',
  },
  {
    label: 'ما البطارية المناسبة لهذا الاستهلاك؟',
    question: 'ما البطارية وسعة التخزين المناسبة لهذا الاستهلاك؟',
    lang: 'ar',
  },
  {
    label: 'هل أستخدم On-Grid أم Hybrid؟',
    question: 'هل أستخدم نظام On Grid أم Hybrid لهذا المشروع وما الفرق في العائد؟',
    lang: 'ar',
  },
  {
    label: 'ما الانفرتر المناسب لمشروعي؟',
    question: 'ما الانفرتر المناسب من Deye وكم عدد ألواح Jinko المطلوبة؟',
    lang: 'ar',
  },
  {
    label: 'مشروع 50 كيلوواط Deye',
    question: 'ما الانفرتر المناسب لمشروع 50 كيلوواط مع ألواح جينكو 720 واط؟',
    lang: 'ar',
  },
  {
    label: 'English Consultation',
    question: 'What solar system, Jinko panel count, and Deye inverter fit my calculated energy consumption?',
    lang: 'en',
  },
];

export function computeSmartCalculation(state: SmartCalculatorState): CalculatorContextPayload {
  const PSH = 5.2;
  const performanceRatio = 0.82;
  const dayKwh = Math.max(0, Math.min(2000, Number(state.dayKwh) || 0));
  const nightKwh = Math.max(0, Math.min(2000, Number(state.nightKwh) || 0));
  const dailyKwh = Math.max(1, Math.min(4000, dayKwh + nightKwh));
  const monthlyKwh = Math.round(dailyKwh * 30);
  const backupHours = [4, 8, 12, 24].includes(state.backupHours) ? state.backupHours : 8;
  const requiredDcKw = Number(Math.max(3, dailyKwh / (PSH * performanceRatio)).toFixed(1));
  const panelWatt = state.panelWatt || 720;
  const panelsCount = Math.max(4, Math.ceil((requiredDcKw * 1060) / panelWatt));
  const actualKwp = Number(((panelsCount * panelWatt) / 1000).toFixed(2));
  const effectivePhase: '1p' | '3p' = requiredDcKw > 10 ? '3p' : state.phase;

  let inverterCapacityKw = 5;
  if (requiredDcKw > 50) inverterCapacityKw = Math.ceil(requiredDcKw / 50) * 50;
  else if (requiredDcKw > 35) inverterCapacityKw = 50;
  else if (requiredDcKw > 20) inverterCapacityKw = 30;
  else if (requiredDcKw > 12) inverterCapacityKw = 20;
  else if (requiredDcKw > 8) inverterCapacityKw = 12;
  else if (requiredDcKw > 5) inverterCapacityKw = 8;

  const recommendedInverter =
    state.systemType === 'pumping'
      ? `عاكس ضخ شمسي VFD بقدرة ${requiredDcKw <= 7.5 ? 7.5 : requiredDcKw <= 15 ? 15 : 22}kW (3 فاز)`
      : state.systemType === 'ongrid'
        ? `عاكس أون-جريد Deye ${inverterCapacityKw}kW (${effectivePhase === '3p' ? '3 فاز' : '1 فاز'})`
        : state.systemType === 'offgrid'
          ? `عاكس أوف-جريد Deye ${inverterCapacityKw}kW (${effectivePhase === '3p' ? '3 فاز' : '1 فاز'})`
          : inverterCapacityKw > 50
            ? `${Math.ceil(inverterCapacityKw / 50)} × عاكس هجين Deye 50kW صناعي (3 فاز)`
            : `عاكس هجين Deye ${inverterCapacityKw}kW (${effectivePhase === '3p' ? '3 فاز' : '1 فاز'})`;

  const needsStorage = state.systemType === 'hybrid' || state.systemType === 'offgrid';
  const batteryUnitKwh = 5.12;
  const batterySizingKwh = needsStorage && nightKwh > 0
    ? (nightKwh * (backupHours / 24) * 1.15) / (0.9 * 0.92)
    : 0;
  const batteryCount = batterySizingKwh > 0 ? Math.max(1, Math.ceil(batterySizingKwh / batteryUnitKwh)) : 0;
  const batteryKwh = Number((batteryCount * batteryUnitKwh).toFixed(2));
  const batteryRuntimeHours = nightKwh > 0
    ? Number(((batteryKwh * 0.9 * 0.92 / nightKwh) * 24).toFixed(1))
    : 0;
  const autonomyDays = Number((batteryRuntimeHours / 24).toFixed(2));
  const expectedDailyProductionKwh = Number((actualKwp * PSH * performanceRatio).toFixed(1));
  const annualProductionKwh = actualKwp * 1680;
  const annualSavingsIls = Math.round(annualProductionKwh * 0.62);
  const basePayback = state.systemType === 'ongrid' ? 3.3 : state.systemType === 'pumping' ? 3 : state.systemType === 'offgrid' ? 5.4 : 4.5;
  const paybackYears = Number(Math.max(2.5, basePayback - Math.min(0.8, requiredDcKw / 80)).toFixed(1));
  const panelRecommendation = `ألواح عالية الكفاءة بقدرة ${panelWatt}W (الخيار المحدد في الحاسبة)`;
  const batteryRecommendation = batteryKwh > 0
    ? `${batteryCount} × بطارية LiFePO4 اسمية 5.12 kWh (${batteryKwh} kWh إجمالي)`
    : needsStorage
      ? 'لا يلزم تخزين حسب قيمة الاستهلاك الليلي المدخلة'
      : 'لا بطاريات — نظام أون-جريد';
  const batteryReason = needsStorage
    ? `احتُسبت السعة من استهلاك الليل ${nightKwh} kWh/يوم، واحتياطي ${backupHours} ساعة، وهامش أمان 15%، مع عمق تفريغ 90% وكفاءة تحويل 92%.`
    : 'اختير نظام دون تخزين؛ لا يوفّر طاقة احتياطية عند انقطاع الشبكة.';

  return {
    systemType: state.systemType,
    dailyKwh: Number(dailyKwh.toFixed(1)),
    monthlyKwh,
    sunHours: PSH,
    panelWatt,
    panelsCount,
    estimatedKw: actualKwp,
    recommendedInverter,
    batteryKwh,
    annualSavingsIls,
    paybackYears,
    phase: effectivePhase,
    dayKwh,
    nightKwh,
    backupHours,
    batteryCount,
    batteryRuntimeHours,
    autonomyDays,
    expectedDailyProductionKwh,
    panelRecommendation,
    batteryRecommendation,
    batteryReason,
    solarSizingReason: `قُدرت قدرة الألواح من إجمالي الاستهلاك ${dailyKwh} kWh/يوم ÷ (${PSH} ساعة شمس ذروة × معامل أداء ${performanceRatio})، ثم أضيف هامش تصميم للألواح 6%.`,
    inverterReason: `اختيرت قدرة انفرتر تقريبية ${inverterCapacityKw} kW على أساس حجم المنظومة؛ يلزم اعتمادها بعد مراجعة ذروة الأحمال وبدء المحركات والطور الكهربائي.`,
  };
}

function buildCompactSnapshot(snapshot: PublicShowcaseSnapshot) {
  return {
    company: snapshot.company,
    siteConfig: {
      whatsappNumber: snapshot.siteConfig?.whatsappNumber,
      aiKnowledgeNotes: snapshot.siteConfig?.aiKnowledgeNotes,
      servicesCards: snapshot.siteConfig?.servicesCards?.slice(0, 10),
      faqs: snapshot.siteConfig?.faqs?.slice(0, 12),
    },
    products: snapshot.products.slice(0, 80).map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      brand: p.brand,
      model: p.model,
      specs: p.specs,
      unit: p.unit,
      stockStatus: p.stockStatus,
      connectionType: p.connectionType,
      stockAvailability: p.stockAvailability,
    })),
    solarSystems: snapshot.solarSystems.slice(0, 25),
    projects: snapshot.projects.slice(0, 12),
  };
}

interface SmartEnergyWorkspaceProps {
  snapshot: PublicShowcaseSnapshot;
  calcState: SmartCalculatorState;
  onChangeCalcState: React.Dispatch<React.SetStateAction<SmartCalculatorState>>;
  activeTab: SmartCenterPanelTab;
  onChangeTab: (tab: SmartCenterPanelTab) => void;
  consultationResult: EnergyConsultantResponse | null;
  onChangeConsultationResult: (res: EnergyConsultantResponse | null) => void;
  questionText: string;
  onChangeQuestionText: (q: string) => void;
  onSendWhatsApp: (messageBody: string) => void;
  onJumpToCatalog?: () => void;
  onCloseDrawer?: () => void;
  variant?: 'drawer' | 'inline';
  sectionTitle?: string;
  sectionSubtitle?: string;
}

export const SmartEnergyWorkspace: React.FC<SmartEnergyWorkspaceProps> = ({
  snapshot,
  calcState,
  onChangeCalcState,
  activeTab,
  onChangeTab,
  consultationResult,
  onChangeConsultationResult,
  questionText,
  onChangeQuestionText,
  onSendWhatsApp,
  onJumpToCatalog,
  onCloseDrawer,
  variant = 'drawer',
  sectionTitle,
  sectionSubtitle,
}) => {
  const [language, setLanguage] = useState<'auto' | 'ar' | 'en'>('auto');
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Step 3: Smart Lead Conversion & Export
  const [leadMode, setLeadMode] = useState<'quote' | 'site_visit' | 'email'>('quote');
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadCity, setLeadCity] = useState('');
  const [leadProjectType, setLeadProjectType] = useState<'سكني' | 'تجاري' | 'صناعي' | 'زراعي'>('سكني');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadFeedback, setLeadFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pdfExporting, setPdfExporting] = useState(false);
  const [pdfMessage, setPdfMessage] = useState<string | null>(null);

  const pdfReportRef = useRef<HTMLDivElement | null>(null);

  const calcResult = useMemo(() => computeSmartCalculation(calcState), [calcState]);

  const matchedCatalogPreview = useMemo(() => {
    const targetConn = SYSTEM_TYPE_META[calcState.systemType].connectionAr;
    const availableProducts = snapshot.products.filter(
      (p) => p.stockStatus !== 'out_of_stock' && p.stockAvailability !== 'غير متوفر'
    );
    const prioritized = [...availableProducts].sort((a, b) => {
      const aMatch = (a.connectionType || 'هجين') === targetConn ? 1 : 0;
      const bMatch = (b.connectionType || 'هجين') === targetConn ? 1 : 0;
      return bMatch - aMatch;
    });
    return prioritized.slice(0, 3);
  }, [snapshot.products, calcState.systemType]);

  const relatedServices = useMemo(() => {
    const list = snapshot.siteConfig?.servicesCards || [];
    return list.slice(0, 2);
  }, [snapshot.siteConfig?.servicesCards]);

  const runConsultation = async (overrideQuestion?: string, overrideLang?: 'auto' | 'ar' | 'en') => {
    const q = (overrideQuestion ?? questionText).trim();
    if (q.length < 3) {
      setAiError('يرجى كتابة سؤالك أولاً (3 أحرف على الأقل) أو اختيار أحد الأسئلة الجاهزة.');
      return;
    }

    setLoadingAi(true);
    setAiError(null);

    const requestPayload = {
      question: q,
      language: overrideLang ?? language,
      systemPreference:
        calcState.systemType === 'pumping' ? ('auto' as const) : calcState.systemType,
      electricityBillKwh: calcResult.monthlyKwh,
      calculatorContext: calcResult,
      catalogSnapshot: buildCompactSnapshot(snapshot),
    };

    try {
      const resp = await fetch('/api/ai/energy-consultant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload),
      });
      const contentType = resp.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await resp.json().catch(() => null) : null;

      if (resp.status === 400 && typeof data?.error === 'string') {
        setAiError(data.error);
        return;
      }

      if (resp.ok && data?.ok) {
        onChangeConsultationResult(data as EnergyConsultantResponse);
        return;
      }

      const localRag = buildRagConsultation(requestPayload);
      onChangeConsultationResult({
        ...localRag.result,
        aiNotice:
          localRag.result.language === 'ar'
            ? 'تم التحليل مباشرة عبر قاعدة بيانات المنتجات والمعرفة الهندسية للروافد (وضع العمل المحلي الآمن).'
            : 'Analyzed via Al-Rawafid catalog & engineering knowledge base.',
      });
    } catch {
      const localRag = buildRagConsultation(requestPayload);
      onChangeConsultationResult({
        ...localRag.result,
        aiNotice:
          localRag.result.language === 'ar'
            ? 'تم التحليل مباشرة عبر قاعدة بيانات المنتجات والمعرفة الهندسية للروافد.'
            : 'Analyzed directly via Al-Rawafid catalog & engineering knowledge base.',
      });
    } finally {
      setLoadingAi(false);
    }
  };

  const handleTransitionToConsultant = () => {
    const defaultQ = `حلّل لي النظام الأنسب بناءً على استهلاك نهاري ${calcResult.dayKwh} kWh وليلي ${calcResult.nightKwh} kWh (الإجمالي ${calcResult.dailyKwh} kWh/يوم)، واحتياطي ${calcResult.backupHours} ساعة. الحاسبة تقترح ${calcResult.estimatedKw} kWp، ${calcResult.panelsCount} لوحاً، وبطاريات ${calcResult.batteryKwh} kWh وانفرتر ${calcResult.recommendedInverter}. هل هذا مناسب وكيف يمكن تحسين التكلفة؟`;
    onChangeQuestionText(defaultQ);
    onChangeTab('consultant');
    void runConsultation(defaultQ, 'ar');
  };

  const buildCombinedSummaryLines = () => {
    const lines = [
      `نوع النظام: ${SYSTEM_TYPE_META[calcState.systemType].ar}`,
      `الاستهلاك النهاري: ${calcResult.dayKwh} kWh/day · الاستهلاك الليلي: ${calcResult.nightKwh} kWh/day · الإجمالي: ${calcResult.dailyKwh} kWh/day (${calcResult.monthlyKwh} kWh/month)`,
      `القدرة الشمسية المطلوبة: ${calcResult.estimatedKw} kWp (${calcResult.panelsCount} × ${calcResult.panelWatt}W؛ ${calcResult.panelRecommendation})`,
      `الإنتاج الشمسي اليومي التقديري: ${calcResult.expectedDailyProductionKwh} kWh/day`,
      `الانفرتر المقترح: ${calcResult.recommendedInverter}`,
      calcResult.batteryKwh > 0
        ? `البطاريات: ${calcResult.batteryRecommendation} · احتياطي ${calcResult.backupHours} ساعة · تشغيل متوقع ${calcResult.batteryRuntimeHours} ساعة (${calcResult.autonomyDays} يوم)`
        : 'التخزين: بدون بطاريات (On-Grid)',
      `مبرر التخزين: ${calcResult.batteryReason}`,
      `مبرر الألواح: ${calcResult.solarSizingReason}`,
      `مبرر الانفرتر: ${calcResult.inverterReason}`,
      `التوفير السنوي المتوقع: ~${calcResult.annualSavingsIls.toLocaleString()} ₪ | الاسترداد: ~${calcResult.paybackYears} سنوات`,
    ];
    if (consultationResult) {
      lines.push(`توصية المستشار الذكي: ${consultationResult.summary}`);
    }
    return lines;
  };

  const openLeadAction = (mode: 'quote' | 'site_visit' | 'email') => {
    setLeadMode(mode);
    setLeadFeedback(null);
    onChangeTab('lead');
  };

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadFeedback(null);
    if (leadName.trim().length < 2 || leadPhone.trim().length < 7) {
      setLeadFeedback({
        type: 'err',
        text: 'يرجى إدخال الاسم الكامل ورقم الهاتف الصحيحين.',
      });
      return;
    }

    const modeTag =
      leadMode === 'quote'
        ? 'طلب عرض سعر رسمي'
        : leadMode === 'site_visit'
          ? 'طلب استشارة هندسية / زيارة ميدانية'
          : 'إرسال تقرير الحسابات بالبريد';

    const companyMeta = [
      `مشروع ${leadProjectType}`,
      leadEmail.trim() ? `بريد: ${leadEmail.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ')
      .slice(0, 120);

    const combinedNotes = [
      modeTag,
      leadNotes.trim(),
      questionText.trim() ? `سؤال المستشار: ${questionText.trim().slice(0, 180)}` : '',
    ]
      .filter(Boolean)
      .join(' — ')
      .slice(0, 800);

    setLeadSubmitting(true);
    const res = await submitPublicInquiry({
      name: leadName.trim(),
      phone: leadPhone.trim(),
      company: companyMeta,
      city: leadCity.trim() || 'الخليل',
      notes: combinedNotes,
      itemsSummary: buildCombinedSummaryLines(),
    });
    setLeadSubmitting(false);

    if (res.ok) {
      setLeadFeedback({
        type: 'ok',
        text: res.emailDelivered
          ? 'تم تسجيل طلبك بنجاح وإرسال التقرير الهندسي إلى الفريق المختص — سنتواصل معك قريباً.'
          : 'تم حفظ طلبك وتقرير الحسابات بنجاح في سجل الفريق الهندسي (إشعارات البريد الإلكتروني غير مفعّلة على الخادم حالياً؛ يمكنك أيضاً إرسال نسخة فورية عبر واتساب أو حفظ التقرير PDF).',
      });
    } else {
      setLeadFeedback({
        type: 'err',
        text: res.error || 'تعذر إرسال الطلب الآن — يمكنك إرسال النتائج مباشرة عبر واتساب أو حفظها PDF.',
      });
    }
  };

  const handleExportPdf = async () => {
    if (!pdfReportRef.current || pdfExporting) return;
    setPdfExporting(true);
    setPdfMessage(null);
    try {
      await exportA4PagesToPdf(
        pdfReportRef.current,
        `rawafid-smart-energy-${calcResult.estimatedKw}kw.pdf`
      );
      setPdfMessage('تم تحميل ملف PDF للتقرير الهندسي والمالي بنجاح.');
    } catch (err: any) {
      setPdfMessage(err?.message || 'تعذر إنشاء ملف PDF، يرجى المحاولة مجدداً.');
    } finally {
      setPdfExporting(false);
    }
  };

  const handleSendViaWhatsApp = () => {
    const header = `السلام عليكم، نتائج حساباتي واستشارتي من "مركز الطاقة الذكي" لدى ${
      snapshot.company.companyNameAr || COMPANY_INFO.nameAr
    }:`;
    const body = [header, ...buildCombinedSummaryLines()].join('\n');
    onSendWhatsApp(body);
  };

  const isDrawer = variant === 'drawer';

  return (
    <div
      dir="rtl"
      className={
        isDrawer
          ? 'flex flex-col h-full bg-[#f4f6f9] dark:bg-slate-950 text-slate-900 dark:text-slate-100'
          : 'rounded-3xl bg-white dark:bg-slate-900/90 border border-[#cbd5e1] dark:border-slate-800 shadow-[0_10px_32px_-12px_rgba(6,41,78,0.12)] dark:shadow-none overflow-hidden'
      }
    >
      {/* Header Band */}
      <div
        className="bg-gradient-to-l from-[#06294e] via-[#0a3666] to-[#06294e] dark:from-slate-950 dark:via-[#06294e]/90 dark:to-slate-950 px-4 sm:px-6 py-4 text-white border-b border-[#06294e]/25 dark:border-slate-800 shrink-0"
        style={isDrawer ? { paddingTop: 'max(1rem, env(safe-area-inset-top))' } : undefined}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#ffb07a]">
              <Zap className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
              <span>مركز الطاقة الذكي · حاسبة + مستشار هندسي</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-tight">
              {sectionTitle || 'احسب منظومتك واستشر مهندس الطاقة الذكي'}
            </h2>
            {!isDrawer && (
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-3xl">
                {sectionSubtitle ||
                  'انتقل بسلاسة من حساب الأحمال والتوفير السنوي وفترة الاسترداد إلى استشارة فنية فورية معتمدة على مخزون الشركة الفعلي.'}
              </p>
            )}
          </div>

          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="min-w-11 min-h-11 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-black flex items-center justify-center gap-1.5 transition shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              aria-label="إغلاق مركز الطاقة الذكي"
            >
              <X className="w-5 h-5" />
              <span className="text-xs sm:hidden">إغلاق</span>
            </button>
          )}
        </div>

        {/* 3-Step Unified Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 bg-white/10 p-1 rounded-xl border border-white/15 text-xs">
          <button
            type="button"
            onClick={() => onChangeTab('calculator')}
            className={`py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'calculator'
                ? 'bg-[#f37021] text-white shadow-xs'
                : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>1. الحاسبة الذكية</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('consultant')}
            className={`py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'consultant'
                ? 'bg-[#f37021] text-white shadow-xs'
                : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span>2. المستشار الذكي</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('lead')}
            className={`py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'lead'
                ? 'bg-[#f37021] text-white shadow-xs'
                : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            <span>3. عرض السعر والتصدير</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className={isDrawer ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[env(safe-area-inset-bottom)] space-y-5' : 'p-5 sm:p-7 space-y-6'}>
        {/* TAB 1: SMART CALCULATOR */}
        {activeTab === 'calculator' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-black text-[#06294e] dark:text-white mb-1">أدخل استهلاكك حسب وقت الاستخدام</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">افصل الاستهلاك النهاري عن الليلي لتحسين تقدير البطاريات والإنتاج الشمسي.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {([
                    { key: 'dayKwh' as const, id: 'smart-day-kwh', title: 'الاستهلاك النهاري', icon: Sun, helper: 'خلال توفر الطاقة الشمسية' },
                    { key: 'nightKwh' as const, id: 'smart-night-kwh', title: 'الاستهلاك الليلي', icon: BatteryCharging, helper: 'بعد غروب الشمس' },
                  ]).map(({ key, id, title, icon: Icon, helper }) => (
                    <label key={key} htmlFor={id} className="block rounded-xl border border-[#d5e0ec] dark:border-slate-800 bg-[#f8fafc] dark:bg-slate-950 p-3 space-y-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <Icon className="w-4 h-4 text-[#f37021]" /> {title}
                      </span>
                      <span className="block text-[10px] text-slate-500 dark:text-slate-400">{helper}</span>
                      <span className="flex items-center gap-2">
                        <input
                          id={id}
                          type="number"
                          min={0}
                          max={2000}
                          step={1}
                          inputMode="decimal"
                          value={calcState[key]}
                          onChange={(e) => onChangeCalcState((s) => ({ ...s, [key]: Math.max(0, Math.min(2000, Number(e.target.value) || 0)) }))}
                          dir="ltr"
                          className="min-w-0 flex-1 rounded-lg bg-white dark:bg-slate-900 border border-[#cbd5e1] dark:border-slate-700 px-3 py-2 text-sm font-mono font-black text-[#06294e] dark:text-white"
                        />
                        <span className="text-xs font-bold text-slate-500">kWh/day</span>
                      </span>
                    </label>
                  ))}
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300">ساعات التشغيل الاحتياطي المطلوبة (Backup Hours)</div>
                  <div className="grid grid-cols-4 gap-2">
                    {([4, 8, 12, 24] as const).map((hours) => (
                      <button
                        key={hours}
                        type="button"
                        aria-pressed={calcState.backupHours === hours}
                        onClick={() => onChangeCalcState((s) => ({ ...s, backupHours: hours }))}
                        className={`py-2 rounded-lg border text-xs font-black transition ${calcState.backupHours === hours ? 'bg-[#06294e] text-white border-[#06294e] dark:bg-[#f37021] dark:border-[#f37021]' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-[#d5e0ec] dark:border-slate-800 hover:border-[#f37021]'}`}
                      >{hours} ساعة</button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20 px-3 py-2 text-xs font-bold text-sky-900 dark:text-sky-100">
                  إجمالي الاستهلاك: <span className="font-mono">{calcResult.dailyKwh} kWh/day</span>
                  <span className="mx-2 text-sky-500">·</span>
                  المتوقع شهرياً: <span className="font-mono">{calcResult.monthlyKwh} kWh</span>
                </div>
              </div>

              {/* System Type & Panel Watt */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#e1eaf3] dark:border-slate-800">
                <div>
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    نوع النظام الكهربائي
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(SYSTEM_TYPE_META) as SmartSystemType[]).map((sysKey) => (
                      <button
                        key={sysKey}
                        type="button"
                        onClick={() => onChangeCalcState((s) => ({ ...s, systemType: sysKey }))}
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition text-right ${
                          calcState.systemType === sysKey
                            ? 'bg-[#06294e] text-white border-[#06294e] dark:bg-[#f37021] dark:border-[#f37021]'
                            : 'bg-[#f4f7fb] dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-[#d5e0ec] dark:border-slate-800'
                        }`}
                      >
                        {SYSTEM_TYPE_META[sysKey].ar}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      قدرة اللوح الشمسي (Jinko / LONGi)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[580, 585, 720].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onChangeCalcState((s) => ({ ...s, panelWatt: w }))}
                          className={`py-2 rounded-xl text-xs font-mono font-bold tabular-nums border transition ${
                            calcState.panelWatt === w
                              ? 'bg-[#06294e] text-white border-[#06294e] dark:bg-[#f37021] dark:border-[#f37021]'
                              : 'bg-[#f4f7fb] dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-[#d5e0ec] dark:border-slate-800'
                          }`}
                        >
                          {w}W
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {SYSTEM_TYPE_META[calcState.systemType].desc}
                  </div>
                </div>
              </div>
            </div>

            {/* 6 Calculated Engineering & Financial KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                  <Sun className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                  <span>القدرة والألواح المطلوبة</span>
                </div>
                <div className="text-lg font-black text-[#06294e] dark:text-white font-mono tabular-nums">
                  {calcResult.panelsCount} لوح ({calcResult.panelWatt}W)
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  إجمالي {calcResult.estimatedKw} kWp · {calcResult.panelRecommendation}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                  <BatteryCharging className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                  <span>سعة البطاريات المقترحة</span>
                </div>
                <div className="text-lg font-black text-[#d95d14] dark:text-[#ff944d] font-mono tabular-nums">
                  {calcResult.batteryKwh > 0 ? `${calcResult.batteryKwh} kWh` : 'بدون بطاريات'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {calcResult.batteryKwh > 0
                    ? `${calcResult.batteryCount} بطارية LiFePO4 · تشغيل ${calcResult.batteryRuntimeHours} ساعة`
                    : 'ربط مباشر على الشبكة'}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                  <Zap className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                  <span>الأحمال اليومية</span>
                </div>
                <div className="text-lg font-black text-[#06294e] dark:text-white font-mono tabular-nums">
                  {calcResult.dailyKwh} kWh/day
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  نهار {calcResult.dayKwh} · ليل {calcResult.nightKwh} · {calcResult.monthlyKwh.toLocaleString()} kWh/mo
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                  <Cpu className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                  <span>قدرة الانفرتر المناسبة</span>
                </div>
                <div className="text-xs sm:text-sm font-black text-[#06294e] dark:text-white leading-snug">
                  {calcResult.recommendedInverter}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>التوفير السنوي المتوقع</span>
                </div>
                <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                  ~{calcResult.annualSavingsIls.toLocaleString()} ₪
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  قرابة ${Math.round(calcResult.annualSavingsIls / 3.65).toLocaleString()} / سنة
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                  <Compass className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                  <span>فترة الاسترداد الاستثمارية</span>
                </div>
                <div className="text-lg font-black text-[#06294e] dark:text-white font-mono tabular-nums">
                  ~{calcResult.paybackYears} سنوات
                </div>
                <div className="text-[11px] text-slate-500">عائد استثماري مرتفع</div>
              </div>
            </div>

            <section className="rounded-2xl border border-[#f37021]/25 bg-gradient-to-l from-orange-50 to-sky-50 dark:from-slate-900 dark:to-slate-950 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-black text-[#06294e] dark:text-white">كيف وصلنا إلى هذه التقديرات؟</h4>
                <span className="text-xs font-black text-[#d95d14] dark:text-[#ff944d]">إنتاج تقديري {calcResult.expectedDailyProductionKwh} kWh/day</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                <p className="rounded-xl bg-white/80 dark:bg-slate-950/70 p-3"><strong className="text-[#06294e] dark:text-white">المنظومة الشمسية:</strong> {calcResult.solarSizingReason}</p>
                <p className="rounded-xl bg-white/80 dark:bg-slate-950/70 p-3"><strong className="text-[#06294e] dark:text-white">البطاريات:</strong> {calcResult.batteryReason}</p>
                <p className="rounded-xl bg-white/80 dark:bg-slate-950/70 p-3 sm:col-span-2"><strong className="text-[#06294e] dark:text-white">الانفرتر:</strong> {calcResult.inverterReason} الاحتياطي المحدد {calcResult.backupHours} ساعة؛ استقلالية السعة المقترحة تقارب {calcResult.autonomyDays} يوم عند متوسط الحمل الليلي الحالي.</p>
              </div>
            </section>

            {/* Seamless Transition CTA from Calculator to AI Consultant */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleTransitionToConsultant}
                className="flex-1 py-3 px-4 rounded-xl bg-[#06294e] hover:bg-[#0b396b] dark:bg-[#f37021] dark:hover:bg-[#d95d14] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition shadow-sm"
              >
                <Bot className="w-4 h-4 text-[#ffb07a] dark:text-white shrink-0" />
                <span>استشر مهندس الطاقة الذكي بناءً على هذه النتائج</span>
                <ArrowLeft className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => openLeadAction('quote')}
                className="py-3 px-4 rounded-xl bg-[#f37021] hover:bg-[#d95d14] dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>✅ طلب عرض سعر لهذا النظام</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: AI ENERGY CONSULTANT */}
        {activeTab === 'consultant' && (
          <div className="space-y-4">
            {/* Active Calculator Context Strip */}
            <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#06294e] dark:text-slate-200 font-bold">
                <Calculator className="w-4 h-4 text-[#f37021] shrink-0" />
                <span className="tabular-nums">
                  سياق الحاسبة المربوط: {calcResult.dailyKwh} kWh/يوم · {calcResult.estimatedKw} kWp ·{' '}
                  {SYSTEM_TYPE_META[calcState.systemType].connectionAr}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onChangeTab('calculator')}
                className="text-[#d95d14] dark:text-[#ff944d] font-bold hover:underline"
              >
                تعديل الأرقام بالحاسبة
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-black text-[#06294e] dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#f37021]" />
                  <span>استشر مهندس الطاقة الذكي</span>
                </h3>
                <div className="flex items-center gap-1 bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl p-1 text-xs">
                  <Languages className="w-3.5 h-3.5 text-[#f37021] mx-1 shrink-0" />
                  {(
                    [
                      { id: 'auto', label: 'تلقائي' },
                      { id: 'ar', label: 'عربي' },
                      { id: 'en', label: 'English' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLanguage(opt.id)}
                      className={`px-2 py-1 rounded-lg font-bold transition ${
                        language === opt.id
                          ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Contextual Prompts */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={loadingAi}
                    onClick={() => {
                      onChangeQuestionText(item.question);
                      setLanguage(item.lang);
                      void runConsultation(item.question, item.lang);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-[#f4f7fb] dark:bg-slate-950 hover:bg-[#e8eff7] dark:hover:bg-slate-800 border border-[#d5e0ec] dark:border-slate-800 text-[#06294e] dark:text-slate-200 text-[11px] font-bold transition"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runConsultation();
                }}
                className="space-y-3"
              >
                <textarea
                  rows={3}
                  value={questionText}
                  onChange={(e) => onChangeQuestionText(e.target.value)}
                  placeholder="اسأل مباشرة: ما النظام المناسب لي؟ ما الانفرتر المناسب لمشروع 50 كيلوواط؟ ما البطارية المناسبة لهذا الاستهلاك؟"
                  className="w-full rounded-2xl bg-[#f4f7fb] dark:bg-slate-950 border border-[#cbd5e1] dark:border-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#06294e] dark:focus:border-[#f37021]"
                />
                <button
                  type="submit"
                  disabled={loadingAi}
                  className="w-full py-3 px-4 rounded-xl bg-[#f37021] hover:bg-[#d95d14] disabled:opacity-60 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition"
                >
                  {loadingAi ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري تحليل السؤال مع بيانات الحاسبة والمخزون...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>الحصول على الاستشارة الذكية</span>
                    </>
                  )}
                </button>
              </form>

              {aiError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}
            </div>

            {consultationResult && (
              <div
                dir={consultationResult.language === 'en' ? 'ltr' : 'rtl'}
                className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e1eaf3] dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2 text-sm font-black text-[#06294e] dark:text-white">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {consultationResult.language === 'en'
                        ? 'Engineering Recommendation'
                        : 'نتيجة الاستشارة الهندسية الذكية'}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-[#d95d14] dark:text-[#ff944d]">
                    {consultationResult.providerLabel}
                  </span>
                </div>

                {consultationResult.aiNotice && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl px-3 py-2">
                    {consultationResult.aiNotice}
                  </div>
                )}

                <p className="text-xs sm:text-sm font-bold text-[#06294e] dark:text-slate-100 leading-relaxed bg-[#f4f7fb] dark:bg-slate-950 rounded-xl p-3.5 border border-[#e1eaf3] dark:border-slate-800">
                  {consultationResult.summary}
                </p>

                <div className="space-y-3">
                  {consultationResult.sections.map((sec, idx) => (
                    <div
                      key={`${sec.title}-${idx}`}
                      className="rounded-xl border border-[#e1eaf3] dark:border-slate-800 p-3.5 space-y-2"
                    >
                      <h4 className="text-xs sm:text-sm font-black text-[#06294e] dark:text-[#ff944d]">
                        {sec.title}
                      </h4>
                      <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {sec.bullets.map((b, bIdx) => (
                          <li key={bIdx} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#f37021] mt-1.5 shrink-0" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                {consultationResult.matchedItems.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-black text-[#06294e] dark:text-white">
                      <span>معدات وخدمات مطابقة من قاعدة بيانات الروافد</span>
                      {onJumpToCatalog && (
                        <button
                          type="button"
                          onClick={onJumpToCatalog}
                          className="text-[#f37021] hover:underline"
                        >
                          تصفح الكتالوج
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {consultationResult.matchedItems.map((item) => (
                        <div
                          key={`${item.kind}-${item.id}`}
                          className="rounded-xl bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-[#d95d14] dark:text-[#ff944d]">
                              {item.kind === 'product'
                                ? 'منتج بالمستودع'
                                : item.kind === 'system'
                                  ? 'باقة معتمدة'
                                  : item.kind === 'service'
                                    ? 'خدمة هندسية'
                                    : item.kind === 'project'
                                      ? 'مشروع منفّذ'
                                      : 'مرجع فني'}
                            </span>
                            {item.badge && (
                              <span className="font-mono font-bold text-[#06294e] dark:text-slate-300">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          {item.subtitle && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: LEAD CONVERSION FORM (AUTO-FILLED SMART QUOTE / CONSULTATION / EMAIL) */}
        {activeTab === 'lead' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-black text-[#06294e] dark:text-white">
                  تحويل النتائج إلى طلب رسمي أو استشارة هندسية
                </h3>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {(
                    [
                      { id: 'quote', label: 'طلب عرض سعر' },
                      { id: 'site_visit', label: 'استشارة / زيارة ميدانية' },
                      { id: 'email', label: 'إرسال بالبريد الإلكتروني' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLeadMode(m.id)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold transition ${
                        leadMode === m.id
                          ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                          : 'bg-[#f4f7fb] dark:bg-slate-950 text-slate-700 dark:text-slate-300 border border-[#d5e0ec] dark:border-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pre-filled Auto Specs Summary */}
              <div className="bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl p-3 space-y-1 text-xs">
                <div className="font-bold text-[#06294e] dark:text-[#ff944d]">
                  المواصفات المرفقة تلقائياً مع طلبك:
                </div>
                {buildCombinedSummaryLines().map((line, idx) => (
                  <div key={idx} className="text-slate-600 dark:text-slate-300 text-[11px]">
                    • {line}
                  </div>
                ))}
              </div>

              <form onSubmit={handleSubmitLead} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="smart-lead-name" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الاسم الكامل *
                    </label>
                    <input
                      id="smart-lead-name"
                      type="text"
                      required
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder="الاسم الثلاثي"
                      className="w-full rounded-xl bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="smart-lead-phone" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      رقم الهاتف / واتساب *
                    </label>
                    <input
                      id="smart-lead-phone"
                      type="tel"
                      required
                      dir="ltr"
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.target.value)}
                      placeholder="059xxxxxxx"
                      className="w-full rounded-xl bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 px-3 py-2 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="smart-lead-email" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      البريد الإلكتروني (اختياري)
                    </label>
                    <input
                      id="smart-lead-email"
                      type="email"
                      dir="ltr"
                      value={leadEmail}
                      onChange={(e) => setLeadEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 px-3 py-2 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="smart-lead-city" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      المدينة / الموقع
                    </label>
                    <input
                      id="smart-lead-city"
                      type="text"
                      value={leadCity}
                      onChange={(e) => setLeadCity(e.target.value)}
                      placeholder="الخليل، دورا، السموع..."
                      className="w-full rounded-xl bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <span className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    نوع المشروع
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['سكني', 'تجاري', 'صناعي', 'زراعي'] as const).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setLeadProjectType(pt)}
                        className={`py-2 rounded-xl font-bold border transition ${
                          leadProjectType === pt
                            ? 'bg-[#06294e] text-white border-[#06294e] dark:bg-[#f37021] dark:border-[#f37021]'
                            : 'bg-[#f4f7fb] dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-[#d5e0ec] dark:border-slate-800'
                        }`}
                      >
                        {pt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="smart-lead-notes" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ملاحظات إضافية (اختياري)
                  </label>
                  <textarea
                    id="smart-lead-notes"
                    rows={2}
                    value={leadNotes}
                    onChange={(e) => setLeadNotes(e.target.value)}
                    placeholder="تفاصيل إضافية عن السطح أو مواعيد المعاينة المفضلة..."
                    className="w-full rounded-xl bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>

                {leadFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold flex items-start gap-2 ${
                      leadFeedback.type === 'ok'
                        ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200'
                    }`}
                  >
                    {leadFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                    <span>{leadFeedback.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={leadSubmitting}
                  className="w-full py-3 px-4 rounded-xl bg-[#f37021] hover:bg-[#d95d14] disabled:opacity-60 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition"
                >
                  {leadSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {leadMode === 'quote'
                      ? 'إرسال طلب عرض السعر الرسمي'
                      : leadMode === 'site_visit'
                        ? 'تأكيد طلب الاستشارة / الزيارة الميدانية'
                        : 'إرسال النتائج إلى الفريق بالبريد الإلكتروني'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Smart Summary Card + Matched Warehouse Products & Company Services + 5 Direct Actions */}
        <div className="bg-white dark:bg-slate-900 border border-[#cbd5e1] dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e1eaf3] dark:border-slate-800 pb-3">
            <div className="text-xs sm:text-sm font-black text-[#06294e] dark:text-white">
              ملخص توصية مركز الطاقة الذكي والمعدات المرتبطة
            </div>
            <span className="text-[11px] font-mono font-bold text-[#f37021] tabular-nums">
              {calcResult.estimatedKw} kWp · وفر ~{calcResult.annualSavingsIls.toLocaleString()} ₪/سنة
            </span>
          </div>

          {/* Matched Warehouse Products & Related Services */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl p-3 space-y-2">
              <div className="font-bold text-[#06294e] dark:text-white flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[#f37021]" />
                <span>منتجات مقترحة من المستودع ({SYSTEM_TYPE_META[calcState.systemType].connectionAr})</span>
              </div>
              {matchedCatalogPreview.length > 0 ? (
                <ul className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                  {matchedCatalogPreview.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{p.name}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                        {p.stockAvailability || 'متوفر'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-[11px] text-slate-500">تشكيلة Deye و Jinko متوفرة بالطلب.</div>
              )}
            </div>

            <div className="bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl p-3 space-y-2">
              <div className="font-bold text-[#06294e] dark:text-white flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#f37021]" />
                <span>خدمات الروافد ذات الصلة</span>
              </div>
              {relatedServices.length > 0 ? (
                <ul className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                  {relatedServices.map((svc) => (
                    <li key={svc.id}>
                      <strong className="text-[#06294e] dark:text-slate-100">{svc.title}</strong>
                      <span className="text-slate-500 dark:text-slate-400"> — {svc.tag}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-[11px] text-slate-500">تصميم وتوريد وتركيب وكفالة صيانة شاملة.</div>
              )}
            </div>
          </div>

          {pdfMessage && (
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
              {pdfMessage}
            </div>
          )}

          {/* 5 Requested Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => openLeadAction('quote')}
              className="py-2.5 px-3 rounded-xl bg-[#f37021] hover:bg-[#d95d14] text-white font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap"
            >
              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
              <span>طلب عرض سعر</span>
            </button>
            <button
              type="button"
              onClick={() => openLeadAction('site_visit')}
              className="py-2.5 px-3 rounded-xl bg-[#06294e] hover:bg-[#0b396b] text-white font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>طلب استشارة هندسية</span>
            </button>
            <button
              type="button"
              onClick={handleSendViaWhatsApp}
              className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>إرسال عبر واتساب</span>
            </button>
            <button
              type="button"
              onClick={() => openLeadAction('email')}
              className="py-2.5 px-3 rounded-xl bg-[#f4f7fb] dark:bg-slate-800 hover:bg-[#e8eff7] dark:hover:bg-slate-700 border border-[#cbd5e1] dark:border-slate-700 text-[#06294e] dark:text-slate-100 font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5 shrink-0 text-[#f37021]" />
              <span>إرسال للبريد</span>
            </button>
            <button
              type="button"
              disabled={pdfExporting}
              onClick={() => void handleExportPdf()}
              className="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-[#f4f7fb] dark:bg-slate-800 hover:bg-[#e8eff7] dark:hover:bg-slate-700 border border-[#cbd5e1] dark:border-slate-700 text-[#06294e] dark:text-slate-100 font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap disabled:opacity-60"
            >
              {pdfExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0 text-[#06294e] dark:text-[#ff944d]" />
              )}
              <span>حفظ PDF</span>
            </button>
          </div>
        </div>

        {/* Mandatory Advisory Disclaimer */}
        <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/30 px-4 py-3 flex items-start gap-2 text-[11px] text-amber-950 dark:text-amber-200 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-[#d95d14] dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="font-semibold">
            الاستشارات والحسابات المقدمة هي مؤشرات أولية إرشادية؛ التصميم النهائي والاعتماد الهندسي والتسعير الرسمي يتم بعد المعاينة الفنية من مهندسي الشركة.
          </p>
        </div>
      </div>

      {/* Hidden Printable RTL A4 Report for Crisp Arabic PDF Generation */}
      <div
        ref={pdfReportRef}
        aria-hidden="true"
        style={{ position: 'fixed', left: '-30000px', top: 0, width: '210mm', pointerEvents: 'none' }}
      >
        <div
          className="official-a4-page"
          dir="rtl"
          style={{
            width: '210mm',
            minHeight: '297mm',
            padding: '16mm',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontFamily: 'Tajawal, Cairo, Arial, sans-serif',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '3px solid #06294e',
              paddingBottom: '12px',
              marginBottom: '18px',
            }}
          >
            <div>
              <h1 style={{ margin: 0, fontSize: '20px', color: '#06294e', fontWeight: 800 }}>
                {snapshot.company.companyNameAr || COMPANY_INFO.nameAr}
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#d95d14', fontWeight: 700 }}>
                تقرير مركز الطاقة الذكي — الحساب الهندسي والمالي الأولي
              </p>
            </div>
            <RawafidLogo
              variant="header"
              width={90}
              height={58}
              customSrc={snapshot.company.logoDataUrl || undefined}
            />
          </div>

          <div
            style={{
              backgroundColor: '#f4f7fb',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '14px',
              marginBottom: '16px',
            }}
          >
            <h2 style={{ margin: '0 0 10px', fontSize: '15px', color: '#06294e' }}>
              1. نتائج الحاسبة الهندسية والجدوى الاقتصادية
            </h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <tbody>
                <tr>
                  <td style={{ padding: '6px', fontWeight: 700 }}>نوع المنظومة:</td>
                  <td style={{ padding: '6px' }}>{SYSTEM_TYPE_META[calcState.systemType].ar}</td>
                  <td style={{ padding: '6px', fontWeight: 700 }}>الاستهلاك اليومي:</td>
                  <td style={{ padding: '6px' }}>{calcResult.dailyKwh} kWh/يوم</td>
                </tr>
                <tr>
                  <td style={{ padding: '6px', fontWeight: 700 }}>الاستهلاك النهاري / الليلي:</td>
                  <td style={{ padding: '6px' }}>{calcResult.dayKwh} / {calcResult.nightKwh} kWh/day</td>
                  <td style={{ padding: '6px', fontWeight: 700 }}>الاحتياطي / الاستقلالية:</td>
                  <td style={{ padding: '6px' }}>{calcResult.backupHours} ساعة / {calcResult.autonomyDays} يوم</td>
                </tr>
                <tr>
                  <td style={{ padding: '6px', fontWeight: 700 }}>عدد الألواح:</td>
                  <td style={{ padding: '6px' }}>
                    {calcResult.panelsCount} لوح ({calcResult.panelWatt}W) = {calcResult.estimatedKw} kWp
                  </td>
                  <td style={{ padding: '6px', fontWeight: 700 }}>سعة البطاريات:</td>
                  <td style={{ padding: '6px' }}>
                    {calcResult.batteryKwh > 0 ? `${calcResult.batteryKwh} kWh LiFePO4` : 'بدون بطاريات'}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '6px', fontWeight: 700 }}>الانفرتر المقترح:</td>
                  <td style={{ padding: '6px' }}>{calcResult.recommendedInverter}</td>
                  <td style={{ padding: '6px', fontWeight: 700 }}>التوفير السنوي وفترة الاسترداد:</td>
                  <td style={{ padding: '6px' }}>
                    ~{calcResult.annualSavingsIls.toLocaleString()} ₪/سنة ({calcResult.paybackYears} سنوات)
                  </td>
                </tr>
              </tbody>
            </table>
            <p style={{ margin: '12px 0 0', fontSize: '11px', lineHeight: 1.7 }}><strong>مبررات التقدير:</strong> {calcResult.solarSizingReason} {calcResult.batteryReason} {calcResult.inverterReason} الإنتاج اليومي المتوقع {calcResult.expectedDailyProductionKwh} kWh.</p>
          </div>

          {consultationResult && (
            <div
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '14px',
                marginBottom: '16px',
              }}
            >
              <h2 style={{ margin: '0 0 8px', fontSize: '15px', color: '#06294e' }}>
                2. توصية مهندس الطاقة الذكي
              </h2>
              <p style={{ margin: '0 0 10px', fontSize: '12px', lineHeight: 1.7 }}>
                {consultationResult.summary}
              </p>
              {consultationResult.sections.map((sec, idx) => (
                <div key={idx} style={{ marginBottom: '8px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#d95d14' }}>
                    {sec.title}
                  </div>
                  <ul style={{ margin: '4px 0', paddingRight: '18px', fontSize: '11px', lineHeight: 1.6 }}>
                    {sec.bullets.map((b, bIdx) => (
                      <li key={bIdx}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              marginTop: '24px',
              borderTop: '1px solid #cbd5e1',
              paddingTop: '10px',
              fontSize: '11px',
              color: '#475569',
            }}
          >
            <div>
              للاعتماد الرسمي والمعاينة الهندسية: {snapshot.company.locationAr || COMPANY_INFO.locationAr} · واتساب:{' '}
              {snapshot.siteConfig?.whatsappNumber || '0599973304'}
            </div>
            <div style={{ marginTop: '4px' }}>
              ملاحظة: هذه الأرقام تقديرية أولية وفق متوسط الإشعاع الشمسي في فلسطين وتُعتمد نهائياً بعد الكشف الميداني.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface SmartEnergyCenterProps {
  snapshot: PublicShowcaseSnapshot;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  calcState: SmartCalculatorState;
  onChangeCalcState: React.Dispatch<React.SetStateAction<SmartCalculatorState>>;
  activeTab: SmartCenterPanelTab;
  onChangeTab: (tab: SmartCenterPanelTab) => void;
  consultationResult: EnergyConsultantResponse | null;
  onChangeConsultationResult: (res: EnergyConsultantResponse | null) => void;
  questionText: string;
  onChangeQuestionText: (q: string) => void;
  onSendWhatsApp: (messageBody: string) => void;
  onJumpToCatalog?: () => void;
  launcherPosition?: 'right' | 'left';
}

export const SmartEnergyCenter: React.FC<SmartEnergyCenterProps> = ({
  snapshot,
  isOpen,
  onOpen,
  onClose,
  calcState,
  onChangeCalcState,
  activeTab,
  onChangeTab,
  consultationResult,
  onChangeConsultationResult,
  questionText,
  onChangeQuestionText,
  onSendWhatsApp,
  onJumpToCatalog,
  launcherPosition = 'right',
}) => {
  const [minimized, setMinimized] = useState(false);
  const [launcherVisible, setLauncherVisible] = useState(true);

  // Hide while scrolling down, restore on upward movement or shortly after scroll settles.
  useEffect(() => {
    let previousY = window.scrollY;
    let pauseTimer: number | undefined;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const currentY = window.scrollY;
        const delta = currentY - previousY;
        if (currentY < 80) setLauncherVisible(true);
        else if (Math.abs(delta) > 7) setLauncherVisible(delta < 0);
        previousY = currentY;
        if (pauseTimer) window.clearTimeout(pauseTimer);
        pauseTimer = window.setTimeout(() => setLauncherVisible(true), 850);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (pauseTimer) window.clearTimeout(pauseTimer);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const positionClass =
    launcherPosition === 'left'
      ? 'bottom-4 left-4 sm:bottom-6 sm:left-6'
      : 'bottom-4 right-4 sm:bottom-6 sm:right-6';

  return (
    <>
      {/* Always-Visible Floating Action Button across all pages */}
      {!isOpen && (
        <div
          className={`no-print fixed ${positionClass} z-40 flex items-center gap-1.5 transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none ${
            launcherVisible ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none'
          }`}
        >
          {minimized ? (
            <button
              type="button"
              onClick={() => {
                setMinimized(false);
                onOpen();
              }}
              aria-label="فتح مركز الطاقة الذكي"
              title="مركز الطاقة الذكي"
              className="smart-energy-launcher h-11 px-3 rounded-2xl bg-[#06294e] hover:bg-[#0b396b] dark:bg-[#f37021] text-white shadow-2xl shadow-[#06294e]/35 flex items-center justify-center gap-1.5 border border-white/20 transition"
            >
              <Zap className="w-4 h-4 text-[#ffb07a] dark:text-white shrink-0" />
              <span className="text-xs font-black whitespace-nowrap">⚡ احسب واستشر</span>
            </button>
          ) : (
            <div className="group flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpen}
                aria-label="مركز الطاقة الذكي"
                className="smart-energy-launcher px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#06294e] hover:bg-[#0b396b] dark:bg-[#f37021] dark:hover:bg-[#d95d14] text-white shadow-2xl shadow-[#06294e]/30 flex items-center gap-2 sm:gap-2.5 border border-white/20 transition max-w-[76vw] sm:max-w-none hover:-translate-y-0.5 hover:shadow-[#f37021]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f37021]"
              >
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#f37021] dark:bg-[#06294e] flex items-center justify-center shrink-0 shadow-inner">
                  <Zap className="w-4 h-4 text-white fill-white/20" />
                </span>
                <div className="text-right leading-tight">
                  <div className="text-xs sm:text-sm font-black whitespace-nowrap flex items-center gap-1">
                    <span aria-hidden="true">⚡</span>
                    <span>احسب واستشر</span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-slate-200 whitespace-nowrap">
                    <Bot className="w-3 h-3 text-[#ffb07a] shrink-0" />
                    <span>مركز الطاقة الذكي</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="تصغير زر مركز الطاقة الذكي"
                title="تصغير"
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-white/95 dark:bg-slate-900 border border-[#cbd5e1] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#06294e] dark:hover:text-white shadow-lg flex items-center justify-center transition"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Side Panel / Smart Popup Modal */}
      {isOpen && (
        <div
          className={`no-print fixed inset-0 z-50 bg-[#06294e]/60 dark:bg-slate-950/75 backdrop-blur-sm flex items-stretch ${
            launcherPosition === 'left' ? 'justify-end' : 'justify-start'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="مركز الطاقة الذكي"
          onClick={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          {launcherPosition === 'left' && (
            <button
              type="button"
              aria-label="إغلاق النافذة الجانبية"
              onClick={onClose}
              className="hidden sm:block flex-1 h-full cursor-default"
            />
          )}
          <div
            className={`w-full sm:w-[min(92vw,48rem)] sm:max-w-3xl h-[100dvh] sm:h-full rounded-none shadow-2xl overflow-hidden border-0 sm:border-t-0 ${
              launcherPosition === 'left' ? 'sm:border-r' : 'sm:border-l'
            } border-[#cbd5e1] dark:border-slate-800`}
          >
            <SmartEnergyWorkspace
              snapshot={snapshot}
              calcState={calcState}
              onChangeCalcState={onChangeCalcState}
              activeTab={activeTab}
              onChangeTab={onChangeTab}
              consultationResult={consultationResult}
              onChangeConsultationResult={onChangeConsultationResult}
              questionText={questionText}
              onChangeQuestionText={onChangeQuestionText}
              onSendWhatsApp={onSendWhatsApp}
              onJumpToCatalog={() => {
                onClose();
                onJumpToCatalog?.();
              }}
              onCloseDrawer={onClose}
              variant="drawer"
            />
          </div>
          {launcherPosition !== 'left' && (
            <button
              type="button"
              aria-label="إغلاق النافذة الجانبية"
              onClick={onClose}
              className="hidden sm:block flex-1 h-full cursor-default"
            />
          )}
        </div>
      )}
    </>
  );
};
