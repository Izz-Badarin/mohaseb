import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  BatteryCharging,
  Building2,
  CheckCircle2,
  Lock,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sun,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import { COMPANY_INFO } from '../mockData';
import { useAuth } from '../contexts/AuthContext';
import { useAppSettings } from '../contexts/SettingsContext';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { RawafidLogo } from './RawafidLogo';

const HERO_SOLAR_IMG = '/src/assets/images/rawafid_solar_hero_1795963600124.jpg';
const HYBRID_STORAGE_IMG = '/src/assets/images/rawafid_hybrid_storage_1795963600759.jpg';
const WIND_COMMERCIAL_IMG = '/src/assets/images/rawafid_wind_commercial_1795963600837.jpg';

interface PromoOffer {
  id: string;
  kicker: string;
  title: string;
  summary: string;
  highlights: string[];
  whatsappTopic: string;
}

const PROMO_OFFERS: PromoOffer[] = [
  {
    id: 'offer-home-hybrid',
    kicker: 'عرض سكني · تسليم مفتاح',
    title: 'منظومة منزلية هجينة 5 إلى 8 كيلوواط',
    summary:
      'حل متكامل للمنازل والفلل يجمع بين التوليد الشمسي العالي وتغطية الانقطاعات الكهربائية بسلاسة تامة.',
    highlights: [
      'عاكس هجين Deye كفاءة عالية',
      'ألواح Jinko أحادية البلورة ثنائية الوجه',
      'قواطع حماية DC/AC وهيكل ألومنيوم مؤكسد',
    ],
    whatsappTopic: 'عرض المنظومة المنزلية الهجينة (5-8 kW)',
  },
  {
    id: 'offer-lithium-storage',
    kicker: 'تخزين طاقة · LiFePO4',
    title: 'باقة بطاريات الليثيوم الذكية 16 كيلوواط/ساعة',
    summary:
      'تخزين آمن بعمر تشغيلي يتجاوز 6000 دورة شحن مع نظام إدارة BMS مدمج ومراقبة عبر التطبيق.',
    highlights: [
      'أمان حراري وكيميائي عالٍ LiFePO4',
      'توافق مباشر مع انفرترات Deye الهجينة',
      'إمكانية التوسعة المستقبلية بسهولة',
    ],
    whatsappTopic: 'باقة بطاريات الليثيوم 16 kWh',
  },
  {
    id: 'offer-commercial-agri',
    kicker: 'قطاعات أعمال · زراعي وتجاري',
    title: 'محطات شمسية للمصانع والمزارع 15 إلى 100 كيلوواط',
    summary:
      'تصميم هندسي مخصص لتخفيض فاتورة الكهرباء التجارية وتشغيل الآبار والمضخات الزراعية بكفاءة قصوى.',
    highlights: [
      'معاينة ميدانية ودراسة أحمال مجانية',
      'خيارات ربط ثلاثي الطور (3-Phase)',
      'عقود توريد وتركيب موثّقة وضمانات مصنعية',
    ],
    whatsappTopic: 'دراسة منظومة تجارية أو زراعية',
  },
  {
    id: 'offer-maintenance',
    kicker: 'خدمة ما بعد البيع · صيانة وقائية',
    title: 'عقود الصيانة الدورية والفحص الهندسي السنوي',
    summary:
      'حافظ على أعلى إنتاجية لمحطتك الشمسية عبر زيارات فحص ميدانية، تنظيف احترافي، وفحص الكوابل والقواطع.',
    highlights: [
      'تقرير فني لحالة الألواح والانفرتر والبطاريات',
      'أولوية الاستجابة لأعطال الطوارئ الميدانية',
      'متاح للمشاريع المنفذة من الروافد أو جهات أخرى',
    ],
    whatsappTopic: 'باقة الصيانة الدورية السنوية',
  },
];

interface PublicShowcaseLandingProps {
  unauthorizedUserEmail?: string | null;
}

export const PublicShowcaseLanding: React.FC<PublicShowcaseLandingProps> = ({
  unauthorizedUserEmail,
}) => {
  const { settings } = useAppSettings();
  const {
    isSigningIn,
    authError,
    signInWithGoogle,
    logout,
    clearAuthError,
  } = useAuth();

  const [loginModalOpen, setLoginModalOpen] = useState(
    Boolean(unauthorizedUserEmail || authError)
  );
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [storageImgFailed, setStorageImgFailed] = useState(false);
  const [windImgFailed, setWindImgFailed] = useState(false);

  const primaryPhone =
    settings.managers?.[0]?.phone || COMPANY_INFO.managers[0]?.phone || '0594345464';
  const managersList =
    settings.managers && settings.managers.length > 0
      ? settings.managers
      : COMPANY_INFO.managers;

  const openWhatsAppInquiry = (topic: string) => {
    const message = `السلام عليكم، أود الاستفسار عن: ${topic} — (${settings.companyNameAr || COMPANY_INFO.nameAr})`;
    window.open(buildWhatsAppUrl(primaryPhone, message), '_blank', 'noopener,noreferrer');
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Title */}
          <a
            href="#top"
            className="flex items-center gap-3 text-base sm:text-lg font-extrabold text-white whitespace-nowrap shrink-0"
          >
            <RawafidLogo
              variant="icon"
              width={48}
              height={34}
              customSrc={settings.logoDataUrl || undefined}
            />
            <span>{settings.companyNameAr || COMPANY_INFO.nameAr}</span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-300">
            <a
              href="#offers"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              العروض والإعلانات
            </a>
            <a
              href="#solutions"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الحلول الهندسية
            </a>
            <a
              href="#agencies"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الوكالات والضمان
            </a>
            <a
              href="#contact"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              تواصل معنا
            </a>
          </nav>

          {/* Zone 3: Single Primary Login Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-2 transition whitespace-nowrap shrink-0 shadow-md shadow-amber-500/15"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{unauthorizedUserEmail ? 'حالة الدخول' : 'تسجيل الدخول'}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Showcase */}
        <section className="border-b border-slate-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="text-xs sm:text-sm font-bold text-amber-400 flex flex-wrap items-center gap-2">
                <span>{settings.locationAr || COMPANY_INFO.locationAr}</span>
                <span aria-hidden="true">·</span>
                <span>{settings.agentsAr || COMPANY_INFO.agentsAr}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white leading-[1.22] text-balance">
                حلول الطاقة الشمسية والتخزين الذكي بمعايير هندسية موثوقة
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                نصمّم وننفّذ أنظمة الطاقة الشمسية الهجينة، بطاريات الليثيوم، ومحطات طاقة الرياح للمنازل والمصانع والمزارع مع ضمانات حقيقية موثّقة بعقود رسمية وخدمة صيانة مستمرة.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => openWhatsAppInquiry('طلب معاينة وعرض سعر لمنظومة طاقة')}
                  className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-black flex items-center gap-2 transition shadow-lg shadow-amber-500/20 whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>اطلب عرض سعر عبر واتساب</span>
                </button>
                <a
                  href="#offers"
                  className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-sm font-bold flex items-center gap-2 transition whitespace-nowrap"
                >
                  <span>استعرض العروض والإعلانات</span>
                  <ArrowUpLeft className="w-4 h-4 shrink-0" />
                </a>
              </div>

              <div className="pt-4 border-t border-slate-800/80 grid grid-cols-3 gap-4 text-right">
                <div>
                  <div className="text-xl sm:text-2xl font-black text-white tabular-nums">Deye</div>
                  <div className="text-xs text-slate-400 mt-0.5">انفرترات هجينة وبطاريات</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-black text-white tabular-nums">Jinko</div>
                  <div className="text-xs text-slate-400 mt-0.5">ألواح عالية الكفاءة</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-black text-amber-400 tabular-nums">24/7</div>
                  <div className="text-xs text-slate-400 mt-0.5">دعم وصيانة ميدانية</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 aspect-[16/9] shadow-2xl">
                {!heroImgFailed ? (
                  <img
                    src={HERO_SOLAR_IMG}
                    alt="تركيب ألواح طاقة شمسية حديثة من تنفيذ شركة الروافد"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-amber-950/30 p-8 text-center gap-3">
                    <Sun className="w-14 h-14 text-amber-400" />
                    <span className="text-sm font-bold text-slate-200">
                      الروافد لحلول الطاقة البديلة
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
        </section>

        {/* Promotional Ads & Seasonal Offers */}
        <section id="offers" className="py-16 lg:py-20 border-b border-slate-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-bold text-amber-400">
                  الإعلانات والعروض الترويجية
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  أحدث باقات وعروض الروافد للطاقة البديلة
                </h2>
                <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                  اختر الباقة المناسبة لاحتياج منزلك أو مشروعك، أو تواصل معنا مباشرة لتفصيل منظومة خاصة وفق استهلاكك الفعلي.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openWhatsAppInquiry('الاستفسار عن العروض الموسمية الحالية')}
                className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>تحدث مع فريق المبيعات</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {PROMO_OFFERS.map((offer) => (
                <article
                  key={offer.id}
                  className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 hover:border-amber-500/40 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-amber-400">{offer.kicker}</div>
                    <h3 className="text-xl font-black text-white leading-snug">{offer.title}</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">{offer.summary}</p>
                    <ul className="pt-2 space-y-2 text-xs sm:text-sm text-slate-300">
                      {offer.highlights.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-400">يشمل المعاينة والتركيب والضمان</span>
                    <button
                      type="button"
                      onClick={() => openWhatsAppInquiry(offer.whatsappTopic)}
                      className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/35 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>استفسر الآن</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Engineering Solutions Showcase */}
        <section id="solutions" className="py-16 lg:py-20 border-b border-slate-900 bg-slate-900/30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
            {/* Showcase Row 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-6">
                <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 aspect-[4/3]">
                  {!storageImgFailed ? (
                    <img
                      src={HYBRID_STORAGE_IMG}
                      alt="انفرترات هجينة وبطاريات تخزين ليثيوم"
                      referrerPolicy="no-referrer"
                      onError={() => setStorageImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 gap-3 text-slate-300">
                      <BatteryCharging className="w-12 h-12 text-amber-400" />
                      <span className="text-sm font-bold">أنظمة التخزين الهجينة</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="lg:col-span-6 space-y-4">
                <div className="text-xs font-bold text-sky-400 flex items-center gap-2">
                  <BatteryCharging className="w-4 h-4" />
                  <span>أنظمة الهجين وتخزين الطاقة</span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-white leading-snug">
                  استمرارية كهرباء بلا انقطاع وحماية ذكية للأحمال
                </h3>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  نركّب انفرترات هجينة مزوّدة ببطاريات LiFePO4 معتمدة مع قواطع حماية DC/AC ومؤرضات قياسية، لنضمن انتقالاً فورياً للطاقة عند انقطاع الشبكة وإدارة ذكية عبر الهاتف.
                </p>
                <div className="grid grid-cols-2 gap-4 pt-2 text-xs text-slate-300">
                  <div className="space-y-1">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>كفالات موثّقة</span>
                    </div>
                    <p className="text-slate-400">عقود رسمية تحفظ حقوق العميل وشروط الضمان</p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Wrench className="w-4 h-4 text-amber-400" />
                      <span>صيانة وفحص</span>
                    </div>
                    <p className="text-slate-400">متابعة هندسية دورية بعد التركيب والتشغيل</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Showcase Row 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-6 order-2 lg:order-1 space-y-4">
                <div className="text-xs font-bold text-amber-400 flex items-center gap-2">
                  <Wind className="w-4 h-4" />
                  <span>مشاريع تجارية، صناعية وطاقة رياح</span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-white leading-snug">
                  تغطية شاملة للمنشآت الصناعية والمزارع الكبرى
                </h3>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  من دراسة الجدوى وحساب الأحمال حتى التوريد والتركيب والربط، ننفذ محطات شمسية وتوربينات رياح هجينة تقلّص التكاليف التشغيلية وتمنح استقلالية طاقية عالية.
                </p>
                <div className="flex flex-wrap gap-6 pt-2 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-sky-400" />
                    <span>مصانع ومخازن تبريد</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span>مضخات آبار زراعية</span>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-6 order-1 lg:order-2">
                <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 aspect-[4/3]">
                  {!windImgFailed ? (
                    <img
                      src={WIND_COMMERCIAL_IMG}
                      alt="محطات طاقة شمسية تجارية وطاقة رياح"
                      referrerPolicy="no-referrer"
                      onError={() => setWindImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 gap-3 text-slate-300">
                      <Wind className="w-12 h-12 text-sky-400" />
                      <span className="text-sm font-bold">مشاريع الطاقة التجارية والرياح</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Agencies & Credibility */}
        <section id="agencies" className="py-14 border-b border-slate-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-2 max-w-xl">
              <div className="text-xs font-bold text-amber-400">الوكالات والاعتمادات</div>
              <h2 className="text-2xl font-black text-white">معدات أصلية من كبرى الشركات العالمية</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                نعمل مع علامات تجارية عالمية مجرّبة في ظروف المناخ المحلية، مع أرقام تسلسلية مسجّلة لضمان الكفالة الحقيقية.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6 text-center">
              {[
                { name: 'Deye', note: 'انفرترات هجينة وبطاريات' },
                { name: 'Jinko Solar', note: 'ألواح أحادية N-Type' },
                { name: 'LiFePO4', note: 'أنظمة تخزين ليثيوم' },
                { name: 'Wind Hybrid', note: 'توربينات رياح هجينة' },
              ].map((brand) => (
                <div
                  key={brand.name}
                  className="bg-slate-900/80 border border-slate-800 rounded-xl px-5 py-4"
                >
                  <div className="text-lg font-black text-white">{brand.name}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{brand.note}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Contact Section */}
        <section id="contact" className="py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-4">
              <div className="text-xs font-bold text-amber-400">تواصل معنا</div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                جاهزون لمعاينة موقعك وتقديم الاستشارة الهندسية
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                تواصل مع إدارة شركة الروافد لحجز موعد معاينة ميدانية أو طلب تسعيرة لمنظومة جديدة أو صيانة منظومة قائمة.
              </p>
              <div className="flex items-center gap-2 text-sm text-slate-300 pt-1">
                <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{settings.locationAr || COMPANY_INFO.locationAr}</span>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {managersList.map((mgr) => (
                <div
                  key={`${mgr.name}-${mgr.phone}`}
                  className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="font-bold text-white text-sm">{mgr.name}</div>
                  <div className="text-sm font-mono text-amber-400 tabular-nums">{mgr.phone}</div>
                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={`tel:${mgr.phone}`}
                      className="flex-1 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition"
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
                      className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>واتساب</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div>
            © {new Date().getFullYear()} {settings.companyNameAr || COMPANY_INFO.nameAr} — جميع الحقوق محفوظة
          </div>
          <button
            type="button"
            onClick={() => setLoginModalOpen(true)}
            className="text-slate-400 hover:text-amber-400 transition font-semibold"
          >
            بوابة الإدارة وفريق العمل
          </button>
        </div>
      </footer>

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
                  customSrc={settings.logoDataUrl || undefined}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white flex items-center justify-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>بوابة الإدارة وفريق العمل</span>
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                الدخول إلى نظام المحاسبة والعقود والمخازن مقتصر على الإدارة والأعضاء المخوّلين فقط.
              </p>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-bold text-right flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1">{authError}</div>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-red-300 hover:text-white"
                  aria-label="إخفاء الخطأ"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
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
