import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { formatFirestoreErrorAr, stripUndefinedDeep } from './firestoreErp';
import { recordFirebaseSyncStatus, recordFirebaseWrite } from './firebaseTelemetry';
import { putPendingFirestoreWrite, removePendingWritesForPath } from './pendingFirestoreWrites';
import {
  COMPANY_INFO,
  initialProducts,
  initialSolarSystems,
} from '../mockData';
import {
  AppSettings,
  Product,
  Project,
  PublicCertificationConfig,
  PublicCompanyInfo,
  PublicFaqConfig,
  PublicInquiryPayload,
  PublicInquiryStatus,
  PublicOfficeConfig,
  PublicProductItem,
  PublicProjectShowcaseItem,
  PublicShowcaseSnapshot,
  PublicSiteConfig,
  PublicSolarSystemItem,
  PublicStatConfig,
  PublicTestimonialConfig,
  PublicValueConfig,
  SolarSystemPackage,
} from '../types';
import { DEFAULT_APP_SETTINGS } from '../utils/settings';
import { getCategoryFallbackImage } from '../utils/productThumbnails';
import { isSvgFallbackImage, sanitizeImageUrl } from '../utils/imageCompress';

const PUBLIC_WORKSPACE_ID = 'rawafid-main';
const MAX_SNAPSHOT_BYTES = 650_000;

export const DEFAULT_INQUIRY_RECIPIENT_EMAILS = [
  'eng.izzbadarin@gmail.com',
  'p8440@ppu.edu.ps',
];

const resolveOfficeDeptLabel = (phone: string, idx: number) => {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.includes('0599973304')) return 'قسم المشاريع والخدمة الهندسية';
  if (digits.includes('0594345464')) return 'قسم الهندسة والمبيعات';
  return `قسم الاستشارات والمشاريع ${idx + 1}`;
};

const hasLegacyPhoneOrOfficeMention = (text: string) =>
  /0599973304|0594345464|مكتب دورا|مكتب السموع|مكتبا دورا|السموع ودورا|دورا والسموع/i.test(
    text
  );

const LEGACY_HERO_TITLE = 'حلول الطاقة الشمسية والتخزين الذكي بمعايير هندسية موثوقة';
const LEGACY_HERO_SUBTITLE_PREFIX = 'نصمّم ونورّد وننفّذ أنظمة الطاقة الشمسية الهجينة';
const LEGACY_CONTACT_TITLE = 'تواصل مباشر مع إدارة ومهندسي شركة الروافد';
const LEGACY_SVC1_TITLE = 'استمرارية كهرباء بلا انقطاع بأنظمة Deye & LiFePO4';

interface PublicDocMeta {
  ownerId: string;
  createdAt: Timestamp;
}

let cachedPublicMeta: PublicDocMeta | null = null;

function sanitizeProductForPublic(
  product: Product,
  allowInlineImage: boolean,
  outOfStockIds?: Set<string>
): PublicProductItem {
  const qty = Number(product.stockQty) || 0;
  const minLimit = Number(product.minLimit) || 0;
  const isMarkedOutOfStock = outOfStockIds?.has(String(product.id || '')) ?? false;
  const explicitAvailability = product.stockAvailability;
  const stockStatus: PublicProductItem['stockStatus'] = isMarkedOutOfStock
    ? 'out_of_stock'
    : explicitAvailability === 'غير متوفر'
      ? 'out_of_stock'
      : explicitAvailability === 'طلب مسبق'
        ? 'on_order'
        : explicitAvailability === 'متوفر'
          ? qty > 0 && qty <= minLimit
            ? 'low'
            : 'available'
          : qty <= 0
            ? 'on_order'
            : qty <= minLimit
              ? 'low'
              : 'available';

  const resolvedAvailability: Product['stockAvailability'] = isMarkedOutOfStock
    ? 'غير متوفر'
    : explicitAvailability ||
      (stockStatus === 'out_of_stock'
        ? 'غير متوفر'
        : stockStatus === 'on_order'
          ? 'طلب مسبق'
          : 'متوفر');

  const fallbackImg = getCategoryFallbackImage(
    product.category,
    product.model || product.brand || product.name
  );
  const rawImg = sanitizeImageUrl(product.imageUrl, 60_000);
  const isDataUri = rawImg.startsWith('data:image/');
  const safeImageUrl = !rawImg
    ? fallbackImg
    : isDataUri && !allowInlineImage
      ? fallbackImg
      : rawImg;

  const rawThumb = sanitizeImageUrl(product.thumbnailUrl, 45_000);
  const safeThumb =
    rawThumb && (!rawThumb.startsWith('data:image/') || allowInlineImage)
      ? rawThumb
      : undefined;

  const rawGallery = Array.isArray(product.galleryImages)
    ? product.galleryImages
        .map((url) => sanitizeImageUrl(url, 60_000))
        .filter((url) => Boolean(url) && !isSvgFallbackImage(url))
        .filter((url) => allowInlineImage || !url.startsWith('data:image/'))
        .slice(0, 6)
    : [];

  const validConnectionType =
    product.connectionType &&
    (['أون-جريد', 'أوف-جريد', 'هجين'] as const).includes(product.connectionType)
      ? product.connectionType
      : undefined;

  return {
    id: String(product.id || '').slice(0, 80),
    name: String(product.name || '').slice(0, 180),
    category: product.category,
    brand: String(product.brand || '').slice(0, 80),
    model: String(product.model || '').slice(0, 100),
    ...(validConnectionType ? { connectionType: validConnectionType } : {}),
    stockAvailability: resolvedAvailability,
    specs: product.specs ? String(product.specs).slice(0, 320) : undefined,
    unit: String(product.unit || 'قطعة').slice(0, 30),
    stockStatus,
    imageUrl: safeImageUrl,
    ...(safeThumb ? { thumbnailUrl: safeThumb } : {}),
    ...(rawGallery.length > 0 ? { galleryImages: rawGallery } : {}),
    sku: product.sku ? String(product.sku).slice(0, 60) : undefined,
  };
}

function sanitizeSolarSystemForPublic(
  sys: SolarSystemPackage,
  systemImages?: Record<string, string>,
  allowInlineImage = true
): PublicSolarSystemItem {
  const overrideImg = systemImages?.[sys.id];
  const rawImg =
    typeof overrideImg === 'string' && overrideImg.trim()
      ? overrideImg.trim()
      : typeof sys.imageUrl === 'string'
        ? sys.imageUrl.trim()
        : '';
  const isDataUri = rawImg.startsWith('data:image/');
  const safeImg =
    rawImg && (!isDataUri || allowInlineImage) ? rawImg.slice(0, 75_000) : undefined;

  return {
    id: String(sys.id || '').slice(0, 80),
    name: String(sys.name || '').slice(0, 180),
    capacityKW: Math.max(0, Number(sys.capacityKW) || 0),
    description: String(sys.description || '').slice(0, 450),
    components: Array.isArray(sys.components)
      ? sys.components.slice(0, 15).map((c) => String(c).slice(0, 140))
      : [],
    warrantyYears: Math.max(1, Number(sys.warrantyYears) || 10),
    targetAudience: sys.targetAudience || 'سكني',
    ...(safeImg ? { imageUrl: safeImg } : {}),
  };
}

export const CURATED_PUBLIC_SOLAR_SYSTEMS: PublicSolarSystemItem[] = [
  {
    id: 'pub-sys-home-5kw',
    name: 'منظومة الروافد المنزلية الاقتصادية الهجينة (5kW + 6.14kWh تخزين)',
    capacityKW: 5,
    description:
      'مثالية للشقق والبيوت الصغيرة لتغطية الإضاءة والثلاجات والإنترنت والأحمال الأساسية باستمرارية تامة عند انقطاع الكهرباء.',
    components: [
      'عاكس هجين Deye 5kW أحادي الطور (1 فاز) مع تحول UPS فوري',
      '8 ألواح شمسية JINKO 585W N-Type عالية الكفاءة (4.68 kWp)',
      'بطارية ليثيوم Deye LiFePO4 بسعة 6.14 kWh (6000 دورة شحن)',
      'لوحة حماية DC/AC + مانع صواعق SPD + هيكل تثبيت ألومنيوم مؤكسد',
    ],
    warrantyYears: 25,
    targetAudience: 'سكني',
  },
  {
    id: 'pub-sys-home-8kw',
    name: 'منظومة البيت المتكامل الهجينة (8kW + 16kWh تخزين)',
    capacityKW: 8,
    description:
      'مصممة للمنازل العائلية والفلل الصغيرة لتشغيل المكيفات والأجهزة المنزلية نهاراً وليلاً مع استقلالية عالية.',
    components: [
      'عاكس هجين Deye 8kW (1 فاز) مع مراقبة ذكية عبر Wi-Fi',
      '12 لوح شمسي JINKO 720W N-Type ثنائي الوجه (8.64 kWp)',
      'بطارية ليثيوم Deye SE-F16 بسعة 16 kWh (LiFePO4)',
      'كوابل PV 6mm² + قواطع حماية وتأريض نحاسي معتمد',
    ],
    warrantyYears: 25,
    targetAudience: 'سكني',
  },
  {
    id: 'pub-sys-villa-15kw',
    name: 'منظومة الفلل والقصور ثلاثية الطور (15kW + 32kWh تخزين)',
    capacityKW: 15,
    description:
      'منظومة ثلاثية الطور عالية الاعتمادية للفلل الكبيرة والمنازل ذات الأحمال الحرارية والتكييف المركزي.',
    components: [
      'عاكس هجين Deye 15kW ثلاثي الطور (3 فاز) مع دعم المولد',
      '22 لوح شمسي JINKO 720W N-Type ثنائي الوجه (15.84 kWp)',
      'بطاريتان Deye SE-F16 بسعة تخزين إجمالية 32 kWh',
      'لوحة توزيع ATS أوتوماتيكية + حماية SPD مزدوجة DC/AC',
    ],
    warrantyYears: 25,
    targetAudience: 'سكني',
  },
  {
    id: 'pub-sys-comm-30kw',
    name: 'منظومة المصانع والمحال التجارية (30kW On-Grid / Hybrid)',
    capacityKW: 30,
    description:
      'حل هندسي متكامل للمصانع، مخازن التبريد، والمولات التجارية لخفض فاتورة الكهرباء نهاراً بأعلى عائد استثماري.',
    components: [
      'عاكس Deye صناعي ثلاثي الطور بقدرة 30kW (متوفر On-Grid أو هجين)',
      '44 لوح شمسي JINKO 720W N-Type ثنائي الوجه (31.68 kWp)',
      'هياكل تثبيت مجلفنة على الساخن مقاومة للرياح العالية',
      'لوحة حماية AC/DC صناعية + عداد قياس ذكي ثلاثي الطور Smart Meter',
    ],
    warrantyYears: 25,
    targetAudience: 'تجاري',
  },
  {
    id: 'pub-sys-comm-50kw',
    name: 'محطة المشاريع الصناعية الكبرى وتخزين الطاقة (50kW + 64kWh BESS)',
    capacityKW: 50,
    description:
      'محطة طاقة متطورة للمصانع الكبرى ومحطات الوقود والمجمعات الطبية مع بطاريات تخزين عالية السعة لضمان عدم توقف خطوط الإنتاج.',
    components: [
      'عاكس Deye عالي القدرة 50kW ثلاثي الطور (3 فاز)',
      '72 لوح شمسي JINKO 720W N-Type (51.84 kWp)',
      'منظومة بطاريات LiFePO4 صناعية بسعة 64 kWh مع BMS مركزي',
      'منظومة حماية شاملة، مانعات صواعق، وتأريض هندسي معتمد',
    ],
    warrantyYears: 25,
    targetAudience: 'تجاري',
  },
  {
    id: 'pub-sys-agri-15kw',
    name: 'منظومة الآبار والمضخات الزراعية (15kW VFD Solar Pumping)',
    capacityKW: 15,
    description:
      'مصممة خصيصاً لتشغيل مضخات المياه والغواطس الزراعية (10–20 حصان) بكفاءة عالية طوال ساعات النهار دون الحاجة لمولدات الديزل.',
    components: [
      'انفرتر ضخ شمسي VFD بقدرة 15kW ثلاثي الطور مع تتبع MPPT سريع',
      '24 لوح شمسي JINKO 720W N-Type بقدرة إجمالية 17.28 kWp',
      'هياكل أرضية مجلفنة على الساخن مع قواعد خرسانية مخصصة للمزارع',
      'حساس مستوى مياه، قواطع حماية DC/AC، ومانع تشغيل جاف للمضخة',
    ],
    warrantyYears: 25,
    targetAudience: 'زراعي',
  },
  {
    id: 'pub-sys-agri-20kw',
    name: 'منظومة المزارع والبركسات المعزولة (20kW شمس + رياح + 32kWh)',
    capacityKW: 20,
    description:
      'حل هجين مستقل عن الشبكة لمزارع الدواجن والمواشي والبركسات الزراعية لتأمين التهوية والتدفئة والإضاءة على مدار الساعة.',
    components: [
      'عاكس هجين Deye 20kW ثلاثي الطور + توربين رياح مساند',
      '28 لوح شمسي JINKO 720W N-Type (20.16 kWp)',
      'بنك بطاريات Deye LiFePO4 بسعة 32 kWh',
      'نظام تحكم احتياطي تلقائي وتشغيل مباشر للأحمال الحرجة',
    ],
    warrantyYears: 25,
    targetAudience: 'زراعي',
  },
];

function sanitizeProjectForPublic(project: Project): PublicProjectShowcaseItem | null {
  if (project.status === 'canceled') return null;

  const safePhotos = Array.isArray(project.sitePhotos)
    ? project.sitePhotos
        .filter((p) => typeof p === 'string' && p.length > 0 && p.length <= 80_000)
        .slice(0, 3)
    : [];

  const equipmentHighlights = Array.isArray(project.materials)
    ? project.materials
        .slice(0, 6)
        .map((m) => String(m.productName || '').slice(0, 100))
        .filter(Boolean)
    : [];

  // Strictly omit clientName, clientPhone, clientAddress, gpsLocation, totalContractValue, milestones, and assignedEngineer (personal names)
  return {
    id: String(project.id || '').slice(0, 80),
    projectName: String(project.projectName || 'مشروع طاقة شمسية').slice(0, 180),
    status: project.status,
    startDate: project.startDate ? String(project.startDate).slice(0, 32) : undefined,
    sitePhotos: safePhotos,
    equipmentHighlights,
    summary: project.notes ? String(project.notes).slice(0, 260) : undefined,
  };
}

function sanitizeCompanyForPublic(settings: AppSettings): PublicCompanyInfo {
  const sourcePhones =
    Array.isArray(settings.managers) && settings.managers.length > 0
      ? settings.managers
      : COMPANY_INFO.managers;

  const sortedPhones = [...sourcePhones].sort((a, b) => {
    const aPrimary = String(a?.phone || '').includes('0599973304') ? 0 : 1;
    const bPrimary = String(b?.phone || '').includes('0599973304') ? 0 : 1;
    return aPrimary - bPrimary;
  });

  const safeOfficesChannels = sortedPhones.slice(0, 6).map((m, idx) => {
    const phone = String(m.phone || '').slice(0, 30);
    return {
      name: resolveOfficeDeptLabel(phone, idx),
      phone,
    };
  });

  const rawLocAr = String(settings.locationAr || COMPANY_INFO.locationAr).trim();
  const safeLocAr = /مكتب السموع|مكتب دورا/i.test(rawLocAr)
    ? COMPANY_INFO.locationAr
    : rawLocAr.slice(0, 160);
  const rawLocEn = String(settings.locationEn || COMPANY_INFO.locationEn).trim();
  const safeLocEn = /Al-Samou|Dura Office/i.test(rawLocEn)
    ? COMPANY_INFO.locationEn
    : rawLocEn.slice(0, 160);

  return {
    companyNameAr: String(settings.companyNameAr || COMPANY_INFO.nameAr).slice(0, 140),
    companyNameEn: String(settings.companyNameEn || COMPANY_INFO.nameEn).slice(0, 140),
    taglineAr: String(settings.taglineAr || COMPANY_INFO.taglineAr).slice(0, 220),
    taglineEn: String(settings.taglineEn || COMPANY_INFO.taglineEn).slice(0, 220),
    locationAr: safeLocAr,
    locationEn: safeLocEn,
    agentsAr: String(settings.agentsAr || COMPANY_INFO.agentsAr).slice(0, 180),
    agentsEn: String(settings.agentsEn || COMPANY_INFO.agentsEn).slice(0, 180),
    managers: safeOfficesChannels,
    logoDataUrl:
      settings.logoDataUrl && settings.logoDataUrl.length <= 150_000
        ? settings.logoDataUrl
        : undefined,
    officialCurrency: settings.officialCurrency || 'ILS',
    ilsPerUsd: Number(settings.ilsPerUsd) > 0 ? Number(settings.ilsPerUsd) : 3.65,
    ilsPerJod: Number(settings.ilsPerJod) > 0 ? Number(settings.ilsPerJod) : 5.15,
    theme: settings.theme || 'light',
  };
}

export const DEFAULT_PUBLIC_VALUES: PublicValueConfig[] = [
  {
    id: 'val-1',
    title: 'الجودة والالتزام الهندسي',
    description:
      'اعتماد مكونات أصلية ومعايير تنفيذ دقيقة تضمن أقصى كفاءة وأمان كهربائي في كل موقع.',
  },
  {
    id: 'val-2',
    title: 'الموثوقية والاستمرارية',
    description:
      'حلول طاقة وتخزين مصممة للعمل بثبات على مدار الساعة ومقاومة الانقطاعات والأحمال العالية.',
  },
  {
    id: 'val-3',
    title: 'الشفافية والنزاهة',
    description:
      'وضوح كامل في المواصفات الفنية، العقود الرسمية، والالتزامات التعاقدية من المعاينة وحتى التسليم.',
  },
  {
    id: 'val-4',
    title: 'الابتكار والتطوير المستمر',
    description:
      'مواكبة أحدث تقنيات الألواح الشمسية ثنائية الوجه، أنظمة التخزين LiFePO4، والمراقبة الذكية.',
  },
  {
    id: 'val-5',
    title: 'الاستدامة البيئية والاقتصادية',
    description:
      'تحقيق وفر تشغيلي ملموس وعائد استثماري مستدام يقلّص البصمة الكربونية للمنازل والمنشآت.',
  },
  {
    id: 'val-6',
    title: 'خدمة ما بعد البيع والدعم الفني',
    description:
      'مرافقة دائمة بعد التشغيل عبر زيارات صيانة وقائية وضمانات حقيقية واستجابة فنية سريعة.',
  },
];

export const DEFAULT_PUBLIC_OFFICES: PublicOfficeConfig[] = [
  {
    id: 'off-dura',
    name: 'مكتب دورا (الخط الرئيسي)',
    address: 'دورا — محافظة الخليل، فلسطين',
    phone: '0599973304',
    hours: 'السبت – الخميس · 8:30 صباحاً – 5:00 مساءً',
  },
  {
    id: 'off-samou',
    name: 'مكتب السموع',
    address: 'السموع — محافظة الخليل، فلسطين',
    phone: '0594345464',
    hours: 'السبت – الخميس · 8:30 صباحاً – 5:00 مساءً',
  },
];

export const DEFAULT_PUBLIC_STATS: PublicStatConfig[] = [
  { id: 'st-1', value: '+500', label: 'منظومة ومشروع مُنفَّذ', note: 'سكني · تجاري · زراعي' },
  { id: 'st-2', value: '25 سنة', label: 'ضمان أداء ألواح Jinko', note: 'ألواح N-Type أصلية' },
  { id: 'st-3', value: '6000', label: 'دورة شحن LiFePO4', note: 'بطاريات Deye عالية الأمان' },
  { id: 'st-4', value: '24/7', label: 'متابعة ودعم هندسي', note: 'فريق هندسي وميداني متكامل' },
];

export const DEFAULT_PUBLIC_CERTIFICATIONS: PublicCertificationConfig[] = [
  {
    id: 'cert-1',
    code: 'IEC 61215 / 61730',
    title: 'مطابقة عالمية للألواح الشمسية',
    issuer: 'ألواح Jinko Solar N-Type ثنائية الوجه المعتمدة بأرقام تسلسلية رسمية.',
  },
  {
    id: 'cert-2',
    code: 'IP65 / UN38.3',
    title: 'معايير حماية وسلامة التخزين',
    issuer: 'عواكس وبطاريات Deye LiFePO4 محمية ضد الغبار والرطوبة والحرارة العالية.',
  },
  {
    id: 'cert-3',
    code: 'SPD + ATS + EARTHING',
    title: 'حماية كهربائية وتأريض هندسي',
    issuer: 'تجهيز كل مشروع بقواطع DC/AC، موانع صواعق SPD، وتأريض نحاسي مقاس ميدانياً.',
  },
  {
    id: 'cert-4',
    code: 'OFFICIAL CONTRACT',
    title: 'عقود توريد وضمانات موثّقة',
    issuer: 'توثيق كافة البنود والمواصفات والكفالات وزيارات الصيانة ضمن عقد رسمي مختوم.',
  },
];

export const DEFAULT_PUBLIC_TESTIMONIALS: PublicTestimonialConfig[] = [
  {
    id: 'test-1',
    author: 'منزل عائلي — محافظة الخليل',
    sector: 'سكني (منظومة هجينة 8kW + 16kWh)',
    quote:
      'منذ تركيب المنظومة اختفت انقطاعات الكهرباء تماماً عن المنزل، والالتزام في المواعيد وجودة التمديدات والتأريض كانت على مستوى هندسي ممتاز.',
  },
  {
    id: 'test-2',
    author: 'منشأة تجارية وتبريد — الخليل',
    sector: 'تجاري (محطة ثلاثية الطور 30kW)',
    quote:
      'انخفضت فاتورة الكهرباء الشهرية بأكثر من 70% خلال الأشهر الأولى، مع متابعة فنية مستمرة وتقارير إنتاج واضحة عبر تطبيق المراقبة.',
  },
  {
    id: 'test-3',
    author: 'مشروع بئر ومزرعة — جنوب الخليل',
    sector: 'زراعي (مضخة غاطسة 15kW VFD)',
    quote:
      'انتهينا من تكاليف الديزل وصيانة المولدات اليومية؛ المضخة تعمل بكفاءة عالية طوال النهار بهدوء تام وتكلفة تشغيلية شبه معدومة.',
  },
];

export const DEFAULT_PUBLIC_FAQS: PublicFaqConfig[] = [
  {
    id: 'faq-1',
    question: 'ما الفرق بين المنظومة الهجينة (Hybrid) ومنظومة الربط بالشبكة (On-Grid)؟',
    answer:
      'المنظومة الهجينة تدمج الألواح الشمسية مع بطاريات الليثيوم لتمنحك كهرباء مستمرة حتى عند انقطاع الشبكة العامة (تحول UPS فوري)، بينما تعمل منظومة On-Grid على تقليص فاتورة الكهرباء نهاراً بالتزامن مع الشبكة ويمكن ترقيتها مستقبلاً.',
  },
  {
    id: 'faq-2',
    question: 'كم سنة تدوم بطاريات الليثيوم LiFePO4 وما هي كفالتها الفعلية؟',
    answer:
      'تتمتع بطاريات Deye LiFePO4 بعمر تشغيلي يصل إلى 6000 دورة شحن وتفريغ (أكثر من 10–12 سنة تشغيل فعلي)، وتُسلَّم ضمن عقد رسمي يوضح مدة الكفالة وشروط التشغيل الآمن.',
  },
  {
    id: 'faq-3',
    question: 'هل تعمل الألواح الشمسية في أيام الغيوم والشتاء في الخليل؟',
    answer:
      'نعم، ألواح Jinko N-Type ثنائية الوجه مصممة لالتقاط الإشعاع المباشر والمنعكس بكفاءة عالية حتى في الأيام الغائمة والأجواء الباردة، كما يأخذ التصميم الهندسي زاوية الميل الشتوية والصيفية بعين الاعتبار.',
  },
  {
    id: 'faq-4',
    question: 'كيف أحصل على تسعيرة دقيقة لمنزلي أو مصنعي أو مزرعتي؟',
    answer:
      'لا نعتمد تسعيراً عشوائياً؛ يتواصل معك مهندسنا عبر واتساب أو يزور الموقع للمعاينة المجانية ودراسة الأحمال ومساحة السطح أو البئر، ثم نعد عرض سعر هندسي مفصل بدون التزام.',
  },
  {
    id: 'faq-5',
    question: 'هل تقدّمون خدمات الصيانة للمنظومات القائمة أو التي تم تركيبها مسبقاً؟',
    answer:
      'نعم، يوفر فريق الصيانة الهندسي في شركة الروافد فحصاً شاملاً للعواكس والبطاريات وتنظيف الألواح وإعادة ضبط الحماية الكهربائية ضمن عقود صيانة دورية أو زيارات فورية.',
  },
];

export const DEFAULT_PUBLIC_SITE_CONFIG: PublicSiteConfig = {
  promoEnabled: false,
  promoBadge: 'معاينة هندسية مجانية',
  promoText:
    'احجز معاينة هندسية مجانية وتصميم مخصص لمنظومتك الشمسية في كافة محافظات الوطن عبر فريقنا الهندسي.',
  promoCtaLabel: 'اطلب معاينة الآن',

  heroEyebrow: 'الخليل · فلسطين · وكلاء Deye & Jinko المعتمدون',
  heroTitle: 'شريككم الموثوق في حلول الطاقة المتجددة والبنية التحتية الذكية',
  heroSubtitle:
    'نعمل على تطوير وتنفيذ حلول طاقة متقدمة تسهم في تعزيز الاعتماد على المصادر النظيفة وتقليل تكاليف التشغيل وتحقيق الاستقلالية الطاقية. من أنظمة الطاقة الشمسية الهجينة وأنظمة التخزين الحديثة إلى حلول إدارة الطاقة والتوسعات المستقبلية، نقدم خدمات متكاملة مبنية على معايير هندسية معتمدة ورؤية طويلة المدى تركز على الاستدامة والموثوقية والقيمة الاستثمارية.',
  heroImageUrl: '',
  heroImageCaption: 'تصميم وتنفيذ هندسي معتمد · أنظمة طاقة شمسية وتخزين حديثة',
  heroPrimaryCta: 'اطلب معاينة وعرض سعر',
  heroSecondaryCta: 'تصفح المنتجات والمخزون',
  heroMetric4Value: '25 سنة',
  heroMetric4Label: 'ضمان إنتاج الألواح الشمسية',

  aboutTag: 'من نحن',
  aboutTitle: 'الروافد لحلول الطاقة البديلة — هندسة متكاملة للاستقلالية الطاقية',
  aboutText:
    'نحن شركة متخصصة في تصميم وتوريد وتنفيذ أنظمة الطاقة الشمسية، وأنظمة تخزين الطاقة المتقدمة، وحلول إدارة الطاقة الذكية للمشاريع السكنية والتجارية والصناعية والزراعية، مع الالتزام بأعلى المعايير الهندسية والوكالات العالمية المعتمدة.',
  aboutSecondaryText:
    'نواكب عملاءنا من مرحلة دراسة الأحمال والتخطيط الهندسي وحتى التركيب والتشغيل والصيانة الدورية عبر طواقمنا الفنية المؤهلة.',

  visionTitle: 'رؤيتنا',
  visionText:
    'أن نكون الشريك الرائد في تقديم حلول الطاقة المتجددة والتخزين الذكي في المنطقة، من خلال بناء مشاريع مستدامة تعتمد على أحدث التقنيات والمعايير الهندسية العالمية، وتسهم في تعزيز الاعتماد على الطاقة النظيفة وتحقيق الاستقلالية الطاقية للأفراد والمنشآت والقطاعات الإنتاجية.',

  missionTitle: 'رسالتنا',
  missionText:
    'نلتزم بتقديم حلول متكاملة وموثوقة في مجالات الطاقة الشمسية، وأنظمة تخزين الطاقة، وحلول إدارة الطاقة الذكية، بدءاً من الدراسة والتخطيط والتصميم الهندسي، وصولاً إلى التوريد والتنفيذ والتشغيل والصيانة. نعمل على تمكين عملائنا من الحصول على أنظمة عالية الكفاءة والاعتمادية، تحقق أعلى عائد استثماري وتدعم استمرارية أعمالهم بثقة واستدامة.',

  valuesTag: 'مبادئنا الراسخة',
  valuesTitle: 'قيمنا',
  values: DEFAULT_PUBLIC_VALUES,

  promiseTitle: 'وعدنا لعملائنا',
  promiseText:
    'نعدكم بتقديم منظومة طاقة مدروسة هندسياً وموثّقة بعقود وضمانات حقيقية، تُنفَّذ بأعلى درجات الإتقان وتُتابَع بخدمة ما بعد البيع لتمنحكم استقلالية طاقية وراحة بال لسنوات طويلة.',

  servicesSectionTag: 'خدماتنا الهندسية المتكاملة',
  servicesSectionTitle: 'خدماتنا — من الدراسة والتصميم وحتى التشغيل والصيانة',
  servicesSectionSubtitle:
    'نقدّم باقة شاملة من الخدمات الهندسية والتنفيذية باستخدام معدات Deye وJinko الأصلية لضمان أعلى عائد طاقي وأمان تشغيلي طويل الأمد.',
  servicesCards: [
    {
      id: 'svc-1',
      tag: '01. الأنظمة الشمسية والهجينة',
      title: 'تصميم وتنفيذ أنظمة الطاقة الشمسية المتصلة بالشبكة والهجينة',
      description:
        'انفرترات هجينة وأون-جريد أحادية وثلاثية الطور (5kW – 50kW+) مع ألواح Jinko ثنائية الوجه لتحقيق أقصى إنتاجية وتقليص فاتورة الكهرباء.',
      imageUrl: '',
    },
    {
      id: 'svc-2',
      tag: '02. أنظمة تخزين الطاقة',
      title: 'حلول تخزين الطاقة المتقدمة ببطاريات الليثيوم LiFePO4',
      description:
        'توريد وتركيب بطاريات Deye عالية الأمان حتى 6000 دورة شحن مع تحول فوري UPS يضمن استمرارية التغذية دون أي انقطاع.',
      imageUrl: '',
    },
    {
      id: 'svc-3',
      tag: '03. القطاع التجاري والصناعي',
      title: 'محطات طاقة ثلاثية الطور للمصانع والمنشآت التجارية',
      description:
        'حلول هندسية متكاملة للمصانع ومخازن التبريد والمجمعات التجارية لخفض التكاليف التشغيلية وتحقيق استرداد سريع لرأس المال.',
    },
    {
      id: 'svc-4',
      tag: '04. القطاع الزراعي وطاقة الرياح',
      title: 'أنظمة ضخ المياه بالطاقة الشمسية وتوربينات الرياح الهجينة',
      description:
        'عواكس VFD للآبار والمضخات الزراعية وتوربينات رياح عمودية وأفقية مصممة لتأمين الطاقة المستمرة في المناطق المفتوحة والمزارع.',
    },
    {
      id: 'svc-5',
      tag: '05. الإدارة الذكية والتوسعات',
      title: 'حلول إدارة الأحمال والمراقبة الذكية والتوسعات المستقبلية',
      description:
        'منظومات مراقبة لحظية للإنتاج والاستهلاك عبر الهاتف مع جاهزية كاملة للتوسعة ورفع سعة الألواح والبطاريات مستقبلاً.',
    },
    {
      id: 'svc-6',
      tag: '06. الهياكل والحماية القياسية',
      title: 'توريد وتركيب الهياكل المجلفنة ومنظومات الحماية DC/AC',
      description:
        'هياكل ألومنيوم وحديد مجلفن على الساخن مقاومة للرياح مع مانعات صواعق SPD ولوحات ATS وتأريض نحاسي معتمد.',
    },
    {
      id: 'svc-7',
      tag: '07. التشغيل والصيانة الدورية',
      title: 'عقود صيانة وقائية وفحص ميداني وضمانات موثّقة',
      description:
        'زيارات معاينة وفحص وتنظيف ومعايرة الألواح والبطاريات بموجب عقود صيانة رسمية واستجابة ميدانية سريعة للأعطال.',
    },
  ],
  agencies: [
    { name: 'Deye', note: 'انفرترات هجينة وبطاريات' },
    { name: 'Jinko Solar', note: 'ألواح N-Type 585W – 720W' },
    { name: 'LiFePO4 BESS', note: 'تخزين 6000 دورة شحن' },
    { name: 'Wind Hybrid', note: 'توربينات رياح هجينة' },
  ],

  systemsSectionTag: 'عروض الأنظمة والباقات المعتمدة',
  systemsSectionTitle: 'منظومات شمسية وهجينة متكاملة وجاهزة للتنفيذ',
  systemsSectionSubtitle:
    'مواصفات وباقات هندسية محدّثة مباشرة من نظام الشركة، شاملة المعاينة والتركيب والكفالات المعتمدة بدون أي أسعار معلنة.',
  hiddenSystemIds: [],
  systemImages: {},

  productsSectionTag: 'الكتالوج المباشر للمستودع',
  productsSectionTitle: 'معرض المنتجات والمعدات المعتمدة',
  productsSectionSubtitle:
    'تشكيلة محدّثة مباشرة من مستودع الشركة لألواح Jinko، انفرترات Deye، بطاريات الليثيوم، ومستلزمات التركيب والحماية.',
  hiddenProductIds: [],
  outOfStockProductIds: [],

  projectsSectionTag: 'سجل الأعمال والمشاريع الهندسية',
  projectsSectionTitle: 'مشاريع منفّذة وقطاعات نخدمها بكفاءة',
  projectsSectionSubtitle:
    'نعرض ملخص المشاريع الهندسية الموثّقة من نظام الشركة مع الحفاظ التام على خصوصية بيانات العملاء والمعلومات المالية.',
  hiddenProjectIds: [],
  advantagesTitle: 'نقاط القوة والمزايا التنافسية لشركة الروافد',
  advantages: [
    {
      index: '01',
      title: 'وكالات عالمية معتمدة',
      description:
        'موزعون ووكلاء لألواح Jinko Solar وعواكس وبطاريات Deye الأصلية بأرقام تسلسلية مسجّلة.',
    },
    {
      index: '02',
      title: 'إشراف هندسي مباشر',
      description:
        'دراسة أحمال وحساب زوايا الميل والتأريض بإشراف مباشر من الفريق الهندسي لشركة الروافد.',
    },
    {
      index: '03',
      title: 'عقود رسمية وضمانات واضحة',
      description:
        'كل مشروع موثّق بعقد توريد وتركيب يحدد جدول المعدات، مدة الكفالة، ومواعيد الصيانة.',
    },
    {
      index: '04',
      title: 'مخزون فعلي وتجهيز فوري',
      description:
        'توافر القطع والبطاريات وقواطع الحماية في مخازننا مع تجهيز وإشراف ميداني مباشر لمختلف المشاريع.',
    },
  ],

  calculatorTitle: 'حاسبة المنظومة الشمسية وجدول الكميات التقديري',
  calculatorSubtitle:
    'حدّد القدرة المطلوبة ونوع المنظومة ليتم حساب المكونات القياسية فوراً وإرسالها لفريق الهندسة لاعتماد العرض النهائي.',
  aiConsultantTitle: 'استشر مهندس الطاقة الذكي',
  aiConsultantSubtitle:
    'مساعد هندسي تفاعلي مجاني للإجابة الفورية عن أنظمة الطاقة الشمسية، بطاريات الليثيوم، أجهزة Deye، ألواح Jinko، وحساب الأحمال والكميات بالاعتماد على كتالوج الروافد.',
  aiKnowledgeNotes:
    'الروافد وكيل وموزع معتمد لأنظمة Deye (5kW إلى 50kW هجين وأون-جريد) وألواح Jinko N-Type 585W و720W ثنائية الوجه وبطاريات LiFePO4 6.14kWh و16kWh و32kWh و64kWh. متوسط ساعات الذروة الشمسية في الخليل وفلسطين حوالي 5.2 ساعة/يوم.',
  stats: DEFAULT_PUBLIC_STATS,
  certificationsTitle: 'الاعتمادات ومعايير الجودة الهندسية',
  certifications: DEFAULT_PUBLIC_CERTIFICATIONS,
  testimonialsTitle: 'آراء وثقة عملائنا في القطاعات كافة',
  testimonials: DEFAULT_PUBLIC_TESTIMONIALS,
  faqTitle: 'الأسئلة الشائعة حول الأنظمة الشمسية والتخزين',
  faqs: DEFAULT_PUBLIC_FAQS,
  contactTag: 'التواصل والاستشارات الهندسية',
  contactTitle: 'تواصل مباشر مع فريق شركة الروافد ومكاتبنا',
  contactSubtitle:
    'احجز موعد معاينة ميدانية لموقعك أو راسل فريقنا الهندسي مباشرة عبر واتساب لاختيار السعة والبطاريات الأنسب لاستهلاكك الفعلي.',
  whatsappNumber: '0599973304',
  officesTitle: 'مكاتبنا ومراكز الخدمة',
  offices: DEFAULT_PUBLIC_OFFICES,
  inquiryEmails: DEFAULT_INQUIRY_RECIPIENT_EMAILS,
  footerNote: 'الخليل — فلسطين · وكلاء Deye & Jinko المعتمدون',
};

export function sanitizePublicSiteConfig(
  raw?: PublicSiteConfig,
  allowInlineImages = true,
  includePrivate = false,
  preserveEmpty = false
): PublicSiteConfig {
  const cfg = raw || {};
  const str = (val: unknown, fallback: string, max: number) => {
    if (typeof val !== 'string') return fallback;
    if (preserveEmpty) return val.slice(0, max);
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed.slice(0, max) : fallback;
  };
  const cleanCopyStr = (val: unknown, fallback: string, max: number) => {
    if (typeof val !== 'string') return fallback;
    if (hasLegacyPhoneOrOfficeMention(val)) return fallback;
    return str(val, fallback, max);
  };
  const imgStr = (val: unknown) => {
    if (!allowInlineImages || typeof val !== 'string') return '';
    return sanitizeImageUrl(val, 140_000);
  };
  const idList = (arr: unknown) =>
    Array.isArray(arr)
      ? arr.slice(0, 120).map((x) => String(x || '').slice(0, 80)).filter(Boolean)
      : [];

  const rawHeroTitle = typeof cfg.heroTitle === 'string' ? cfg.heroTitle : undefined;
  const resolvedHeroTitle =
    rawHeroTitle === undefined
      ? DEFAULT_PUBLIC_SITE_CONFIG.heroTitle || ''
      : !preserveEmpty && (!rawHeroTitle.trim() || rawHeroTitle.trim() === LEGACY_HERO_TITLE)
        ? DEFAULT_PUBLIC_SITE_CONFIG.heroTitle || ''
        : preserveEmpty
          ? rawHeroTitle.slice(0, 240)
          : rawHeroTitle.trim().slice(0, 240);

  const rawHeroSubtitle = typeof cfg.heroSubtitle === 'string' ? cfg.heroSubtitle : undefined;
  const resolvedHeroSubtitle =
    rawHeroSubtitle === undefined
      ? DEFAULT_PUBLIC_SITE_CONFIG.heroSubtitle || ''
      : !preserveEmpty &&
          (!rawHeroSubtitle.trim() || rawHeroSubtitle.trim().startsWith(LEGACY_HERO_SUBTITLE_PREFIX))
        ? DEFAULT_PUBLIC_SITE_CONFIG.heroSubtitle || ''
        : preserveEmpty
          ? rawHeroSubtitle.slice(0, 900)
          : rawHeroSubtitle.trim().slice(0, 900);

  const rawContactTitle = typeof cfg.contactTitle === 'string' ? cfg.contactTitle : undefined;
  const resolvedContactTitle =
    rawContactTitle === undefined
      ? DEFAULT_PUBLIC_SITE_CONFIG.contactTitle || ''
      : !preserveEmpty && (!rawContactTitle.trim() || rawContactTitle.trim() === LEGACY_CONTACT_TITLE)
        ? DEFAULT_PUBLIC_SITE_CONFIG.contactTitle || ''
        : preserveEmpty
          ? rawContactTitle.slice(0, 220)
          : rawContactTitle.trim().slice(0, 220);

  const defaultServices = DEFAULT_PUBLIC_SITE_CONFIG.servicesCards || [];
  const hasLegacyServices =
    Array.isArray(cfg.servicesCards) &&
    cfg.servicesCards.length === 4 &&
    cfg.servicesCards[0]?.title === LEGACY_SVC1_TITLE;

  const rawServices =
    Array.isArray(cfg.servicesCards) && (preserveEmpty || cfg.servicesCards.length > 0) && !hasLegacyServices
      ? cfg.servicesCards.slice(0, 8)
      : defaultServices;

  const defaultAgencies = DEFAULT_PUBLIC_SITE_CONFIG.agencies || [];
  const rawAgencies =
    Array.isArray(cfg.agencies) && (preserveEmpty || cfg.agencies.length > 0)
      ? cfg.agencies.slice(0, 8)
      : defaultAgencies;

  const defaultAdvantages = DEFAULT_PUBLIC_SITE_CONFIG.advantages || [];
  const rawAdvantages =
    Array.isArray(cfg.advantages) && (preserveEmpty || cfg.advantages.length > 0)
      ? cfg.advantages.slice(0, 6)
      : defaultAdvantages;

  const rawValues =
    Array.isArray(cfg.values) && (preserveEmpty || cfg.values.length > 0)
      ? cfg.values.slice(0, 8)
      : DEFAULT_PUBLIC_VALUES;

  const rawOffices =
    Array.isArray(cfg.offices) && (preserveEmpty || cfg.offices.length > 0)
      ? cfg.offices.slice(0, 6)
      : DEFAULT_PUBLIC_OFFICES;

  const rawStats =
    Array.isArray(cfg.stats) && (preserveEmpty || cfg.stats.length > 0)
      ? cfg.stats.slice(0, 6)
      : DEFAULT_PUBLIC_STATS;

  const rawCerts =
    Array.isArray(cfg.certifications) && (preserveEmpty || cfg.certifications.length > 0)
      ? cfg.certifications.slice(0, 8)
      : DEFAULT_PUBLIC_CERTIFICATIONS;

  const rawTestimonials =
    Array.isArray(cfg.testimonials) && (preserveEmpty || cfg.testimonials.length > 0)
      ? cfg.testimonials.slice(0, 8)
      : DEFAULT_PUBLIC_TESTIMONIALS;

  const rawFaqs =
    Array.isArray(cfg.faqs) && (preserveEmpty || cfg.faqs.length > 0)
      ? cfg.faqs.slice(0, 12)
      : DEFAULT_PUBLIC_FAQS;

  const systemImagesOut: Record<string, string> = {};
  if (allowInlineImages && cfg.systemImages && typeof cfg.systemImages === 'object') {
    for (const [k, v] of Object.entries(cfg.systemImages)) {
      if (typeof v === 'string' && v.trim()) {
        const cleanSysImg = sanitizeImageUrl(v, 75_000);
        if (cleanSysImg) {
          systemImagesOut[String(k).slice(0, 80)] = cleanSysImg;
        }
      }
    }
  }

  const sanitizedEmails = Array.isArray(cfg.inquiryEmails)
    ? cfg.inquiryEmails
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
        .slice(0, 6)
    : DEFAULT_INQUIRY_RECIPIENT_EMAILS;

  const out: PublicSiteConfig = {
    promoEnabled: Boolean(cfg.promoEnabled),
    promoBadge: str(cfg.promoBadge, DEFAULT_PUBLIC_SITE_CONFIG.promoBadge || 'معاينة هندسية مجانية', 60),
    promoText: cleanCopyStr(cfg.promoText, DEFAULT_PUBLIC_SITE_CONFIG.promoText || '', 320),
    promoCtaLabel: str(cfg.promoCtaLabel, DEFAULT_PUBLIC_SITE_CONFIG.promoCtaLabel || 'اطلب معاينة الآن', 60),

    heroEyebrow:
      typeof cfg.heroEyebrow === 'string'
        ? hasLegacyPhoneOrOfficeMention(cfg.heroEyebrow)
          ? DEFAULT_PUBLIC_SITE_CONFIG.heroEyebrow || ''
          : preserveEmpty
            ? cfg.heroEyebrow.slice(0, 220)
            : cfg.heroEyebrow.trim().slice(0, 220)
        : DEFAULT_PUBLIC_SITE_CONFIG.heroEyebrow || '',
    heroTitle: resolvedHeroTitle,
    heroSubtitle: resolvedHeroSubtitle,
    heroImageUrl: imgStr(cfg.heroImageUrl),
    heroImageCaption: cleanCopyStr(
      cfg.heroImageCaption,
      DEFAULT_PUBLIC_SITE_CONFIG.heroImageCaption || '',
      160
    ),
    heroPrimaryCta: str(cfg.heroPrimaryCta, DEFAULT_PUBLIC_SITE_CONFIG.heroPrimaryCta || '', 80),
    heroSecondaryCta: str(cfg.heroSecondaryCta, DEFAULT_PUBLIC_SITE_CONFIG.heroSecondaryCta || '', 80),
    heroMetric4Value: str(cfg.heroMetric4Value, DEFAULT_PUBLIC_SITE_CONFIG.heroMetric4Value || '25 سنة', 40),
    heroMetric4Label: str(cfg.heroMetric4Label, DEFAULT_PUBLIC_SITE_CONFIG.heroMetric4Label || 'ضمان إنتاج الألواح الشمسية', 100),

    aboutTag: str(cfg.aboutTag, DEFAULT_PUBLIC_SITE_CONFIG.aboutTag || 'من نحن', 80),
    aboutTitle: str(cfg.aboutTitle, DEFAULT_PUBLIC_SITE_CONFIG.aboutTitle || '', 220),
    aboutText: str(cfg.aboutText, DEFAULT_PUBLIC_SITE_CONFIG.aboutText || '', 800),
    aboutSecondaryText: cleanCopyStr(
      cfg.aboutSecondaryText,
      DEFAULT_PUBLIC_SITE_CONFIG.aboutSecondaryText || '',
      700
    ),

    visionTitle: str(cfg.visionTitle, DEFAULT_PUBLIC_SITE_CONFIG.visionTitle || 'رؤيتنا', 80),
    visionText: str(cfg.visionText, DEFAULT_PUBLIC_SITE_CONFIG.visionText || '', 800),
    missionTitle: str(cfg.missionTitle, DEFAULT_PUBLIC_SITE_CONFIG.missionTitle || 'رسالتنا', 80),
    missionText: str(cfg.missionText, DEFAULT_PUBLIC_SITE_CONFIG.missionText || '', 900),

    valuesTag: str(cfg.valuesTag, DEFAULT_PUBLIC_SITE_CONFIG.valuesTag || 'مبادئنا الراسخة', 80),
    valuesTitle: str(cfg.valuesTitle, DEFAULT_PUBLIC_SITE_CONFIG.valuesTitle || 'قيمنا', 120),
    values: rawValues.map((v, idx) => ({
      id: String(v?.id || `val-${idx + 1}`).slice(0, 40),
      title: str(v?.title, DEFAULT_PUBLIC_VALUES[idx]?.title || '', 120),
      description: str(v?.description, DEFAULT_PUBLIC_VALUES[idx]?.description || '', 320),
    })),

    promiseTitle: str(cfg.promiseTitle, DEFAULT_PUBLIC_SITE_CONFIG.promiseTitle || 'وعدنا لعملائنا', 120),
    promiseText: str(cfg.promiseText, DEFAULT_PUBLIC_SITE_CONFIG.promiseText || '', 800),

    servicesSectionTag: str(cfg.servicesSectionTag, DEFAULT_PUBLIC_SITE_CONFIG.servicesSectionTag || '', 120),
    servicesSectionTitle: str(cfg.servicesSectionTitle, DEFAULT_PUBLIC_SITE_CONFIG.servicesSectionTitle || '', 220),
    servicesSectionSubtitle: str(cfg.servicesSectionSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.servicesSectionSubtitle || '', 400),
    servicesCards: rawServices.map((s, idx) => ({
      id: String(s?.id || `svc-${idx + 1}`).slice(0, 40),
      tag: str(s?.tag, defaultServices[idx]?.tag || `0${idx + 1}`, 100),
      title: str(s?.title, defaultServices[idx]?.title || '', 160),
      description: str(s?.description, defaultServices[idx]?.description || '', 360),
      imageUrl: imgStr(s?.imageUrl),
    })),
    agencies: rawAgencies.map((a) => ({
      name: str(a?.name, 'Deye', 80),
      note: str(a?.note, '', 140),
    })),

    systemsSectionTag: str(cfg.systemsSectionTag, DEFAULT_PUBLIC_SITE_CONFIG.systemsSectionTag || '', 120),
    systemsSectionTitle: str(cfg.systemsSectionTitle, DEFAULT_PUBLIC_SITE_CONFIG.systemsSectionTitle || '', 220),
    systemsSectionSubtitle: str(cfg.systemsSectionSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.systemsSectionSubtitle || '', 400),
    hiddenSystemIds: idList(cfg.hiddenSystemIds),
    systemImages: systemImagesOut,

    productsSectionTag: str(cfg.productsSectionTag, DEFAULT_PUBLIC_SITE_CONFIG.productsSectionTag || '', 120),
    productsSectionTitle: str(cfg.productsSectionTitle, DEFAULT_PUBLIC_SITE_CONFIG.productsSectionTitle || '', 220),
    productsSectionSubtitle: str(cfg.productsSectionSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.productsSectionSubtitle || '', 400),
    hiddenProductIds: idList(cfg.hiddenProductIds),
    outOfStockProductIds: idList(cfg.outOfStockProductIds),

    projectsSectionTag: str(cfg.projectsSectionTag, DEFAULT_PUBLIC_SITE_CONFIG.projectsSectionTag || '', 120),
    projectsSectionTitle: str(cfg.projectsSectionTitle, DEFAULT_PUBLIC_SITE_CONFIG.projectsSectionTitle || '', 220),
    projectsSectionSubtitle: str(cfg.projectsSectionSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.projectsSectionSubtitle || '', 400),
    hiddenProjectIds: idList(cfg.hiddenProjectIds),
    advantagesTitle: str(cfg.advantagesTitle, DEFAULT_PUBLIC_SITE_CONFIG.advantagesTitle || '', 180),
    advantages: rawAdvantages.map((adv, idx) => ({
      index: str(adv?.index, `0${idx + 1}`, 12),
      title: cleanCopyStr(adv?.title, defaultAdvantages[idx]?.title || '', 120),
      description: cleanCopyStr(adv?.description, defaultAdvantages[idx]?.description || '', 300),
    })),

    calculatorTitle: str(cfg.calculatorTitle, DEFAULT_PUBLIC_SITE_CONFIG.calculatorTitle || '', 220),
    calculatorSubtitle: str(cfg.calculatorSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.calculatorSubtitle || '', 400),
    aiConsultantTitle: str(cfg.aiConsultantTitle, DEFAULT_PUBLIC_SITE_CONFIG.aiConsultantTitle || 'استشر مهندس الطاقة الذكي', 140),
    aiConsultantSubtitle: str(cfg.aiConsultantSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.aiConsultantSubtitle || '', 400),
    aiKnowledgeNotes: str(cfg.aiKnowledgeNotes, DEFAULT_PUBLIC_SITE_CONFIG.aiKnowledgeNotes || '', 1500),

    stats: rawStats.map((st, idx) => ({
      id: String(st?.id || `st-${idx + 1}`).slice(0, 40),
      value: str(st?.value, DEFAULT_PUBLIC_STATS[idx]?.value || '', 40),
      label: str(st?.label, DEFAULT_PUBLIC_STATS[idx]?.label || '', 120),
      note: cleanCopyStr(st?.note, DEFAULT_PUBLIC_STATS[idx]?.note || '', 120),
    })),
    certificationsTitle: str(cfg.certificationsTitle, DEFAULT_PUBLIC_SITE_CONFIG.certificationsTitle || '', 180),
    certifications: rawCerts.map((c, idx) => ({
      id: String(c?.id || `cert-${idx + 1}`).slice(0, 40),
      code: str(c?.code, DEFAULT_PUBLIC_CERTIFICATIONS[idx]?.code || '', 60),
      title: str(c?.title, DEFAULT_PUBLIC_CERTIFICATIONS[idx]?.title || '', 140),
      issuer: str(c?.issuer, DEFAULT_PUBLIC_CERTIFICATIONS[idx]?.issuer || '', 240),
    })),
    testimonialsTitle: str(cfg.testimonialsTitle, DEFAULT_PUBLIC_SITE_CONFIG.testimonialsTitle || '', 180),
    testimonials: rawTestimonials.map((t, idx) => ({
      id: String(t?.id || `test-${idx + 1}`).slice(0, 40),
      author:
        typeof t?.author === 'string' && /دورا|السموع/.test(t.author)
          ? DEFAULT_PUBLIC_TESTIMONIALS[idx]?.author || 'عميل شركة الروافد'
          : str(t?.author, DEFAULT_PUBLIC_TESTIMONIALS[idx]?.author || '', 120),
      sector: str(t?.sector, DEFAULT_PUBLIC_TESTIMONIALS[idx]?.sector || '', 120),
      quote: cleanCopyStr(t?.quote, DEFAULT_PUBLIC_TESTIMONIALS[idx]?.quote || '', 420),
    })),
    faqTitle: str(cfg.faqTitle, DEFAULT_PUBLIC_SITE_CONFIG.faqTitle || '', 180),
    faqs: rawFaqs.map((f, idx) => ({
      id: String(f?.id || `faq-${idx + 1}`).slice(0, 40),
      question: str(f?.question, DEFAULT_PUBLIC_FAQS[idx]?.question || '', 240),
      answer: cleanCopyStr(f?.answer, DEFAULT_PUBLIC_FAQS[idx]?.answer || '', 600),
    })),

    contactTag: str(cfg.contactTag, DEFAULT_PUBLIC_SITE_CONFIG.contactTag || '', 120),
    contactTitle: resolvedContactTitle,
    contactSubtitle: cleanCopyStr(
      cfg.contactSubtitle,
      DEFAULT_PUBLIC_SITE_CONFIG.contactSubtitle || '',
      400
    ),
    whatsappNumber:
      typeof cfg.whatsappNumber === 'string'
        ? (preserveEmpty ? cfg.whatsappNumber : cfg.whatsappNumber.trim()).slice(0, 32) ||
          (preserveEmpty ? '' : DEFAULT_PUBLIC_SITE_CONFIG.whatsappNumber || '0599973304')
        : DEFAULT_PUBLIC_SITE_CONFIG.whatsappNumber || '0599973304',
    officesTitle: str(cfg.officesTitle, DEFAULT_PUBLIC_SITE_CONFIG.officesTitle || 'مكاتبنا ومراكز الخدمة', 120),
    offices: rawOffices.map((off, idx) => ({
      id: String(off?.id || `off-${idx + 1}`).slice(0, 40),
      name: str(off?.name, DEFAULT_PUBLIC_OFFICES[idx]?.name || `مكتب ${idx + 1}`, 80),
      address: str(off?.address, DEFAULT_PUBLIC_OFFICES[idx]?.address || 'الخليل - فلسطين', 180),
      phone: typeof off?.phone === 'string' ? (preserveEmpty ? off.phone : off.phone.trim()).slice(0, 32) : DEFAULT_PUBLIC_OFFICES[idx]?.phone || '',
      hours: typeof off?.hours === 'string' ? (preserveEmpty ? off.hours : off.hours.trim()).slice(0, 120) : DEFAULT_PUBLIC_OFFICES[idx]?.hours || '',
    })),
    footerNote: cleanCopyStr(
      cfg.footerNote,
      DEFAULT_PUBLIC_SITE_CONFIG.footerNote || '',
      220
    ),
  };

  if (includePrivate) {
    out.inquiryEmails = sanitizedEmails.length > 0 ? sanitizedEmails : DEFAULT_INQUIRY_RECIPIENT_EMAILS;
  }

  return out;
}

export function buildPublicShowcaseSnapshot(params: {
  workspaceId?: string;
  settings: AppSettings;
  products: Product[];
  solarSystems: SolarSystemPackage[];
  projects: Project[];
}): PublicShowcaseSnapshot {
  const workspaceId = params.workspaceId || PUBLIC_WORKSPACE_ID;
  const company = sanitizeCompanyForPublic(params.settings);
  let siteConfig = sanitizePublicSiteConfig(params.settings.publicSiteConfig, true, false);
  const systemImages = siteConfig.systemImages;

  const erpSystems = params.solarSystems
    .slice(0, 35)
    .map((s) => sanitizeSolarSystemForPublic(s, systemImages, true));
  const erpIds = new Set(erpSystems.map((s) => s.id));
  const curatedWithImages = CURATED_PUBLIC_SOLAR_SYSTEMS.filter((s) => !erpIds.has(s.id)).map((s) => ({
    ...s,
    ...(systemImages?.[s.id] ? { imageUrl: systemImages[s.id] } : {}),
  }));
  const solarSystems = [...erpSystems, ...curatedWithImages].slice(0, 45);

  const sanitizedProjects = params.projects
    .map(sanitizeProjectForPublic)
    .filter((p): p is PublicProjectShowcaseItem => Boolean(p))
    .slice(0, 24);

  const outOfStockSet = new Set(siteConfig.outOfStockProductIds || []);

  let publicProducts = params.products
    .slice(0, 150)
    .map((p) => sanitizeProductForPublic(p, true, outOfStockSet));

  let snapshot: PublicShowcaseSnapshot = {
    workspaceId,
    company,
    siteConfig,
    products: publicProducts,
    solarSystems,
    projects: sanitizedProjects,
    publishedAt: new Date().toISOString(),
  };

  // Enforce strict <650KB document ceiling for Firestore compatibility
  if (JSON.stringify(snapshot).length > MAX_SNAPSHOT_BYTES) {
    publicProducts = params.products
      .slice(0, 150)
      .map((p) => sanitizeProductForPublic(p, false, outOfStockSet));
    siteConfig = sanitizePublicSiteConfig(params.settings.publicSiteConfig, false, false);
    snapshot = {
      ...snapshot,
      siteConfig,
      products: publicProducts,
      solarSystems: solarSystems.map((s) => ({ ...s, imageUrl: undefined })),
      projects: sanitizedProjects.map((pr) => ({ ...pr, sitePhotos: [] })),
    };
  }

  return snapshot;
}

export function getDefaultPublicShowcaseSnapshot(): PublicShowcaseSnapshot {
  return buildPublicShowcaseSnapshot({
    workspaceId: PUBLIC_WORKSPACE_ID,
    settings: {
      ...DEFAULT_APP_SETTINGS,
      theme: 'light',
    },
    products: initialProducts,
    solarSystems: initialSolarSystems,
    projects: [],
  });
}

async function writePublicCatalogFirestore(snapshot: PublicShowcaseSnapshot): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('AUTH_REQUIRED');
  }
  const ref = doc(db, 'publicCatalog', snapshot.workspaceId);
  let docExists = Boolean(cachedPublicMeta);

  if (!cachedPublicMeta) {
    try {
      let existingSnap;
      try {
        existingSnap = await getDocFromServer(ref);
      } catch {
        existingSnap = await getDoc(ref);
      }
      if (existingSnap.exists()) {
        docExists = true;
        const existingData = existingSnap.data() as Record<string, any>;
        if (existingData.ownerId && existingData.createdAt instanceof Timestamp) {
          cachedPublicMeta = {
            ownerId: existingData.ownerId,
            createdAt: existingData.createdAt,
          };
        }
      }
    } catch {
      // Proceed cleanly with cached meta or create path
    }
  }

  const cleanSiteConfig = stripUndefinedDeep(sanitizePublicSiteConfig(snapshot.siteConfig, true, false));
  const cleanCompany = stripUndefinedDeep(snapshot.company);
  const cleanProducts = stripUndefinedDeep(snapshot.products);
  const cleanSolarSystems = stripUndefinedDeep(snapshot.solarSystems);
  const cleanProjects = stripUndefinedDeep(snapshot.projects);
  try {
    if (docExists && cachedPublicMeta) {
      await updateDoc(ref, {
        workspaceId: snapshot.workspaceId,
        company: cleanCompany,
        siteConfig: cleanSiteConfig,
        products: cleanProducts,
        solarSystems: cleanSolarSystems,
        projects: cleanProjects,
        publishedAt: snapshot.publishedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        workspaceId: snapshot.workspaceId,
        ownerId: cachedPublicMeta?.ownerId || uid,
        company: cleanCompany,
        siteConfig: cleanSiteConfig,
        products: cleanProducts,
        solarSystems: cleanSolarSystems,
        projects: cleanProjects,
        publishedAt: snapshot.publishedAt,
        createdAt: cachedPublicMeta?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    recordFirebaseWrite(`publicCatalog/${snapshot.workspaceId}`, docExists ? 'update' : 'create');
    try {
      await removePendingWritesForPath(uid, 'publicCatalog', snapshot.workspaceId);
    } catch (cleanupError) {
      console.warn('Public catalog synced but local retry copy could not be cleared:', cleanupError);
    }
  } catch (error) {
    let preservedLocally = false;
    try {
      await putPendingFirestoreWrite({
        uid,
        operation: 'publicCatalog',
        collection: 'publicCatalog',
        documentId: snapshot.workspaceId,
        workspaceId: snapshot.workspaceId,
        payload: snapshot as unknown as Record<string, any>,
      });
      preservedLocally = true;
      recordFirebaseSyncStatus('error', `تعذر نشر publicCatalog/${snapshot.workspaceId} إلى Firestore؛ حُفظت نسخة محلية لإعادة المحاولة.`);
    } catch (queueError) {
      console.error('Could not persist failed public catalog locally:', queueError);
    }
    handleFirestoreError(
      error,
      docExists || cachedPublicMeta ? OperationType.UPDATE : OperationType.WRITE,
      `publicCatalog/${snapshot.workspaceId}`,
      preservedLocally
    );
  }
}

export async function retryPublicCatalogFirestoreSnapshot(snapshot: PublicShowcaseSnapshot): Promise<void> {
  await writePublicCatalogFirestore(snapshot);
}

export interface PublishPublicShowcaseResult {
  ok: boolean;
  firestoreSaved: boolean;
  apiSaved: boolean;
  error?: string;
}

export async function publishPublicShowcase(
  snapshot: PublicShowcaseSnapshot,
  privateInquiryEmails?: string[]
): Promise<PublishPublicShowcaseResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      ok: false,
      firestoreSaved: false,
      apiSaved: false,
      error: 'يجب تسجيل الدخول بحساب فريق العمل لنشر التعديلات.',
    };
  }

  const cleanPrivateEmails = Array.isArray(privateInquiryEmails)
    ? privateInquiryEmails
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
        .slice(0, 6)
    : undefined;

  let apiSaved = false;
  let firestoreSaved = false;
  let lastError = '';

  // Channel 1: Publish to Node/Express public showcase cache with verified Firebase ID token
  try {
    const idToken = await currentUser.getIdToken();
    const resp = await fetch('/api/public-showcase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        ...snapshot,
        ...(cleanPrivateEmails && cleanPrivateEmails.length > 0
          ? { privateInquiryEmails: cleanPrivateEmails }
          : {}),
      }),
    });
    if (resp.ok) {
      const respBody = (await resp.json().catch(() => ({}))) as { persistedVia?: string };
      if (respBody?.persistedVia !== 'firestore') {
        apiSaved = true;
      }
    } else {
      lastError = `تعذر التحديث المؤقت على الخادم (${resp.status}).`;
    }
  } catch {
    // Non-blocking on static hosting
  }

  // Channel 2: Publish sanitized public snapshot to Firestore publicCatalog/{workspaceId}
  try {
    await writePublicCatalogFirestore(snapshot);
    firestoreSaved = true;
  } catch (err) {
    lastError = formatFirestoreErrorAr(err);
  }

  return {
    ok: firestoreSaved || apiSaved,
    firestoreSaved,
    apiSaved,
    ...(firestoreSaved || apiSaved ? {} : { error: lastError }),
  };
}

export function subscribePublicShowcase(
  onUpdate: (snapshot: PublicShowcaseSnapshot, source: 'api' | 'firestore') => void,
  workspaceId: string = PUBLIC_WORKSPACE_ID
): () => void {
  let latestPublishedAt = '';
  let active = true;

  const acceptIfNewer = (candidate: PublicShowcaseSnapshot | null, source: 'api' | 'firestore') => {
    if (!active || !candidate || !Array.isArray(candidate.products) || !candidate.company) return;
    if (!latestPublishedAt || candidate.publishedAt >= latestPublishedAt) {
      latestPublishedAt = candidate.publishedAt || new Date().toISOString();
      onUpdate(candidate, source);
    }
  };

  const normalizePublicSnapshot = (raw: Record<string, any>): PublicShowcaseSnapshot | null => {
    if (!raw || typeof raw !== 'object' || !raw.company || !Array.isArray(raw.products)) {
      return null;
    }
    const rawProducts = raw.products as Record<string, any>[];
    const rawSystems = Array.isArray(raw.solarSystems) ? (raw.solarSystems as Record<string, any>[]) : [];
    const safeSiteConfig = sanitizePublicSiteConfig(
      raw.siteConfig as PublicSiteConfig | undefined,
      true,
      false
    );
    const sysImgMap = safeSiteConfig.systemImages || {};
    const outOfStockSet = new Set(safeSiteConfig.outOfStockProductIds || []);

    const sanitizedProducts: PublicProductItem[] = rawProducts.map((p) => {
      const safeImg = sanitizeImageUrl(p?.imageUrl, 60_000);
      const safeThumb = sanitizeImageUrl(p?.thumbnailUrl, 45_000);
      const safeGallery = Array.isArray(p?.galleryImages)
        ? p.galleryImages
            .map((u: unknown) => sanitizeImageUrl(typeof u === 'string' ? u : '', 60_000))
            .filter((u: string) => Boolean(u) && !isSvgFallbackImage(u))
            .slice(0, 6)
        : [];
      const pid = String(p?.id || '');
      const rawStatus = p?.stockStatus;
      const stockStatus: PublicProductItem['stockStatus'] = outOfStockSet.has(pid)
        ? 'out_of_stock'
        : ['available', 'low', 'on_order', 'out_of_stock'].includes(rawStatus)
          ? rawStatus
          : 'available';
      const connType = ['أون-جريد', 'أوف-جريد', 'هجين'].includes(p?.connectionType)
        ? (p.connectionType as PublicProductItem['connectionType'])
        : undefined;
      const stockAvail = ['متوفر', 'غير متوفر', 'طلب مسبق'].includes(p?.stockAvailability)
        ? (p.stockAvailability as PublicProductItem['stockAvailability'])
        : stockStatus === 'out_of_stock'
          ? 'غير متوفر'
          : stockStatus === 'on_order'
            ? 'طلب مسبق'
            : 'متوفر';
      return {
        id: pid,
        name: String(p?.name || ''),
        category: p?.category || 'accessories',
        brand: String(p?.brand || ''),
        model: String(p?.model || ''),
        ...(connType ? { connectionType: connType } : {}),
        stockAvailability: stockAvail,
        specs: typeof p?.specs === 'string' ? p.specs : undefined,
        unit: String(p?.unit || 'قطعة'),
        stockStatus,
        imageUrl: safeImg || undefined,
        ...(safeThumb ? { thumbnailUrl: safeThumb } : {}),
        ...(safeGallery.length > 0 ? { galleryImages: safeGallery } : {}),
        sku: typeof p?.sku === 'string' ? p.sku : undefined,
      };
    });

    const sanitizedSystemsFromSource: PublicSolarSystemItem[] = rawSystems.map((s) => {
      const id = String(s?.id || '');
      const img =
        typeof sysImgMap[id] === 'string' && sysImgMap[id]
          ? sysImgMap[id]
          : typeof s?.imageUrl === 'string' && s.imageUrl
            ? s.imageUrl
            : undefined;
      return {
        id,
        name: String(s?.name || ''),
        capacityKW: Math.max(0, Number(s?.capacityKW) || 0),
        description: String(s?.description || ''),
        components: Array.isArray(s?.components) ? s.components.map((c: any) => String(c || '')) : [],
        warrantyYears: Math.max(1, Number(s?.warrantyYears) || 10),
        targetAudience: ['سكني', 'تجاري', 'زراعي'].includes(s?.targetAudience) ? s.targetAudience : 'سكني',
        ...(img ? { imageUrl: img } : {}),
      };
    });

    const existingIds = new Set(sanitizedSystemsFromSource.map((s) => s.id));
    const mergedSystems = [
      ...sanitizedSystemsFromSource,
      ...CURATED_PUBLIC_SOLAR_SYSTEMS.filter((s) => !existingIds.has(s.id)).map((s) => ({
        ...s,
        ...(sysImgMap[s.id] ? { imageUrl: sysImgMap[s.id] } : {}),
      })),
    ].slice(0, 45);

    const sanitizedProjects: PublicProjectShowcaseItem[] = Array.isArray(raw.projects)
      ? raw.projects.map((pr: any) => ({
          id: String(pr?.id || ''),
          projectName: String(pr?.projectName || ''),
          status: pr?.status || 'installed',
          startDate: typeof pr?.startDate === 'string' ? pr.startDate : undefined,
          sitePhotos: Array.isArray(pr?.sitePhotos) ? pr.sitePhotos : [],
          equipmentHighlights: Array.isArray(pr?.equipmentHighlights) ? pr.equipmentHighlights : [],
          summary: typeof pr?.summary === 'string' ? pr.summary : undefined,
        }))
      : [];

    const rawCompany = raw.company as PublicCompanyInfo;
    const rawManagers = Array.isArray(rawCompany.managers) ? rawCompany.managers : [];
    const sortedManagers = [...rawManagers].sort((a, b) => {
      const aPrimary = String(a?.phone || '').includes('0599973304') ? 0 : 1;
      const bPrimary = String(b?.phone || '').includes('0599973304') ? 0 : 1;
      return aPrimary - bPrimary;
    });
    const cleanCompany: PublicCompanyInfo = {
      ...rawCompany,
      managers: sortedManagers.map((m, idx) => {
        const phone = String(m?.phone || '');
        return {
          name: resolveOfficeDeptLabel(phone, idx),
          phone,
        };
      }),
    };

    return {
      workspaceId: String(raw.workspaceId || workspaceId),
      company: cleanCompany,
      siteConfig: safeSiteConfig,
      products: sanitizedProducts,
      solarSystems: mergedSystems,
      projects: sanitizedProjects,
      publishedAt: String(raw.publishedAt || ''),
    };
  };

  // Channel 1: Fast Express cache fetch
  fetch('/api/public-showcase', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data?.snapshot) {
        acceptIfNewer(normalizePublicSnapshot(data.snapshot as Record<string, any>), 'api');
      }
    })
    .catch(() => {
      // Fall back gracefully to Firestore or defaults
    });

  // Channel 2: Real-time Firestore listener (gracefully ignores permission-denied if rules not yet deployed)
  const docRef = doc(db, 'publicCatalog', workspaceId);
  const unsubFirestore = onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, any>;
      if (data.ownerId && data.createdAt instanceof Timestamp) {
        cachedPublicMeta = {
          ownerId: data.ownerId,
          createdAt: data.createdAt,
        };
      }
      acceptIfNewer(normalizePublicSnapshot(data), 'firestore');
    },
    (err) => {
      if (process.env.NODE_ENV !== 'production') {
        console.debug('Public Firestore catalog listener fallback:', err?.code || err?.message);
      }
    }
  );

  return () => {
    active = false;
    unsubFirestore();
  };
}

export async function submitPublicInquiry(
  payload: PublicInquiryPayload
): Promise<{ ok: boolean; id?: string; emailDelivered?: boolean; error?: string }> {
  const cleanName = String(payload.name || '').trim().slice(0, 120);
  const cleanPhone = String(payload.phone || '').trim().slice(0, 32);
  const cleanCompany = String(payload.company || '').trim().slice(0, 120);
  const cleanCity = String(payload.city || '').trim().slice(0, 80);
  const cleanNotes = String(payload.notes || '').trim().slice(0, 800);
  const cleanSummary = Array.isArray(payload.itemsSummary)
    ? payload.itemsSummary
        .map((s) => String(s || '').trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, 25)
    : [];

  if (cleanName.length < 2 || cleanPhone.length < 7) {
    return { ok: false, error: 'يرجى إدخال الاسم ورقم الهاتف بشكل صحيح.' };
  }

  const inquiryId = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAtIso = new Date().toISOString();

  // Channel 1: Persist directly in Firestore (survives Vercel deploys/restarts)
  let savedToFirestore = false;
  try {
    const fsPayload: Record<string, unknown> = {
      id: inquiryId,
      workspaceId: PUBLIC_WORKSPACE_ID,
      name: cleanName,
      phone: cleanPhone,
      itemsSummary: cleanSummary,
      status: 'new',
      createdAtIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanCompany) fsPayload.company = cleanCompany;
    if (cleanCity) fsPayload.city = cleanCity;
    if (cleanNotes) fsPayload.notes = cleanNotes;

    await setDoc(doc(db, 'publicInquiries', inquiryId), fsPayload);
    savedToFirestore = true;
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug('Firestore inquiry write fallback:', err);
    }
  }

  // Channel 2: Dispatch email notification & optional server backup via /api/public-inquiries
  let apiSucceeded = false;
  let emailDelivered = false;
  let apiError = '';
  try {
    const resp = await fetch('/api/public-inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        phone: cleanPhone,
        company: cleanCompany,
        city: cleanCity,
        notes: cleanNotes,
        itemsSummary: cleanSummary,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok) {
      apiSucceeded = true;
      emailDelivered = Boolean(data?.emailDelivered);
    } else if (typeof data?.error === 'string') {
      apiError = data.error;
    }
  } catch {
    // Non-blocking when Express backend is unavailable on static hosting
  }

  if (savedToFirestore || apiSucceeded) {
    return {
      ok: true,
      id: inquiryId,
      emailDelivered,
    };
  }

  return {
    ok: false,
    error: apiError || 'تعذر تسجيل الطلب حالياً، يمكنك الإرسال مباشرة عبر زر واتساب.',
  };
}

export interface PublicInquiryRecord {
  id: string;
  name: string;
  phone: string;
  company?: string;
  city?: string;
  notes?: string;
  itemsSummary: string[];
  status?: PublicInquiryStatus;
  createdAt: string;
  emailDelivered?: boolean;
  emailProvider?: string;
  emailError?: string;
  source?: 'firestore' | 'server';
}

export async function fetchAdminInquiries(): Promise<{
  inquiries: PublicInquiryRecord[];
  emailConfigured: boolean;
  provider: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { inquiries: [], emailConfigured: false, provider: 'none' };
  }

  const merged = new Map<string, PublicInquiryRecord>();

  // 1. Read durable inquiries from Firestore
  try {
    const q = query(
      collection(db, 'publicInquiries'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const data = d.data() as Record<string, any>;
      const createdTs =
        typeof data.createdAtIso === 'string' && data.createdAtIso
          ? data.createdAtIso
          : data.createdAt instanceof Timestamp
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
      merged.set(d.id, {
        id: d.id,
        name: String(data.name || ''),
        phone: String(data.phone || ''),
        company: typeof data.company === 'string' ? data.company : undefined,
        city: typeof data.city === 'string' ? data.city : undefined,
        notes: typeof data.notes === 'string' ? data.notes : undefined,
        itemsSummary: Array.isArray(data.itemsSummary) ? data.itemsSummary.map(String) : [],
        status: ['new', 'contacted', 'quoted', 'closed'].includes(data.status)
          ? (data.status as PublicInquiryStatus)
          : 'new',
        createdAt: createdTs,
        emailDelivered: typeof data.emailDelivered === 'boolean' ? data.emailDelivered : undefined,
        emailProvider: typeof data.emailProvider === 'string' ? data.emailProvider : undefined,
        source: 'firestore',
      });
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug('Firestore inquiries query fallback:', err);
    }
  }

  // 2. Also read /api/public-inquiries for email provider status + server-cached items
  let emailConfigured = false;
  let provider = 'none';
  try {
    const idToken = await user.getIdToken();
    const resp = await fetch('/api/public-inquiries', {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        inquiries?: PublicInquiryRecord[];
        emailConfigured?: boolean;
        provider?: string;
      };
      emailConfigured = Boolean(data.emailConfigured);
      provider = data.provider || 'none';
      if (Array.isArray(data.inquiries)) {
        for (const item of data.inquiries) {
          // Deduplicate same phone + close timestamp or exact id
          const alreadyHasPhoneMatch = Array.from(merged.values()).some(
            (existing) =>
              existing.id === item.id ||
              (existing.phone === item.phone &&
                existing.name === item.name &&
                Math.abs(new Date(existing.createdAt).getTime() - new Date(item.createdAt).getTime()) <
                  120_000)
          );
          if (!alreadyHasPhoneMatch) {
            merged.set(item.id, {
              ...item,
              status: item.status || 'new',
              source: 'server',
            });
          }
        }
      }
    }
  } catch {
    // Express endpoint optional on static deployments
  }

  const sorted = Array.from(merged.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return {
    inquiries: sorted,
    emailConfigured,
    provider,
  };
}

export async function updatePublicInquiryStatus(
  id: string,
  status: PublicInquiryStatus
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !id) return;

  try {
    await updateDoc(doc(db, 'publicInquiries', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking if entry originated only in server cache
  }

  try {
    const idToken = await user.getIdToken();
    await fetch(`/api/public-inquiries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ status }),
    });
  } catch {
    // Non-blocking
  }
}

export async function deletePublicInquiry(id: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !id) return;
  try {
    await deleteDoc(doc(db, 'publicInquiries', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `publicInquiries/${id}`);
  }
}
