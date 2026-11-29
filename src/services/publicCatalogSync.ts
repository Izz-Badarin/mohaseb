import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  COMPANY_INFO,
  initialProducts,
  initialSolarSystems,
} from '../mockData';
import {
  AppSettings,
  Product,
  Project,
  PublicCompanyInfo,
  PublicInquiryPayload,
  PublicOfficeConfig,
  PublicProductItem,
  PublicProjectShowcaseItem,
  PublicShowcaseSnapshot,
  PublicSiteConfig,
  PublicSolarSystemItem,
  PublicValueConfig,
  SolarSystemPackage,
} from '../types';
import { DEFAULT_APP_SETTINGS } from '../utils/settings';
import { getCategoryFallbackImage } from '../utils/productThumbnails';

const PUBLIC_WORKSPACE_ID = 'rawafid-main';
const MAX_SNAPSHOT_BYTES = 650_000;

export const DEFAULT_INQUIRY_RECIPIENT_EMAILS = [
  'eng.izzbadarin@gmail.com',
  'p8440@ppu.edu.ps',
];

const PUBLIC_OFFICE_DEPT_LABELS = [
  'قسم الهندسة والمبيعات — مكتب السموع',
  'قسم المشاريع والخدمة — مكتب دورا',
];

const LEGACY_HERO_TITLE = 'حلول الطاقة الشمسية والتخزين الذكي بمعايير هندسية موثوقة';
const LEGACY_HERO_SUBTITLE_PREFIX = 'نصمّم ونورّد وننفّذ أنظمة الطاقة الشمسية الهجينة';
const LEGACY_CONTACT_TITLE = 'تواصل مباشر مع إدارة ومهندسي شركة الروافد';
const LEGACY_SVC1_TITLE = 'استمرارية كهرباء بلا انقطاع بأنظمة Deye & LiFePO4';

interface PublicDocMeta {
  ownerId: string;
  createdAt: Timestamp;
}

let cachedPublicMeta: PublicDocMeta | null = null;

function sanitizeProductForPublic(product: Product, allowInlineImage: boolean): PublicProductItem {
  const qty = Number(product.stockQty) || 0;
  const minLimit = Number(product.minLimit) || 0;
  const stockStatus: PublicProductItem['stockStatus'] =
    qty <= 0 ? 'on_order' : qty <= minLimit ? 'low' : 'available';

  const rawImg = typeof product.imageUrl === 'string' ? product.imageUrl.trim() : '';
  const isDataUri =
    rawImg.startsWith('data:image/jpeg') ||
    rawImg.startsWith('data:image/png') ||
    rawImg.startsWith('data:image/webp');
  const safeImageUrl = !rawImg
    ? getCategoryFallbackImage(product.category, product.model || product.brand || product.name)
    : isDataUri && !allowInlineImage
      ? getCategoryFallbackImage(product.category, product.model || product.brand || product.name)
      : rawImg.slice(0, 60_000);

  return {
    id: String(product.id || '').slice(0, 80),
    name: String(product.name || '').slice(0, 180),
    category: product.category,
    brand: String(product.brand || '').slice(0, 80),
    model: String(product.model || '').slice(0, 100),
    specs: product.specs ? String(product.specs).slice(0, 320) : undefined,
    unit: String(product.unit || 'قطعة').slice(0, 30),
    stockStatus,
    imageUrl: safeImageUrl,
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

  const safeOfficesChannels = sourcePhones.slice(0, 6).map((m, idx) => ({
    name: PUBLIC_OFFICE_DEPT_LABELS[idx] || `قسم الاستشارات والمشاريع ${idx + 1}`,
    phone: String(m.phone || '').slice(0, 30),
  }));

  return {
    companyNameAr: String(settings.companyNameAr || COMPANY_INFO.nameAr).slice(0, 140),
    companyNameEn: String(settings.companyNameEn || COMPANY_INFO.nameEn).slice(0, 140),
    taglineAr: String(settings.taglineAr || COMPANY_INFO.taglineAr).slice(0, 220),
    taglineEn: String(settings.taglineEn || COMPANY_INFO.taglineEn).slice(0, 220),
    locationAr: String(settings.locationAr || COMPANY_INFO.locationAr).slice(0, 160),
    locationEn: String(settings.locationEn || COMPANY_INFO.locationEn).slice(0, 160),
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
    theme: settings.theme || 'rawafid',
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
    id: 'off-samou',
    name: 'مكتب السموع',
    address: 'السموع — محافظة الخليل، فلسطين',
    phone: '0594345464',
    hours: 'السبت – الخميس · 8:30 صباحاً – 5:00 مساءً',
  },
  {
    id: 'off-dura',
    name: 'مكتب دورا',
    address: 'دورا — محافظة الخليل، فلسطين',
    phone: '0599973304',
    hours: 'السبت – الخميس · 8:30 صباحاً – 5:00 مساءً',
  },
];

export const DEFAULT_PUBLIC_SITE_CONFIG: PublicSiteConfig = {
  promoEnabled: false,
  promoBadge: 'معاينة هندسية مجانية',
  promoText:
    'احجز معاينة هندسية مجانية وتصميم مخصص لمنظومتك الشمسية عبر مكاتبنا في السموع ودورا وكافة محافظات الوطن.',
  promoCtaLabel: 'اطلب معاينة الآن',

  heroEyebrow: 'الخليل (مكتب السموع · مكتب دورا) · وكلاء Deye & Jinko المعتمدون',
  heroTitle: 'شريككم الموثوق في حلول الطاقة المتجددة والبنية التحتية الذكية',
  heroSubtitle:
    'نعمل على تطوير وتنفيذ حلول طاقة متقدمة تسهم في تعزيز الاعتماد على المصادر النظيفة وتقليل تكاليف التشغيل وتحقيق الاستقلالية الطاقية. من أنظمة الطاقة الشمسية الهجينة وأنظمة التخزين الحديثة إلى حلول إدارة الطاقة والتوسعات المستقبلية، نقدم خدمات متكاملة مبنية على معايير هندسية معتمدة ورؤية طويلة المدى تركز على الاستدامة والموثوقية والقيمة الاستثمارية.',
  heroImageUrl: '',
  heroImageCaption: 'تصميم وتنفيذ هندسي معتمد · مكتب السموع ومكتب دورا',
  heroPrimaryCta: 'اطلب معاينة وعرض سعر',
  heroSecondaryCta: 'تصفح المنتجات والمخزون',

  aboutTag: 'من نحن',
  aboutTitle: 'الروافد لحلول الطاقة البديلة — هندسة متكاملة للاستقلالية الطاقية',
  aboutText:
    'نحن شركة متخصصة في تصميم وتوريد وتنفيذ أنظمة الطاقة الشمسية، وأنظمة تخزين الطاقة المتقدمة، وحلول إدارة الطاقة الذكية للمشاريع السكنية والتجارية والصناعية والزراعية، مع الالتزام بأعلى المعايير الهندسية والوكالات العالمية المعتمدة.',
  aboutSecondaryText:
    'نواكب عملاءنا من مرحلة دراسة الأحمال والتخطيط الهندسي وحتى التركيب والتشغيل والصيانة الدورية عبر طواقمنا الفنية ومكاتبنا في السموع ودورا.',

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
      title: 'مكاتب خدمة ومخزون فعلي',
      description:
        'توافر القطع والبطاريات وقواطع الحماية في مخازننا وخدمة مباشرة عبر مكتب السموع ومكتب دورا.',
    },
  ],

  calculatorTitle: 'حاسبة المنظومة الشمسية وجدول الكميات التقديري',
  calculatorSubtitle:
    'حدّد القدرة المطلوبة ونوع المنظومة ليتم حساب المكونات القياسية فوراً وإرسالها لفريق الهندسة لاعتماد العرض النهائي.',
  contactTag: 'التواصل والاستشارات الهندسية',
  contactTitle: 'تواصل مباشر مع فريق شركة الروافد ومكاتبنا',
  contactSubtitle:
    'احجز موعد معاينة ميدانية لموقعك أو استشر فريقنا الهندسي عبر مكتب السموع أو مكتب دورا لاختيار السعة والبطاريات الأنسب لاستهلاكك الفعلي.',
  officesTitle: 'مكاتبنا ومراكز الخدمة',
  offices: DEFAULT_PUBLIC_OFFICES,
  inquiryEmails: DEFAULT_INQUIRY_RECIPIENT_EMAILS,
  footerNote: 'مكتب السموع · مكتب دورا · الخليل — وكلاء Deye & Jinko المعتمدون',
};

export function sanitizePublicSiteConfig(
  raw?: PublicSiteConfig,
  allowInlineImages = true,
  includePrivate = false
): PublicSiteConfig {
  const cfg = raw || {};
  const str = (val: unknown, fallback: string, max: number) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim().slice(0, max) : fallback;
  const imgStr = (val: unknown) => {
    if (!allowInlineImages || typeof val !== 'string') return '';
    return val.trim().slice(0, 140_000);
  };
  const idList = (arr: unknown) =>
    Array.isArray(arr)
      ? arr.slice(0, 120).map((x) => String(x || '').slice(0, 80)).filter(Boolean)
      : [];

  // Seamlessly migrate legacy defaults to updated copy while keeping custom admin edits
  const rawHeroTitle = typeof cfg.heroTitle === 'string' ? cfg.heroTitle.trim() : '';
  const resolvedHeroTitle =
    !rawHeroTitle || rawHeroTitle === LEGACY_HERO_TITLE
      ? DEFAULT_PUBLIC_SITE_CONFIG.heroTitle || ''
      : rawHeroTitle.slice(0, 240);

  const rawHeroSubtitle = typeof cfg.heroSubtitle === 'string' ? cfg.heroSubtitle.trim() : '';
  const resolvedHeroSubtitle =
    !rawHeroSubtitle || rawHeroSubtitle.startsWith(LEGACY_HERO_SUBTITLE_PREFIX)
      ? DEFAULT_PUBLIC_SITE_CONFIG.heroSubtitle || ''
      : rawHeroSubtitle.slice(0, 900);

  const rawContactTitle = typeof cfg.contactTitle === 'string' ? cfg.contactTitle.trim() : '';
  const resolvedContactTitle =
    !rawContactTitle || rawContactTitle === LEGACY_CONTACT_TITLE
      ? DEFAULT_PUBLIC_SITE_CONFIG.contactTitle || ''
      : rawContactTitle.slice(0, 220);

  const defaultServices = DEFAULT_PUBLIC_SITE_CONFIG.servicesCards || [];
  const hasLegacyServices =
    Array.isArray(cfg.servicesCards) &&
    cfg.servicesCards.length === 4 &&
    cfg.servicesCards[0]?.title === LEGACY_SVC1_TITLE;

  const rawServices =
    Array.isArray(cfg.servicesCards) && cfg.servicesCards.length > 0 && !hasLegacyServices
      ? cfg.servicesCards.slice(0, 8)
      : defaultServices;

  const defaultAgencies = DEFAULT_PUBLIC_SITE_CONFIG.agencies || [];
  const rawAgencies =
    Array.isArray(cfg.agencies) && cfg.agencies.length > 0
      ? cfg.agencies.slice(0, 8)
      : defaultAgencies;

  const defaultAdvantages = DEFAULT_PUBLIC_SITE_CONFIG.advantages || [];
  const rawAdvantages =
    Array.isArray(cfg.advantages) && cfg.advantages.length > 0
      ? cfg.advantages.slice(0, 6)
      : defaultAdvantages;

  const rawValues =
    Array.isArray(cfg.values) && cfg.values.length > 0
      ? cfg.values.slice(0, 8)
      : DEFAULT_PUBLIC_VALUES;

  const rawOffices =
    Array.isArray(cfg.offices) && cfg.offices.length > 0
      ? cfg.offices.slice(0, 6)
      : DEFAULT_PUBLIC_OFFICES;

  const systemImagesOut: Record<string, string> = {};
  if (allowInlineImages && cfg.systemImages && typeof cfg.systemImages === 'object') {
    for (const [k, v] of Object.entries(cfg.systemImages)) {
      if (typeof v === 'string' && v.trim()) {
        systemImagesOut[String(k).slice(0, 80)] = v.trim().slice(0, 75_000);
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
    promoText: str(cfg.promoText, DEFAULT_PUBLIC_SITE_CONFIG.promoText || '', 320),
    promoCtaLabel: str(cfg.promoCtaLabel, DEFAULT_PUBLIC_SITE_CONFIG.promoCtaLabel || 'اطلب معاينة الآن', 60),

    heroEyebrow: typeof cfg.heroEyebrow === 'string' ? cfg.heroEyebrow.trim().slice(0, 220) : '',
    heroTitle: resolvedHeroTitle,
    heroSubtitle: resolvedHeroSubtitle,
    heroImageUrl: imgStr(cfg.heroImageUrl),
    heroImageCaption: str(cfg.heroImageCaption, DEFAULT_PUBLIC_SITE_CONFIG.heroImageCaption || '', 160),
    heroPrimaryCta: str(cfg.heroPrimaryCta, DEFAULT_PUBLIC_SITE_CONFIG.heroPrimaryCta || '', 80),
    heroSecondaryCta: str(cfg.heroSecondaryCta, DEFAULT_PUBLIC_SITE_CONFIG.heroSecondaryCta || '', 80),

    aboutTag: str(cfg.aboutTag, DEFAULT_PUBLIC_SITE_CONFIG.aboutTag || 'من نحن', 80),
    aboutTitle: str(cfg.aboutTitle, DEFAULT_PUBLIC_SITE_CONFIG.aboutTitle || '', 220),
    aboutText: str(cfg.aboutText, DEFAULT_PUBLIC_SITE_CONFIG.aboutText || '', 800),
    aboutSecondaryText: str(cfg.aboutSecondaryText, DEFAULT_PUBLIC_SITE_CONFIG.aboutSecondaryText || '', 700),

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

    projectsSectionTag: str(cfg.projectsSectionTag, DEFAULT_PUBLIC_SITE_CONFIG.projectsSectionTag || '', 120),
    projectsSectionTitle: str(cfg.projectsSectionTitle, DEFAULT_PUBLIC_SITE_CONFIG.projectsSectionTitle || '', 220),
    projectsSectionSubtitle: str(cfg.projectsSectionSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.projectsSectionSubtitle || '', 400),
    hiddenProjectIds: idList(cfg.hiddenProjectIds),
    advantagesTitle: str(cfg.advantagesTitle, DEFAULT_PUBLIC_SITE_CONFIG.advantagesTitle || '', 180),
    advantages: rawAdvantages.map((adv, idx) => ({
      index: str(adv?.index, `0${idx + 1}`, 12),
      title: str(adv?.title, defaultAdvantages[idx]?.title || '', 120),
      description: str(adv?.description, defaultAdvantages[idx]?.description || '', 300),
    })),

    calculatorTitle: str(cfg.calculatorTitle, DEFAULT_PUBLIC_SITE_CONFIG.calculatorTitle || '', 220),
    calculatorSubtitle: str(cfg.calculatorSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.calculatorSubtitle || '', 400),
    contactTag: str(cfg.contactTag, DEFAULT_PUBLIC_SITE_CONFIG.contactTag || '', 120),
    contactTitle: resolvedContactTitle,
    contactSubtitle: str(cfg.contactSubtitle, DEFAULT_PUBLIC_SITE_CONFIG.contactSubtitle || '', 400),
    officesTitle: str(cfg.officesTitle, DEFAULT_PUBLIC_SITE_CONFIG.officesTitle || 'مكاتبنا ومراكز الخدمة', 120),
    offices: rawOffices.map((off, idx) => ({
      id: String(off?.id || `off-${idx + 1}`).slice(0, 40),
      name: str(off?.name, DEFAULT_PUBLIC_OFFICES[idx]?.name || `مكتب ${idx + 1}`, 80),
      address: str(off?.address, DEFAULT_PUBLIC_OFFICES[idx]?.address || 'الخليل - فلسطين', 180),
      phone: typeof off?.phone === 'string' ? off.phone.trim().slice(0, 32) : DEFAULT_PUBLIC_OFFICES[idx]?.phone || '',
      hours: typeof off?.hours === 'string' ? off.hours.trim().slice(0, 120) : DEFAULT_PUBLIC_OFFICES[idx]?.hours || '',
    })),
    footerNote:
      typeof cfg.footerNote === 'string' && cfg.footerNote.trim()
        ? cfg.footerNote.trim().slice(0, 220)
        : DEFAULT_PUBLIC_SITE_CONFIG.footerNote || '',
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

  let publicProducts = params.products
    .slice(0, 150)
    .map((p) => sanitizeProductForPublic(p, true));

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
      .map((p) => sanitizeProductForPublic(p, false));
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
      theme: 'rawafid',
    },
    products: initialProducts,
    solarSystems: initialSolarSystems,
    projects: [],
  });
}

async function writePublicCatalogFirestore(snapshot: PublicShowcaseSnapshot): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'publicCatalog', snapshot.workspaceId);
  const payload: Record<string, unknown> = {
    workspaceId: snapshot.workspaceId,
    ownerId: cachedPublicMeta?.ownerId || uid,
    company: snapshot.company,
    siteConfig: sanitizePublicSiteConfig(snapshot.siteConfig, true, false),
    products: snapshot.products,
    solarSystems: snapshot.solarSystems,
    projects: snapshot.projects,
    publishedAt: snapshot.publishedAt,
    createdAt: cachedPublicMeta?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicCatalog/${snapshot.workspaceId}`);
  }
}

export async function publishPublicShowcase(
  snapshot: PublicShowcaseSnapshot,
  privateInquiryEmails?: string[]
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const cleanPrivateEmails = Array.isArray(privateInquiryEmails)
    ? privateInquiryEmails
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
        .slice(0, 6)
    : undefined;

  // Channel 1: Publish to Node/Express public showcase cache with verified Firebase ID token
  // Note: privateInquiryEmails are stored privately in server .cache/inquiry-recipients.json, NEVER inside snapshot.siteConfig
  try {
    const idToken = await currentUser.getIdToken();
    await fetch('/api/public-showcase', {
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
  } catch {
    // Non-blocking fallback
  }

  // Channel 2: Publish sanitized public snapshot to Firestore publicCatalog/{workspaceId}
  try {
    await writePublicCatalogFirestore(snapshot);
  } catch {
    // Silent fallback when rules deployment is pending; server cache stays live
  }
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

    const sanitizedProducts: PublicProductItem[] = rawProducts.map((p) => ({
      id: String(p?.id || ''),
      name: String(p?.name || ''),
      category: p?.category || 'accessories',
      brand: String(p?.brand || ''),
      model: String(p?.model || ''),
      specs: typeof p?.specs === 'string' ? p.specs : undefined,
      unit: String(p?.unit || 'قطعة'),
      stockStatus: p?.stockStatus || 'available',
      imageUrl: typeof p?.imageUrl === 'string' ? p.imageUrl : undefined,
      sku: typeof p?.sku === 'string' ? p.sku : undefined,
    }));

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
    const cleanCompany: PublicCompanyInfo = {
      ...rawCompany,
      managers: Array.isArray(rawCompany.managers)
        ? rawCompany.managers.map((m, idx) => ({
            name: PUBLIC_OFFICE_DEPT_LABELS[idx] || `قسم الاستشارات والمشاريع ${idx + 1}`,
            phone: String(m?.phone || ''),
          }))
        : [],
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
  try {
    const resp = await fetch('/api/public-inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        error: typeof data?.error === 'string' ? data.error : 'تعذر تسجيل الطلب حالياً.',
      };
    }
    return {
      ok: true,
      id: data?.id,
      emailDelivered: Boolean(data?.emailDelivered),
    };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم، يمكنك الإرسال مباشرة عبر واتساب.' };
  }
}

export interface PublicInquiryRecord {
  id: string;
  name: string;
  phone: string;
  company?: string;
  city?: string;
  notes?: string;
  itemsSummary: string[];
  createdAt: string;
  emailDelivered?: boolean;
  emailProvider?: string;
  emailError?: string;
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
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/public-inquiries', {
    headers: { Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
  if (!resp.ok) {
    throw new Error('تعذر جلب سجل رسائل وطلبات الزبائن.');
  }
  const data = (await resp.json()) as {
    inquiries?: PublicInquiryRecord[];
    emailConfigured?: boolean;
    provider?: string;
  };
  return {
    inquiries: Array.isArray(data.inquiries) ? data.inquiries : [],
    emailConfigured: Boolean(data.emailConfigured),
    provider: data.provider || 'none',
  };
}
