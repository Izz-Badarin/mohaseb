import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  BatteryCharging,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Copy,
  ExternalLink,
  Lock,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sun,
  UserCheck,
  Wind,
  X,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import heroSolarImg from '../assets/images/rawafid_solar_hero_1795963600124.jpg';
import hybridStorageImg from '../assets/images/rawafid_hybrid_storage_1795963600759.jpg';
import windCommercialImg from '../assets/images/rawafid_wind_commercial_1795963600837.jpg';
import { COMPANY_INFO } from '../mockData';
import { useAuth } from '../contexts/AuthContext';
import {
  getDefaultPublicShowcaseSnapshot,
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
import { PublicBomCalculator } from './public/PublicBomCalculator';
import { PublicCatalogSection } from './public/PublicCatalogSection';
import { PublicInquiryDrawer, PublicInquiryItem } from './public/PublicInquiryDrawer';

const HERO_SOLAR_IMG = heroSolarImg;
const HYBRID_STORAGE_IMG = hybridStorageImg;
const WIND_COMMERCIAL_IMG = windCommercialImg;

const PROJECT_STATUS_LABELS: Record<PublicProjectShowcaseItem['status'], string> = {
  survey: 'معاينة ودراسة هندسية',
  quotation: 'اعتماد التصميم الهندسي',
  active: 'قيد التنفيذ الميداني',
  installed: 'منفّذ ومشغّل بالكامل',
  warranty: 'تحت الكفالة والمتابعة',
};

const COMPETITIVE_ADVANTAGES = [
  {
    index: '01',
    title: 'وكالات عالمية معتمدة',
    desc: 'موزعون ووكلاء لألواح Jinko Solar وعواكس وبطاريات Deye الأصلية بأرقام تسلسلية مسجّلة.',
  },
  {
    index: '02',
    title: 'إشراف هندسي مباشر',
    desc: 'دراسة أحمال وحساب زوايا الميل والتأريض بإشراف مباشر من م. مالك حريبات وم. عز الدين بدارين.',
  },
  {
    index: '03',
    title: 'عقود رسمية وضمانات واضحة',
    desc: 'كل مشروع موثّق بعقد توريد وتركيب يحدد جدول المعدات، مدة الكفالة، ومواعيد الصيانة.',
  },
  {
    index: '04',
    title: 'مخزون فعلي وخدمة ما بعد البيع',
    desc: 'توافر القطع والبطاريات وقواطع الحماية في مستودعاتنا بالخليل يضمن سرعة التنفيذ والاستجابة.',
  },
];

interface PublicShowcaseLandingProps {
  unauthorizedUserEmail?: string | null;
}

export const PublicShowcaseLanding: React.FC<PublicShowcaseLandingProps> = ({
  unauthorizedUserEmail,
}) => {
  const {
    isSigningIn,
    authError,
    signInWithGoogle,
    logout,
    clearAuthError,
  } = useAuth();

  const [snapshot, setSnapshot] = useState<PublicShowcaseSnapshot>(() =>
    getDefaultPublicShowcaseSnapshot()
  );
  const [loginModalOpen, setLoginModalOpen] = useState(
    Boolean(unauthorizedUserEmail || authError)
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'سكني' | 'تجاري' | 'زراعي'>('all');

  const [inquiryItems, setInquiryItems] = useState<PublicInquiryItem[]>([]);
  const [inquiryDrawerOpen, setInquiryDrawerOpen] = useState(false);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [storageImgFailed, setStorageImgFailed] = useState(false);
  const [windImgFailed, setWindImgFailed] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);

  // Contact / Site Visit Form State
  const [visitName, setVisitName] = useState('');
  const [visitCompany, setVisitCompany] = useState('');
  const [visitPhone, setVisitPhone] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [visitSubmitting, setVisitSubmitting] = useState(false);
  const [visitFeedback, setVisitFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    const unsub = subscribePublicShowcase((nextSnapshot) => {
      setSnapshot(nextSnapshot);
    });
    return () => unsub();
  }, []);

  // Keep SEO Title, Canonical URL & Structured JSON-LD synced with company info
  useEffect(() => {
    const companyName = snapshot.company.companyNameAr || COMPANY_INFO.nameAr;
    document.title = `${companyName} — أنظمة الطاقة الشمسية والتخزين الذكي`;

    const canonicalHref = window.location.origin + window.location.pathname;
    let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.rel = 'canonical';
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalHref;
  }, [snapshot.company.companyNameAr]);

  const company = snapshot.company;
  const managersList =
    company.managers && company.managers.length > 0 ? company.managers : COMPANY_INFO.managers;
  const primaryPhone = managersList[0]?.phone || '0594345464';

  const openWhatsAppInquiry = (messageBody: string) => {
    const href = buildWhatsAppUrl(primaryPhone, messageBody);
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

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

  const addBomToInquiry = (title: string, summary: string) => {
    const bomId = `bom-${Date.now()}`;
    setInquiryItems((prev) => [
      ...prev,
      {
        id: bomId,
        title,
        subtitle: summary.replace(/\n/g, ' · '),
        qty: 1,
      },
    ]);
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

  const filteredSystems = useMemo(() => {
    if (audienceFilter === 'all') return snapshot.solarSystems;
    return snapshot.solarSystems.filter((s) => s.targetAudience === audienceFilter);
  }, [snapshot.solarSystems, audienceFilter]);

  const availableProductsCount = useMemo(
    () => snapshot.products.filter((p) => p.stockStatus !== 'on_order').length,
    [snapshot.products]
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
        text: `تم تسجيل طلبك بنجاح! سيتواصل معك ${managersList[0]?.name || 'فريق الروافد'} في أقرب وقت.`,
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

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Strict 3-Zone Sticky Header (h-16 / 64px) */}
      <header className="sticky top-0 z-40 bg-slate-950/92 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Brand Title */}
          <a
            href="#top"
            className="flex items-center gap-2.5 text-sm sm:text-base font-extrabold text-white whitespace-nowrap shrink-0"
          >
            <RawafidLogo
              variant="icon"
              width={44}
              height={32}
              customSrc={company.logoDataUrl || undefined}
            />
            <span>{company.companyNameAr || COMPANY_INFO.nameAr}</span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-300"
          >
            <a
              href="#services"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الخدمات
            </a>
            <a
              href="#systems"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الأنظمة
            </a>
            <a
              href="#products"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              المنتجات
            </a>
            <a
              href="#projects"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              المشاريع
            </a>
            <a
              href="#calculator"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الحاسبة
            </a>
          </nav>

          {/* Zone 3: Single Primary Login CTA + Mobile Menu Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-2 transition whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{unauthorizedUserEmail ? 'حالة الدخول' : 'تسجيل الدخول'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="md:hidden p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:text-white"
              aria-label="فتح قائمة التنقل"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-slate-800 bg-slate-950 px-4 py-3 flex flex-wrap gap-2 text-xs font-bold">
            {[
              { href: '#services', label: 'الخدمات' },
              { href: '#systems', label: 'الأنظمة' },
              { href: '#products', label: 'المنتجات' },
              { href: '#projects', label: 'المشاريع' },
              { href: '#calculator', label: 'الحاسبة' },
              { href: '#contact', label: 'تواصل معنا' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2 rounded-lg bg-slate-900 text-slate-200 hover:text-amber-400"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* 1. Hero Section */}
        <section className="border-b border-slate-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <div className="text-xs sm:text-sm font-bold text-amber-400 flex flex-wrap items-center gap-2">
                  <span>{company.locationAr || COMPANY_INFO.locationAr}</span>
                  <span aria-hidden="true">·</span>
                  <span>{company.agentsAr || COMPANY_INFO.agentsAr}</span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white leading-[1.2] text-balance">
                  حلول الطاقة الشمسية والتخزين الذكي بمعايير هندسية موثوقة
                </h1>

                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                  بإشراف {managersList.map((m) => m.name).join(' و')} — نصمّم ونورّد وننفّذ أنظمة الطاقة الشمسية الهجينة، بطاريات LiFePO4، ومحطات الرياح للمنازل والمصانع والمزارع بكفالات حقيقية موثّقة بعقود رسمية.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#contact"
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-black flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>اطلب معاينة وعرض سعر</span>
                  </a>
                  <a
                    href="#products"
                    className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-sm font-bold flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <span>تصفح المنتجات والمخزون</span>
                    <ArrowUpLeft className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 aspect-[16/9] lg:h-full lg:aspect-auto min-h-[260px] shadow-2xl">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_SOLAR_IMG}
                      alt="تركيب ألواح طاقة شمسية حديثة من تنفيذ شركة الروافد"
                      loading="eager"
                      fetchPriority="high"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-amber-950/30 p-8 text-center gap-3">
                      <Sun className="w-14 h-14 text-amber-400" />
                      <span className="text-sm font-bold text-slate-200">
                        {company.companyNameAr || COMPANY_INFO.nameAr}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent pointer-events-none" />
                  <div className="absolute bottom-4 right-4 left-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
                    <span className="font-bold">تنفيذ هندسي معتمد · الخليل وكافة المحافظات</span>
                    <span className="text-amber-300 font-semibold">Solar · Hybrid · Storage</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width 4-Metric Trust Strip Driven by Live Data */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-800/80">
              <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl p-4 sm:p-5">
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                  {availableProductsCount}+
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  صنف ومعدّة متوفرة بالمستودع
                </div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl p-4 sm:p-5">
                <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono tabular-nums">
                  {snapshot.solarSystems.length}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  باقات وأنظمة طاقة معتمدة
                </div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl p-4 sm:p-5">
                <div className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                  {snapshot.projects.length > 0 ? snapshot.projects.length : '100%'}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  {snapshot.projects.length > 0
                    ? 'مشاريع منشورة في السجل الحي'
                    : 'إشراف هندسي وعقود موثّقة'}
                </div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl p-4 sm:p-5">
                <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono tabular-nums">
                  25 سنة
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  ضمان إنتاج الألواح الشمسية
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Core Engineering Services & Visual Showcases */}
        <section id="services" className="py-16 lg:py-20 border-b border-slate-900 bg-slate-900/30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-bold text-amber-400">خدماتنا الهندسية المتخصصة</div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  منظومة متكاملة من الدراسة الهندسية وحتى الصيانة الدورية
                </h2>
                <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                  ندمج خبرة التصميم الكهربائي مع معدات Deye وJinko الأصلية لضمان أعلى عائد طاقي وأمان تشغيلي طويل الأمد.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  openWhatsAppInquiry(
                    `السلام عليكم، أود حجز استشارة هندسية مع ${company.companyNameAr}`
                  )
                }
                className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>استشارة هندسية عبر واتساب</span>
              </button>
            </div>

            {/* Asymmetric Bento Services Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-6 bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between">
                <div className="aspect-[4/3] bg-slate-950 overflow-hidden">
                  {!storageImgFailed ? (
                    <img
                      src={HYBRID_STORAGE_IMG}
                      alt="انفرترات Deye الهجينة وبطاريات الليثيوم"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setStorageImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 gap-3 text-slate-300">
                      <BatteryCharging className="w-12 h-12 text-amber-400" />
                      <span className="text-sm font-bold">أنظمة الهجين والتخزين</span>
                    </div>
                  )}
                </div>
                <div className="p-6 space-y-2">
                  <div className="text-xs font-bold text-amber-400">01. الأنظمة الهجينة وتخزين الليثيوم</div>
                  <h3 className="text-xl font-black text-white">
                    استمرارية كهرباء بلا انقطاع بأنظمة Deye & LiFePO4
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    انفرترات هجينة أحادية وثلاثية الطور (5kW – 50kW) مع بطاريات ليثيوم عالية الأمان وتحول UPS فوري مع مراقبة كاملة عبر التطبيق.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 gap-6">
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
                  <div className="sm:col-span-5 aspect-[4/3] sm:aspect-auto bg-slate-950 overflow-hidden">
                    {!windImgFailed ? (
                      <img
                        src={WIND_COMMERCIAL_IMG}
                        alt="مشاريع طاقة شمسية للمصانع والمزارع وطاقة الرياح"
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setWindImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-6">
                        <Wind className="w-10 h-10 text-amber-400" />
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-center space-y-2">
                    <div className="text-xs font-bold text-amber-400">
                      02. المصانع والمزارع وطاقة الرياح
                    </div>
                    <h3 className="text-lg font-black text-white">
                      محطات تجارية ومضخات آبار وتوربينات رياح هجينة
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      تقليص فاتورة الكهرباء التجارية وتشغيل الغواطس الزراعية بثبات مع حلول الرياح العمودية والأفقية للمواقع المفتوحة.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-2">
                    <div className="text-xs font-bold text-amber-400">03. هياكل وحماية قياسية</div>
                    <h3 className="text-base font-black text-white">تثبيت مؤكسد وحماية DC/AC</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      هياكل ألومنيوم وحديد مجلفن على الساخن مع مانعات صواعق SPD وتأريض نحاسي معتمد.
                    </p>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-2">
                    <div className="text-xs font-bold text-amber-400">04. عقود وصيانة دورية</div>
                    <h3 className="text-base font-black text-white">ضمانات وفحص ميداني سنوي</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      زيارات فحص وتنظيف ومعايرة الألواح والبطاريات بعقود صيانة موثّقة واستجابة سريعة للأعطال.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Authorized Agencies Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
              {[
                { name: 'Deye', note: 'انفرترات هجينة وبطاريات' },
                { name: 'Jinko Solar', note: 'ألواح N-Type 585W – 720W' },
                { name: 'LiFePO4 BESS', note: 'تخزين 6000 دورة شحن' },
                { name: 'Wind Hybrid', note: 'توربينات رياح هجينة' },
              ].map((brand) => (
                <div
                  key={brand.name}
                  className="bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-4 text-center"
                >
                  <div className="text-base sm:text-lg font-black text-white">{brand.name}</div>
                  <div className="text-xs text-slate-400 mt-1">{brand.note}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Live Solar System Packages (Synced from ERP solarSystems) */}
        <section id="systems" className="py-16 lg:py-20 border-b border-slate-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-bold text-amber-400">
                  عروض الأنظمة والباقات المعتمدة
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  منظومات شمسية وهجينة متكاملة وجاهزة للتنفيذ
                </h2>
                <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                  مواصفات وباقات هندسية محدّثة مباشرة من نظام الشركة، شاملة المعاينة والتركيب والكفالات المعتمدة بدون أي أسعار معلنة.
                </p>
              </div>

              {/* Interactive Audience Filter */}
              <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl self-start md:self-auto">
                {(['all', 'سكني', 'تجاري', 'زراعي'] as const).map((aud) => (
                  <button
                    key={aud}
                    type="button"
                    onClick={() => setAudienceFilter(aud)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 ${
                      audienceFilter === aud
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {aud === 'all' ? 'الكل' : aud}
                  </button>
                ))}
              </div>
            </div>

            {filteredSystems.length === 0 ? (
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
                لا توجد باقات مصنّفة تحت هذا التبويب حالياً — تواصل معنا لتفصيل منظومة خاصة لاحتياجك.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredSystems.map((sys) => (
                  <article
                    key={sys.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 hover:border-amber-500/40 transition-colors"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-bold text-amber-400">
                          {sys.targetAudience} · قدرة {sys.capacityKW} kW
                        </span>
                        <span className="text-emerald-400 font-semibold flex items-center gap-1 whitespace-nowrap">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>ضمان {sys.warrantyYears} سنة</span>
                        </span>
                      </div>

                      <h3 className="text-xl font-black text-white leading-snug">{sys.name}</h3>
                      <p className="text-sm text-slate-300 leading-relaxed">{sys.description}</p>

                      {sys.components.length > 0 && (
                        <ul className="pt-3 border-t border-slate-800/80 space-y-2 text-xs sm:text-sm text-slate-300">
                          {sys.components.map((comp, idx) => (
                            <li key={`${sys.id}-c-${idx}`} className="flex items-start gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{comp}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[11px] text-slate-400 block">التسعير والاعتماد</span>
                        <span className="text-sm font-bold text-amber-400">
                          عرض سعر هندسي حسب المعاينة
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => addSystemToInquiry(sys)}
                          className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition whitespace-nowrap"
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
                          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 transition whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>اطلب عرض سعر</span>
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 4. Live Warehouse Products Catalog */}
        <PublicCatalogSection
          products={snapshot.products}
          inquiryIds={inquiryIds}
          inquiryCount={totalInquiryQty}
          onAddToInquiry={addProductToInquiry}
          onOpenInquiryDrawer={() => setInquiryDrawerOpen(true)}
        />

        {/* 5. Executed Projects & Competitive Advantages */}
        <section id="projects" className="py-16 lg:py-20 border-b border-slate-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
            {/* Projects Sub-block */}
            <div className="space-y-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-2 max-w-2xl">
                  <div className="text-xs font-bold text-amber-400">
                    سجل الأعمال والمشاريع الهندسية
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white">
                    مشاريع منفّذة وقطاعات نخدمها بكفاءة
                  </h2>
                  <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                    نعرض ملخص المشاريع الهندسية الموثّقة من نظام الشركة مع الحفاظ التام على خصوصية بيانات العملاء والمعلومات المالية.
                  </p>
                </div>
              </div>

              {snapshot.projects.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {snapshot.projects.slice(0, 6).map((proj) => (
                    <article
                      key={proj.id}
                      className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between"
                    >
                      {proj.sitePhotos.length > 0 && (
                        <div className="aspect-[16/9] bg-slate-950 border-b border-slate-800 overflow-hidden">
                          <img
                            src={proj.sitePhotos[0]}
                            alt={proj.projectName}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="p-5 sm:p-6 space-y-3 flex-1 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-amber-400">
                            {PROJECT_STATUS_LABELS[proj.status]}
                            {proj.startDate ? ` · ${proj.startDate}` : ''}
                          </div>
                          <h3 className="text-lg font-black text-white leading-snug">
                            {proj.projectName}
                          </h3>
                          {proj.summary && (
                            <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                              {proj.summary}
                            </p>
                          )}
                        </div>

                        <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs text-slate-300">
                          {proj.equipmentHighlights.length > 0 && (
                            <div className="text-slate-300 leading-relaxed">
                              <span className="text-slate-400">المكونات: </span>
                              {proj.equipmentHighlights.slice(0, 3).join(' · ')}
                            </div>
                          )}
                          {proj.assignedEngineer && (
                            <div className="flex items-center gap-1.5 text-slate-400">
                              <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span>المهندس المشرف: {proj.assignedEngineer}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[
                    {
                      icon: Sun,
                      sector: 'القطاع السكني والفلل',
                      title: 'أنظمة هجينة 5kW – 15kW للمنازل الحديثة',
                      desc: 'تغطية الأحمال المنزلية والمكيفات مع بطاريات LiFePO4 لتجاوز انقطاعات الكهرباء بهدوء تام.',
                    },
                    {
                      icon: Building2,
                      sector: 'القطاع التجاري والصناعي',
                      title: 'محطات ثلاثية الطور للمصانع ومخازن التبريد',
                      desc: 'أنظمة 25kW – 100kW+ مع موازنة الأحمال وتقليص الفاتورة الشهرية بأعلى عائد استثماري.',
                    },
                    {
                      icon: Compass,
                      sector: 'القطاع الزراعي والمناطق المفتوحة',
                      title: 'تشغيل الآبار الزراعية والطاقة الهجينة بالرياح',
                      desc: 'عواكس ضخ VFD وتوربينات رياح عمودية وأفقية مصممة لظروف العمل الميداني المستمر.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <article
                        key={item.sector}
                        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-3"
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.sector}</span>
                        </div>
                        <h3 className="text-lg font-black text-white leading-snug">{item.title}</h3>
                        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                          {item.desc}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Competitive Advantages Grid */}
            <div className="pt-8 border-t border-slate-800/80 space-y-6">
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-400">لماذا يختارنا العملاء</div>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  نقاط القوة والمزايا التنافسية لشركة الروافد
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {COMPETITIVE_ADVANTAGES.map((adv) => (
                  <div
                    key={adv.index}
                    className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-2.5"
                  >
                    <div className="text-xs font-mono font-black text-amber-400">{adv.index}.</div>
                    <h4 className="text-base font-black text-white">{adv.title}</h4>
                    <p className="text-xs text-slate-400 leading-relaxed">{adv.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 6. Interactive Solar BOM Calculator */}
        <PublicBomCalculator
          onSendBomWhatsApp={(summaryText) =>
            openWhatsAppInquiry(
              `السلام عليكم، أرجو اعتماد جدول الكميات التالي من حاسبة ${company.companyNameAr}:\n\n${summaryText}`
            )
          }
          onAddBomToInquiry={addBomToInquiry}
        />

        {/* 7. Engineering Leadership & Site Visit Request Form */}
        <section id="contact" className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Leadership & Direct Calls */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <div className="text-xs font-bold text-amber-400">القيادة والإشراف الهندسي</div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  تواصل مباشر مع إدارة ومهندسي شركة الروافد
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  احجز موعد معاينة ميدانية لموقعك أو استشر فريقنا الهندسي لاختيار السعة والبطاريات الأنسب لاستهلاكك الفعلي.
                </p>
                <div className="flex items-center gap-2 text-sm text-slate-300 pt-1">
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{company.locationAr || COMPANY_INFO.locationAr}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {managersList.map((mgr) => (
                  <div
                    key={`${mgr.name}-${mgr.phone}`}
                    className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3"
                  >
                    <div className="text-xs font-semibold text-amber-400">إدارة وإشراف هندسي</div>
                    <div className="font-black text-white text-base">{mgr.name}</div>
                    <div className="text-sm font-mono text-slate-300 tabular-nums">{mgr.phone}</div>
                    <div className="flex items-center gap-2 pt-1">
                      <a
                        href={`tel:${mgr.phone}`}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>اتصال</span>
                      </a>
                      <a
                        href={buildWhatsAppUrl(
                          mgr.phone,
                          `السلام عليكم ${mgr.name}، أود الاستفسار عن أنظمة الطاقة الشمسية من شركة الروافد.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>واتساب</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Lead Capture / Consultation Form */}
            <div className="lg:col-span-6 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-7 space-y-5">
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4" />
                  <span>نموذج طلب معاينة أو عرض سعر رسمي</span>
                </div>
                <h3 className="text-xl font-black text-white">أرسل بيانات مشروعك الآن</h3>
              </div>

              <form onSubmit={handleVisitFormSubmit} className="space-y-3.5 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="visit-name" className="block text-xs text-slate-300 font-semibold mb-1">
                      الاسم الكريم *
                    </label>
                    <input
                      id="visit-name"
                      type="text"
                      required
                      value={visitName}
                      onChange={(e) => setVisitName(e.target.value)}
                      placeholder="الاسم الكامل"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="visit-phone" className="block text-xs text-slate-300 font-semibold mb-1">
                      رقم الهاتف *
                    </label>
                    <input
                      id="visit-phone"
                      type="tel"
                      required
                      dir="ltr"
                      value={visitPhone}
                      onChange={(e) => setVisitPhone(e.target.value)}
                      placeholder="059xxxxxxx"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="visit-company" className="block text-xs text-slate-300 font-semibold mb-1">
                    اسم المنشأة أو الموقع (اختياري)
                  </label>
                  <input
                    id="visit-company"
                    type="text"
                    value={visitCompany}
                    onChange={(e) => setVisitCompany(e.target.value)}
                    placeholder="منزل سكني، مصنع، مزرعة — المدينة"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label htmlFor="visit-notes" className="block text-xs text-slate-300 font-semibold mb-1">
                    تفاصيل الطلب أو الأحمال المطلوبة
                  </label>
                  <textarea
                    id="visit-notes"
                    rows={3}
                    value={visitNotes}
                    onChange={(e) => setVisitNotes(e.target.value)}
                    placeholder="مثال: أرغب بمنظومة 12kW هجينة مع بطاريات لمنزل في الخليل..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>

                {visitFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold flex items-start gap-2 ${
                      visitFeedback.type === 'ok'
                        ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                        : 'bg-red-500/15 border border-red-500/40 text-red-200'
                    }`}
                  >
                    {visitFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                    <span>{visitFeedback.text}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={visitSubmitting}
                    className="flex-1 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition"
                  >
                    {visitSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>إرسال الطلب للمهندسين</span>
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
                    className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>إرسال واتساب</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-7">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div>
            © {new Date().getFullYear()} {company.companyNameAr || COMPANY_INFO.nameAr} —{' '}
            {company.locationAr || COMPANY_INFO.locationAr}
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#services" className="hover:text-amber-400 transition">
              الخدمات
            </a>
            <a href="#systems" className="hover:text-amber-400 transition">
              عروض الأنظمة
            </a>
            <a href="#products" className="hover:text-amber-400 transition">
              معرض المنتجات
            </a>
            <a href="#calculator" className="hover:text-amber-400 transition">
              الحاسبة الهندسية
            </a>
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="text-slate-300 hover:text-amber-400 transition font-bold"
            >
              بوابة الإدارة وفريق العمل
            </button>
          </div>
        </div>
      </footer>

      {/* Compact Floating Inquiry Bag Trigger (appears only when visitor adds items) */}
      {totalInquiryQty > 0 && !inquiryDrawerOpen && (
        <button
          type="button"
          onClick={() => setInquiryDrawerOpen(true)}
          className="fixed bottom-4 left-4 z-40 px-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-2xl shadow-amber-500/25 flex items-center gap-2 transition"
        >
          <ShoppingBag className="w-4 h-4 shrink-0" />
          <span>قائمة الاستفسار</span>
          <span className="font-mono tabular-nums bg-slate-950 text-amber-400 px-2 py-0.5 rounded-lg">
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

      {/* Staff & Management Login Modal */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تسجيل دخول الإدارة وفريق العمل"
        >
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5 text-center relative">
            <button
              type="button"
              onClick={() => setLoginModalOpen(false)}
              className="absolute top-4 left-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              aria-label="إغلاق نافذة تسجيل الدخول"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex justify-center pt-1">
              <div className="bg-white rounded-2xl p-2.5 border border-amber-500/30 shadow-md">
                <RawafidLogo
                  variant="full"
                  width={116}
                  height={76}
                  customSrc={company.logoDataUrl || undefined}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white flex items-center justify-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>بوابة الإدارة وفريق العمل</span>
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                الدخول إلى لوحة التحكم ونظام المحاسبة والعقود والمخازن مقتصر على الإدارة والأعضاء المخوّلين فقط.
              </p>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-bold text-right space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="flex-1 leading-relaxed">{authError}</div>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="text-red-300 hover:text-white"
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
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-[11px] font-bold flex items-center gap-1.5 transition"
                    >
                      {copiedHost ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3 text-amber-400" />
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
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition"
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
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 text-right space-y-2">
                  <div className="text-xs font-bold text-amber-300">
                    الحساب غير مخوّل للدخول إلى لوحة الإدارة
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    تم تسجيل الدخول بالحساب{' '}
                    <span className="font-mono text-white font-bold">{unauthorizedUserEmail}</span>، لكنه لا يمتلك صلاحية معتمدة بعد. يرجى الطلب من الإدارة تفعيل حسابك من قسم الصلاحيات، أو تسجيل الخروج والدخول بحساب إداري معتمد.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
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
                className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition"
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
  );
};
