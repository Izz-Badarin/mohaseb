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
export type SmartCalcInputMode = 'daily_kwh' | 'target_kw';

export interface SmartCalculatorState {
  inputMode: SmartCalcInputMode;
  dailyKwh: number;
  targetKw: number;
  panelWatt: number;
  systemType: SmartSystemType;
  phase: '1p' | '3p';
}

export const DEFAULT_SMART_CALC_STATE: SmartCalculatorState = {
  inputMode: 'daily_kwh',
  dailyKwh: 35,
  targetKw: 10,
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
  const PR = 0.82;

  const dailyKwh =
    state.inputMode === 'daily_kwh'
      ? Math.max(5, Math.min(2000, Number(state.dailyKwh) || 35))
      : Number((Math.max(3, Math.min(250, Number(state.targetKw) || 10)) * PSH * PR).toFixed(1));

  const monthlyKwh = Math.round(dailyKwh * 30);

  let estimatedKw =
    state.inputMode === 'target_kw'
      ? Math.max(3, Math.min(250, Number(state.targetKw) || 10))
      : Number(Math.max(3, dailyKwh / (PSH * PR)).toFixed(1));

  if (state.inputMode === 'daily_kwh') {
    estimatedKw = Number(Math.max(3, estimatedKw).toFixed(1));
  }

  const panelWatt = state.panelWatt || 720;
  const panelsCount = Math.max(4, Math.ceil((estimatedKw * 1060) / panelWatt));
  const actualKwp = Number(((panelsCount * panelWatt) / 1000).toFixed(2));
  const effectivePhase: '1p' | '3p' = estimatedKw > 10 ? '3p' : state.phase;

  let invCap = 5;
  if (estimatedKw > 50) invCap = Math.ceil(estimatedKw / 50) * 50;
  else if (estimatedKw > 35) invCap = 50;
  else if (estimatedKw > 20) invCap = 30;
  else if (estimatedKw > 12) invCap = 20;
  else if (estimatedKw > 8) invCap = 12;
  else if (estimatedKw > 5) invCap = 8;

  const recommendedInverter =
    state.systemType === 'pumping'
      ? `عاكس ضخ شمسي VFD بقدرة ${estimatedKw <= 7.5 ? 7.5 : estimatedKw <= 15 ? 15 : 22}kW (3 فاز)`
      : state.systemType === 'ongrid'
        ? `عاكس أون-جريد Deye ${invCap}kW (${effectivePhase === '3p' ? '3 فاز' : '1 فاز'})`
        : state.systemType === 'offgrid'
          ? `عاكس أوف-جريد Deye ${invCap}kW (${effectivePhase === '3p' ? '3 فاز' : '1 فاز'})`
          : invCap > 50
            ? `${Math.ceil(invCap / 50)} × عاكس هجين Deye 50kW صناعي (3 فاز)`
            : `عاكس هجين Deye ${invCap}kW (${effectivePhase === '3p' ? '3 فاز' : '1 فاز'})`;

  let batteryKwh = 0;
  if (state.systemType === 'hybrid' || state.systemType === 'offgrid') {
    const nightRatio = state.systemType === 'offgrid' ? 0.85 : 0.6;
    const rawKwh = (dailyKwh * nightRatio) / 0.85;
    if (rawKwh <= 7) batteryKwh = 6.14;
    else if (rawKwh <= 17) batteryKwh = 16;
    else if (rawKwh <= 34) batteryKwh = 32;
    else batteryKwh = Math.ceil(rawKwh / 16) * 16;
  }

  // Average annual production across Palestine ~ 1680 kWh per kWp/yr; tariff ~ 0.62 ILS/kWh
  const annualProductionKwh = actualKwp * 1680;
  const annualSavingsIls = Math.round(annualProductionKwh * 0.62);

  // Payback model reflecting battery capex vs grid-tied ROI
  const basePayback =
    state.systemType === 'ongrid'
      ? 3.3
      : state.systemType === 'pumping'
        ? 3.0
        : state.systemType === 'offgrid'
          ? 5.4
          : 4.5;
  const scaleDiscount = Math.min(0.8, estimatedKw / 80);
  const paybackYears = Number(Math.max(2.5, basePayback - scaleDiscount).toFixed(1));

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
    const defaultQ = `ما النظام والمعدات الأنسب لي بناءً على استهلاك ${calcResult.dailyKwh} kWh/يوم وقدرة ${calcResult.estimatedKw} kW (${SYSTEM_TYPE_META[calcState.systemType].ar})؟`;
    onChangeQuestionText(defaultQ);
    onChangeTab('consultant');
    void runConsultation(defaultQ, 'ar');
  };

  const buildCombinedSummaryLines = () => {
    const lines = [
      `نوع النظام: ${SYSTEM_TYPE_META[calcState.systemType].ar}`,
      `الاستهلاك اليومي: ${calcResult.dailyKwh} kWh/يوم (${calcResult.monthlyKwh} kWh/شهر)`,
      `القدرة المقترحة: ${calcResult.estimatedKw} kWp (${calcResult.panelsCount} × لوح Jinko ${calcResult.panelWatt}W)`,
      `الانفرتر المقترح: ${calcResult.recommendedInverter}`,
      calcResult.batteryKwh > 0
        ? `سعة البطاريات: ${calcResult.batteryKwh} kWh (ليثيوم LiFePO4)`
        : 'التخزين: بدون بطاريات (On-Grid)',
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
      <div className="bg-gradient-to-l from-[#06294e] via-[#0a3666] to-[#06294e] dark:from-slate-950 dark:via-[#06294e]/90 dark:to-slate-950 px-4 sm:px-6 py-4 text-white border-b border-[#06294e]/25 dark:border-slate-800 shrink-0">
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
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition shrink-0"
              aria-label="إغلاق مركز الطاقة الذكي"
            >
              <X className="w-4 h-4" />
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
      <div className={isDrawer ? 'flex-1 overflow-y-auto p-4 sm:p-6 space-y-5' : 'p-5 sm:p-7 space-y-6'}>
        {/* TAB 1: SMART CALCULATOR */}
        {activeTab === 'calculator' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              {/* Input Mode + Numeric Input */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black text-[#06294e] dark:text-white">
                  أدخل استهلاكك أو القدرة المطلوبة:
                </div>
                <div className="inline-flex bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => onChangeCalcState((s) => ({ ...s, inputMode: 'daily_kwh' }))}
                    className={`px-3 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                      calcState.inputMode === 'daily_kwh'
                        ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    حسب الاستهلاك اليومي (kWh)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeCalcState((s) => ({ ...s, inputMode: 'target_kw' }))}
                    className={`px-3 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                      calcState.inputMode === 'target_kw'
                        ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    حسب قدرة النظام (kW)
                  </button>
                </div>
              </div>

              {calcState.inputMode === 'daily_kwh' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="smart-daily-kwh" className="font-bold text-slate-700 dark:text-slate-300">
                      متوسط الاستهلاك اليومي للكهرباء (kWh / يوم)
                    </label>
                    <span className="font-mono font-black text-base text-[#f37021] tabular-nums">
                      {calcState.dailyKwh} kWh/يوم
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      id="smart-daily-kwh"
                      type="range"
                      min={10}
                      max={300}
                      step={5}
                      value={Math.min(300, calcState.dailyKwh)}
                      onChange={(e) =>
                        onChangeCalcState((s) => ({ ...s, dailyKwh: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#f37021] cursor-pointer"
                    />
                    <input
                      type="number"
                      min={5}
                      max={2000}
                      value={calcState.dailyKwh}
                      onChange={(e) =>
                        onChangeCalcState((s) => ({
                          ...s,
                          dailyKwh: Math.max(5, Number(e.target.value) || 5),
                        }))
                      }
                      dir="ltr"
                      aria-label="الاستهلاك اليومي بالكيلوواط ساعة"
                      className="w-24 bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono font-bold text-center text-[#06294e] dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[20, 35, 50, 80, 120, 200].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onChangeCalcState((s) => ({ ...s, dailyKwh: val }))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono tabular-nums transition ${
                          calcState.dailyKwh === val
                            ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                            : 'bg-[#f4f7fb] dark:bg-slate-950 text-slate-700 dark:text-slate-300 border border-[#d5e0ec] dark:border-slate-800'
                        }`}
                      >
                        {val} kWh
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="smart-target-kw" className="font-bold text-slate-700 dark:text-slate-300">
                      قدرة المنظومة المطلوبة (kW)
                    </label>
                    <span className="font-mono font-black text-base text-[#f37021] tabular-nums">
                      {calcState.targetKw} kW
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      id="smart-target-kw"
                      type="range"
                      min={3}
                      max={100}
                      step={1}
                      value={Math.min(100, calcState.targetKw)}
                      onChange={(e) =>
                        onChangeCalcState((s) => ({ ...s, targetKw: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#f37021] cursor-pointer"
                    />
                    <input
                      type="number"
                      min={3}
                      max={250}
                      value={calcState.targetKw}
                      onChange={(e) =>
                        onChangeCalcState((s) => ({
                          ...s,
                          targetKw: Math.max(3, Number(e.target.value) || 3),
                        }))
                      }
                      dir="ltr"
                      aria-label="القدرة بالكيلوواط"
                      className="w-24 bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-sm font-mono font-bold text-center text-[#06294e] dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[5, 8, 12, 20, 30, 50].map((kw) => (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => onChangeCalcState((s) => ({ ...s, targetKw: kw }))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono tabular-nums transition ${
                          calcState.targetKw === kw
                            ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                            : 'bg-[#f4f7fb] dark:bg-slate-950 text-slate-700 dark:text-slate-300 border border-[#d5e0ec] dark:border-slate-800'
                        }`}
                      >
                        {kw} kW
                      </button>
                    ))}
                  </div>
                </div>
              )}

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
                  <span>عدد الألواح المطلوبة</span>
                </div>
                <div className="text-lg font-black text-[#06294e] dark:text-white font-mono tabular-nums">
                  {calcResult.panelsCount} لوح ({calcResult.panelWatt}W)
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  إجمالي {calcResult.estimatedKw} kWp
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
                  {calcResult.batteryKwh > 0 ? 'ليثيوم LiFePO4' : 'ربط مباشر على الشبكة'}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                  <Zap className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                  <span>استهلاك الطاقة اليومي</span>
                </div>
                <div className="text-lg font-black text-[#06294e] dark:text-white font-mono tabular-nums">
                  {calcResult.dailyKwh} kWh
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  ~{calcResult.monthlyKwh.toLocaleString()} kWh/شهر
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
                <span>طلب عرض سعر فوري</span>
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
  const [isScrolling, setIsScrolling] = useState(false);

  // Mobile smart scroll visibility: hide softly while scrolling, reappear calmly when paused
  useEffect(() => {
    let pauseTimer: number | undefined;
    const onScroll = () => {
      setIsScrolling(true);
      if (pauseTimer) window.clearTimeout(pauseTimer);
      pauseTimer = window.setTimeout(() => {
        setIsScrolling(false);
      }, 420);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (pauseTimer) window.clearTimeout(pauseTimer);
    };
  }, []);

  const positionClass =
    launcherPosition === 'left'
      ? 'bottom-4 left-4 sm:bottom-6 sm:left-6'
      : 'bottom-4 right-4 sm:bottom-6 sm:right-6';

  return (
    <>
      {/* Always-Visible Floating Action Button across all pages */}
      {!isOpen && (
        <div
          className={`no-print fixed ${positionClass} z-40 flex items-center gap-1.5 transition-all duration-300 ${
            isScrolling
              ? 'md:opacity-100 md:translate-y-0 opacity-0 translate-y-4 pointer-events-none md:pointer-events-auto'
              : 'opacity-100 translate-y-0'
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
              className="h-11 px-3 rounded-2xl bg-[#06294e] hover:bg-[#0b396b] dark:bg-[#f37021] text-white shadow-2xl shadow-[#06294e]/35 flex items-center justify-center gap-1.5 border border-white/20 transition"
            >
              <Zap className="w-4 h-4 text-[#ffb07a] dark:text-white shrink-0" />
              <span className="text-xs font-black hidden sm:inline whitespace-nowrap">
                مركز الطاقة الذكي
              </span>
            </button>
          ) : (
            <div className="group flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpen}
                aria-label="مركز الطاقة الذكي"
                className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#06294e] hover:bg-[#0b396b] dark:bg-[#f37021] dark:hover:bg-[#d95d14] text-white shadow-2xl shadow-[#06294e]/30 flex items-center gap-2 sm:gap-2.5 border border-white/20 transition max-w-[76vw] sm:max-w-none"
              >
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#f37021] dark:bg-[#06294e] flex items-center justify-center shrink-0 shadow-inner">
                  <Zap className="w-4 h-4 text-white fill-white/20" />
                </span>
                <div className="text-right leading-tight">
                  <div className="text-xs sm:text-sm font-black whitespace-nowrap flex items-center gap-1">
                    <span aria-hidden="true">⚡</span>
                    <span>مركز الطاقة الذكي</span>
                  </div>
                  <div className="hidden md:block text-[10px] text-slate-200 whitespace-nowrap">
                    الحاسبة الهندسية + المستشار الذكي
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
          className={`no-print fixed inset-0 z-50 bg-[#06294e]/60 dark:bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-stretch ${
            launcherPosition === 'left' ? 'justify-end' : 'justify-start'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="مركز الطاقة الذكي"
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
            className={`w-full sm:max-w-2xl h-[92vh] sm:h-full rounded-t-3xl sm:rounded-none shadow-2xl overflow-hidden border-t sm:border-t-0 ${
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
