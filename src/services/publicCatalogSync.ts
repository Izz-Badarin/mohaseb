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
  PublicProductItem,
  PublicProjectShowcaseItem,
  PublicShowcaseSnapshot,
  PublicSolarSystemItem,
  SolarSystemPackage,
} from '../types';
import { DEFAULT_APP_SETTINGS } from '../utils/settings';
import { getCategoryFallbackImage } from '../utils/productThumbnails';

const PUBLIC_WORKSPACE_ID = 'rawafid-main';
const MAX_SNAPSHOT_BYTES = 650_000;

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
  const isDataUri = rawImg.startsWith('data:image/jpeg') || rawImg.startsWith('data:image/png') || rawImg.startsWith('data:image/webp');
  const safeImageUrl =
    !rawImg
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

function sanitizeSolarSystemForPublic(sys: SolarSystemPackage): PublicSolarSystemItem {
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
  };
}

const CURATED_PUBLIC_SOLAR_SYSTEMS: PublicSolarSystemItem[] = [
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

  // Strictly omit clientName, clientPhone, clientAddress, gpsLocation, totalContractValue, and milestones
  return {
    id: String(project.id || '').slice(0, 80),
    projectName: String(project.projectName || 'مشروع طاقة شمسية').slice(0, 180),
    status: project.status,
    assignedEngineer: project.assignedEngineer
      ? String(project.assignedEngineer).slice(0, 100)
      : undefined,
    startDate: project.startDate ? String(project.startDate).slice(0, 32) : undefined,
    sitePhotos: safePhotos,
    equipmentHighlights,
    summary: project.notes ? String(project.notes).slice(0, 260) : undefined,
  };
}

function sanitizeCompanyForPublic(settings: AppSettings): PublicCompanyInfo {
  return {
    companyNameAr: String(settings.companyNameAr || COMPANY_INFO.nameAr).slice(0, 140),
    companyNameEn: String(settings.companyNameEn || COMPANY_INFO.nameEn).slice(0, 140),
    taglineAr: String(settings.taglineAr || COMPANY_INFO.taglineAr).slice(0, 220),
    taglineEn: String(settings.taglineEn || COMPANY_INFO.taglineEn).slice(0, 220),
    locationAr: String(settings.locationAr || COMPANY_INFO.locationAr).slice(0, 160),
    locationEn: String(settings.locationEn || COMPANY_INFO.locationEn).slice(0, 160),
    agentsAr: String(settings.agentsAr || COMPANY_INFO.agentsAr).slice(0, 180),
    agentsEn: String(settings.agentsEn || COMPANY_INFO.agentsEn).slice(0, 180),
    managers:
      Array.isArray(settings.managers) && settings.managers.length > 0
        ? settings.managers.slice(0, 6).map((m) => ({
            name: String(m.name || '').slice(0, 100),
            phone: String(m.phone || '').slice(0, 30),
          }))
        : COMPANY_INFO.managers,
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

export function buildPublicShowcaseSnapshot(params: {
  workspaceId?: string;
  settings: AppSettings;
  products: Product[];
  solarSystems: SolarSystemPackage[];
  projects: Project[];
}): PublicShowcaseSnapshot {
  const workspaceId = params.workspaceId || PUBLIC_WORKSPACE_ID;
  const company = sanitizeCompanyForPublic(params.settings);
  const erpSystems = params.solarSystems.slice(0, 35).map(sanitizeSolarSystemForPublic);
  const erpIds = new Set(erpSystems.map((s) => s.id));
  const solarSystems = [
    ...erpSystems,
    ...CURATED_PUBLIC_SOLAR_SYSTEMS.filter((s) => !erpIds.has(s.id)),
  ].slice(0, 45);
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
    snapshot = {
      ...snapshot,
      products: publicProducts,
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
  const payload = {
    workspaceId: snapshot.workspaceId,
    ownerId: cachedPublicMeta?.ownerId || uid,
    company: snapshot.company,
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

export async function publishPublicShowcase(snapshot: PublicShowcaseSnapshot): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  // Channel 1: Publish to Node/Express public showcase cache with verified Firebase ID token
  try {
    const idToken = await currentUser.getIdToken();
    await fetch('/api/public-showcase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(snapshot),
    });
  } catch {
    // Non-blocking fallback
  }

  // Channel 2: Publish to Firestore publicCatalog/{workspaceId}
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
    const sanitizedSystemsFromSource: PublicSolarSystemItem[] = rawSystems.map((s) => ({
      id: String(s?.id || ''),
      name: String(s?.name || ''),
      capacityKW: Math.max(0, Number(s?.capacityKW) || 0),
      description: String(s?.description || ''),
      components: Array.isArray(s?.components) ? s.components.map((c: any) => String(c || '')) : [],
      warrantyYears: Math.max(1, Number(s?.warrantyYears) || 10),
      targetAudience: ['سكني', 'تجاري', 'زراعي'].includes(s?.targetAudience) ? s.targetAudience : 'سكني',
    }));
    const existingIds = new Set(sanitizedSystemsFromSource.map((s) => s.id));
    const mergedSystems = [
      ...sanitizedSystemsFromSource,
      ...CURATED_PUBLIC_SOLAR_SYSTEMS.filter((s) => !existingIds.has(s.id)),
    ].slice(0, 45);
    return {
      workspaceId: String(raw.workspaceId || workspaceId),
      company: raw.company as PublicCompanyInfo,
      products: sanitizedProducts,
      solarSystems: mergedSystems,
      projects: Array.isArray(raw.projects) ? raw.projects : [],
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
      // Do not throw unhandled error for public unauthenticated visitors if rule is pending deploy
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
): Promise<{ ok: boolean; id?: string; error?: string }> {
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
    return { ok: true, id: data?.id };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم، يمكنك الإرسال مباشرة عبر واتساب.' };
  }
}
