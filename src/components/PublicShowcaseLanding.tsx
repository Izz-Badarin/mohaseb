import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpLeft,
  Award,
  BadgeCheck,
  BatteryCharging,
  Bot,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  FolderKanban,
  Headphones,
  HeartHandshake,
  HelpCircle,
  Home,
  Layers,
  Leaf,
  Lock,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  MessageCircle,
  Moon,
  Package,
  Quote,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  Target,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import heroSolarImg from '../assets/images/rawafid_solar_hero_1795963600124.jpg';
import hybridStorageImg from '../assets/images/rawafid_hybrid_storage_1795963600759.jpg';
import windCommercialImg from '../assets/images/rawafid_wind_commercial_1795963600837.jpg';
import sysResidentialImg from '../assets/images/solar_system_residential_1795966109946.jpg';
import sysCommercialImg from '../assets/images/solar_system_commercial_1795966109763.jpg';
import sysAgriculturalImg from '../assets/images/solar_system_agricultural_1795966109492.jpg';
import projVillaImg from '../assets/images/project_villa_hebron_1795966109694.jpg';
import projIndustrialImg from '../assets/images/project_industrial_plant_1795966110429.jpg';
import { COMPANY_INFO } from '../mockData';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_PUBLIC_CERTIFICATIONS,
  DEFAULT_PUBLIC_FAQS,
  DEFAULT_PUBLIC_OFFICES,
  DEFAULT_PUBLIC_SITE_CONFIG,
  DEFAULT_PUBLIC_STATS,
  DEFAULT_PUBLIC_TESTIMONIALS,
  DEFAULT_PUBLIC_VALUES,
  getDefaultPublicShowcaseSnapshot,
  sanitizePublicSiteConfig,
  submitPublicInquiry,
  subscribePublicShowcase,
} from '../services/publicCatalogSync';
import {
  PublicProductItem,
  PublicProjectShowcaseItem,
  PublicShowcaseSnapshot,
  PublicSolarSystemItem,
} from '../types';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { RawafidLogo } from './RawafidLogo';
import type { EnergyConsultantResponse } from '../utils/solarKnowledgeEngine';
import { PublicCatalogSection } from './public/PublicCatalogSection';
import { PublicInquiryDrawer, PublicInquiryItem } from './public/PublicInquiryDrawer';
import {
  DEFAULT_SMART_CALC_STATE,
  SmartCalculatorState,
  SmartCenterPanelTab,
  SmartEnergyCenter,
  SmartEnergyWorkspace,
} from './public/SmartEnergyCenter';

export type PublicSectionId =
  | 'home'
  | 'services'
  | 'systems'
  | 'products'
  | 'projects'
  | 'calculator'
  | 'contact';

const SECTION_TABS: Array<{
  id: PublicSectionId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'services', label: 'الخدمات', icon: Sparkles },
  { id: 'systems', label: 'المنظومات', icon: Layers },
  { id: 'products', label: 'المنتجات', icon: Package },
  { id: 'projects', label: 'المشاريع', icon: FolderKanban },
  { id: 'calculator', label: 'الحاسبة', icon: Calculator },
  { id: 'contact', label: 'تواصل معنا', icon: MessageCircle },
];

const PROJECT_STATUS_LABELS: Record<PublicProjectShowcaseItem['status'], string> = {
  survey: 'معاينة ودراسة هندسية',
  quotation: 'اعتماد التصميم الهندسي',
  active: 'قيد التنفيذ الميداني',
  installed: 'منفّذ ومشغّل بالكامل',
  warranty: 'تحت الكفالة والمتابعة',
};

const VALUE_ICONS = [Award, ShieldCheck, CheckCircle2, Sparkles, Leaf, Headphones];

const PUBLIC_THEME_STORAGE_KEY = 'rawafid_public_theme';

function resolveInitialPublicTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(PUBLIC_THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function resolveInitialSectionFromHash(): PublicSectionId {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.hash.replace('#', '').trim() as PublicSectionId;
  return SECTION_TABS.some((t) => t.id === raw) ? raw : 'home';
}

function getSystemFallbackImage(targetAudience: PublicSolarSystemItem['targetAudience']): string {
  if (targetAudience === 'تجاري') return sysCommercialImg;
  if (targetAudience === 'زراعي') return sysAgriculturalImg;
  return sysResidentialImg;
}

function getProjectFallbackImage(projectName: string, idx: number): string {
  const lower = projectName.toLowerCase();
  if (
    lower.includes('زراع') ||
    lower.includes('بئر') ||
    lower.includes('مزرع') ||
    lower.includes('ضخ') ||
    lower.includes('agri')
  ) {
    return sysAgriculturalImg;
  }
  if (
    lower.includes('مصنع') ||
    lower.includes('تجار') ||
    lower.includes('شركة') ||
    lower.includes('مول') ||
    lower.includes('ثلاج') ||
    lower.includes('30kw') ||
    lower.includes('50kw')
  ) {
    return projIndustrialImg;
  }
  if (idx % 3 === 1) return projIndustrialImg;
  if (idx % 3 === 2) return sysAgriculturalImg;
  return projVillaImg;
}

interface PublicShowcaseLandingProps {
  unauthorizedUserEmail?: string | null;
  previewMode?: boolean;
  previewSnapshot?: PublicShowcaseSnapshot;
  initialSection?: PublicSectionId;
  onExitPreview?: () => void;
  onEditSection?: (section: PublicSectionId) => void;
}

export const PublicShowcaseLanding: React.FC<PublicShowcaseLandingProps> = ({
  unauthorizedUserEmail,
  previewMode = false,
  previewSnapshot,
  initialSection,
  onExitPreview,
  onEditSection,
}) => {
  const {
    isSigningIn,
    authError,
    signInWithGoogle,
    logout,
    clearAuthError,
  } = useAuth();

  const [publicTheme, setPublicTheme] = useState<'dark' | 'light'>(resolveInitialPublicTheme);
  const [fetchedSnapshot, setFetchedSnapshot] = useState<PublicShowcaseSnapshot>(() =>
    getDefaultPublicShowcaseSnapshot()
  );
  const [activeSection, setActiveSection] = useState<PublicSectionId>(
    () => initialSection || resolveInitialSectionFromHash()
  );
  const [loginModalOpen, setLoginModalOpen] = useState(
    Boolean(!previewMode && (unauthorizedUserEmail || authError))
  );
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'سكني' | 'تجاري' | 'زراعي'>('all');

  const [inquiryItems, setInquiryItems] = useState<PublicInquiryItem[]>([]);
  const [inquiryDrawerOpen, setInquiryDrawerOpen] = useState(false);

  // Unified Smart Energy Center state (shared across Hero, Home inline workspace, Calculator tab, and Floating Drawer)
  const [smartCenterOpen, setSmartCenterOpen] = useState(false);
  const [smartCenterTab, setSmartCenterTab] = useState<SmartCenterPanelTab>('calculator');
  const [smartCalcState, setSmartCalcState] = useState<SmartCalculatorState>(
    DEFAULT_SMART_CALC_STATE
  );
  const [smartConsultationResult, setSmartConsultationResult] =
    useState<EnergyConsultantResponse | null>(null);
  const [smartQuestionText, setSmartQuestionText] = useState('');

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [storageImgFailed, setStorageImgFailed] = useState(false);
  const [windImgFailed, setWindImgFailed] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');

  // Contact / Site Visit Form State
  const [visitName, setVisitName] = useState('');
  const [visitCompany, setVisitCompany] = useState('');
  const [visitPhone, setVisitPhone] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [visitSubmitting, setVisitSubmitting] = useState(false);
  const [visitFeedback, setVisitFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Sync Tailwind .dark class & CSS data-theme for root & persist choice cleanly
  useEffect(() => {
    try {
      window.localStorage.setItem(PUBLIC_THEME_STORAGE_KEY, publicTheme);
    } catch {
      // Ignore storage error
    }
    const rootEl = document.documentElement;
    const prevHadDark = rootEl.classList.contains('dark');
    const prevDataTheme = rootEl.getAttribute('data-theme');
    rootEl.classList.toggle('dark', publicTheme === 'dark');
    rootEl.setAttribute('data-theme', publicTheme === 'dark' ? 'rawafid' : 'light');
    return () => {
      rootEl.classList.toggle('dark', prevHadDark);
      if (prevDataTheme) rootEl.setAttribute('data-theme', prevDataTheme);
      else rootEl.setAttribute('data-theme', 'light');
    };
  }, [publicTheme]);

  useEffect(() => {
    if (previewMode && previewSnapshot) return;
    const unsub = subscribePublicShowcase((nextSnapshot) => {
      setFetchedSnapshot(nextSnapshot);
    });
    return () => unsub();
  }, [previewMode, previewSnapshot]);

  const snapshot = previewMode && previewSnapshot ? previewSnapshot : fetchedSnapshot;
  const company = snapshot.company;
  const siteConfig = useMemo(
    () => sanitizePublicSiteConfig(snapshot.siteConfig || DEFAULT_PUBLIC_SITE_CONFIG, true, false),
    [snapshot.siteConfig]
  );

  // Reset image error flags if admin updates image URLs
  useEffect(() => {
    setHeroImgFailed(false);
  }, [siteConfig.heroImageUrl]);

  useEffect(() => {
    setStorageImgFailed(false);
    setWindImgFailed(false);
  }, [siteConfig.servicesCards]);

  // Keep SEO Title & Canonical URL synced with company info
  useEffect(() => {
    if (previewMode) return;
    const companyName = company.companyNameAr || COMPANY_INFO.nameAr;
    document.title = `${companyName} — حلول الطاقة المتجددة والتخزين الذكي`;

    const canonicalHref = window.location.origin + window.location.pathname;
    let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.rel = 'canonical';
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalHref;
  }, [company.companyNameAr, previewMode]);

  const switchSection = (sec: PublicSectionId) => {
    setActiveSection(sec);
    if (!previewMode && typeof window !== 'undefined') {
      const nextHash = sec === 'home' ? '' : `#${sec}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}${nextHash}`
        );
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const officesList =
    siteConfig.offices && siteConfig.offices.length > 0
      ? siteConfig.offices
      : DEFAULT_PUBLIC_OFFICES;
  const primaryPhone =
    siteConfig.whatsappNumber?.trim() ||
    officesList.find((o) => o.phone?.includes('0599973304'))?.phone ||
    officesList[0]?.phone ||
    company.managers?.[0]?.phone ||
    '0599973304';

  const openWhatsAppInquiry = (messageBody: string, targetPhone?: string) => {
    const href = buildWhatsAppUrl(targetPhone || primaryPhone, messageBody);
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const visibleProducts = useMemo(() => {
    const hidden = new Set(siteConfig.hiddenProductIds || []);
    return snapshot.products.filter((p) => !hidden.has(p.id));
  }, [snapshot.products, siteConfig.hiddenProductIds]);

  const visibleSystems = useMemo(() => {
    const hidden = new Set(siteConfig.hiddenSystemIds || []);
    return snapshot.solarSystems.filter((s) => !hidden.has(s.id));
  }, [snapshot.solarSystems, siteConfig.hiddenSystemIds]);

  const visibleProjects = useMemo(() => {
    const hidden = new Set(siteConfig.hiddenProjectIds || []);
    return snapshot.projects.filter((pr) => !hidden.has(pr.id));
  }, [snapshot.projects, siteConfig.hiddenProjectIds]);

  const filteredSystems = useMemo(() => {
    if (audienceFilter === 'all') return visibleSystems;
    return visibleSystems.filter((s) => s.targetAudience === audienceFilter);
  }, [visibleSystems, audienceFilter]);

  const availableProductsCount = useMemo(
    () =>
      visibleProducts.filter(
        (p) => p.stockStatus !== 'on_order' && p.stockStatus !== 'out_of_stock'
      ).length,
    [visibleProducts]
  );

  const addProductToInquiry = (product: PublicProductItem) => {
    setInquiryItems((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        return prev.map((i) => (i.id === product.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          id: product.id,
          title: product.name,
          subtitle: product.brand ? `${product.brand} ${product.model || ''}`.trim() : product.model,
          qty: 1,
        },
      ];
    });
  };

  const addSystemToInquiry = (sys: PublicSolarSystemItem) => {
    setInquiryItems((prev) => {
      const existing = prev.find((i) => i.id === sys.id);
      if (existing) {
        return prev.map((i) => (i.id === sys.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          id: sys.id,
          title: sys.name,
          subtitle: `${sys.capacityKW} kW · ${sys.targetAudience} · ضمان ${sys.warrantyYears} سنة`,
          qty: 1,
        },
      ];
    });
    setInquiryDrawerOpen(true);
  };

  const updateInquiryQty = (id: string, delta: number) => {
    setInquiryItems((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const removeInquiryItem = (id: string) => {
    setInquiryItems((prev) => prev.filter((i) => i.id !== id));
  };

  const inquiryIds = useMemo(() => new Set(inquiryItems.map((i) => i.id)), [inquiryItems]);
  const totalInquiryQty = useMemo(
    () => inquiryItems.reduce((sum, item) => sum + item.qty, 0),
    [inquiryItems]
  );

  const handleSendDrawerWhatsApp = (customer: {
    name: string;
    phone: string;
    city: string;
    notes: string;
  }) => {
    const lines = [
      `السلام عليكم، طلب عرض سعر عبر الموقع — ${company.companyNameAr}`,
      customer.name ? `الاسم: ${customer.name}` : '',
      customer.phone ? `الهاتف: ${customer.phone}` : '',
      customer.city ? `المدينة: ${customer.city}` : '',
      '--- البنود المطلوبة ---',
      ...inquiryItems.map((item, idx) => `${idx + 1}. ${item.title} × ${item.qty}`),
      customer.notes ? `ملاحظات: ${customer.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    openWhatsAppInquiry(lines);
  };

  const handleVisitFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVisitFeedback(null);
    if (visitName.trim().length < 2 || visitPhone.trim().length < 7) {
      setVisitFeedback({
        type: 'err',
        text: 'يرجى كتابة الاسم الكامل ورقم الهاتف الصحيح للتواصل.',
      });
      return;
    }

    setVisitSubmitting(true);
    const res = await submitPublicInquiry({
      name: visitName.trim(),
      company: visitCompany.trim(),
      phone: visitPhone.trim(),
      notes: visitNotes.trim(),
      itemsSummary: ['طلب معاينة ميدانية / استشارة هندسية عامة'],
    });
    setVisitSubmitting(false);

    if (res.ok) {
      setVisitFeedback({
        type: 'ok',
        text: res.emailDelivered
          ? 'تم استلام طلبك بنجاح وإرساله للفريق الهندسي عبر البريد والسجل — سنتواصل معك في أقرب وقت.'
          : 'تم حفظ طلبك بنجاح في سجل الفريق الهندسي (إشعارات البريد الإلكتروني غير مفعّلة حالياً، ويمكنك أيضاً إرسال نسخة عبر زر واتساب لمتابعة فورية).',
      });
      setVisitName('');
      setVisitCompany('');
      setVisitPhone('');
      setVisitNotes('');
    } else {
      setVisitFeedback({
        type: 'err',
        text: res.error || 'تعذر حفظ الطلب حالياً — يمكنك التواصل معنا مباشرة عبر واتساب.',
      });
    }
  };

  const serviceCards =
    siteConfig.servicesCards && siteConfig.servicesCards.length > 0
      ? siteConfig.servicesCards
      : DEFAULT_PUBLIC_SITE_CONFIG.servicesCards || [];
  const svc1 = serviceCards[0];
  const svc2 = serviceCards[1];
  const restServices = serviceCards.slice(2);
  const agenciesList =
    siteConfig.agencies && siteConfig.agencies.length > 0
      ? siteConfig.agencies
      : DEFAULT_PUBLIC_SITE_CONFIG.agencies || [];
  const advantagesList =
    siteConfig.advantages && siteConfig.advantages.length > 0
      ? siteConfig.advantages
      : DEFAULT_PUBLIC_SITE_CONFIG.advantages || [];
  const valuesList =
    siteConfig.values && siteConfig.values.length > 0 ? siteConfig.values : DEFAULT_PUBLIC_VALUES;
  const statsList =
    siteConfig.stats && siteConfig.stats.length > 0 ? siteConfig.stats : DEFAULT_PUBLIC_STATS;
  const certificationsList =
    siteConfig.certifications && siteConfig.certifications.length > 0
      ? siteConfig.certifications
      : DEFAULT_PUBLIC_CERTIFICATIONS;
  const testimonialsList =
    siteConfig.testimonials && siteConfig.testimonials.length > 0
      ? siteConfig.testimonials
      : DEFAULT_PUBLIC_TESTIMONIALS;
  const faqsList =
    siteConfig.faqs && siteConfig.faqs.length > 0 ? siteConfig.faqs : DEFAULT_PUBLIC_FAQS;

  const resolvedHeroImage = siteConfig.heroImageUrl || heroSolarImg;
  const resolvedSvc1Image = svc1?.imageUrl || hybridStorageImg;
  const resolvedSvc2Image = svc2?.imageUrl || windCommercialImg;
  const eyebrowText =
    siteConfig.heroEyebrow ||
    `${company.locationAr || 'الخليل - فلسطين'} · ${company.agentsAr || COMPANY_INFO.agentsAr}`;

  return (
    <div dir="rtl" className={publicTheme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen bg-[#f4f6f9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
        {/* Editable Announcement / Promo Banner */}
        {siteConfig.promoEnabled && siteConfig.promoText && (
          <div className="bg-[#06294e] dark:bg-slate-900 text-white border-b border-[#041d38] dark:border-slate-800 px-4 py-2 text-xs sm:text-sm font-bold">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-3 text-center">
              <span className="inline-flex items-center gap-1.5 font-black text-[#ffb07a]">
                <Megaphone className="w-4 h-4 shrink-0 text-[#f37021]" />
                <span>{siteConfig.promoBadge || 'معاينة هندسية مجانية'}:</span>
              </span>
              <span className="text-slate-100">{siteConfig.promoText}</span>
              {siteConfig.promoCtaLabel && (
                <button
                  type="button"
                  onClick={() => switchSection('contact')}
                  className="px-3.5 py-1 rounded-lg bg-[#f37021] text-white text-xs font-black hover:bg-[#d95d14] transition whitespace-nowrap shadow-sm"
                >
                  {siteConfig.promoCtaLabel}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Strict 3-Zone Sticky Header */}
        <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/92 backdrop-blur-md border-b border-[#cbd5e1] dark:border-slate-800/80 border-t-[3px] border-t-[#06294e] dark:border-t-[#f37021] shadow-[0_2px_16px_-6px_rgba(6,41,78,0.1)] dark:shadow-none">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[76px] flex items-center justify-between gap-3">
            {/* Zone 1: Prominent Brand Logo & Title */}
            <button
              type="button"
              onClick={() => switchSection('home')}
              className="flex items-center gap-3.5 text-sm sm:text-base font-extrabold text-[#06294e] dark:text-white whitespace-nowrap shrink-0 text-right group"
            >
              <RawafidLogo
                variant="icon"
                width={70}
                height={46}
                customSrc={company.logoDataUrl || undefined}
              />
              <div className="flex flex-col leading-tight">
                <span className="font-black text-[#06294e] dark:text-white group-hover:text-[#f37021] transition-colors">
                  {company.companyNameAr || COMPANY_INFO.nameAr}
                </span>
                <span className="hidden sm:block text-[10px] font-bold text-slate-600 dark:text-slate-400 tracking-wide">
                  {company.companyNameEn || COMPANY_INFO.nameEn}
                </span>
              </div>
            </button>

            {/* Zone 2: Clean Section Tab Navigation */}
            <nav
              aria-label="أقسام الموقع"
              className="hidden lg:flex items-center gap-1 bg-[#f4f7fb] dark:bg-slate-900/80 border border-[#d5e0ec] dark:border-slate-800 rounded-xl p-1"
            >
              {SECTION_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchSection(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#06294e] text-white dark:bg-[#f37021] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#06294e] dark:hover:text-white hover:bg-white dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Theme Switcher + Primary Action */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPublicTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                title={publicTheme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
                aria-label={publicTheme === 'dark' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-[#f4f7fb] dark:bg-slate-900 hover:bg-[#e8eff7] dark:hover:bg-slate-800 border border-[#d5e0ec] dark:border-slate-700 text-[#06294e] dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                {publicTheme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 shrink-0 text-amber-400" />
                    <span className="hidden sm:inline">نهاري</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 shrink-0 text-[#06294e]" />
                    <span className="hidden sm:inline">ليلي</span>
                  </>
                )}
              </button>

              {previewMode ? (
                <>
                  {onEditSection && (
                    <button
                      type="button"
                      onClick={() => onEditSection(activeSection)}
                      className="px-3.5 py-2 rounded-xl bg-[#f4f7fb] dark:bg-slate-800 hover:bg-[#e8eff7] dark:hover:bg-slate-700 border border-[#06294e]/25 dark:border-[#f37021]/40 text-[#06294e] dark:text-[#ff944d] text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">تعديل هذا القسم</span>
                    </button>
                  )}
                  {onExitPreview && (
                    <button
                      type="button"
                      onClick={onExitPreview}
                      className="px-3.5 py-2 rounded-xl bg-[#f37021] hover:bg-[#d95d14] text-white text-xs font-black flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                      <span>عودة للوحة الإدارة</span>
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#f37021] hover:bg-[#d95d14] text-white text-xs sm:text-sm font-black flex items-center gap-2 transition whitespace-nowrap shrink-0 shadow-sm"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{unauthorizedUserEmail ? 'حالة الدخول' : 'تسجيل الدخول'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile / Tablet Single-Tap Horizontal Section Switcher */}
          <div className="lg:hidden border-t border-[#d5e0ec] dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
            {SECTION_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchSection(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                      : 'bg-[#f4f7fb] dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-[#d5e0ec] dark:border-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Active Section Viewport */}
        <main className="flex-1">
          {/* SECTION 1: HOME */}
          {activeSection === 'home' && (
            <section className="py-10 lg:py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                {/* Hero Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                    {/* Prominent Official Brand Identity Card */}
                    <div className="inline-flex items-center gap-4 self-start bg-white dark:bg-slate-900/85 border border-[#cbd5e1] dark:border-slate-800 rounded-2xl px-4 py-3 shadow-[0_6px_22px_-8px_rgba(6,41,78,0.12)] dark:shadow-none">
                      <RawafidLogo
                        variant="hero"
                        width={104}
                        height={68}
                        customSrc={company.logoDataUrl || undefined}
                      />
                      <div className="space-y-0.5 text-right">
                        <div className="text-sm sm:text-base font-black text-[#06294e] dark:text-white">
                          {company.companyNameAr || COMPANY_INFO.nameAr}
                        </div>
                        <div className="text-[11px] font-bold text-[#d95d14] dark:text-[#ff944d]">
                          {company.companyNameEn || COMPANY_INFO.nameEn}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs sm:text-sm font-bold text-[#06294e] dark:text-[#ff944d]">
                      {eyebrowText}
                    </div>

                    <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-black text-[#06294e] dark:text-white leading-[1.22] text-balance">
                      {siteConfig.heroTitle}
                    </h1>

                    <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
                      {siteConfig.heroSubtitle}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => switchSection('contact')}
                        className="px-6 py-3 rounded-xl bg-[#f37021] hover:bg-[#d95d14] text-white text-sm font-black flex items-center gap-2 transition whitespace-nowrap shadow-sm"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>{siteConfig.heroPrimaryCta || 'اطلب معاينة وعرض سعر'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSmartCenterTab('calculator');
                          setSmartCenterOpen(true);
                        }}
                        className="px-5 py-3 rounded-xl bg-[#06294e] hover:bg-[#0b396b] dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-black flex items-center gap-2 transition whitespace-nowrap shadow-sm"
                      >
                        <Bot className="w-4 h-4 shrink-0 text-[#ff944d]" />
                        <span>مركز الطاقة الذكي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchSection('products')}
                        className="px-5 py-3 rounded-xl bg-white dark:bg-slate-900 hover:bg-[#f7f9fc] dark:hover:bg-slate-800 border border-[#cbd5e1] dark:border-slate-700 text-[#06294e] dark:text-slate-100 text-sm font-bold flex items-center gap-2 transition whitespace-nowrap shadow-xs"
                      >
                        <span>{siteConfig.heroSecondaryCta || 'تصفح المنتجات والمخزون'}</span>
                        <ArrowUpLeft className="w-4 h-4 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsAppInquiry(
                            `السلام عليكم، أود الاستفسار عن أنظمة الطاقة الشمسية لدى ${company.companyNameAr}`
                          )
                        }
                        className="px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black flex items-center gap-2 transition whitespace-nowrap shadow-sm"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>تواصل عبر واتساب</span>
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="relative rounded-2xl overflow-hidden border border-[#d5e0ec] dark:border-slate-800 bg-[#06294e] aspect-[16/9] lg:h-full lg:aspect-auto min-h-[270px] shadow-lg shadow-[#06294e]/10 dark:shadow-none">
                      {!heroImgFailed ? (
                        <img
                          src={resolvedHeroImage}
                          alt={siteConfig.heroTitle || 'تركيب ألواح طاقة شمسية حديثة'}
                          loading="eager"
                          fetchPriority="high"
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#06294e] via-slate-950 to-[#06294e] p-8 text-center gap-3">
                          <Sun className="w-14 h-14 text-[#f37021]" />
                          <span className="text-sm font-bold text-slate-200">
                            {company.companyNameAr || COMPANY_INFO.nameAr}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#06294e]/90 via-slate-950/20 to-transparent pointer-events-none" />
                      <div className="absolute bottom-4 right-4 left-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-100">
                        <span className="font-bold">{siteConfig.heroImageCaption}</span>
                        <span className="text-[#ff944d] font-semibold">Solar · Hybrid · Storage</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live 4-Metric Trust Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-[#d5e0ec] dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => switchSection('products')}
                    className="text-right bg-white dark:bg-slate-900/70 hover:border-[#06294e]/40 dark:hover:border-[#f37021]/50 border border-[#d5e0ec] dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 transition shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                  >
                    <div className="text-2xl sm:text-3xl font-black text-[#06294e] dark:text-white font-mono tabular-nums">
                      {availableProductsCount}+
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      صنف ومعدّة متوفرة بالمستودع
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchSection('systems')}
                    className="text-right bg-white dark:bg-slate-900/70 hover:border-[#f37021]/50 border border-[#d5e0ec] dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 transition shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                  >
                    <div className="text-2xl sm:text-3xl font-black text-[#d95d14] dark:text-[#ff944d] font-mono tabular-nums">
                      {visibleSystems.length}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      باقات ومنظومات طاقة معتمدة
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchSection('projects')}
                    className="text-right bg-white dark:bg-slate-900/70 hover:border-[#06294e]/40 dark:hover:border-[#f37021]/50 border border-[#d5e0ec] dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 transition shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                  >
                    <div className="text-2xl sm:text-3xl font-black text-[#06294e] dark:text-white font-mono tabular-nums">
                      {visibleProjects.length > 0 ? visibleProjects.length : '100%'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {visibleProjects.length > 0
                        ? 'مشاريع منشورة في السجل الحي'
                        : 'إشراف هندسي وعقود موثّقة'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchSection('services')}
                    className="text-right bg-white dark:bg-slate-900/70 hover:border-emerald-500/50 border border-[#cbd5e1] dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 transition shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                  >
                    <div className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                      {siteConfig.heroMetric4Value || '25 سنة'}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {siteConfig.heroMetric4Label || 'ضمان إنتاج الألواح الشمسية'}
                    </div>
                  </button>
                </div>

                {/* Unified Smart Energy Center (Smart Calculator + AI Energy Consultant + Quote & Export) */}
                <div id="ai-energy-consultant" className="scroll-mt-24">
                  <SmartEnergyWorkspace
                    snapshot={snapshot}
                    calcState={smartCalcState}
                    onChangeCalcState={setSmartCalcState}
                    activeTab={smartCenterTab}
                    onChangeTab={setSmartCenterTab}
                    consultationResult={smartConsultationResult}
                    onChangeConsultationResult={setSmartConsultationResult}
                    questionText={smartQuestionText}
                    onChangeQuestionText={setSmartQuestionText}
                    onSendWhatsApp={(msg) => openWhatsAppInquiry(msg)}
                    onJumpToCatalog={() => switchSection('products')}
                    variant="inline"
                    sectionTitle={
                      siteConfig.aiConsultantTitle ||
                      'مركز الطاقة الذكي — الحاسبة والمستشار الهندسي'
                    }
                    sectionSubtitle={siteConfig.aiConsultantSubtitle}
                  />
                </div>

                {/* Editorial Block: من نحن */}
                <div className="bg-white dark:bg-slate-900/80 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-5 space-y-2.5">
                      <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                        {siteConfig.aboutTag || 'من نحن'}
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black text-[#06294e] dark:text-white leading-snug">
                        {siteConfig.aboutTitle}
                      </h2>
                      <div className="flex flex-wrap gap-2 pt-2">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#06294e] dark:text-slate-300 bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-lg px-3 py-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                          <span>{company.locationAr || 'الخليل - فلسطين'}</span>
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#06294e] dark:text-slate-300 bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-lg px-3 py-1.5">
                          <BadgeCheck className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                          <span>{company.agentsAr || COMPANY_INFO.agentsAr}</span>
                        </div>
                      </div>
                    </div>
                    <div className="lg:col-span-7 space-y-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                      <p>{siteConfig.aboutText}</p>
                      {siteConfig.aboutSecondaryText && (
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          {siteConfig.aboutSecondaryText}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Vision & Mission 2-Column Block */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <article className="bg-white dark:bg-slate-900/85 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 sm:p-7 space-y-3 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#06294e]/8 dark:bg-[#f37021]/15 border border-[#06294e]/15 dark:border-[#f37021]/30 flex items-center justify-center shrink-0">
                        <Compass className="w-5 h-5 text-[#06294e] dark:text-[#ff944d]" />
                      </div>
                      <h2 className="text-lg sm:text-xl font-black text-[#06294e] dark:text-white">
                        {siteConfig.visionTitle || 'رؤيتنا'}
                      </h2>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {siteConfig.visionText}
                    </p>
                  </article>

                  <article className="bg-white dark:bg-slate-900/85 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 sm:p-7 space-y-3 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <Target className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                      </div>
                      <h2 className="text-lg sm:text-xl font-black text-[#06294e] dark:text-white">
                        {siteConfig.missionTitle || 'رسالتنا'}
                      </h2>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {siteConfig.missionText}
                    </p>
                  </article>
                </div>

                {/* Core Values (قيمنا - 6 Cards) */}
                <div className="space-y-5">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                      {siteConfig.valuesTag || 'مبادئنا الراسخة'}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.valuesTitle || 'قيمنا'}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {valuesList.map((val, idx) => {
                      const ValIcon = VALUE_ICONS[idx % VALUE_ICONS.length];
                      return (
                        <article
                          key={val.id || idx}
                          className="bg-white dark:bg-slate-900/80 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-5 space-y-2.5 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-[#f37021]/10 border border-[#f37021]/25 flex items-center justify-center shrink-0">
                              <ValIcon className="w-4 h-4 text-[#d95d14] dark:text-[#ff944d]" />
                            </div>
                            <h3 className="text-base font-black text-[#06294e] dark:text-white">
                              {val.title}
                            </h3>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            {val.description}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                </div>

                {/* Company Track Record Stats Strip (Editable via Admin) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {statsList.map((stat, idx) => (
                    <div
                      key={stat.id || idx}
                      className="bg-white dark:bg-slate-900/70 border border-[#d5e0ec] dark:border-slate-800 border-t-[3px] border-t-[#f37021] rounded-2xl p-4 sm:p-5 space-y-1 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                    >
                      <div className="text-2xl sm:text-3xl font-black text-[#06294e] dark:text-[#ff944d] font-mono tabular-nums">
                        {stat.value}
                      </div>
                      <div className="text-xs sm:text-sm font-black text-[#06294e] dark:text-white">
                        {stat.label}
                      </div>
                      {stat.note && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {stat.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Certifications & Engineering Standards */}
                <div className="space-y-5">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d] flex items-center gap-1.5">
                      <BadgeCheck className="w-4 h-4" />
                      <span>معايير الاعتماد والسلامة</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.certificationsTitle || 'الاعتمادات ومعايير الجودة الهندسية'}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {certificationsList.map((cert, idx) => (
                      <article
                        key={cert.id || idx}
                        className="bg-white dark:bg-slate-900/85 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-5 space-y-2 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                      >
                        <div className="inline-block px-2.5 py-1 rounded-lg bg-[#06294e] dark:bg-[#f37021]/15 border border-[#06294e] dark:border-[#f37021]/30 text-[11px] font-mono font-black text-white dark:text-[#ff944d]">
                          {cert.code}
                        </div>
                        <h3 className="text-sm sm:text-base font-black text-[#06294e] dark:text-white">
                          {cert.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {cert.issuer}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>

                {/* Client Testimonials */}
                <div className="space-y-5">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d] flex items-center gap-1.5">
                      <Quote className="w-4 h-4" />
                      <span>تجارب حقيقية في الميدان</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.testimonialsTitle || 'آراء وثقة عملائنا في القطاعات كافة'}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {testimonialsList.map((t, idx) => (
                      <article
                        key={t.id || idx}
                        className="bg-white dark:bg-slate-900/85 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                      >
                        <div className="space-y-3">
                          <Quote className="w-6 h-6 text-[#f37021]/75" />
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            «{t.quote}»
                          </p>
                        </div>
                        <div className="pt-3 border-t border-[#d5e0ec] dark:border-slate-800 space-y-0.5">
                          <div className="text-xs sm:text-sm font-black text-[#06294e] dark:text-white">
                            {t.author || t.clientLabel}
                          </div>
                          <div className="text-[11px] font-semibold text-[#d95d14] dark:text-[#ff944d]">
                            {t.sector}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>

                {/* Interactive FAQ Accordion */}
                <div className="bg-white dark:bg-slate-900/80 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d] flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4" />
                      <span>إجابات هندسية واضحة</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.faqTitle || 'الأسئلة الشائعة حول الأنظمة الشمسية والتخزين'}
                    </h2>
                  </div>

                  <div className="divide-y divide-[#e2eaf3] dark:divide-slate-800">
                    {faqsList.map((faq, idx) => {
                      const faqKey = faq.id || `faq-${idx}`;
                      const isOpen = openFaqId === faqKey;
                      return (
                        <div key={faqKey} className="py-3 first:pt-0 last:pb-0">
                          <button
                            type="button"
                            onClick={() => setOpenFaqId(isOpen ? null : faqKey)}
                            aria-expanded={isOpen}
                            className="w-full flex items-center justify-between gap-4 py-2 text-right font-black text-sm sm:text-base text-[#06294e] dark:text-white hover:text-[#f37021] dark:hover:text-[#ff944d] transition"
                          >
                            <span>{faq.question}</span>
                            <ChevronDown
                              className={`w-4 h-4 shrink-0 text-[#f37021] transition-transform duration-200 ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <p className="pt-1 pb-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                              {faq.answer}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Our Promise Highlight Callout */}
                <div className="bg-gradient-to-l from-[#06294e] via-[#0a3666] to-[#06294e] dark:from-[#f37021]/15 dark:via-slate-900 dark:to-slate-900 border border-[#06294e] dark:border-[#f37021]/35 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 text-white">
                  <div className="space-y-2 max-w-3xl">
                    <div className="inline-flex items-center gap-2 text-xs font-black text-[#ffb07a] dark:text-[#ff944d]">
                      <HeartHandshake className="w-4 h-4 text-[#f37021]" />
                      <span>{siteConfig.promiseTitle || 'وعدنا لعملائنا'}</span>
                    </div>
                    <p className="text-sm sm:text-base font-bold text-slate-100 leading-relaxed">
                      {siteConfig.promiseText}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => switchSection('contact')}
                      className="px-5 py-2.5 rounded-xl bg-[#f37021] hover:bg-[#d95d14] text-white text-xs sm:text-sm font-black transition whitespace-nowrap shadow-sm"
                    >
                      احجز معاينة ميدانية
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsAppInquiry(
                          `السلام عليكم، أود حجز معاينة ميدانية مع ${company.companyNameAr}`
                        )
                      }
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 transition whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>تواصل عبر واتساب</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => switchSection('calculator')}
                      className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-bold transition whitespace-nowrap"
                    >
                      احسب منظومتك
                    </button>
                  </div>
                </div>

                {/* Quick Section Directory */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg sm:text-xl font-black text-[#06294e] dark:text-white">
                      تصفح أقسام الشركة
                    </h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      اختر القسم المطلوب للانتقال المباشر
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                      {
                        id: 'services' as PublicSectionId,
                        icon: Sparkles,
                        title: 'الخدمات والوكالات المعتمدة',
                        desc: 'الأنظمة الهجينة، تخزين الليثيوم، القطاع التجاري والزراعي، والإدارة الذكية.',
                      },
                      {
                        id: 'systems' as PublicSectionId,
                        icon: Layers,
                        title: 'المنظومات والباقات الجاهزة',
                        desc: `${visibleSystems.length} باقات سكنية وتجارية وزراعية مع المواصفات بدون أسعار معلنة.`,
                      },
                      {
                        id: 'products' as PublicSectionId,
                        icon: Package,
                        title: 'معرض المنتجات والمستودع',
                        desc: `${visibleProducts.length} منتج ومعدّة بصور وتصنيفات وبحث فوري وقائمة استفسار.`,
                      },
                      {
                        id: 'projects' as PublicSectionId,
                        icon: FolderKanban,
                        title: 'المشاريع المنفّذة والمزايا',
                        desc: 'نماذج من أعمال الروافد الهندسية ونقاط القوة التنافسية.',
                      },
                      {
                        id: 'calculator' as PublicSectionId,
                        icon: Calculator,
                        title: 'الحاسبة الهندسية للمنظومات',
                        desc: 'احسب عدد الألواح وحجم العاكس والبطاريات وأرسلها فوراً للفريق الهندسي.',
                      },
                      {
                        id: 'contact' as PublicSectionId,
                        icon: MessageCircle,
                        title: 'التواصل وطلب المعاينة',
                        desc: 'راسل فريقنا الهندسي مباشرة عبر واتساب أو أرسل طلب معاينة هندسية لموقعك.',
                      },
                    ].map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => switchSection(card.id)}
                          className="text-right bg-white dark:bg-slate-900/80 hover:bg-[#f4f7fb] dark:hover:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 hover:border-[#f37021]/60 rounded-2xl p-5 space-y-2 transition group shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-[#06294e] dark:text-[#ff944d] font-bold text-sm">
                              <Icon className="w-4 h-4 shrink-0 text-[#f37021]" />
                              <span>{card.title}</span>
                            </div>
                            <ArrowUpLeft className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-[#f37021] transition" />
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {card.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 2: SERVICES & AGENCIES */}
          {activeSection === 'services' && (
            <section className="py-10 lg:py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                      {siteConfig.servicesSectionTag}
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.servicesSectionTitle}
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                      {siteConfig.servicesSectionSubtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openWhatsAppInquiry(
                        `السلام عليكم، أود حجز استشارة هندسية مع ${company.companyNameAr}`
                      )
                    }
                    className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>استشارة هندسية عبر واتساب</span>
                  </button>
                </div>

                {/* Top 2 Featured Photo Services */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                  {svc1 && (
                    <article className="bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none">
                      <div className="aspect-[16/9] bg-[#06294e] overflow-hidden">
                        {!storageImgFailed ? (
                          <img
                            src={resolvedSvc1Image}
                            alt={svc1.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => setStorageImgFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-8 gap-3 text-slate-300">
                            <BatteryCharging className="w-12 h-12 text-[#f37021]" />
                            <span className="text-sm font-bold">{svc1.title}</span>
                          </div>
                        )}
                      </div>
                      <div className="p-6 space-y-2">
                        <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                          {svc1.tag}
                        </div>
                        <h3 className="text-xl font-black text-[#06294e] dark:text-white">
                          {svc1.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {svc1.description}
                        </p>
                      </div>
                    </article>
                  )}

                  {svc2 && (
                    <article className="bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none">
                      <div className="aspect-[16/9] bg-[#06294e] overflow-hidden">
                        {!windImgFailed ? (
                          <img
                            src={resolvedSvc2Image}
                            alt={svc2.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => setWindImgFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-8 gap-3 text-slate-300">
                            <Wind className="w-12 h-12 text-[#f37021]" />
                            <span className="text-sm font-bold">{svc2.title}</span>
                          </div>
                        )}
                      </div>
                      <div className="p-6 space-y-2">
                        <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                          {svc2.tag}
                        </div>
                        <h3 className="text-xl font-black text-[#06294e] dark:text-white">
                          {svc2.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {svc2.description}
                        </p>
                      </div>
                    </article>
                  )}
                </div>

                {/* Remaining Services Grid (All 7 services covered) */}
                {restServices.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {restServices.map((card) => (
                      <article
                        key={card.id}
                        className="bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 space-y-2.5 flex flex-col justify-between shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                              {card.tag}
                            </span>
                            <Zap className="w-4 h-4 text-[#f37021] shrink-0" />
                          </div>
                          <h3 className="text-base sm:text-lg font-black text-[#06294e] dark:text-white leading-snug">
                            {card.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            {card.description}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {/* Authorized Agencies Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
                  {agenciesList.map((brand, idx) => (
                    <div
                      key={`${brand.name}-${idx}`}
                      className="bg-white dark:bg-slate-900/70 border border-[#d5e0ec] dark:border-slate-800 rounded-xl px-4 py-4 text-center shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                    >
                      <div className="text-base sm:text-lg font-black text-[#06294e] dark:text-white">
                        {brand.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {brand.note}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* SECTION 3: SOLAR SYSTEMS & PACKAGES (WITH PHOTOS, ZERO PRICES) */}
          {activeSection === 'systems' && (
            <section className="py-10 lg:py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                      {siteConfig.systemsSectionTag}
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.systemsSectionTitle}
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                      {siteConfig.systemsSectionSubtitle}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-xl self-start md:self-auto shadow-xs dark:shadow-none">
                    {(['all', 'سكني', 'تجاري', 'زراعي'] as const).map((aud) => (
                      <button
                        key={aud}
                        type="button"
                        onClick={() => setAudienceFilter(aud)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 ${
                          audienceFilter === aud
                            ? 'bg-[#06294e] text-white dark:bg-[#f37021]'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#06294e] dark:hover:text-white'
                        }`}
                      >
                        {aud === 'all' ? 'الكل' : aud}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredSystems.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900/70 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    لا توجد باقات مصنّفة تحت هذا التبويب حالياً — تواصل معنا لتفصيل منظومة خاصة لاحتياجك.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {filteredSystems.map((sys) => {
                      const fallbackImg = getSystemFallbackImage(sys.targetAudience);
                      const cardPhoto =
                        sys.imageUrl || siteConfig.systemImages?.[sys.id] || fallbackImg;
                      return (
                        <article
                          key={sys.id}
                          className="bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#f37021]/60 transition-colors shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                        >
                          <div className="aspect-[16/9] bg-[#06294e] border-b border-[#d5e0ec] dark:border-slate-800 overflow-hidden relative">
                            <img
                              src={cardPhoto}
                              alt={sys.name}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.src !== fallbackImg) img.src = fallbackImg;
                              }}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#06294e]/85 via-transparent to-transparent pointer-events-none" />
                            <div className="absolute bottom-3 right-3 left-3 flex items-center justify-between gap-2 text-xs">
                              <span className="px-2.5 py-1 rounded-lg bg-[#f37021] text-white font-black">
                                {sys.targetAudience} · {sys.capacityKW} kW
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-[#06294e]/85 text-emerald-300 font-bold flex items-center gap-1">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>ضمان {sys.warrantyYears} سنة</span>
                              </span>
                            </div>
                          </div>

                          <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-6">
                            <div className="space-y-4">
                              <h3 className="text-xl font-black text-[#06294e] dark:text-white leading-snug">
                                {sys.name}
                              </h3>
                              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                {sys.description}
                              </p>

                              {sys.components.length > 0 && (
                                <ul className="pt-3 border-t border-[#d5e0ec] dark:border-slate-800/80 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                                  {sys.components.map((comp, idx) => (
                                    <li key={`${sys.id}-c-${idx}`} className="flex items-start gap-2">
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                      <span>{comp}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>

                            <div className="pt-4 border-t border-[#d5e0ec] dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                                  التسعير والاعتماد
                                </span>
                                <span className="text-sm font-bold text-[#06294e] dark:text-[#ff944d]">
                                  عرض سعر هندسي حسب المعاينة
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => addSystemToInquiry(sys)}
                                  className="px-3.5 py-2.5 rounded-xl bg-[#f4f7fb] dark:bg-slate-800 hover:bg-[#e8eff7] dark:hover:bg-slate-700 border border-[#d5e0ec] dark:border-slate-700 text-[#06294e] dark:text-white text-xs font-bold transition whitespace-nowrap"
                                >
                                  أضف للاستفسار
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openWhatsAppInquiry(
                                      `السلام عليكم، أود الاستفسار وطلب عرض سعر للباقة: ${sys.name} (${sys.capacityKW} kW)`
                                    )
                                  }
                                  className="px-4 py-2.5 rounded-xl bg-[#f37021] hover:bg-[#d95d14] text-white text-xs font-black flex items-center gap-1.5 transition whitespace-nowrap"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>اطلب عرض سعر</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* SECTION 4: PRODUCTS SHOWCASE */}
          {activeSection === 'products' && (
            <PublicCatalogSection
              products={visibleProducts}
              inquiryIds={inquiryIds}
              inquiryCount={totalInquiryQty}
              onAddToInquiry={addProductToInquiry}
              onOpenInquiryDrawer={() => setInquiryDrawerOpen(true)}
              sectionTag={siteConfig.productsSectionTag}
              sectionTitle={siteConfig.productsSectionTitle}
              sectionSubtitle={siteConfig.productsSectionSubtitle}
            />
          )}

          {/* SECTION 5: PROJECTS (WITH PHOTOS, ZERO PERSONAL NAMES) & COMPETITIVE ADVANTAGES */}
          {activeSection === 'projects' && (
            <section className="py-10 lg:py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="space-y-8">
                  <div className="space-y-2 max-w-2xl">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                      {siteConfig.projectsSectionTag}
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.projectsSectionTitle}
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                      {siteConfig.projectsSectionSubtitle}
                    </p>
                  </div>

                  {visibleProjects.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {visibleProjects.slice(0, 9).map((proj, idx) => {
                        const fallbackProjImg = getProjectFallbackImage(proj.projectName, idx);
                        const coverPhoto = proj.sitePhotos?.[0] || fallbackProjImg;
                        return (
                          <article
                            key={proj.id}
                            className="bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                          >
                            <div className="aspect-[16/9] bg-[#06294e] border-b border-[#d5e0ec] dark:border-slate-800 overflow-hidden">
                              <img
                                src={coverPhoto}
                                alt={proj.projectName}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  if (img.src !== fallbackProjImg) img.src = fallbackProjImg;
                                }}
                                className="w-full h-full object-cover"
                              />
                            </div>

                            <div className="p-5 sm:p-6 space-y-3 flex-1 flex flex-col justify-between">
                              <div className="space-y-2">
                                <div className="text-xs font-semibold text-[#d95d14] dark:text-[#ff944d]">
                                  {PROJECT_STATUS_LABELS[proj.status]}
                                  {proj.startDate ? ` · ${proj.startDate}` : ''}
                                </div>
                                <h3 className="text-lg font-black text-[#06294e] dark:text-white leading-snug">
                                  {proj.projectName}
                                </h3>
                                {proj.summary && (
                                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                                    {proj.summary}
                                  </p>
                                )}
                              </div>

                              <div className="pt-3 border-t border-[#d5e0ec] dark:border-slate-800/80 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                                {proj.equipmentHighlights.length > 0 && (
                                  <div className="leading-relaxed">
                                    <span className="text-slate-500 dark:text-slate-400">المكونات: </span>
                                    {proj.equipmentHighlights.slice(0, 3).join(' · ')}
                                  </div>
                                )}
                                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>تنفيذ وإشراف: الفريق الهندسي لشركة الروافد</span>
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {[
                        {
                          icon: Sun,
                          photo: projVillaImg,
                          sector: 'القطاع السكني والفلل',
                          title: 'أنظمة هجينة 5kW – 15kW للمنازل الحديثة',
                          desc: 'تغطية الأحمال المنزلية والمكيفات مع بطاريات LiFePO4 لتجاوز انقطاعات الكهرباء بهدوء تام.',
                        },
                        {
                          icon: Building2,
                          photo: projIndustrialImg,
                          sector: 'القطاع التجاري والصناعي',
                          title: 'محطات ثلاثية الطور للمصانع ومخازن التبريد',
                          desc: 'أنظمة 25kW – 100kW+ مع موازنة الأحمال وتقليص الفاتورة الشهرية بأعلى عائد استثماري.',
                        },
                        {
                          icon: Compass,
                          photo: sysAgriculturalImg,
                          sector: 'القطاع الزراعي والمناطق المفتوحة',
                          title: 'تشغيل الآبار الزراعية والطاقة الهجينة بالرياح',
                          desc: 'عواكس ضخ VFD وتوربينات رياح عمودية وأفقية مصممة لظروف العمل الميداني المستمر.',
                        },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <article
                            key={item.sector}
                            className="bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                          >
                            <div className="aspect-[16/9] bg-[#06294e] border-b border-[#d5e0ec] dark:border-slate-800 overflow-hidden">
                              <img
                                src={item.photo}
                                alt={item.title}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-6 space-y-2.5">
                              <div className="flex items-center gap-2 text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                                <Icon className="w-4 h-4 shrink-0" />
                                <span>{item.sector}</span>
                              </div>
                              <h3 className="text-lg font-black text-[#06294e] dark:text-white leading-snug">
                                {item.title}
                              </h3>
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                                {item.desc}
                              </p>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Competitive Advantages Grid */}
                <div className="pt-8 border-t border-[#d5e0ec] dark:border-slate-800/80 space-y-6">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                      لماذا يختارنا العملاء
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.advantagesTitle}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {advantagesList.map((adv, idx) => (
                      <div
                        key={`${adv.index}-${idx}`}
                        className="bg-white dark:bg-slate-900/70 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-5 space-y-2.5 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none"
                      >
                        <div className="text-xs font-mono font-black text-[#f37021]">
                          {adv.index}.
                        </div>
                        <h4 className="text-base font-black text-[#06294e] dark:text-white">
                          {adv.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {adv.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 6: UNIFIED SMART ENERGY CENTER (CALCULATOR + AI CONSULTANT) */}
          {activeSection === 'calculator' && (
            <section id="calculator" className="py-10 lg:py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <SmartEnergyWorkspace
                  snapshot={snapshot}
                  calcState={smartCalcState}
                  onChangeCalcState={setSmartCalcState}
                  activeTab={smartCenterTab}
                  onChangeTab={setSmartCenterTab}
                  consultationResult={smartConsultationResult}
                  onChangeConsultationResult={setSmartConsultationResult}
                  questionText={smartQuestionText}
                  onChangeQuestionText={setSmartQuestionText}
                  onSendWhatsApp={(msg) => openWhatsAppInquiry(msg)}
                  onJumpToCatalog={() => switchSection('products')}
                  variant="inline"
                  sectionTitle={
                    siteConfig.calculatorTitle ||
                    'مركز الطاقة الذكي — الحاسبة الهندسية والمستشار الذكي'
                  }
                  sectionSubtitle={siteConfig.calculatorSubtitle}
                />
              </div>
            </section>
          )}

          {/* SECTION 7: CONTACT, TWO OFFICES (AL-SAMOU & DURA) & SITE VISIT REQUEST */}
          {activeSection === 'contact' && (
            <section className="py-10 lg:py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-6 space-y-6">
                  <div className="space-y-3">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                      {siteConfig.contactTag}
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-[#06294e] dark:text-white">
                      {siteConfig.contactTitle}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {siteConfig.contactSubtitle}
                    </p>
                  </div>

                  {/* Two Company Offices (مكتب السموع & مكتب دورا - exclusively in Contact) */}
                  <div className="space-y-3">
                    <div className="text-xs font-black text-[#06294e] dark:text-slate-300">
                      {siteConfig.officesTitle || 'مكاتبنا ومراكز الخدمة'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {officesList.map((office) => (
                        <div
                          key={office.id}
                          className="bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none flex flex-col justify-between"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d] flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>فرع معتمد</span>
                              </span>
                            </div>
                            <div className="font-black text-[#06294e] dark:text-white text-base">
                              {office.name}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400">
                              {office.address}
                            </div>
                            {office.hours && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-[#f37021] shrink-0" />
                                <span>{office.hours}</span>
                              </div>
                            )}
                          </div>

                          <div className="pt-2">
                            <a
                              href={buildWhatsAppUrl(
                                office.phone || primaryPhone,
                                `السلام عليكم ${company.companyNameAr} (${office.name})، أود الاستفسار عن أنظمة الطاقة الشمسية.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap shadow-xs"
                            >
                              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>تواصل عبر واتساب</span>
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Contact Request Form */}
                <div className="lg:col-span-6 bg-white dark:bg-slate-900/90 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 sm:p-7 space-y-5 shadow-[0_4px_18px_-6px_rgba(6,41,78,0.06)] dark:shadow-none">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d] flex items-center gap-1.5">
                      <ClipboardCheck className="w-4 h-4" />
                      <span>نموذج طلب معاينة أو عرض سعر رسمي</span>
                    </div>
                    <h3 className="text-xl font-black text-[#06294e] dark:text-white">
                      أرسل بيانات مشروعك الآن
                    </h3>
                  </div>

                  <form onSubmit={handleVisitFormSubmit} className="space-y-3.5 text-xs sm:text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="visit-name"
                          className="block text-xs text-slate-700 dark:text-slate-300 font-semibold mb-1"
                        >
                          الاسم الكريم *
                        </label>
                        <input
                          id="visit-name"
                          type="text"
                          required
                          value={visitName}
                          onChange={(e) => setVisitName(e.target.value)}
                          placeholder="الاسم الكامل"
                          className="w-full bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-[#06294e] dark:focus:border-[#f37021]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="visit-phone"
                          className="block text-xs text-slate-700 dark:text-slate-300 font-semibold mb-1"
                        >
                          رقم هاتفك للتواصل *
                        </label>
                        <input
                          id="visit-phone"
                          type="tel"
                          required
                          dir="ltr"
                          value={visitPhone}
                          onChange={(e) => setVisitPhone(e.target.value)}
                          placeholder="059xxxxxxx"
                          className="w-full bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:border-[#06294e] dark:focus:border-[#f37021]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="visit-company"
                        className="block text-xs text-slate-700 dark:text-slate-300 font-semibold mb-1"
                      >
                        اسم المنشأة أو الموقع (اختياري)
                      </label>
                      <input
                        id="visit-company"
                        type="text"
                        value={visitCompany}
                        onChange={(e) => setVisitCompany(e.target.value)}
                        placeholder="منزل سكني، مصنع، مزرعة — المدينة أو البلدة"
                        className="w-full bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-[#06294e] dark:focus:border-[#f37021]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="visit-notes"
                        className="block text-xs text-slate-700 dark:text-slate-300 font-semibold mb-1"
                      >
                        تفاصيل الطلب أو الأحمال المطلوبة
                      </label>
                      <textarea
                        id="visit-notes"
                        rows={3}
                        value={visitNotes}
                        onChange={(e) => setVisitNotes(e.target.value)}
                        placeholder="مثال: أرغب بمنظومة 12kW هجينة مع بطاريات لمنزل أو منشأة في محافظة الخليل..."
                        className="w-full bg-[#f4f7fb] dark:bg-slate-950 border border-[#d5e0ec] dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-[#06294e] dark:focus:border-[#f37021]"
                      />
                    </div>

                    {visitFeedback && (
                      <div
                        className={`p-3 rounded-xl text-xs font-bold flex items-start gap-2 ${
                          visitFeedback.type === 'ok'
                            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-200'
                        }`}
                      >
                        {visitFeedback.type === 'ok' && (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{visitFeedback.text}</span>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <button
                        type="submit"
                        disabled={visitSubmitting}
                        className="flex-1 py-3 px-4 rounded-xl bg-[#f37021] hover:bg-[#d95d14] disabled:opacity-60 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition"
                      >
                        {visitSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>إرسال الطلب للفريق الهندسي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsAppInquiry(
                            [
                              `السلام عليكم، طلب معاينة عبر موقع ${company.companyNameAr}`,
                              visitName ? `الاسم: ${visitName}` : '',
                              visitPhone ? `الهاتف: ${visitPhone}` : '',
                              visitCompany ? `الموقع/المنشأة: ${visitCompany}` : '',
                              visitNotes ? `التفاصيل: ${visitNotes}` : '',
                            ]
                              .filter(Boolean)
                              .join('\n')
                          )
                        }
                        className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>إرسال واتساب</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </section>
          )}
        </main>

        {/* Branded Deep Navy Footer */}
        <footer className="border-t border-[#06294e] dark:border-slate-900 bg-[#06294e] dark:bg-slate-950 py-7 text-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-5 text-xs">
            <div className="flex flex-col sm:flex-row items-center gap-3.5 text-center sm:text-right">
              <RawafidLogo
                variant="header"
                width={76}
                height={50}
                customSrc={company.logoDataUrl || undefined}
              />
              <div className="space-y-1">
                <div className="font-bold text-white">
                  © {new Date().getFullYear()} {company.companyNameAr || COMPANY_INFO.nameAr}
                </div>
                <div className="text-[11px] text-slate-300">
                  {siteConfig.footerNote || 'الخليل — فلسطين · وكلاء Deye & Jinko المعتمدون'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              {SECTION_TABS.filter((t) => t.id !== 'home').map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchSection(tab.id)}
                  className={`transition ${
                    activeSection === tab.id
                      ? 'text-[#ff944d] font-bold'
                      : 'text-slate-300 hover:text-[#ff944d]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  openWhatsAppInquiry(
                    `السلام عليكم، أود التواصل مع ${company.companyNameAr} للاستفسار عن أنظمة الطاقة الشمسية.`
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 transition"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>تواصل عبر واتساب</span>
              </button>
              {!previewMode && (
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="text-white hover:text-[#ff944d] transition font-bold"
                >
                  بوابة الإدارة وفريق العمل
                </button>
              )}
            </div>
          </div>
        </footer>

        {/* Compact Floating Inquiry Bag Trigger */}
        {totalInquiryQty > 0 && !inquiryDrawerOpen && (
          <button
            type="button"
            onClick={() => setInquiryDrawerOpen(true)}
            className="fixed bottom-4 left-4 z-40 px-4 py-3 rounded-2xl bg-[#f37021] hover:bg-[#d95d14] text-white text-xs font-black shadow-2xl shadow-[#06294e]/30 flex items-center gap-2 transition"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>قائمة الاستفسار</span>
            <span className="font-mono tabular-nums bg-[#06294e] text-white px-2 py-0.5 rounded-lg">
              {totalInquiryQty}
            </span>
          </button>
        )}

        {/* Slide-Over Inquiry List Drawer */}
        <PublicInquiryDrawer
          open={inquiryDrawerOpen}
          onClose={() => setInquiryDrawerOpen(false)}
          items={inquiryItems}
          onUpdateQty={updateInquiryQty}
          onRemoveItem={removeInquiryItem}
          onClearItems={() => setInquiryItems([])}
          onSendWhatsApp={handleSendDrawerWhatsApp}
        />

        {/* Always-Accessible Floating Smart Energy Center Launcher & Side Panel */}
        <SmartEnergyCenter
          snapshot={snapshot}
          isOpen={smartCenterOpen}
          onOpen={() => setSmartCenterOpen(true)}
          onClose={() => setSmartCenterOpen(false)}
          calcState={smartCalcState}
          onChangeCalcState={setSmartCalcState}
          activeTab={smartCenterTab}
          onChangeTab={setSmartCenterTab}
          consultationResult={smartConsultationResult}
          onChangeConsultationResult={setSmartConsultationResult}
          questionText={smartQuestionText}
          onChangeQuestionText={setSmartQuestionText}
          onSendWhatsApp={(msg) => openWhatsAppInquiry(msg)}
          onJumpToCatalog={() => switchSection('products')}
        />

        {/* Staff & Management Login Modal */}
        {!previewMode && loginModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-[#06294e]/75 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="تسجيل دخول الإدارة وفريق العمل"
          >
            <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-[#d5e0ec] dark:border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5 text-center relative">
              <button
                type="button"
                onClick={() => setLoginModalOpen(false)}
                className="absolute top-4 left-4 p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#06294e] dark:hover:text-white hover:bg-[#f4f7fb] dark:hover:bg-slate-800 transition"
                aria-label="إغلاق نافذة تسجيل الدخول"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex justify-center pt-1">
                <div className="bg-white rounded-2xl p-2.5 border border-[#06294e]/20 shadow-md">
                  <RawafidLogo
                    variant="full"
                    width={132}
                    height={84}
                    customSrc={company.logoDataUrl || undefined}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-black text-[#06294e] dark:text-white flex items-center justify-center gap-2">
                  <Lock className="w-4 h-4 text-[#f37021]" />
                  <span>بوابة الإدارة وفريق العمل</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  الدخول إلى لوحة التحكم ونظام المحاسبة والعقود والمخازن مقتصر على الإدارة والأعضاء المخوّلين فقط.
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-200 text-xs font-bold text-right space-y-2.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
                    <div className="flex-1 leading-relaxed">{authError}</div>
                    <button
                      type="button"
                      onClick={clearAuthError}
                      className="text-red-600 dark:text-red-300 hover:text-red-900 dark:hover:text-white"
                      aria-label="إخفاء الخطأ"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {authError.includes('Authorized domains') && typeof window !== 'undefined' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-red-500/25">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(window.location.hostname);
                          setCopiedHost(true);
                          window.setTimeout(() => setCopiedHost(false), 2500);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-[#f4f7fb] dark:hover:bg-slate-800 border border-[#d5e0ec] dark:border-slate-700 text-[#06294e] dark:text-slate-100 text-[11px] font-bold flex items-center gap-1.5 transition"
                      >
                        {copiedHost ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#f37021]" />
                        )}
                        <span>
                          {copiedHost ? 'تم نسخ النطاق' : `نسخ النطاق (${window.location.hostname})`}
                        </span>
                      </button>
                      {firebaseConfig.projectId && (
                        <a
                          href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-[#f37021]/15 hover:bg-[#f37021]/25 border border-[#f37021]/40 text-[#d95d14] dark:text-[#ff944d] text-[11px] font-bold flex items-center gap-1.5 transition"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>فتح إعدادات Firebase Auth</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {unauthorizedUserEmail ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#f37021]/10 border border-[#f37021]/35 text-right space-y-2">
                    <div className="text-xs font-bold text-[#d95d14] dark:text-[#ff944d]">
                      الحساب غير مخوّل للدخول إلى لوحة الإدارة
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      تم تسجيل الدخول بالحساب{' '}
                      <span className="font-mono text-[#06294e] dark:text-white font-bold">
                        {unauthorizedUserEmail}
                      </span>
                      ، لكنه لا يمتلك صلاحية معتمدة بعد. يرجى الطلب من الإدارة تفعيل حسابك من قسم الصلاحيات، أو تسجيل الخروج والدخول بحساب إداري معتمد.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="w-full py-3 px-4 rounded-xl bg-[#f4f7fb] dark:bg-slate-800 hover:bg-[#e8eff7] dark:hover:bg-slate-700 border border-[#d5e0ec] dark:border-slate-700 text-[#06294e] dark:text-white font-bold text-sm flex items-center justify-center gap-2 transition"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>تسجيل الخروج / التبديل لحساب آخر</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void signInWithGoogle()}
                  className="w-full py-3 px-4 rounded-xl bg-[#f37021] hover:bg-[#d95d14] disabled:opacity-60 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#f37021]/20 transition"
                >
                  {isSigningIn ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>تسجيل الدخول عبر Google</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
