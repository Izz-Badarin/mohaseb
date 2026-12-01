import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import {
  CheckRecord,
  Client,
  ContractAccessoryLine,
  ContractAttachment,
  ContractCurrencyCode,
  ContractEquipmentItem,
  ContractLifecycleStatus,
  ContractMountingSurface,
  ContractPowerSourceType,
  ContractSmartPricingResult,
  ContractState,
  ContractSupplierDirectoryItem,
  ContractType,
  ContractWarehouseProductLine,
  ContractWizardTemplate,
  EnergySettings,
  Invoice,
  MaintenanceReason,
  PaymentMilestone,
  PaymentTermType,
  PowerType,
  Product,
  Project,
  ProjectMaterial,
  QuotationContractDraft,
  SavedContract,
  SavedQuotation,
  SolarSystemPackage,
  Supplier,
  WaReminderLogEntry,
  WaScheduleConfig,
} from '../types';
import {
  COMPANY_INFO,
  CONTRACT_CURRENCY_META,
  DEFAULT_CONTRACT_STATE,
} from '../mockData';
import { RawafidLogo } from './RawafidLogo';
import { ContractQuestionWizard } from './ContractQuestionWizard';
import { QuotationBuilderView } from './QuotationBuilderView';
import {
  buildPaymentNotesFromSplit,
  calculateContractPricingSummary,
  calculateSteelAndAccessories,
  computeSmartContractPricing,
  convertIlsToContractCurrency,
  estimateLaborCost,
  estimateSolarProduction,
  extractPanelAndSystemCounts,
  matchSuppliersByPayment,
  MOUNTING_SURFACE_META,
} from '../utils/contractCalculator';
import {
  FileSignature,
  Printer,
  PackagePlus,
  Lock,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  FolderPlus,
  Sparkles,
  BookmarkCheck,
  FileText,
  Copy,
  FolderOpen,
  Search,
  AlertTriangle,
  RefreshCw,
  MessageCircle,
  ZoomIn,
  ChevronDown,
  ChevronUp,
  Wrench,
  Coins,
  Sun,
  Archive,
  ArchiveRestore,
  Ban,
  CalendarClock,
  BellRing,
  FileDown,
  Clock,
  Info,
  BatteryCharging,
  PlugZap,
  ShieldAlert,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';
import { buildWhatsAppUrl, normalizeWhatsAppPhone } from '../utils/whatsapp';
import { exportA4PagesToPdf } from '../utils/pdfExport';
import { ContractWhatsAppShareModal } from './ContractWhatsAppShareModal';
import {
  computeBatteryWarrantyInfo,
  ContractPowerSourceBadgeInfo,
  deriveContractPowerSourceBadge,
  monitorActiveContractsBatteryWarranty,
} from '../utils/batteryWarrantyMonitor';

export type ContractsSubTab = 'editor' | 'wizard' | 'saved' | 'archive' | 'quotations';

export interface ContractPipelinePayload {
  contractId?: string;
  project: Project;
  invoice: Invoice;
  checks: CheckRecord[];
  clientPayload: {
    existingClientId?: string;
    name: string;
    phone: string;
    address: string;
  };
}

const BATTERY_CAPACITY_TOOLTIP_TEXT =
  'سعة البطاريات (kWh) تشير إلى الطاقة المخزنة القابلة للاستخدام لاحقاً، بينما قدرة النظام (kW / kWp) تشير إلى أقصى طاقة لحظية يمكن للنظام توليدها وتشغيلها.';

const BatteryCapacityInfoTooltip: React.FC<{ align?: 'center' | 'right' }> = ({ align = 'center' }) => {
  const [pinnedOpen, setPinnedOpen] = useState(false);

  return (
    <span
      className="no-print relative inline-flex items-center group/battip"
      onMouseLeave={() => setPinnedOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setPinnedOpen((v) => !v);
        }}
        title={BATTERY_CAPACITY_TOOLTIP_TEXT}
        aria-label={BATTERY_CAPACITY_TOOLTIP_TEXT}
        aria-expanded={pinnedOpen}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 border border-sky-400/50 transition focus:outline-none focus:ring-2 focus:ring-sky-400"
      >
        <Info className="w-2.5 h-2.5" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none absolute bottom-full mb-2 z-50 w-64 rounded-xl border border-sky-400/50 bg-slate-950/95 px-3 py-2 text-right text-[10px] font-normal leading-relaxed text-slate-100 shadow-2xl transition-all duration-150 ${
          align === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2'
        } ${
          pinnedOpen
            ? 'opacity-100 visible translate-y-0'
            : 'opacity-0 invisible translate-y-1 group-hover/battip:opacity-100 group-hover/battip:visible group-hover/battip:translate-y-0 group-focus-within/battip:opacity-100 group-focus-within/battip:visible group-focus-within/battip:translate-y-0'
        }`}
      >
        <span className="block font-extrabold text-sky-300 mb-0.5">الفرق بين سعة البطاريات وقدرة النظام</span>
        <span>
          <strong className="text-emerald-300">سعة البطاريات (kWh)</strong> تشير إلى{' '}
          <strong>الطاقة المخزنة</strong>، بينما{' '}
          <strong className="text-amber-300">قدرة النظام (kW)</strong> تشير إلى{' '}
          <strong>أقصى طاقة لحظية</strong> يمكن للنظام توليدها.
        </span>
      </span>
    </span>
  );
};

const ContractPowerSourceBadge: React.FC<{
  info: ContractPowerSourceBadgeInfo;
  compact?: boolean;
}> = ({ info, compact = false }) => {
  const toneClasses =
    info.tone === 'emerald'
      ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
      : info.tone === 'cyan'
      ? 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200'
      : info.tone === 'amber'
      ? 'bg-amber-500/15 border-amber-500/45 text-amber-300'
      : 'bg-slate-800/80 border-slate-700 text-slate-300';

  const Icon =
    info.mode === 'battery' || info.mode === 'hybrid'
      ? BatteryCharging
      : info.mode === 'grid'
      ? PlugZap
      : Wrench;

  return (
    <span
      title={`${info.badgeText} — ${info.detailText}`}
      className={`inline-flex items-center gap-1.5 rounded-lg border font-bold ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${toneClasses}`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
      <span>{compact ? info.shortText : info.badgeText}</span>
    </span>
  );
};

interface ContractsViewProps {
  clients: Client[];
  products: Product[];
  catalog: ContractEquipmentItem[];
  onCatalogChange: React.Dispatch<React.SetStateAction<ContractEquipmentItem[]>>;
  suppliersDirectory: ContractSupplierDirectoryItem[];
  savedContracts?: SavedContract[];
  onSaveContract?: (saved: SavedContract) => void;
  onDeleteSavedContract?: (id: string) => void;
  onCancelContractWithReversal?: (contractId: string, reason: string) => void;
  savedQuotations?: SavedQuotation[];
  onSaveQuotation?: (quotation: SavedQuotation) => void;
  onDeleteQuotation?: (id: string) => void;
  wizardTemplates?: ContractWizardTemplate[];
  onSaveWizardTemplate?: (tpl: ContractWizardTemplate) => void;
  onDeleteWizardTemplate?: (id: string) => void;
  onRegisterProjectFromContract?: (project: Project) => void;
  onConvertContractToPipeline?: (payload: ContractPipelinePayload) => void;
  incomingQuotationDraft?: QuotationContractDraft | null;
  onClearQuotationDraft?: () => void;
  onAddSupplierWithDirectory?: (sup: Supplier, dirItem: ContractSupplierDirectoryItem) => void;
  initialSubTab?: ContractsSubTab;
  navNonce?: number;
  contractAttachments?: ContractAttachment[];
  projects?: Project[];
  onAddContractAttachment?: (attachment: ContractAttachment) => void;
  onDeleteContractAttachment?: (attachmentId: string) => void;
  energySettings?: EnergySettings;
  solarSystems?: SolarSystemPackage[];
}

const EQUIPMENT_CATEGORIES = [
  'ألواح شمسية',
  'طاقة الرياح',
  'عواكس (Inverters)',
  'بطاريات (BESS)',
  'قواطع وحماية',
  'هياكل وتركيب',
];

const DEFAULT_WIZARD_TEMPLATES: ContractWizardTemplate[] = [
  {
    id: 'tpl-villa-12kw',
    name: 'باقة فيلا سكنية LV 12kW + تخزين 32kWh',
    description: 'نظام هايبرد جهد منخفض LV (48V) 3 فاز مع عاكس Deye 12kW وبطاريتين ليثيوم 32kWh.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'residential',
    targetKw: 12,
    phaseType: '3p',
    voltageClass: 'LV',
    batteryOption: '32kwh',
    includeWind: false,
    includeProtectionAndMounting: true,
    mountingSurface: 'concrete_roof',
    priorityNeed: 'backup_power',
    currency: 'ILS',
    taxMode: 'inclusive',
    downPaymentPercent: 50,
    installmentsCount: 3,
    executionDays: 10,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 50% نقداً عند التوقيع، والباقي على 3 شيكات شهرية متتالية',
    customTerms: 'شامل التمديدات والكوابل حتى لوحة القواطع الرئيسية وتفعيل تطبيق المراقبة الذكي عبر Wi-Fi.',
    selectedItems: [],
  },
  {
    id: 'tpl-hv-villa-16kw',
    name: 'نظام فيلا / مشروع جهد عالي HV 16kW + Deye BOS-G HV',
    description: 'نظام جهد عالي High Voltage بقدرة 16kW (3 فاز) مع بطاريات HV 30.7kWh وصندوق حماية BMS HV.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'residential',
    targetKw: 16,
    phaseType: '3p',
    voltageClass: 'HV',
    batteryOption: '32kwh',
    includeWind: false,
    includeProtectionAndMounting: true,
    mountingSurface: 'concrete_roof',
    priorityNeed: 'backup_power',
    currency: 'ILS',
    taxMode: 'inclusive',
    downPaymentPercent: 50,
    installmentsCount: 3,
    executionDays: 12,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 50% نقداً عند التوقيع، والباقي على 3 شيكات بنكية شهرية',
    customTerms: 'منظومة جهد عالي HV تشمل كوابل Amphenol 1000V وقاطع فصل جهد عالي وتفعيل تطبيق المراقبة.',
    selectedItems: [],
  },
  {
    id: 'tpl-hv-industrial-50kw',
    name: 'نظام مصنع / مزرعة جهد عالي HV 20kW–50kW',
    description: 'منظومة صناعية جهد عالي HV مع عاكس Deye 50kW HV وبطاريات Deye GB-L / Dyness HV وحماية كاملة.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'industrial',
    targetKw: 50,
    phaseType: '3p',
    voltageClass: 'HV',
    batteryOption: '48kwh',
    includeWind: false,
    includeProtectionAndMounting: true,
    mountingSurface: 'metal_roof',
    priorityNeed: 'backup_power',
    currency: 'USD',
    taxMode: 'exclusive',
    downPaymentPercent: 50,
    installmentsCount: 4,
    executionDays: 21,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 50% عند التوقيع، 30% عند التوريد، و20% عند التشغيل التجريبي',
    customTerms: 'شامل صندوق تجميع HV DC Combiner ونظام تأريض صناعي وفحص أحمال 3 فاز.',
    selectedItems: [],
  },
  {
    id: 'tpl-commercial-24kw',
    name: 'مشروع تجاري 24kW بدون بطاريات (توفير نهار)',
    description: 'محل أو شركة تجارية بقدرة 24kW لتخفيض فاتورة الكهرباء النهارية (On-Grid).',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'commercial',
    targetKw: 24,
    phaseType: '3p',
    voltageClass: 'LV',
    batteryOption: 'none',
    includeWind: false,
    includeProtectionAndMounting: true,
    mountingSurface: 'metal_roof',
    priorityNeed: 'bill_saving',
    currency: 'ILS',
    taxMode: 'inclusive',
    downPaymentPercent: 40,
    installmentsCount: 4,
    executionDays: 14,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 40% عند التوقيع والباقي شيكات بنكية شهرية',
    customTerms: 'شامل الفحص والتشغيل التجريبي والتنسيق الفني لعداد الطاقة.',
    selectedItems: [],
  },
  {
    id: 'tpl-hybrid-wind-offgrid',
    name: 'نظام هجين مستقل HV (شمس + رياح + 48kWh)',
    description: 'مزرعة أو منطقة نائية تحتاج استقلالية تامة عن الشبكة مع توربين رياح 3kW وتخزين HV.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'agricultural',
    targetKw: 12,
    phaseType: '3p',
    voltageClass: 'HV',
    batteryOption: '48kwh',
    includeWind: true,
    includeProtectionAndMounting: true,
    mountingSurface: 'ground',
    priorityNeed: 'off_grid',
    currency: 'USD',
    taxMode: 'exclusive',
    downPaymentPercent: 50,
    installmentsCount: 2,
    executionDays: 18,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 50% نقداً عند التوقيع و50% عند التسليم والتشغيل',
    customTerms: 'شامل قواعد خرسانية وبرج تثبيت توربين الرياح المقاوم للرياح العالية.',
    selectedItems: [],
  },
];

const formatLocalIso = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const addMonthsIso = (baseIso: string, monthsToAdd: number): string => {
  const parts = (baseIso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + monthsToAdd);
    return formatLocalIso(fallback);
  }
  const [y, m, day] = parts;
  const targetMonthIndex = m - 1 + monthsToAdd;
  const lastDayOfTarget = new Date(y, targetMonthIndex + 1, 0).getDate();
  return formatLocalIso(new Date(y, targetMonthIndex, Math.min(day, lastDayOfTarget)));
};

const addDaysIso = (baseIso: string, daysToAdd: number): string => {
  const parts = (baseIso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + daysToAdd);
    return formatLocalIso(fallback);
  }
  return formatLocalIso(new Date(parts[0], parts[1] - 1, parts[2] + daysToAdd));
};

const recalcMaintDates = (startOrInstIso: string, freeMonths: number) => {
  const safeBase = startOrInstIso || formatLocalIso(new Date());
  const safeFree = Math.max(0, Number(freeMonths) || 0);
  const maintStart = addMonthsIso(safeBase, safeFree);
  const maintEnd = addMonthsIso(maintStart, 12);
  const maintRenew = addDaysIso(maintEnd, -30);
  return { maintStart, maintEnd, maintRenew };
};

const getContractLifecycleStatus = (contractState: ContractState): ContractLifecycleStatus =>
  contractState.contractStatus || 'active';

const isContractArchived = (contractState: ContractState): boolean =>
  getContractLifecycleStatus(contractState) !== 'active';

const isContractOlderThanDays = (contractState: ContractState, days = 90): boolean => {
  if (!contractState.contractDate) return false;
  const parsed = new Date(contractState.contractDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const diffMs = Date.now() - parsed.getTime();
  return diffMs >= days * 24 * 60 * 60 * 1000;
};

const DEFAULT_CONTRACT_EXPIRY_ALERT_DAYS = 30;

const parseLocalIsoDate = (iso?: string): Date | null => {
  if (!iso) return null;
  const parts = iso.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

const getDaysUntilIso = (iso?: string): number | null => {
  const target = parseLocalIsoDate(iso);
  if (!target) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

const getContractExpiryDate = (contractState: ContractState): string | null => {
  const explicit = (contractState.expiryDate || '').trim();
  if (explicit) return explicit;
  if (contractState.contractType === 'maintenance') {
    const maintEnd = (contractState.maintEnd || '').trim();
    return maintEnd || null;
  }
  return null;
};

const getContractAlertWindowDays = (contractState: ContractState, globalWindowDays: number): number => {
  const custom = Number(contractState.renewalAlertDays);
  if (Number.isFinite(custom) && custom > 0) return Math.round(custom);
  return globalWindowDays;
};

const formatExpiryCountdown = (daysLeft: number): string => {
  if (daysLeft < 0) return `منتهي منذ ${Math.abs(daysLeft)} يوم`;
  if (daysLeft === 0) return 'ينتهي اليوم';
  if (daysLeft === 1) return 'ينتهي غداً';
  if (daysLeft === 2) return 'ينتهي بعد يومين';
  return `متبقي ${daysLeft} يوم`;
};

const buildRenewalContractNumber = (currentNum: string): string => {
  const trimmed = (currentNum || 'RW-2026').trim();
  const match = trimmed.match(/^(.*)-R(\d+)$/i);
  if (match) {
    const nextIdx = (parseInt(match[2], 10) || 1) + 1;
    return `${match[1]}-R${nextIdx}`;
  }
  return `${trimmed}-R1`;
};

const DEFAULT_WA_SCHEDULE_CONFIG: WaScheduleConfig = {
  enabled: true,
  triggerDaysBefore: 30,
  sendTime: '09:00',
  repeatEveryDays: 7,
  templateKey: 'friendly',
};

export const ContractsView: React.FC<ContractsViewProps> = ({
  clients,
  products,
  catalog,
  onCatalogChange,
  suppliersDirectory,
  savedContracts: savedContractsProp,
  onSaveContract,
  onDeleteSavedContract,
  onCancelContractWithReversal,
  savedQuotations: savedQuotationsProp = [],
  onSaveQuotation,
  onDeleteQuotation,
  wizardTemplates: wizardTemplatesProp,
  onSaveWizardTemplate,
  onDeleteWizardTemplate,
  onRegisterProjectFromContract,
  onConvertContractToPipeline,
  incomingQuotationDraft = null,
  onClearQuotationDraft,
  onAddSupplierWithDirectory,
  initialSubTab = 'editor',
  navNonce = 0,
  contractAttachments = [],
  projects = [],
  onAddContractAttachment,
  onDeleteContractAttachment,
  energySettings,
  solarSystems = [],
}) => {
  const { settings, updateSettings } = useAppSettings();
  const [subTab, setSubTab] = useState<ContractsSubTab>(initialSubTab);
  const lastHandledDraftNonceRef = useRef<number | null>(null);
  const cloudSyncDebounceRef = useRef<number | null>(null);
  const hasUserEditedRef = useRef<boolean>(false);
  const hasHydratedFirstCloudContractRef = useRef<boolean>(false);
  const contractPrintRef = useRef<HTMLDivElement | null>(null);
  const summaryPdfRef = useRef<HTMLDivElement | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingSummaryPdf, setIsExportingSummaryPdf] = useState(false);
  const setCatalog = onCatalogChange;

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, navNonce]);

  const initialContract = savedContractsProp?.[0];
  const [activeContractId, setActiveContractId] = useState<string>(() => initialContract?.id || 'sc-initial');
  const [state, _setState] = useState<ContractState>(() => initialContract?.state || DEFAULT_CONTRACT_STATE);
  const setState: React.Dispatch<React.SetStateAction<ContractState>> = (action) => {
    hasUserEditedRef.current = true;
    _setState(action);
  };
  const [localFallbackContracts, setLocalFallbackContracts] = useState<SavedContract[]>(() =>
    initialContract
      ? [initialContract]
      : [{ id: 'sc-initial', updatedAt: new Date().toISOString(), state: DEFAULT_CONTRACT_STATE }]
  );
  const [localFallbackQuotations, setLocalFallbackQuotations] = useState<SavedQuotation[]>([]);
  const [localFallbackTemplates, setLocalFallbackTemplates] = useState<ContractWizardTemplate[]>(
    DEFAULT_WIZARD_TEMPLATES
  );

  const effectiveLogoUrl = settings.logoDataUrl || '';

  const savedContracts = useMemo(() => {
    if (savedContractsProp) {
      if (savedContractsProp.length > 0) return savedContractsProp;
      return [{ id: activeContractId, updatedAt: new Date().toISOString(), state }];
    }
    return localFallbackContracts;
  }, [savedContractsProp, localFallbackContracts, activeContractId, state]);

  const savedQuotations = savedQuotationsProp.length > 0 || onSaveQuotation ? savedQuotationsProp : localFallbackQuotations;

  const wizardTemplates = useMemo(() => {
    if (wizardTemplatesProp) {
      return wizardTemplatesProp.length > 0 ? wizardTemplatesProp : DEFAULT_WIZARD_TEMPLATES;
    }
    return localFallbackTemplates;
  }, [wizardTemplatesProp, localFallbackTemplates]);

  // Hydrate editor once from cloud when savedContracts arrive for the first time
  useEffect(() => {
    if (
      savedContractsProp &&
      savedContractsProp.length > 0 &&
      !hasHydratedFirstCloudContractRef.current &&
      !hasUserEditedRef.current
    ) {
      hasHydratedFirstCloudContractRef.current = true;
      setActiveContractId(savedContractsProp[0].id);
      _setState(savedContractsProp[0].state);
    }
  }, [savedContractsProp]);

  const [savedSearch, setSavedSearch] = useState('');
  const [savedFilterMode, setSavedFilterMode] = useState<'all' | 'expiring'>('all');
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<'all' | 'completed' | 'canceled' | 'archived'>('all');

  const expiryAlertWindowDays =
    Number(settings.expiryAlertWindowDays) > 0
      ? Number(settings.expiryAlertWindowDays)
      : DEFAULT_CONTRACT_EXPIRY_ALERT_DAYS;

  const setExpiryAlertWindowDays = (days: number) => {
    const clean = Math.max(1, Math.min(180, Number(days) || DEFAULT_CONTRACT_EXPIRY_ALERT_DAYS));
    updateSettings({ expiryAlertWindowDays: clean });
  };

  const [showExpiryAlertsPanel, setShowExpiryAlertsPanel] = useState<boolean>(true);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState<boolean>(false);

  const waScheduleConfig: WaScheduleConfig = settings.waScheduleConfig
    ? { ...DEFAULT_WA_SCHEDULE_CONFIG, ...settings.waScheduleConfig }
    : DEFAULT_WA_SCHEDULE_CONFIG;

  const setWaScheduleConfig = (
    updater: WaScheduleConfig | ((prev: WaScheduleConfig) => WaScheduleConfig)
  ) => {
    const next = typeof updater === 'function' ? updater(waScheduleConfig) : updater;
    updateSettings({ waScheduleConfig: next });
  };

  const waReminderLogs: Record<string, WaReminderLogEntry> = settings.waReminderLogs || {};

  const setWaReminderLogs = (
    updater:
      | Record<string, WaReminderLogEntry>
      | ((prev: Record<string, WaReminderLogEntry>) => Record<string, WaReminderLogEntry>)
  ) => {
    const next = typeof updater === 'function' ? updater(waReminderLogs) : updater;
    updateSettings({ waReminderLogs: next });
  };

  const [reminderDraft, setReminderDraft] = useState<{
    contractId: string;
    contractNumber: string;
    clientName: string;
    phone: string;
    expiryDate: string;
    daysLeft: number | null;
    contractTypeLabel: string;
    templateKey: 'friendly' | 'urgent' | 'maintenance';
    message: string;
  } | null>(null);
  const [reminderCopied, setReminderCopied] = useState(false);
  const [waShareDraft, setWaShareDraft] = useState<{
    contractId: string;
    contractState: ContractState;
    phone: string;
    introNote?: string;
    mode?: 'image' | 'table';
  } | null>(null);

  // Quick Add Bar & Filter State
  const [quickEqId, setQuickEqId] = useState<string>(() => catalog[0]?.id || '');
  const [quickQty, setQuickQty] = useState<number>(1);
  const [quickSupId, setQuickSupId] = useState<string>(() => catalog[0]?.suppliers[0]?.supplierId || '');
  const [quickEqSearch, setQuickEqSearch] = useState<string>('');
  const [clientQuickSearch, setClientQuickSearch] = useState<string>('');

  // Warehouse Product Picker for Smart Pricing
  const [smartProdId, setSmartProdId] = useState<string>(() => products[0]?.id || '');
  const [smartProdQty, setSmartProdQty] = useState<number>(1);
  const [smartProdSearch, setSmartProdSearch] = useState<string>('');

  // Accordion Steps & Delete Confirmation State
  const [confirmDeleteContractId, setConfirmDeleteContractId] = useState<string | null>(null);
  const [editorMobilePane, setEditorMobilePane] = useState<'form' | 'preview'>('form');
  const [sidebarSteps, setSidebarSteps] = useState<{
    basics: boolean;
    equipment: boolean;
    pricing: boolean;
    extras: boolean;
  }>({
    basics: true,
    equipment: true,
    pricing: false,
    extras: false,
  });

  const toggleSidebarStep = (step: keyof typeof sidebarSteps) => {
    setSidebarSteps((prev) => ({ ...prev, [step]: !prev[step] }));
  };

  const setAllSidebarSteps = (open: boolean) => {
    setSidebarSteps({ basics: open, equipment: open, pricing: open, extras: open });
  };

  const filteredQuickCatalog = useMemo(() => {
    const q = quickEqSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (eq) => eq.name.toLowerCase().includes(q) || eq.category.toLowerCase().includes(q)
    );
  }, [catalog, quickEqSearch]);

  const filteredSmartProducts = useMemo(() => {
    const q = smartProdSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.model || '').toLowerCase().includes(q)
    );
  }, [products, smartProdSearch]);

  const filteredClientsForContract = useMemo(() => {
    const q = clientQuickSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [clients, clientQuickSearch]);

  // Catalog Modal & Preview state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [catalogFilter, setCatalogFilter] = useState<string>('ALL');
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [previewZoom, setPreviewZoom] = useState<number>(0.85);
  const [showProfitBox, setShowProfitBox] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // New Equipment Form state
  const [newEqCategory, setNewEqCategory] = useState('ألواح شمسية');
  const [newEqName, setNewEqName] = useState('');
  const [newEqWarranty, setNewEqWarranty] = useState('5 سنوات');
  const [newEqPowerType, setNewEqPowerType] = useState<PowerType>('none');
  const [newEqPower, setNewEqPower] = useState<number>(0);
  const [newEqSupplierVal, setNewEqSupplierVal] = useState<string>(suppliersDirectory[0]?.id || '__NEW__');
  const [newEqCost, setNewEqCost] = useState<number>(1000);
  const [inlineSupCompany, setInlineSupCompany] = useState('');
  const [inlineSupPerson, setInlineSupPerson] = useState('');
  const [inlineSupTerm, setInlineSupTerm] = useState<PaymentTermType>('cheque');
  const [inlineSupDays, setInlineSupDays] = useState<number>(60);

  const persistContractRecord = (saved: SavedContract) => {
    if (onSaveContract) {
      onSaveContract(saved);
    } else {
      setLocalFallbackContracts((prev) => {
        const idx = prev.findIndex((c) => c.id === saved.id);
        return idx >= 0 ? prev.map((c, i) => (i === idx ? saved : c)) : [saved, ...prev];
      });
    }
  };

  const pendingAutoSaveRef = useRef<{ id: string; state: ContractState } | null>(null);
  const persistContractRecordRef = useRef(persistContractRecord);
  persistContractRecordRef.current = persistContractRecord;

  const flushPendingContractSave = () => {
    if (cloudSyncDebounceRef.current) {
      window.clearTimeout(cloudSyncDebounceRef.current);
      cloudSyncDebounceRef.current = null;
    }
    const pending = pendingAutoSaveRef.current;
    if (pending) {
      pendingAutoSaveRef.current = null;
      persistContractRecordRef.current({
        id: pending.id,
        updatedAt: new Date().toISOString(),
        state: pending.state,
      });
    }
  };

  // Auto-save edits of the active contract to Firestore (via App.tsx) with debounce
  useEffect(() => {
    if (!hasUserEditedRef.current) return;
    pendingAutoSaveRef.current = { id: activeContractId, state };
    if (cloudSyncDebounceRef.current) {
      window.clearTimeout(cloudSyncDebounceRef.current);
    }
    cloudSyncDebounceRef.current = window.setTimeout(() => {
      cloudSyncDebounceRef.current = null;
      const pending = pendingAutoSaveRef.current;
      pendingAutoSaveRef.current = null;
      if (pending) {
        persistContractRecordRef.current({
          id: pending.id,
          updatedAt: new Date().toISOString(),
          state: pending.state,
        });
      }
    }, 650);
    return () => {
      if (cloudSyncDebounceRef.current) {
        window.clearTimeout(cloudSyncDebounceRef.current);
        cloudSyncDebounceRef.current = null;
      }
    };
  }, [state, activeContractId]);

  // Flush any pending unsaved contract edit if user switches tabs or closes the browser
  useEffect(() => {
    const onPageHide = () => flushPendingContractSave();
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      flushPendingContractSave();
    };
  }, []);

  // Keep quickSupId synced with selected quickEqId
  useEffect(() => {
    const eq = catalog.find((e) => e.id === quickEqId);
    if (eq && eq.suppliers.length > 0) {
      if (!eq.suppliers.some((s) => s.supplierId === quickSupId)) {
        setQuickSupId(eq.suppliers[0].supplierId);
      }
    } else if (catalog.length > 0 && !eq) {
      setQuickEqId(catalog[0].id);
      setQuickSupId(catalog[0].suppliers[0]?.supplierId || '');
    }
  }, [quickEqId, catalog, quickSupId]);

  const findLinkedProduct = (eq: ContractEquipmentItem): Product | undefined => {
    if (eq.linkedProductId) {
      const exact = products.find((p) => p.id === eq.linkedProductId);
      if (exact) return exact;
    }
    const eqNorm = eq.name.toLowerCase();
    return products.find((p) => {
      const pName = p.name.toLowerCase();
      const pModel = p.model.toLowerCase();
      return (pModel.length >= 3 && eqNorm.includes(pModel)) || eqNorm.includes(pName) || pName.includes(eqNorm);
    });
  };

  const mapWarehouseCategoryToContractCategory = (cat: Product['category']): string => {
    switch (cat) {
      case 'panels':
        return 'ألواح شمسية';
      case 'wind':
        return 'طاقة الرياح';
      case 'inverters':
        return 'عواكس (Inverters)';
      case 'batteries':
        return 'بطاريات (BESS)';
      case 'breakers':
      case 'cables':
        return 'قواطع وحماية';
      default:
        return 'هياكل وتركيب';
    }
  };

  const handleSyncWarehouseToCatalog = () => {
    const existingLinkedIds = new Set(
      catalog.map((c) => c.linkedProductId || findLinkedProduct(c)?.id).filter(Boolean)
    );
    const missing = products.filter((p) => !existingLinkedIds.has(p.id));
    if (missing.length === 0) {
      showNotice('جميع أصناف المستودع مربوطة ومزامنة بالفعل في كتالوج العقود.');
      return;
    }

    const addedItems: ContractEquipmentItem[] = missing.map((p) => {
      const matchedSup =
        suppliersDirectory.find((s) => p.supplierName.includes(s.name) || (s.companyName && p.supplierName.includes(s.companyName))) ||
        suppliersDirectory[0];
      const inferPower = (): { power: number; powerType: PowerType } => {
        if (p.category === 'panels') {
          const m = p.name.match(/(\d{3,4})\s*(w|واط)/i);
          return { power: m ? Number(m[1]) : 550, powerType: 'solar_w' };
        }
        if (p.category === 'inverters') {
          const m = p.name.match(/(\d+(?:\.\d+)?)\s*(kw|كيلو)/i);
          return { power: m ? Number(m[1]) : 10, powerType: 'inverter_kw' };
        }
        if (p.category === 'wind') {
          const m = p.name.match(/(\d+(?:\.\d+)?)\s*(kw|كيلو)/i);
          return { power: m ? Number(m[1]) : 3, powerType: 'wind_kw' };
        }
        return { power: 0, powerType: 'none' };
      };
      const { power, powerType } = inferPower();
      return {
        id: `eq-prod-${p.id}`,
        category: mapWarehouseCategoryToContractCategory(p.category),
        name: `${p.name}${p.brand ? ` (${p.brand})` : ''}`,
        warranty: p.category === 'panels' ? '25 سنة إنتاجية / 12 سنة مصنعية' : '5 سنوات',
        power,
        powerType,
        linkedProductId: p.id,
        suppliers: [
          {
            supplierId: matchedSup?.id || 'sup-default',
            name: p.supplierName || matchedSup?.name || 'مورد المستودع',
            cost: p.supplierPrice || p.costPrice,
            term: matchedSup?.term || 'credit',
            days: matchedSup?.days || 30,
          },
        ],
      };
    });

    setCatalog((prev) => [...addedItems, ...prev]);
    showNotice(`تم استيراد ومزامنة ${addedItems.length} صنف جديد من المستودع إلى كتالوج العقود.`);
  };

  // Convert incoming quotation draft into an editable Contract
  useEffect(() => {
    if (!incomingQuotationDraft || lastHandledDraftNonceRef.current === incomingQuotationDraft.nonce) return;
    lastHandledDraftNonceRef.current = incomingQuotationDraft.nonce;

    const newCatalogAdditions: ContractEquipmentItem[] = [];
    const marginRatio = Math.max(0, energySettings?.profitRules?.targetMarginPercent ?? 18) / 100;
    const selectedFromQuote = incomingQuotationDraft.items.map((qi) => {
      const found = catalog.find(
        (c) =>
          c.id === qi.productId ||
          c.linkedProductId === qi.productId ||
          findLinkedProduct(c)?.id === qi.productId ||
          c.name.trim().toLowerCase() === qi.name.trim().toLowerCase()
      );
      if (found) {
        return {
          eqId: found.id,
          qty: Math.max(1, Number(qi.qty) || 1),
          supplierId: found.suppliers[0]?.supplierId || '',
        };
      }
      const prod = products.find((p) => p.id === qi.productId);
      const inferCategoryFromName = (itemName: string): string => {
        const t = itemName.toLowerCase();
        if (t.includes('لوح') || t.includes('jinko') || t.includes('solar')) return 'ألواح شمسية';
        if (t.includes('انفرتر') || t.includes('عاكس') || t.includes('deye sun-')) return 'عواكس (Inverters)';
        if (t.includes('بطار') || t.includes('kwh') || t.includes('bos-g') || t.includes('gb-l')) return 'بطاريات (BESS)';
        if (t.includes('قاطع') || t.includes('حماية') || t.includes('bms') || t.includes('spd')) return 'قواطع وحماية';
        return 'هياكل وتركيب';
      };
      const newEqId = `eq-qt-${qi.productId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const wattMatch = qi.name.match(/(\d{3,4})\s*w/i);
      const kwMatch = qi.name.match(/(\d+(?:\.\d+)?)\s*kw\b/i);
      const createdEq: ContractEquipmentItem = {
        id: newEqId,
        category: prod ? mapWarehouseCategoryToContractCategory(prod.category) : inferCategoryFromName(qi.name),
        name: qi.name,
        warranty: '5 سنوات',
        power: wattMatch ? Number(wattMatch[1]) : kwMatch ? Number(kwMatch[1]) : 0,
        powerType: wattMatch ? 'solar_w' : kwMatch ? 'inverter_kw' : 'none',
        voltageClass: incomingQuotationDraft.voltageClass,
        linkedProductId: prod?.id,
        suppliers: [
          {
            supplierId: suppliersDirectory[0]?.id || 'sup-default',
            name: prod?.supplierName || suppliersDirectory[0]?.name || 'مورد',
            cost:
              prod?.supplierPrice ||
              prod?.costPrice ||
              Number((qi.price / (1 + marginRatio)).toFixed(2)),
            term: 'credit',
            days: 30,
          },
        ],
      };
      newCatalogAdditions.push(createdEq);
      return {
        eqId: newEqId,
        qty: Math.max(1, Number(qi.qty) || 1),
        supplierId: createdEq.suppliers[0].supplierId,
      };
    });

    if (newCatalogAdditions.length > 0) {
      setCatalog((prev) => [...newCatalogAdditions, ...prev]);
    }

    const newContractNum = `RW-2026-${String(savedContracts.length + 101).padStart(4, '0')}`;
    const totalIls = Number(incomingQuotationDraft.totalAmountIls) || 0;
    const draftNotes = [
      incomingQuotationDraft.stringConfig ? `توزيع الألواح والسلاسل: ${incomingQuotationDraft.stringConfig}` : '',
      incomingQuotationDraft.accessoriesSummary ? `ملخص الإكسسوارات: ${incomingQuotationDraft.accessoriesSummary}` : '',
      incomingQuotationDraft.notes || '',
    ]
      .filter(Boolean)
      .join('\n');

    const nextState: ContractState = {
      ...DEFAULT_CONTRACT_STATE,
      contractType: 'turnkey',
      currency: 'ILS',
      contractNumber: newContractNum,
      contractDate: new Date().toISOString().split('T')[0],
      clientName: incomingQuotationDraft.clientName,
      clientId: incomingQuotationDraft.clientId || '',
      clientPhone: incomingQuotationDraft.clientPhone || '',
      clientAddress: incomingQuotationDraft.clientAddress || 'الخليل - فلسطين',
      voltageClass: incomingQuotationDraft.voltageClass,
      targetMarginPercent: energySettings?.profitRules?.targetMarginPercent ?? DEFAULT_CONTRACT_STATE.targetMarginPercent,
      contractTotal: Number(totalIls.toFixed(2)),
      downPayment: Number((totalIls * 0.5).toFixed(2)),
      installmentsCount: 2,
      clientNeedsSummary: incomingQuotationDraft.projectName,
      customTerms: draftNotes || DEFAULT_CONTRACT_STATE.customTerms,
      selectedItems: selectedFromQuote,
      contractStatus: 'active',
      archivedAt: undefined,
    };

    const newId = `sc-${Date.now()}`;
    setActiveContractId(newId);
    setState(nextState);
    persistContractRecord({ id: newId, updatedAt: new Date().toISOString(), state: nextState });
    setSubTab('editor');
    showNotice(`تم تحويل توصية مركز الطاقة الذكي لـ "${incomingQuotationDraft.clientName}" إلى مسودة عقد رقم ${newContractNum}.`);
    onClearQuotationDraft?.();
  }, [incomingQuotationDraft]);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleExportContractPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const safeNum = (state.contractNumber || 'contract').replace(/[^0-9A-Za-z\u0600-\u06FF_-]/g, '_');
      const savedName = await exportA4PagesToPdf(contractPrintRef.current, `rawafid-contract-${safeNum}.pdf`, {
        pageSelector: '.contract-a4-page',
      });
      showNotice(`تم تصدير العقد بصيغة PDF على الورق الرسمي للشركة (${savedName}).`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر إنشاء ملف PDF.';
      showNotice(message);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportSelectedContractSummaryPdf = async () => {
    if (isExportingSummaryPdf) return;
    setIsExportingSummaryPdf(true);
    try {
      const safeNum = (state.contractNumber || 'contract').replace(/[^0-9A-Za-z\u0600-\u06FF_-]/g, '_');
      const savedName = await exportA4PagesToPdf(
        summaryPdfRef.current,
        `rawafid-contract-details-${safeNum}.pdf`,
        { pageSelector: '.contract-summary-a4-page' }
      );
      showNotice(`تم تصدير تفاصيل العقد المختار إلى ملف PDF مهني (${savedName}).`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر تصدير بطاقة تفاصيل العقد PDF.';
      showNotice(message);
    } finally {
      setIsExportingSummaryPdf(false);
    }
  };

  const formatMoney = (amount: number, currency: ContractCurrencyCode = state.currency) => {
    const sym = CONTRACT_CURRENCY_META[currency].symbol;
    return `${Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${sym}`;
  };

  const updateField = <K extends keyof ContractState>(key: K, val: ContractState[K]) => {
    setState((prev) => ({ ...prev, [key]: val }));
  };

  const handleSwitchContractType = (nextType: ContractType) => {
    setState((prev) => {
      if (nextType === 'supply') {
        const filteredItems = prev.selectedItems.filter((it) => {
          const eq = catalog.find((c) => c.id === it.eqId);
          return !eq?.category.includes('هياكل');
        });
        return {
          ...prev,
          contractType: 'supply',
          isCompanionMaintenance: false,
          maintenanceReason: undefined,
          freeMaintMonths: 0,
          mountingSurface: 'supply_only',
          includeAppendix2: false,
          laborCost: 0,
          selectedItems: filteredItems,
          executionDays: prev.executionDays || 3,
        };
      }
      if (nextType === 'turnkey') {
        const instDate = prev.installationDate || prev.contractDate;
        const freeM = prev.freeMaintMonths === 12 ? 12 : 6;
        const maintEndEmbedded = addMonthsIso(instDate, freeM);
        const maintRenewEmbedded = addDaysIso(maintEndEmbedded, -30);
        const surf: ContractMountingSurface =
          prev.mountingSurface && prev.mountingSurface !== 'supply_only' ? prev.mountingSurface : 'concrete_roof';
        const counts = extractPanelAndSystemCounts(prev.selectedItems, catalog);
        const autoApp2 =
          prev.appendix2Items && prev.appendix2Items.length > 0
            ? prev.appendix2Items
            : calculateSteelAndAccessories({
                panelCount: counts.panelCount,
                inverterKw: counts.inverterKw,
                windKw: counts.windKw,
                batteryCount: counts.batteryCount,
                mountingSurface: surf,
                cableDistanceMeters: prev.cableDistanceMeters ?? 20,
                currency: prev.currency,
                ilsPerUsd: settings.ilsPerUsd,
                ilsPerJod: settings.ilsPerJod,
              });
        const autoLabor =
          prev.laborCost && prev.laborCost > 0
            ? prev.laborCost
            : estimateLaborCost({
                panelCount: counts.panelCount,
                inverterKw: counts.inverterKw,
                batteryCount: counts.batteryCount,
                windKw: counts.windKw,
                mountingSurface: surf,
                contractType: 'turnkey',
                currency: prev.currency,
                ilsPerUsd: settings.ilsPerUsd,
                ilsPerJod: settings.ilsPerJod,
              });
        return {
          ...prev,
          contractType: 'turnkey',
          isCompanionMaintenance: false,
          maintenanceReason: undefined,
          installationDate: instDate,
          freeMaintMonths: freeM,
          annualMaintFee: prev.annualMaintFee || 1800,
          executionDays: prev.executionDays || 10,
          mountingSurface: surf,
          includeAppendix2: true,
          appendix2Items: autoApp2,
          laborCost: autoLabor,
          maintStart: instDate,
          maintEnd: maintEndEmbedded,
          maintRenew: maintRenewEmbedded,
        };
      }
      const nextReason: MaintenanceReason = prev.maintenanceReason || 'renewal';
      const dates = recalcMaintDates(prev.maintStart || prev.contractDate, 0);
      return {
        ...prev,
        contractType: 'maintenance',
        isCompanionMaintenance: false,
        maintenanceReason: nextReason,
        linkedInstallContract: nextReason === 'renewal' ? prev.linkedInstallContract || '' : '',
        freeMaintMonths: 0,
        visitsPerYear: prev.visitsPerYear || 4,
        includeAppendix2: false,
        laborCost: 0,
        expiryDate: dates.maintEnd,
        ...dates,
      };
    });
    if (nextType === 'supply') {
      showNotice('تم التحويل إلى عقد شراء وتوريد بدون تركيب (تم استبعاد بنود الهياكل والتركيب).');
    }
  };

  const systemCounts = useMemo(
    () => extractPanelAndSystemCounts(state.selectedItems, catalog),
    [state.selectedItems, catalog]
  );

  const effectiveSurface: ContractMountingSurface = useMemo(() => {
    if (state.contractType === 'supply') return 'supply_only';
    if (state.mountingSurface && state.mountingSurface !== 'supply_only') return state.mountingSurface;
    return 'concrete_roof';
  }, [state.contractType, state.mountingSurface]);

  const appendix2Lines = useMemo(() => {
    if (state.appendix2Items && state.appendix2Items.length > 0) return state.appendix2Items;
    if (state.contractType === 'turnkey' && effectiveSurface !== 'supply_only') {
      return calculateSteelAndAccessories({
        panelCount: systemCounts.panelCount,
        inverterKw: systemCounts.inverterKw,
        windKw: systemCounts.windKw,
        batteryCount: systemCounts.batteryCount,
        mountingSurface: effectiveSurface,
        cableDistanceMeters: state.cableDistanceMeters ?? 20,
        currency: state.currency,
        ilsPerUsd: settings.ilsPerUsd,
        ilsPerJod: settings.ilsPerJod,
      });
    }
    return [];
  }, [
    state.appendix2Items,
    state.contractType,
    effectiveSurface,
    systemCounts,
    state.cableDistanceMeters,
    state.currency,
    settings.ilsPerUsd,
    settings.ilsPerJod,
  ]);

  const hasBundleMountInApp1 = useMemo(
    () => state.selectedItems.some((i) => i.eqId === 'eq-mount-struct'),
    [state.selectedItems]
  );

  const showAppendix2InPrint =
    (state.contractType === 'turnkey' ? state.includeAppendix2 !== false : Boolean(state.includeAppendix2)) &&
    appendix2Lines.length > 0;

  const pricingSummary = useMemo(
    () =>
      calculateContractPricingSummary({
        selectedItems: state.selectedItems,
        catalog,
        appendix2Items: appendix2Lines,
        includeAppendix2Cost: showAppendix2InPrint && !hasBundleMountInApp1,
        laborCost: state.contractType === 'turnkey' ? state.laborCost ?? 0 : 0,
        targetMarginPercent: state.targetMarginPercent ?? 18,
        taxMode: state.taxMode,
        clientCashPercent: state.clientCashPercent ?? 50,
        installmentsCount: state.installmentsCount,
        currentContractTotal: state.contractTotal,
      }),
    [
      state.selectedItems,
      catalog,
      appendix2Lines,
      showAppendix2InPrint,
      hasBundleMountInApp1,
      state.contractType,
      state.laborCost,
      state.targetMarginPercent,
      state.taxMode,
      state.clientCashPercent,
      state.installmentsCount,
      state.contractTotal,
    ]
  );

  const productionEstimate = useMemo(
    () => estimateSolarProduction(systemCounts.solarKwp, state.currency, settings.ilsPerUsd, settings.ilsPerJod),
    [systemCounts.solarKwp, state.currency, settings.ilsPerUsd, settings.ilsPerJod]
  );

  const metrics = useMemo(
    () => ({
      inverterKw: systemCounts.inverterKw,
      solarKwp: systemCounts.solarKwp,
      windKw: systemCounts.windKw,
      batteryKwh: systemCounts.batteryKwh,
      panelCount: systemCounts.panelCount,
      cashOnlyCost: pricingSummary.equipmentCashCost,
      deferredCost: pricingSummary.equipmentChequeCost,
      accessoriesCost: pricingSummary.accessoriesTotalCost,
      laborCost: pricingSummary.laborCost,
      totalCost: pricingSummary.totalProjectCost,
      netProfit: pricingSummary.expectedMarginAmount,
    }),
    [systemCounts, pricingSummary]
  );

  const smartPricing: ContractSmartPricingResult = useMemo(
    () =>
      computeSmartContractPricing({
        panelCount:
          state.panelCountOverride !== undefined ? state.panelCountOverride : systemCounts.panelCount,
        selectedWarehouseProducts: state.selectedWarehouseProducts || [],
        steelMountingCost: state.steelMountingCost,
        breakersAccessoriesCost: state.breakersAccessoriesCost ?? 0,
        additionalCosts: state.additionalCosts ?? 0,
        paymentMethod: state.pricingPaymentMethod || 'cash',
        priceMode: state.priceMode || 'auto',
        manualFinalPrice: state.contractTotal,
        defaultProfitOverride: state.defaultProfitOverride,
        currency: state.currency,
        ilsPerUsd: settings.ilsPerUsd,
        ilsPerJod: settings.ilsPerJod,
      }),
    [
      state.panelCountOverride,
      systemCounts.panelCount,
      state.selectedWarehouseProducts,
      state.steelMountingCost,
      state.breakersAccessoriesCost,
      state.additionalCosts,
      state.pricingPaymentMethod,
      state.priceMode,
      state.contractTotal,
      state.defaultProfitOverride,
      state.currency,
      settings.ilsPerUsd,
      settings.ilsPerJod,
    ]
  );

  const applySmartPricingUpdate = (patch: Partial<ContractState>, syncContractTotal = true) => {
    setState((prev) => {
      const next: ContractState = { ...prev, ...patch };
      const computed = computeSmartContractPricing({
        panelCount:
          next.panelCountOverride !== undefined ? next.panelCountOverride : systemCounts.panelCount,
        selectedWarehouseProducts: next.selectedWarehouseProducts || [],
        steelMountingCost: next.steelMountingCost,
        breakersAccessoriesCost: next.breakersAccessoriesCost ?? 0,
        additionalCosts: next.additionalCosts ?? 0,
        paymentMethod: next.pricingPaymentMethod || 'cash',
        priceMode: next.priceMode || 'auto',
        manualFinalPrice: next.contractTotal,
        defaultProfitOverride: next.defaultProfitOverride,
        currency: next.currency,
        ilsPerUsd: settings.ilsPerUsd,
        ilsPerJod: settings.ilsPerJod,
      });
      const resolvedTotal =
        syncContractTotal && computed.priceMode === 'auto'
          ? computed.finalPrice
          : next.contractTotal;
      return {
        ...next,
        contractTotal: resolvedTotal,
        smartPricingSnapshot: {
          ...computed,
          finalPrice: resolvedTotal,
          profitValue: Number((resolvedTotal - computed.totalCost).toFixed(2)),
          netProfit: Number((resolvedTotal - computed.totalCost).toFixed(2)),
          profitMarginPercent:
            resolvedTotal > 0
              ? Number((((resolvedTotal - computed.totalCost) / resolvedTotal) * 100).toFixed(1))
              : 0,
        },
      };
    });
  };

  useEffect(() => {
    if (!smartProdId && products.length > 0) {
      setSmartProdId(products[0].id);
    }
  }, [products, smartProdId]);

  const handleAddSmartWarehouseProduct = (productId: string = smartProdId, qtyArg: number = smartProdQty) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const qty = Math.max(1, Number(qtyArg) || 1);
    const unitSelling = Number(
      convertIlsToContractCurrency(
        Number(prod.sellingPrice) || 0,
        state.currency,
        settings.ilsPerUsd,
        settings.ilsPerJod
      ).toFixed(2)
    );
    const unitCost = Number(
      convertIlsToContractCurrency(
        Number(prod.costPrice || prod.supplierPrice) || 0,
        state.currency,
        settings.ilsPerUsd,
        settings.ilsPerJod
      ).toFixed(2)
    );
    const currentLines = state.selectedWarehouseProducts || [];
    const exists = currentLines.find((l) => l.productId === prod.id);
    const nextLines: ContractWarehouseProductLine[] = exists
      ? currentLines.map((l) =>
          l.productId === prod.id
            ? { ...l, qty: l.qty + qty, unitSellingPrice: unitSelling, unitCostPrice: unitCost }
            : l
        )
      : [
          ...currentLines,
          {
            productId: prod.id,
            name: prod.name,
            unit: prod.unit || 'قطعة',
            qty,
            unitCostPrice: unitCost,
            unitSellingPrice: unitSelling,
          },
        ];
    applySmartPricingUpdate({ selectedWarehouseProducts: nextLines }, true);
    setSmartProdQty(1);
  };

  const handleUpdateSmartProductQty = (productId: string, qty: number) => {
    const currentLines = state.selectedWarehouseProducts || [];
    const nextLines = currentLines.map((l) =>
      l.productId === productId ? { ...l, qty: Math.max(1, Number(qty) || 1) } : l
    );
    applySmartPricingUpdate({ selectedWarehouseProducts: nextLines }, true);
  };

  const handleRemoveSmartProduct = (productId: string) => {
    const currentLines = state.selectedWarehouseProducts || [];
    const nextLines = currentLines.filter((l) => l.productId !== productId);
    applySmartPricingUpdate({ selectedWarehouseProducts: nextLines }, true);
  };

  const handleRecalcSteelAndAccessories = (
    overrideSurface?: ContractMountingSurface,
    overrideDist?: number
  ) => {
    const surf =
      overrideSurface ??
      (state.mountingSurface && state.mountingSurface !== 'supply_only' ? state.mountingSurface : 'concrete_roof');
    const dist = Math.max(5, overrideDist ?? state.cableDistanceMeters ?? 20);
    const nextLines = calculateSteelAndAccessories({
      panelCount: systemCounts.panelCount,
      inverterKw: systemCounts.inverterKw,
      windKw: systemCounts.windKw,
      batteryCount: systemCounts.batteryCount,
      mountingSurface: surf,
      cableDistanceMeters: dist,
      currency: state.currency,
      ilsPerUsd: settings.ilsPerUsd,
      ilsPerJod: settings.ilsPerJod,
    });
    const nextLabor = estimateLaborCost({
      panelCount: systemCounts.panelCount,
      inverterKw: systemCounts.inverterKw,
      batteryCount: systemCounts.batteryCount,
      windKw: systemCounts.windKw,
      mountingSurface: surf,
      contractType: state.contractType,
      currency: state.currency,
      ilsPerUsd: settings.ilsPerUsd,
      ilsPerJod: settings.ilsPerJod,
    });
    setState((prev) => ({
      ...prev,
      mountingSurface: surf,
      cableDistanceMeters: dist,
      includeAppendix2: surf !== 'supply_only',
      appendix2Items: nextLines,
      laborCost: prev.contractType === 'turnkey' ? nextLabor : 0,
    }));
    showNotice(
      `تم حساب الحديد والإكسسوارات (${nextLines.length} بنود) لعدد ${systemCounts.panelCount} لوح (${MOUNTING_SURFACE_META[surf].shortLabel}).`
    );
  };

  const handleMatchSuppliersAndPrice = (nextCashPct?: number, applySuggestedTotal = false) => {
    const cashPct = Math.min(100, Math.max(0, nextCashPct ?? state.clientCashPercent ?? 50));
    const sym = CONTRACT_CURRENCY_META[state.currency].symbol;
    const checks = cashPct === 100 ? 0 : Math.max(1, state.installmentsCount || 3);

    const { matchedItems, cashMatchedCount, chequeMatchedCount } = matchSuppliersByPayment({
      selectedItems: state.selectedItems,
      catalog,
      clientCashPercent: cashPct,
      estimatedRevenue: state.contractTotal,
    });

    const nextPricing = calculateContractPricingSummary({
      selectedItems: matchedItems,
      catalog,
      appendix2Items: appendix2Lines,
      includeAppendix2Cost: showAppendix2InPrint && !hasBundleMountInApp1,
      laborCost: state.contractType === 'turnkey' ? state.laborCost ?? 0 : 0,
      targetMarginPercent: state.targetMarginPercent ?? 18,
      taxMode: state.taxMode,
      clientCashPercent: cashPct,
      installmentsCount: checks,
      currentContractTotal: applySuggestedTotal ? undefined : state.contractTotal,
    });

    const finalTotal = applySuggestedTotal
      ? nextPricing.suggestedContractTotal
      : state.contractTotal || nextPricing.suggestedContractTotal;
    const cashAmt = Math.round((finalTotal * cashPct) / 100);
    const checksAmt = Math.max(0, finalTotal - cashAmt);

    setState((prev) => ({
      ...prev,
      selectedItems: matchedItems,
      clientCashPercent: cashPct,
      installmentsCount: checks,
      contractTotal: finalTotal,
      downPayment: cashAmt,
      paymentNotes: buildPaymentNotesFromSplit({
        cashPercent: cashPct,
        cashAmount: cashAmt,
        checksAmount: checksAmt,
        installmentsCount: checks,
        currencySymbol: sym,
      }),
    }));

    showNotice(
      applySuggestedTotal
        ? `تم تسعير العقد من الموردين (${finalTotal.toLocaleString()} ${sym}) وتوزيع ${cashPct}% كاش و${100 - cashPct}% شيكات.`
        : `تمت مطابقة الموردين (${cashMatchedCount} كاش / ${chequeMatchedCount} شيكات) حسب نسبة دفع الزبون (${cashPct}% كاش).`
    );
  };

  const handleQuickAddItem = () => {
    if (!quickEqId) return;
    const qtyToAdd = Math.max(1, Number(quickQty) || 1);
    setState((prev) => {
      const existing = prev.selectedItems.find((i) => i.eqId === quickEqId);
      if (existing) {
        return {
          ...prev,
          selectedItems: prev.selectedItems.map((i) =>
            i.eqId === quickEqId
              ? { ...i, qty: i.qty + qtyToAdd, supplierId: quickSupId || i.supplierId }
              : i
          ),
        };
      }
      return {
        ...prev,
        selectedItems: [...prev.selectedItems, { eqId: quickEqId, qty: qtyToAdd, supplierId: quickSupId }],
      };
    });
    setQuickQty(1);
  };

  const handleUpdateItemQty = (eqId: string, qty: number) => {
    setState((prev) => ({
      ...prev,
      selectedItems: prev.selectedItems.map((i) =>
        i.eqId === eqId ? { ...i, qty: Math.max(1, Number(qty) || 1) } : i
      ),
    }));
  };

  const handleUpdateItemSupplier = (eqId: string, supplierId: string) => {
    setState((prev) => ({
      ...prev,
      selectedItems: prev.selectedItems.map((i) => (i.eqId === eqId ? { ...i, supplierId } : i)),
    }));
  };

  const handleRemoveSelectedItem = (eqId: string) => {
    setState((prev) => ({
      ...prev,
      selectedItems: prev.selectedItems.filter((i) => i.eqId !== eqId),
    }));
  };

  const handleToggleSelectEquipment = (eqId: string) => {
    const exists = state.selectedItems.some((i) => i.eqId === eqId);
    if (exists) {
      handleRemoveSelectedItem(eqId);
    } else {
      const eq = catalog.find((c) => c.id === eqId);
      const defaultSup = eq?.suppliers?.[0]?.supplierId || '';
      setState((prev) => ({
        ...prev,
        selectedItems: [...prev.selectedItems, { eqId, qty: 1, supplierId: defaultSup }],
      }));
    }
  };

  const handleCreateBlankContract = () => {
    const newId = `sc-${Date.now()}`;
    const nextNum = `RW-2026-${String(savedContracts.length + 101).padStart(4, '0')}`;
    const blankState: ContractState = {
      ...DEFAULT_CONTRACT_STATE,
      contractNumber: nextNum,
      contractDate: new Date().toISOString().split('T')[0],
      clientName: 'عميل جديد',
      clientId: '',
      clientPhone: '',
      clientAddress: 'الخليل - فلسطين',
      contractTotal: 0,
      downPayment: 0,
      installmentsCount: 1,
      clientNeedsSummary: '',
      customTerms: '',
      selectedItems: [],
      contractStatus: 'active',
      archivedAt: undefined,
      expiryDate: undefined,
      renewalAlertDays: DEFAULT_CONTRACT_EXPIRY_ALERT_DAYS,
    };
    setActiveContractId(newId);
    setState(blankState);
    persistContractRecord({ id: newId, updatedAt: new Date().toISOString(), state: blankState });
    showNotice(`تم فتح عقد جديد فارغ برقم ${nextNum}.`);
  };

  const handleDeleteCatalogItem = (eqId: string) => {
    setCatalog((prev) => prev.filter((item) => item.id !== eqId));
    setState((prev) => ({
      ...prev,
      selectedItems: prev.selectedItems.filter((item) => item.eqId !== eqId),
    }));
    showNotice('تم حذف الصنف من كتالوج العقود.');
  };

  const handlePowerTypeChange = (pType: PowerType) => {
    setNewEqPowerType(pType);
    if (pType === 'none') {
      setNewEqPower(0);
    } else if (newEqPower === 0) {
      setNewEqPower(pType === 'solar_w' ? 720 : pType === 'inverter_kw' ? 12 : 3);
    }
  };

  const handleAddNewEquipment = () => {
    const trimmedName = newEqName.trim();
    if (!trimmedName) {
      showNotice('يرجى إدخال اسم البضاعة والمواصفات الفنية.');
      return;
    }

    let supObj: {
      supplierId: string;
      name: string;
      cost: number;
      term: PaymentTermType;
      days: number;
    };

    if (newEqSupplierVal === '__NEW__') {
      const compName = inlineSupCompany.trim();
      const personName = inlineSupPerson.trim() || 'مسؤول المبيعات';
      if (!compName) {
        showNotice('يرجى إدخال اسم الشركة الموردة.');
        return;
      }
      const days = inlineSupTerm === 'cash' ? 0 : Math.max(0, Number(inlineSupDays) || 0);
      const newSupId = `sup-${Date.now()}`;
      const newDirSup: ContractSupplierDirectoryItem = {
        id: newSupId,
        name: compName,
        companyName: compName,
        contactPerson: personName,
        term: inlineSupTerm,
        days,
      };
      const newSup: Supplier = {
        id: newSupId,
        name: compName,
        companyName: compName,
        contactPerson: personName,
        phone: '',
        email: '',
        balance: 0,
        country: 'فلسطين',
        paymentTerm: inlineSupTerm,
        paymentDays: days,
        transactions: [],
      };
      onAddSupplierWithDirectory?.(newSup, newDirSup);
      supObj = { supplierId: newSupId, name: compName, cost: Number(newEqCost) || 0, term: inlineSupTerm, days };
    } else {
      const dirSup = suppliersDirectory.find((s) => s.id === newEqSupplierVal) || suppliersDirectory[0];
      supObj = {
        supplierId: dirSup?.id || 'sup-default',
        name: dirSup?.companyName || dirSup?.name || 'مورد',
        cost: Number(newEqCost) || 0,
        term: dirSup?.term || 'credit',
        days: dirSup?.days ?? 30,
      };
    }

    const newId = `eq-${Date.now()}`;
    const newItem: ContractEquipmentItem = {
      id: newId,
      category: newEqCategory,
      name: trimmedName,
      warranty: newEqWarranty.trim() || '5 سنوات',
      power: newEqPowerType === 'none' ? 0 : Number(newEqPower) || 0,
      powerType: newEqPowerType,
      suppliers: [supObj],
    };

    setCatalog((prev) => [newItem, ...prev]);
    setState((prev) => ({
      ...prev,
      selectedItems: [...prev.selectedItems, { eqId: newId, qty: 1, supplierId: supObj.supplierId }],
    }));

    setNewEqName('');
    setInlineSupCompany('');
    setInlineSupPerson('');
    showNotice('تم حفظ البضاعة الجديدة وإضافتها إلى العقد.');
  };

  const handleUpdateEquipmentSupplierCost = (eqId: string, supplierId: string, newCost: number) => {
    setCatalog((prev) =>
      prev.map((eq) =>
        eq.id === eqId
          ? {
              ...eq,
              suppliers: eq.suppliers.map((sp) =>
                sp.supplierId === supplierId ? { ...sp, cost: Number(newCost) || 0 } : sp
              ),
            }
          : eq
      )
    );
  };

  const handleSyncContractToProjects = (targetState: ContractState = state) => {
    if (!onConvertContractToPipeline && !onRegisterProjectFromContract) return;
    const typeLabel =
      targetState.contractType === 'supply'
        ? 'شراء وتوريد (بدون تركيب)'
        : targetState.contractType === 'turnkey'
        ? 'عقد موحد: توريد وتركيب وصيانة'
        : targetState.maintenanceReason === 'external'
        ? 'صيانة سنوية (عميل خارجي)'
        : 'صيانة سنوية (تجديد)';

    let invKw = 0;
    const mappedMaterials: ProjectMaterial[] = [];

    const toBaseIls = (val: number) => {
      if (targetState.currency === 'USD') return Number((val * (settings.ilsPerUsd || 3.65)).toFixed(2));
      if (targetState.currency === 'JOD') return Number((val * (settings.ilsPerJod || 5.15)).toFixed(2));
      return Number(val) || 0;
    };

    targetState.selectedItems.forEach((it) => {
      const eq = catalog.find((c) => c.id === it.eqId);
      if (!eq) return;
      if (eq.powerType === 'inverter_kw') invKw += (Number(eq.power) || 0) * (Number(it.qty) || 0);
      const linkedProd = findLinkedProduct(eq);
      const sup = eq.suppliers.find((s) => s.supplierId === it.supplierId) || eq.suppliers[0];
      const unitCostIls = linkedProd
        ? linkedProd.costPrice
        : toBaseIls(Number(sup?.cost) || 0);
      mappedMaterials.push({
        productId: linkedProd?.id || eq.id,
        productName: linkedProd?.name || eq.name,
        quantity: Number(it.qty) || 1,
        unitCost: unitCostIls,
      });
    });

    const contractTotalIls = toBaseIls(Number(targetState.contractTotal) || 0);
    const downPaymentIls = toBaseIls(Number(targetState.downPayment) || 0);
    const remainingIls = Math.max(0, contractTotalIls - downPaymentIls);
    const installmentsCount = Math.max(0, Number(targetState.installmentsCount) || 0);
    const installmentAmount =
      installmentsCount > 0 ? Number((remainingIls / installmentsCount).toFixed(2)) : 0;

    const milestones: PaymentMilestone[] = [
      {
        id: `ms-down-${Date.now()}`,
        title: 'الدفعة الأولى عند التوقيع',
        amount: downPaymentIls,
        dueDate: targetState.contractDate,
        status: 'pending',
        paymentMethod: 'cash',
      },
    ];
    for (let i = 1; i <= installmentsCount; i++) {
      milestones.push({
        id: `ms-inst-${i}-${Date.now()}`,
        title: `القسط رقم ${i}`,
        amount: installmentAmount,
        dueDate: addMonthsIso(targetState.contractDate, i),
        status: 'pending',
        paymentMethod: 'check',
      });
    }

    const nowTs = Date.now();
    const matchedClient = clients.find(
      (c) =>
        (targetState.clientId && c.id === targetState.clientId) ||
        c.name.trim().toLowerCase() === targetState.clientName.trim().toLowerCase()
    );
    const resolvedClientId = matchedClient?.id || `cli-${nowTs}`;
    const projectId = `proj-${nowTs}`;

    const newProj: Project = {
      id: projectId,
      clientId: resolvedClientId,
      clientName: targetState.clientName,
      clientPhone: targetState.clientPhone,
      clientAddress: targetState.clientAddress,
      projectName: `عقد ${targetState.contractNumber} (${typeLabel}) — ${invKw.toFixed(1)}kW`,
      status: 'active',
      totalContractValue: contractTotalIls,
      startDate: targetState.contractDate,
      assignedEngineer: 'م. مالك حريبات',
      materials: mappedMaterials,
      milestones,
      sitePhotos: [],
      notes: `${targetState.paymentNotes} | العملة الأصلية: ${targetState.currency}`,
    };

    if (onConvertContractToPipeline) {
      const vatRate = (settings.vatRate ?? 16) / 100;
      const vatFactor = 1 + vatRate;
      const subTotalIls =
        targetState.taxMode === 'inclusive' && vatFactor > 0
          ? Number((contractTotalIls / vatFactor).toFixed(2))
          : contractTotalIls;
      const taxAmountIls =
        targetState.taxMode === 'inclusive'
          ? Number((contractTotalIls - subTotalIls).toFixed(2))
          : Number((contractTotalIls * vatRate).toFixed(2));
      const grandTotalIls =
        targetState.taxMode === 'inclusive'
          ? contractTotalIls
          : Number((subTotalIls + taxAmountIls).toFixed(2));

      const invoiceItems =
        mappedMaterials.length > 0
          ? mappedMaterials.map((m) => ({
              description: m.productName,
              qty: m.quantity,
              price: m.unitCost,
              total: Number((m.quantity * m.unitCost).toFixed(2)),
            }))
          : [
              {
                description: `عقد ${targetState.contractNumber} (${typeLabel})`,
                qty: 1,
                price: subTotalIls,
                total: subTotalIls,
              },
            ];

      const invoice: Invoice = {
        id: `inv-${nowTs}`,
        invoiceNumber: `INV-${targetState.contractNumber}`,
        projectId,
        clientId: resolvedClientId,
        clientName: targetState.clientName,
        issueDate: targetState.contractDate,
        dueDate: installmentsCount > 0 ? addMonthsIso(targetState.contractDate, installmentsCount) : targetState.contractDate,
        subTotal: subTotalIls,
        taxAmount: taxAmountIls,
        totalAmount: grandTotalIls,
        status: 'unpaid',
        items: invoiceItems,
      };

      const generatedChecks: CheckRecord[] = [];
      if (installmentsCount > 0 && installmentAmount > 0) {
        for (let i = 1; i <= installmentsCount; i++) {
          generatedChecks.push({
            id: `chk-${nowTs}-${i}`,
            checkNumber: `CHK-${targetState.contractNumber.replace(/[^0-9A-Za-z]/g, '').slice(-5)}-${i}`,
            bankName: 'شيك عميل مؤجل (بانتظار التفاصيل)',
            amount: installmentAmount,
            dueDate: addMonthsIso(targetState.contractDate, i),
            drawerName: targetState.clientName,
            clientId: resolvedClientId,
            type: 'incoming',
            status: 'pending',
            notes: `قسط ${i} من العقد رقم ${targetState.contractNumber}`,
          });
        }
      }

      onConvertContractToPipeline({
        contractId: activeContractId,
        project: newProj,
        invoice,
        checks: generatedChecks,
        clientPayload: {
          existingClientId: matchedClient?.id,
          name: targetState.clientName,
          phone: targetState.clientPhone,
          address: targetState.clientAddress,
        },
      });
      showNotice(
        `تم ترحيل العقد رقم ${targetState.contractNumber} بالكامل: مشروع + فاتورة ضريبية + ${generatedChecks.length} شيكات + خصم المخزون وتحديث العميل.`
      );
      return;
    }

    onRegisterProjectFromContract?.(newProj);
    showNotice(`تم ترحيل العقد رقم ${targetState.contractNumber} إلى إدارة المشاريع بنجاح.`);
  };

  const handleLoadSavedContract = (sc: SavedContract) => {
    hasUserEditedRef.current = false;
    setActiveContractId(sc.id);
    _setState(sc.state);
    setSubTab('editor');
    showNotice(`تم فتح العقد رقم ${sc.state.contractNumber} (${sc.state.clientName}).`);
  };

  const handleReuseContractForNewClient = (sc: SavedContract) => {
    const newId = `sc-${Date.now()}`;
    const nextNum = `RW-2026-${String(savedContracts.length + 101).padStart(4, '0')}`;
    const clonedState: ContractState = {
      ...sc.state,
      contractNumber: nextNum,
      contractDate: new Date().toISOString().split('T')[0],
      clientName: `نسخة عميل جديد (من ${sc.state.clientName})`,
      clientId: '',
      clientPhone: '',
      contractStatus: 'active',
      archivedAt: undefined,
    };
    setActiveContractId(newId);
    setState(clonedState);
    persistContractRecord({ id: newId, updatedAt: new Date().toISOString(), state: clonedState });
    setSubTab('editor');
    showNotice(
      `تم نسخ مواصفات العقد (${sc.state.contractNumber}) لعقد جديد برقم ${nextNum} — يمكنك الآن تعديل اسم وبيانات الزبون الجديد.`
    );
  };

  const handleSetContractStatus = (
    id: string,
    nextStatus: ContractLifecycleStatus,
    switchAwayIfArchived = true
  ) => {
    const nowIso = new Date().toISOString();
    const target = savedContracts.find((c) => c.id === id);
    if (!target) return;

    if (nextStatus === 'canceled' && onCancelContractWithReversal) {
      onCancelContractWithReversal(id, 'إلغاء العقد من سجل العقود');
    }

    const updatedContract: SavedContract = {
      ...target,
      updatedAt: nowIso,
      state: {
        ...target.state,
        contractStatus: nextStatus,
        archivedAt: nextStatus === 'active' ? undefined : target.state.archivedAt || nowIso,
      },
    };

    const nextContracts = savedContracts.map((c) => (c.id === id ? updatedContract : c));
    if (!(nextStatus === 'canceled' && onCancelContractWithReversal)) {
      persistContractRecord(updatedContract);
    }

    if (activeContractId === id) {
      if (nextStatus !== 'active' && switchAwayIfArchived) {
        const nextActive = nextContracts.find((c) => c.id !== id && !isContractArchived(c.state));
        if (nextActive) {
          hasUserEditedRef.current = false;
          setActiveContractId(nextActive.id);
          _setState(nextActive.state);
        } else {
          _setState(updatedContract.state);
        }
      } else {
        _setState(updatedContract.state);
      }
    }

    const statusNotices: Record<ContractLifecycleStatus, string> = {
      active: `تمت استعادة العقد رقم ${target.state.contractNumber} إلى قائمة العقود النشطة.`,
      completed: `تم تمييز العقد رقم ${target.state.contractNumber} كمكتمل ونقله إلى الأرشيف.`,
      canceled: `تم تمييز العقد رقم ${target.state.contractNumber} كملغي ونقله إلى الأرشيف.`,
      archived: `تم نقل العقد رقم ${target.state.contractNumber} إلى الأرشيف.`,
    };
    showNotice(statusNotices[nextStatus]);
  };

  const handleArchiveOlderContracts = (days = 90) => {
    const olderTargets = savedContracts.filter(
      (sc) => !isContractArchived(sc.state) && isContractOlderThanDays(sc.state, days)
    );
    if (olderTargets.length === 0) {
      showNotice(`لا توجد عقود نشطة أقدم من ${days} يوماً للأرشفة حالياً.`);
      return;
    }

    const nowIso = new Date().toISOString();
    const olderIds = new Set(olderTargets.map((c) => c.id));
    const nextContracts = savedContracts.map((sc) => {
      if (!olderIds.has(sc.id)) return sc;
      return {
        ...sc,
        updatedAt: nowIso,
        state: {
          ...sc.state,
          contractStatus: 'archived' as ContractLifecycleStatus,
          archivedAt: sc.state.archivedAt || nowIso,
        },
      };
    });

    nextContracts.filter((c) => olderIds.has(c.id)).forEach((c) => persistContractRecord(c));

    if (olderIds.has(activeContractId)) {
      const firstActive = nextContracts.find((c) => !isContractArchived(c.state));
      if (firstActive) {
        hasUserEditedRef.current = false;
        setActiveContractId(firstActive.id);
        _setState(firstActive.state);
      } else {
        const updatedSelf = nextContracts.find((c) => c.id === activeContractId);
        if (updatedSelf) _setState(updatedSelf.state);
      }
    }

    showNotice(`تم نقل ${olderTargets.length} عقد أقدم من ${days} يوماً إلى قسم الأرشيف بنجاح.`);
  };

  const handleRenewContract = (targetContract: SavedContract, archivePrevious = true) => {
    const nowIso = new Date().toISOString();
    const todayIso = formatLocalIso(new Date());
    const currentExpiry = getContractExpiryDate(targetContract.state) || todayIso;
    const nextExpiry = addMonthsIso(currentExpiry, 12);
    const alertDays = getContractAlertWindowDays(targetContract.state, expiryAlertWindowDays);
    const nextContractNumber = buildRenewalContractNumber(targetContract.state.contractNumber);
    const nextId = `sc-${Date.now()}`;

    const renewedState: ContractState = {
      ...targetContract.state,
      contractNumber: nextContractNumber,
      contractDate: todayIso,
      expiryDate: nextExpiry,
      renewalAlertDays: alertDays,
      contractStatus: 'active',
      archivedAt: undefined,
      ...(targetContract.state.contractType === 'maintenance'
        ? {
            isCompanionMaintenance: false,
            maintenanceReason: 'renewal' as MaintenanceReason,
            freeMaintMonths: 0,
            maintStart: currentExpiry,
            maintEnd: nextExpiry,
            maintRenew: addDaysIso(nextExpiry, -alertDays),
          }
        : {}),
    };

    const renewedSaved: SavedContract = {
      id: nextId,
      updatedAt: nowIso,
      state: renewedState,
    };

    const updatedOld: SavedContract | null = archivePrevious
      ? {
          ...targetContract,
          updatedAt: nowIso,
          state: {
            ...targetContract.state,
            contractStatus: 'completed',
            archivedAt: targetContract.state.archivedAt || nowIso,
          },
        }
      : null;

    persistContractRecord(renewedSaved);
    if (updatedOld) persistContractRecord(updatedOld);

    hasUserEditedRef.current = false;
    setActiveContractId(nextId);
    _setState(renewedState);
    setSubTab('editor');
    showNotice(
      `تم تجديد العقد (${targetContract.state.contractNumber}) بعقد جديد رقم ${nextContractNumber} ساري حتى ${nextExpiry}${archivePrevious ? ' وأرشفة العقد السابق كمكتمل' : ''}.`
    );
  };

  const handleDeleteSavedContract = (id: string) => {
    const remaining = savedContracts.filter((c) => c.id !== id);
    if (onDeleteSavedContract) {
      onDeleteSavedContract(id);
    } else {
      setLocalFallbackContracts(remaining);
    }
    setConfirmDeleteContractId(null);
    if (activeContractId === id) {
      const nextTarget = remaining.find((c) => !isContractArchived(c.state)) || remaining[0];
      if (nextTarget) {
        hasUserEditedRef.current = false;
        setActiveContractId(nextTarget.id);
        _setState(nextTarget.state);
      } else {
        const freshId = `sc-${Date.now()}`;
        const freshNum = `RW-2026-0101`;
        const freshState: ContractState = {
          ...DEFAULT_CONTRACT_STATE,
          contractNumber: freshNum,
          contractDate: new Date().toISOString().split('T')[0],
          clientName: 'عميل جديد',
          clientId: '',
          clientPhone: '',
          contractTotal: 0,
          downPayment: 0,
          selectedItems: [],
        };
        hasUserEditedRef.current = false;
        setActiveContractId(freshId);
        _setState(freshState);
      }
    }
    showNotice('تم حذف العقد نهائياً من السجل.');
  };

  const handleSelectExistingClient = (clientId: string) => {
    const c = clients.find((cl) => cl.id === clientId);
    if (!c) return;
    setState((prev) => ({
      ...prev,
      clientName: c.name,
      clientPhone: c.phone,
      clientAddress: c.address,
    }));
  };

  const getContractTypeArabicLabel = (contractType: ContractType) =>
    contractType === 'turnkey'
      ? 'توريد وتركيب وتشغيل'
      : contractType === 'supply'
      ? 'شراء وتوريد'
      : 'صيانة سنوية';

  const buildRenewalReminderMessage = (
    contractState: ContractState,
    templateKey: 'friendly' | 'urgent' | 'maintenance',
    expiryDate: string,
    daysLeft: number | null
  ): string => {
    const typeLabel = getContractTypeArabicLabel(contractState.contractType);
    const clientGreeting = `مرحباً ${contractState.clientName || 'عميلنا الكريم'}،`;
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const companySign = `${settings.companyNameAr} — للتواصل: ${m0.phone}`;
    const timingNote =
      daysLeft !== null
        ? `${expiryDate} (${formatExpiryCountdown(daysLeft)})`
        : expiryDate || 'الموعد المحدد للتجديد';

    if (templateKey === 'urgent') {
      return [
        clientGreeting,
        `تنبيه بخصوص تجديد العقد رقم (${contractState.contractNumber}) — ${typeLabel}.`,
        `موعد الانتهاء المجدول: ${timingNote}.`,
        `يرجى المبادرة بالتواصل معنا لاعتماد التجديد وضمان استمرارية الضمان والدعم الفني دون انقطاع.`,
        companySign,
      ].join('\n');
    }

    if (templateKey === 'maintenance') {
      return [
        clientGreeting,
        `نذكركم بقرب موعد تجديد العقد رقم (${contractState.contractNumber}) — ${typeLabel} بتاريخ ${timingNote}.`,
        `يسعدنا تجديد العقد مع جدولة زيارة فحص وقائي شاملة للألواح والعاكس والبطاريات لضمان أعلى كفاءة إنتاجية.`,
        companySign,
      ].join('\n');
    }

    return [
      clientGreeting,
      `نود تذكيركم بلطف بموعد تجديد العقد رقم (${contractState.contractNumber}) — ${typeLabel}، حيث يوافق تاريخ الانتهاء ${timingNote}.`,
      `يسعدنا تواصلكم لتأكيد التجديد أو تعديل أي بنود تحتاجونها.`,
      companySign,
    ].join('\n');
  };

  const openWhatsAppReminderModal = (sc: SavedContract) => {
    const matchedClient = clients.find(
      (c) =>
        (c.name || '').trim().toLowerCase() === (sc.state.clientName || '').trim().toLowerCase()
    );
    const resolvedPhone = (sc.state.clientPhone || matchedClient?.phone || '').trim();
    const expiryDate =
      getContractExpiryDate(sc.state) ||
      sc.state.maintRenew ||
      sc.state.maintEnd ||
      formatLocalIso(new Date());
    const daysLeft = getDaysUntilIso(expiryDate);
    const defaultTemplate: 'friendly' | 'urgent' | 'maintenance' =
      daysLeft !== null && daysLeft <= 7
        ? 'urgent'
        : sc.state.contractType === 'maintenance'
        ? 'maintenance'
        : 'friendly';

    setReminderCopied(false);
    setReminderDraft({
      contractId: sc.id,
      contractNumber: sc.state.contractNumber,
      clientName: sc.state.clientName || 'عميلنا الكريم',
      phone: resolvedPhone,
      expiryDate,
      daysLeft,
      contractTypeLabel: getContractTypeArabicLabel(sc.state.contractType),
      templateKey: defaultTemplate,
      message: buildRenewalReminderMessage(sc.state, defaultTemplate, expiryDate, daysLeft),
    });
  };

  const openContractWhatsAppShareModal = (
    sc: SavedContract,
    options?: { introNote?: string; mode?: 'image' | 'table' }
  ) => {
    const matchedClient = clients.find(
      (c) =>
        (c.name || '').trim().toLowerCase() === (sc.state.clientName || '').trim().toLowerCase()
    );
    const resolvedPhone = (sc.state.clientPhone || matchedClient?.phone || '').trim();
    if (sc.id !== activeContractId) {
      hasUserEditedRef.current = false;
      setActiveContractId(sc.id);
      _setState(sc.state);
    }
    if (subTab !== 'editor') {
      setSubTab('editor');
    }
    setWaShareDraft({
      contractId: sc.id,
      contractState: sc.state,
      phone: resolvedPhone,
      introNote: options?.introNote,
      mode: options?.mode || 'image',
    });
  };

  const handleApplyReminderTemplate = (templateKey: 'friendly' | 'urgent' | 'maintenance') => {
    if (!reminderDraft) return;
    const targetContract =
      savedContracts.find((c) => c.id === reminderDraft.contractId) || {
        id: activeContractId,
        updatedAt: new Date().toISOString(),
        state,
      };
    setReminderDraft({
      ...reminderDraft,
      templateKey,
      message: buildRenewalReminderMessage(
        targetContract.state,
        templateKey,
        reminderDraft.expiryDate,
        reminderDraft.daysLeft
      ),
    });
  };

  const handleSyncReminderPhoneToContract = (contractId: string, newPhone: string) => {
    const trimmed = newPhone.trim();
    if (!trimmed) return;
    const nowIso = new Date().toISOString();
    const target = savedContracts.find((c) => c.id === contractId);
    if (target) {
      persistContractRecord({
        ...target,
        updatedAt: nowIso,
        state: { ...target.state, clientPhone: trimmed },
      });
    }
    if (contractId === activeContractId) {
      setState((prev) => ({ ...prev, clientPhone: trimmed }));
    }
  };

  const recordWhatsAppReminderSent = (contractId: string, phone: string) => {
    const nowIso = new Date().toISOString();
    setWaReminderLogs((prev) => {
      const existing = prev[contractId];
      return {
        ...prev,
        [contractId]: {
          lastSentAt: nowIso,
          sentCount: (existing?.sentCount || 0) + 1,
          lastPhone: phone.trim(),
        },
      };
    });
  };

  const getTermBadge = (term: PaymentTermType, days: number) => {
    if (term === 'cash') {
      return (
        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800">
          نقدي فقط (Cash)
        </span>
      );
    }
    if (term === 'cheque') {
      return (
        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
          يقبل شيكات ({days} يوم)
        </span>
      );
    }
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
        آجل / ذمم ({days} يوم)
      </span>
    );
  };

  // A4 Document Shared Renderers
  const renderPageWatermark = () => (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-0">
      <div className="opacity-[0.085] -rotate-10">
        <RawafidLogo variant="full" width={420} height={280} customSrc={effectiveLogoUrl || undefined} />
      </div>
    </div>
  );

  const renderPageHeader = (copyLabel: string) => {
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
    return (
      <div className="flex justify-between items-center border-b-[2.5px] border-[#06294e] pb-2.5 mb-3 gap-2.5">
        <div className="text-right flex-1">
          <h2 className="text-[1.15rem] font-black text-[#06294e] leading-tight">{settings.companyNameAr}</h2>
          <div className="text-[0.76rem] font-bold text-[#f37021]">{settings.taglineAr}</div>
          <div className="text-[0.7rem] text-[#475569] mt-0.5">
            {settings.locationAr} | إدارة: {m0.name} ({m0.phone}) {m1 ? `• ${m1.name} (${m1.phone})` : ''}
          </div>
        </div>

        <div className="shrink-0 text-center flex flex-col items-center justify-center">
          <RawafidLogo variant="full" width={118} height={80} customSrc={effectiveLogoUrl || undefined} />
          <div className="text-[0.65rem] font-extrabold text-[#f37021] mt-0.5">{copyLabel}</div>
        </div>

        <div className="text-left flex-1" dir="ltr">
          <h2 className="text-[0.9rem] font-black text-[#06294e] tracking-wide">{settings.companyNameEn}</h2>
          <div className="text-[0.71rem] font-bold text-[#f37021]">{settings.taglineEn}</div>
          <div className="text-[0.69rem] text-[#475569] mt-0.5">
            {settings.locationEn} | {settings.agentsEn}
          </div>
        </div>
      </div>
    );
  };

  const renderPageFooter = (pageNum: number, totalPages: number, copyLabel: string) => {
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
    return (
      <div className="relative z-10 border-t-[1.5px] border-[#06294e] pt-1.5 mt-2.5 flex justify-between items-center text-[0.72rem] text-[#475569] font-bold">
        <div>
          {settings.companyNameAr} — {settings.locationAr} | {m0.phone}
          {m1 ? ` / ${m1.phone}` : ''}
        </div>
        <div>{copyLabel}</div>
        <div className="bg-[#06294e] text-white px-2.5 py-0.5 rounded-md font-extrabold text-[0.75rem]">
          صفحة {pageNum}/{totalPages}
        </div>
      </div>
    );
  };

  const renderPartiesTable = (firstRole: string, secondRole: string) => {
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
    return (
      <table className="w-full border-collapse mb-3 text-[0.8rem] bg-white/90">
        <thead>
          <tr>
            <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[18%] text-center">
              البيان
            </th>
            <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[41%] text-center">
              الطرف الأول ({firstRole})
            </th>
            <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[41%] text-center">
              الطرف الثاني ({secondRole})
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">الاسم التجاري</td>
            <td className="border border-[#94a3b8] p-1.5 font-bold">{settings.companyNameAr}</td>
            <td className="border border-[#94a3b8] p-1.5 font-bold">{state.clientName}</td>
          </tr>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">العنوان / الموقع</td>
            <td className="border border-[#94a3b8] p-1.5">{settings.locationAr}</td>
            <td className="border border-[#94a3b8] p-1.5">{state.clientAddress}</td>
          </tr>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">الهوية / التسجيل</td>
            <td className="border border-[#94a3b8] p-1.5">{settings.agentsAr}</td>
            <td className="border border-[#94a3b8] p-1.5">{state.clientId}</td>
          </tr>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">المفوض / الهاتف</td>
            <td className="border border-[#94a3b8] p-1.5">
              {m0.name} ({m0.phone}) {m1 ? `/ ${m1.name} (${m1.phone})` : ''}
            </td>
            <td className="border border-[#94a3b8] p-1.5">{state.clientPhone}</td>
          </tr>
        </tbody>
      </table>
    );
  };

  const renderAppendixTable = () => {
    const taxText =
      state.taxMode === 'inclusive'
        ? 'شامل ضريبة القيمة المضافة'
        : 'غير شامل ضريبة القيمة المضافة (يضاف 16% حسب الأصول)';

    return (
      <>
        <div className="grid grid-cols-5 gap-2 bg-[#fff5ee]/95 border-[1.5px] border-[#f37021] rounded-lg p-2.5 mb-2 text-center">
          <div>
            <div className="text-[0.68rem] text-[#475569] font-bold">قدرة العاكس (النظام)</div>
            <div className="text-[0.9rem] font-black text-[#06294e]">{metrics.inverterKw.toFixed(1)} kW</div>
          </div>
          <div>
            <div className="text-[0.68rem] text-[#475569] font-bold">قدرة الألواح الشمسية</div>
            <div className="text-[0.9rem] font-black text-[#06294e]">{metrics.solarKwp.toFixed(2)} kWp</div>
          </div>
          <div>
            <div className="text-[0.68rem] text-[#475569] font-bold flex items-center justify-center gap-1">
              <span>سعة تخزين البطاريات</span>
              <BatteryCapacityInfoTooltip />
            </div>
            <div className="text-[0.9rem] font-black text-emerald-700">{metrics.batteryKwh.toFixed(1)} kWh</div>
          </div>
          <div>
            <div className="text-[0.68rem] text-[#475569] font-bold">قدرة طاقة الرياح</div>
            <div className="text-[0.9rem] font-black text-[#06294e]">{metrics.windKw.toFixed(1)} kW</div>
          </div>
          <div>
            <div className="text-[0.68rem] text-[#475569] font-bold">المجموع الإجمالي للعقد</div>
            <div className="text-[0.9rem] font-black text-[#f37021]">{formatMoney(state.contractTotal)}</div>
          </div>
        </div>
        <div className="border border-sky-300 bg-sky-50/90 rounded-lg px-3 py-1.5 mb-3 text-[0.73rem] text-[#06294e] leading-snug">
          <strong>توضيح فني معتمد:</strong> إن <strong>قدرة النظام (System Capacity)</strong> (قدرة العاكس <strong>kW</strong> وقدرة الألواح <strong>kWp</strong> وقدرة الرياح <strong>kW</strong>) تختلف تقنياً عن <strong>سعة البطاريات (Battery Capacity)</strong> (<strong>kWh</strong>)؛ فقدرة النظام تمثل الاستطاعة الكهربائية الفورية للتشغيل والتوليد، بينما سعة البطاريات تمثل مخزون الطاقة بالبطاريات.
        </div>

        <table className="w-full border-collapse mb-3 text-[0.79rem] bg-white/90">
          <thead>
            <tr>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[6%]">#</th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[17%]">
                التصنيف
              </th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold">
                المعدات والمواصفات الفنية المعتمدة
              </th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[10%]">
                الكمية
              </th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[22%]">
                الكفالة والضمان
              </th>
            </tr>
          </thead>
          <tbody>
            {state.selectedItems.map((item, idx) => {
              const eq = catalog.find((c) => c.id === item.eqId);
              if (!eq) return null;
              return (
                <tr key={item.eqId}>
                  <td className="border border-[#94a3b8] p-1.5 text-center font-extrabold">{idx + 1}</td>
                  <td className="border border-[#94a3b8] p-1.5 text-center font-bold text-[#06294e]">{eq.category}</td>
                  <td className="border border-[#94a3b8] p-1.5 font-bold">{eq.name}</td>
                  <td className="border border-[#94a3b8] p-1.5 text-center font-black text-[0.86rem]">{item.qty}</td>
                  <td className="border border-[#94a3b8] p-1.5 text-center">{eq.warranty}</td>
                </tr>
              );
            })}
            <tr className="bg-[#fff5ee]/95">
              <td colSpan={3} className="border border-[#94a3b8] p-2 text-left font-black text-[#06294e]">
                المجموع الإجمالي النهائي للعقد ({taxText}) — لا تظهر أسعار إفرادية للبنود:
              </td>
              <td colSpan={2} className="border border-[#94a3b8] p-2 text-center font-black text-[0.98rem] text-[#f37021]">
                {formatMoney(state.contractTotal)}
              </td>
            </tr>
          </tbody>
        </table>

        {(state.clientNeedsSummary ||
          state.executionDays ||
          state.warrantySummary ||
          state.customTerms ||
          (state.contractType === 'maintenance' && state.linkedInstallContract)) && (
          <div className="border border-[#94a3b8] rounded-lg p-2.5 bg-slate-50/95 text-[0.76rem] text-[#1e293b] space-y-1 mb-3">
            <div className="font-extrabold text-[#06294e] border-b border-slate-300 pb-1 mb-1">
              مواصفات الاحتياج والشروط الخاصة المعتمدة:
            </div>
            {state.contractType === 'maintenance' &&
              state.maintenanceReason !== 'external' &&
              state.linkedInstallContract && (
              <div>
                <strong>المرجع التعاقدي (تجديد صيانة):</strong> تجديد عقد الصيانة بعد انتهاء المدة الأساسية لعقد التوريد والتركيب رقم{' '}
                <span className="font-mono font-bold">{state.linkedInstallContract}</span>
              </div>
            )}
            {state.clientNeedsSummary && (
              <div>
                <strong>نطاق الاحتياج والموقع:</strong> {state.clientNeedsSummary}
              </div>
            )}
            {state.executionDays && (
              <div>
                <strong>
                  {state.contractType === 'supply'
                    ? 'مدة التوريد والتسليم المتفق عليها:'
                    : 'مدة التنفيذ والتركيب والتشغيل المتفق عليها:'}
                </strong>{' '}
                خلال ({state.executionDays}) يوم عمل من تاريخ توقيع العقد واستلام الدفعة الأولى.
              </div>
            )}
            {state.warrantySummary && (
              <div>
                <strong>الضمان والكفالة:</strong> {state.warrantySummary}
              </div>
            )}
            {state.customTerms && (
              <div className="whitespace-pre-line">
                <strong>بنود وشروط إضافية:</strong> {state.customTerms}
              </div>
            )}
          </div>
        )}
      </>
    );
  };

  const renderAppendix2Table = () => (
    <>
      <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-[#94a3b8] rounded-lg p-2.5 mb-3 text-center text-[0.76rem]">
        <div>
          <div className="text-[0.68rem] text-[#475569] font-bold">عدد الألواح المعتمدة</div>
          <div className="text-[0.9rem] font-black text-[#06294e]">{systemCounts.panelCount} لوح شمسي</div>
        </div>
        <div>
          <div className="text-[0.68rem] text-[#475569] font-bold">طبيعة ومكان التثبيت</div>
          <div className="text-[0.86rem] font-black text-[#06294e]">
            {MOUNTING_SURFACE_META[effectiveSurface].shortLabel}
          </div>
        </div>
        <div>
          <div className="text-[0.68rem] text-[#475569] font-bold">مسافة الكوابل التقديرية</div>
          <div className="text-[0.9rem] font-black text-[#f37021]">~{state.cableDistanceMeters ?? 20} متر</div>
        </div>
      </div>

      <table className="w-full border-collapse mb-3 text-[0.75rem] bg-white/95">
        <thead>
          <tr>
            <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e] font-extrabold w-[5%]">#</th>
            <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e] font-extrabold w-[19%]">التصنيف</th>
            <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e] font-extrabold">
              البيان والمواصفات (حديد / كوابل / إكسسوارات)
            </th>
            <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e] font-extrabold w-[13%]">الوحدة</th>
            <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e] font-extrabold w-[11%]">الكمية التقديرية</th>
          </tr>
        </thead>
        <tbody>
          {appendix2Lines.map((acc, idx) => (
            <tr key={acc.id}>
              <td className="border border-[#94a3b8] p-1 text-center font-extrabold">{idx + 1}</td>
              <td className="border border-[#94a3b8] p-1 text-center font-bold text-[#06294e]">{acc.category}</td>
              <td className="border border-[#94a3b8] p-1 font-semibold">
                {acc.name}
                {acc.notes ? <span className="text-[0.68rem] text-slate-500 block">{acc.notes}</span> : null}
              </td>
              <td className="border border-[#94a3b8] p-1 text-center">{acc.unit}</td>
              <td className="border border-[#94a3b8] p-1 text-center font-black text-[#06294e]">{acc.qty}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border border-[#94a3b8] rounded-lg p-2 bg-[#fff5ee]/80 text-[0.73rem] text-[#334155] mb-3">
        <strong>ملاحظة فنية:</strong> الكميات أعلاه محسوبة هندسياً بصورة تقريبية بناءً على عدد الألواح (
        <strong>{systemCounts.panelCount}</strong> لوح) ونوع التثبيت (
        <strong>{MOUNTING_SURFACE_META[effectiveSurface].shortLabel}</strong>)، وتخضع التعديلات الطفيفة في الموقع الفعلي
        للمسار الهندسي المعتمد دون المساس بالسلامة والمتانة الإنشائية.
      </div>
    </>
  );

  const renderSignatures = (firstTitle: string, secondTitle: string) => {
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
    return (
      <div className="grid grid-cols-2 gap-5 mt-3.5 pt-2.5 border-t-2 border-[#06294e]">
        <div className="border border-[#cbd5e1] rounded-lg p-2.5 px-3.5 bg-slate-50/90 min-h-[110px]">
          <h4 className="text-[0.85rem] font-extrabold text-[#06294e] mb-1.5 border-b border-dashed border-[#94a3b8] pb-1">
            الطرف الأول ({firstTitle}): {settings.companyNameAr}
          </h4>
          <div className="text-[0.78rem] mb-1 text-[#334155]">
            <strong>المفوض بالتوقيع:</strong> {m0.name} {m1 ? `/ ${m1.name}` : ''}
          </div>
          <div className="text-[0.78rem] mb-1 text-[#334155]">
            <strong>التوقيع والختم:</strong> ......................................................
          </div>
          <div className="text-[0.78rem] text-[#334155]">
            <strong>التاريخ:</strong> {state.contractDate}
          </div>
        </div>

        <div className="border border-[#cbd5e1] rounded-lg p-2.5 px-3.5 bg-slate-50/90 min-h-[110px]">
          <h4 className="text-[0.85rem] font-extrabold text-[#06294e] mb-1.5 border-b border-dashed border-[#94a3b8] pb-1">
            الطرف الثاني ({secondTitle}): {state.clientName}
          </h4>
          <div className="text-[0.78rem] mb-1 text-[#334155]">
            <strong>الاسم الكامل:</strong> {state.clientName}
          </div>
          <div className="text-[0.78rem] mb-1 text-[#334155]">
            <strong>التوقيع والختم:</strong> ......................................................
          </div>
          <div className="text-[0.78rem] text-[#334155]">
            <strong>التاريخ:</strong> {state.contractDate}
          </div>
        </div>
      </div>
    );
  };

  const renderClauseBlock = (title: string, children: React.ReactNode) => (
    <div className="mb-2.5">
      <div className="text-[0.86rem] font-extrabold text-[#06294e] bg-slate-100/95 border-r-4 border-[#f37021] py-0.5 px-2.5 mb-1">
        {title}
      </div>
      <div className="text-[0.79rem] text-[#1e293b] text-justify pr-1.5">{children}</div>
    </div>
  );

  const renderDocTitleBar = (title: string, pills: string[]) => (
    <div className="bg-gradient-to-l from-[#124275] to-[#06294e] text-white py-2 px-4 rounded-lg flex justify-between items-center mb-3">
      <h3 className="text-[1rem] font-extrabold">{title}</h3>
      <div className="flex gap-2.5 text-[0.75rem] font-bold">
        {pills.map((p, idx) => (
          <span key={idx} className="bg-white/15 px-2.5 py-0.5 rounded-md">
            {p}
          </span>
        ))}
      </div>
    </div>
  );

  const renderCopyPages = (copyIndex: number, totalCopies: number) => {
    const copyLabel =
      totalCopies === 2
        ? copyIndex === 1
          ? 'نسخة أصلية (1/2) — خاصة بالطرف الأول (الروافد)'
          : 'نسخة أصلية (2/2) — خاصة بالطرف الثاني (المشتري)'
        : 'نسخة أصلية معتمدة';

    const remaining = Math.max(0, (Number(state.contractTotal) || 0) - (Number(state.downPayment) || 0));
    const eachInstallment = state.installmentsCount > 0 ? remaining / state.installmentsCount : 0;
    const currencyFull = CONTRACT_CURRENCY_META[state.currency].name;

    if (state.contractType === 'supply') {
      const totalPages = 4;
      const taxClauseText =
        state.taxMode === 'inclusive'
          ? 'شاملة ضريبة القيمة المضافة حسب القانون الفلسطيني'
          : 'غير شاملة ضريبة القيمة المضافة (تضاف الضريبة القانونية بنسبة 16% حسب الأصول)';
      return (
        <React.Fragment key={copyIndex}>
          {/* Page 1 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('عقد بيع وشراء وتوريد معدات طاقة متجددة (توريد فقط بدون تركيب)', [
                `رقم: ${state.contractNumber}`,
                `التاريخ: ${state.contractDate}`,
              ])}
              <p className="text-[0.78rem] text-[#1e293b] mb-1.5">
                إنه في يوم <strong>{state.contractDate}</strong> في <strong>{state.signingLocation}</strong>، تم
                الاتفاق والتراضي بين كل من الطرفين بكامل الأهلية القانونية للتعاقد والتصرف:
              </p>
              {renderPartiesTable('البائع / المورد', 'المشتري')}

              {renderClauseBlock(
                'المادة الأولى: التمهيد وملاحق العقد',
                'تعتبر المقدمة أعلاه وملحق المواصفات الفنية رقم (1) ومحضر الاستلام الموقع بين الطرفين جزءاً لا يتجزأ من هذا العقد ويقرأ ويفسر معه كوحدة قانونية واحدة.'
              )}

              {renderClauseBlock(
                'المادة الثانية: موضوع البيع والتوريد (بدون تركيب أو أجور عمالة)',
                <>
                  اتفق البائع على بيع وتوريد معدات الطاقة الشمسية وتخزين الطاقة وطاقة الرياح المبينة في{' '}
                  <strong>ملحق رقم (1)</strong> (بإجمالي قدرات تشغيل وتوليد: عاكس{' '}
                  <strong>{metrics.inverterKw.toFixed(1)} kW</strong>، ألواح{' '}
                  <strong>{metrics.solarKwp.toFixed(2)} kWp</strong>، رياح{' '}
                  <strong>{metrics.windKw.toFixed(1)} kW</strong>
                  {metrics.batteryKwh > 0 && (
                    <>
                      ، وسعة تخزين بطاريات منفصلة قدرها <strong>{metrics.batteryKwh.toFixed(1)} kWh</strong> (علماً أن سعة البطاريات تمثل مخزون الطاقة وليست نفسها قدرة التشغيل kW)
                    </>
                  )}
                  ) بحالة جديدة ومطابقة للمواصفات المصنعية. ويقر
                  الطرفان صراحةً بأن هذا العقد يقتصر على <strong>بيع وتسليم المعدات فقط</strong> ولا يشمل بأي حال
                  أعمال تركيب أو تمديدات أو هياكل أو حفر أو تشغيل ميداني أو أجور عمالة فنية، وما لم يبرم الطرفان
                  عقد تركيب مستقل تنتهي التزامات البائع التسليمية فور توقيع محضر التسليم والاستلام.
                </>
              )}

              {renderClauseBlock(
                'المادة الثالثة: ثمن الشراء والضريبة وآلية السداد (قانون التجارة رقم 12 لسنة 1966م)',
                <>
                  <table className="w-full border-collapse my-1 text-[0.77rem] bg-white/90">
                    <thead>
                      <tr>
                        <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e]">إجمالي ثمن الشراء</th>
                        <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e]">العملة المعتمدة</th>
                        <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e]">الدفعة الأولى</th>
                        <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e]">عدد الأقساط</th>
                        <th className="border border-[#94a3b8] p-1 bg-slate-100 text-[#06294e]">قيمة كل قسط</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="text-center font-extrabold">
                        <td className="border border-[#94a3b8] p-1 text-[#f37021] text-[0.88rem]">
                          {formatMoney(state.contractTotal)}
                        </td>
                        <td className="border border-[#94a3b8] p-1">{currencyFull}</td>
                        <td className="border border-[#94a3b8] p-1">{formatMoney(state.downPayment)}</td>
                        <td className="border border-[#94a3b8] p-1">{state.installmentsCount}</td>
                        <td className="border border-[#94a3b8] p-1">
                          {state.installmentsCount > 0 ? formatMoney(eachInstallment) : 'مسدد بالكامل'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[0.76rem]">
                    القيمة {taxClauseText}. <strong>تفاصيل السداد:</strong> {state.paymentNotes}. وتعد الشيكات أو
                    الكمبيالات وسيلة وفاء وفق قانون التجارة رقم (12) لسنة 1966م ولا تعد الذمة بريئة إلا بعد
                    التحصيل الفعلي في حساب البائع.
                  </p>
                </>
              )}
            </div>
            {renderPageFooter(1, totalPages, copyLabel)}
          </div>

          {/* Page 2 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة الرابعة: احتفاظ البائع بالملكية وحقوق الضمان (القرار بقانون رقم 11 لسنة 2016م)',
                'يقر المشتري ويوافق صراحةً على أن البائع يحتفظ بالملكية القانونية الكاملة لكافة المعدات موضوع هذا العقد لحين سداد كامل ثمن الشراء وتحصيل جميع الشيكات والأقساط فعلياً. ولا يعتبر تسليم المعدات أو حيازتها انتقالاً للملكية قبل السداد التام، وللبائع حق تسجيل إشعار ضمان في سجل حقوق الضمان في الأموال المنقولة وفق القرار بقانون رقم (11) لسنة 2016م.'
              )}
              {renderClauseBlock(
                'المادة الخامسة: حيازة المعدات وتحمل المخاطر وحظر التصرف قبل السداد',
                'تنتقل حيازة المعدات وتبعة الهلاك أو الفقد أو التلف أو السرقة إلى المشتري من لحظة تسلمها من مستودعات البائع أو في موقع التسليم المتفق عليه. ويحظر على المشتري قبل سداد كامل الثمن بيع المعدات أو رهنها أو تأجيرها أو نقل حيازتها للغير أو التصرف فيها بأي تصرف ناقل أو مقيد للملكية دون موافقة خطية مسبقة من البائع.'
              )}
              {renderClauseBlock(
                'المادة السادسة: شروط التركيب الخارجي والكفالات المصنعية',
                <ul className="list-disc pr-5 space-y-1">
                  <li>
                    تخضع المعدات للكفالات المصنعية الموضحة في ملحق رقم (1) وتغطي العيوب المصنعية فقط لدى الوكيل أو
                    الشركة المصنعة.
                  </li>
                  <li>
                    بما أن هذا العقد عقد توريد بدون تركيب، يلتزم المشتري بتنفيذ التركيب والتشغيل عبر مهندس أو فني
                    مختص ووفق دليل الشركة المصنعة واشتراطات التأريض (Earthing) والقواطع والحماية الكهربائية.
                  </li>
                  <li>
                    يسقط الضمان المصنعي فوراً في حال سوء التركيب أو التوصيل الخاطئ أو زيادة الأحمال أو العبث
                    بالبرمجة أو فتح الأجهزة أو التعرض لصواعق أو كوارث طبيعية أو تذبذب شبكة الكهرباء.
                  </li>
                </ul>
              )}
              {renderClauseBlock(
                'المادة السابعة: الفحص عند الاستلام وحماية المستهلك (قانون رقم 21 لسنة 2005م)',
                'يلتزم المشتري بمعاينة المعدات وفحص مطابقتها للمواصفات والكميات والأرقام التسلسلية ظاهرياً وقت التسليم، ويعتبر توقيعه على محضر الاستلام إقراراً بسلامتها الظاهرية، دون الإخلال بحقه في الرجوع ضمن الكفالة المصنعية عن أي عيب مصنعي خفي وفق أحكام قانون حماية المستهلك الفلسطيني رقم (21) لسنة 2005م.'
              )}
            </div>
            {renderPageFooter(2, totalPages, copyLabel)}
          </div>

          {/* Page 3 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة الثامنة: الإخلال بالسداد وحقوق البائع التنفيذية',
                'يعتبر تأخر المشتري عن سداد أي قسط مستحق أو ارتجاع أي شيك لأكثر من (15) يوماً أو مخالفة المادة الخامسة إخلالاً جوهرياً يخول البائع اعتبار كامل الرصيد المتبقي حال الأداء فوراً دون حاجة لإخطار عدلي، أو فسخ العقد واسترداد المعدات طوعاً أو عبر دائرة التنفيذ المختصة استناداً لأحكام القرار بقانون رقم (11) لسنة 2016م وقانون التنفيذ الساري، مع حفظ حق البائع بالتعويض عن الاستهلاك والنقصان والضرر.'
              )}
              {renderClauseBlock(
                'المادة التاسعة: القوة القاهرة والقانون الواجب التطبيق والاختصاص القضائي',
                <ul className="list-disc pr-5 space-y-1">
                  <li>
                    تسري أحكام القوة القاهرة والظروف الطارئة وفق مجلة الأحكام العدلية والقوانين المدنية السارية في
                    دولة فلسطين في حال تعذر التوريد أو الشحن لأسباب خارجة عن إرادة الطرفين.
                  </li>
                  <li>
                    يخضع هذا العقد ويفسر وفق التشريعات النافذة في دولة فلسطين، وتكون محاكم مدينة الخليل النظامية
                    المختصة مكانياً ونوعياً بنظر أي نزاع ينشأ عن تنفيذه أو تفسيره.
                  </li>
                  <li>لا يعتد بأي تعديل أو ملحق لهذا العقد ما لم يكن محرراً وموقعاً من كلا الطرفين.</li>
                  <li>حرر هذا العقد من نسختين أصليتين باللغة العربية، بيد كل طرف نسخة للعمل بموجبها بعد التوقيع.</li>
                </ul>
              )}
              {renderSignatures('البائع', 'المشتري')}
            </div>
            {renderPageFooter(3, totalPages, copyLabel)}
          </div>

          {/* Page 4 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('ملحق رقم (1) — جدول المعدات الموردة والمواصفات الفنية (بدون تركيب)', [
                `تابع للعقد: ${state.contractNumber}`,
              ])}
              {renderAppendixTable()}
              {renderSignatures('البائع', 'المشتري')}
            </div>
            {renderPageFooter(4, totalPages, copyLabel)}
          </div>
        </React.Fragment>
      );
    }

    if (state.contractType === 'turnkey') {
      const totalPages = showAppendix2InPrint ? 5 : 4;
      const embeddedMaintMonths = state.freeMaintMonths === 12 ? 12 : 6;
      const embeddedMaintLabel = embeddedMaintMonths === 12 ? 'سنة كاملة (12 شهراً)' : '6 أشهر';
      const instStartRef = state.installationDate || state.contractDate;
      const embeddedMaintEnd = addMonthsIso(instStartRef, embeddedMaintMonths);
      const estAnnualFee = Number(state.annualMaintFee) || 1800;
      const taxClauseText =
        state.taxMode === 'inclusive'
          ? 'شاملة ضريبة القيمة المضافة'
          : 'غير شاملة ضريبة القيمة المضافة (يضاف 16% حسب الأصول)';
      return (
        <React.Fragment key={copyIndex}>
          {/* Page 1 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('عقد موحد: توريد وتركيب وتشغيل وصيانة نظام طاقة شمسية وطاقة رياح', [
                `رقم: ${state.contractNumber}`,
                `التاريخ: ${state.contractDate}`,
              ])}
              {renderPartiesTable('الطرف الأول / المقاول المنفذ', 'الطرف الثاني / صاحب العمل')}
              {renderClauseBlock(
                'المادة (1): التمهيد والملاحق',
                showAppendix2InPrint
                  ? 'تعتبر المقدمة أعلاه وملحق رقم (1) وملحق رقم (2) الخاص بالهياكل والإكسسوارات والمخططات الهندسية ومحضر التشغيل الفعلي جزءاً لا يتجزأ من هذا العقد الموحد ويقرأ ويفسر كوحدة واحدة.'
                  : 'تعتبر المقدمة أعلاه وملحق رقم (1) والمخططات الهندسية ومحضر التشغيل والاستلام الفعلي جزءاً لا يتجزأ من هذا العقد الموحد ويقرأ ويفسر كوحدة واحدة.'
              )}
              {renderClauseBlock(
                'المادة (2): نطاق الأعمال والقدرة الفنية',
                <>
                  يلتزم الطرف الأول بتوريد وتركيب وفحص وبرمجة وتشغيل وصيانة نظام طاقة متجددة متكامل بقدرة عاكس{' '}
                  <strong>{metrics.inverterKw.toFixed(1)} kW</strong> وقدرة ألواح شمسية{' '}
                  <strong>{metrics.solarKwp.toFixed(2)} kWp</strong> وقدرة توربينات رياح{' '}
                  <strong>{metrics.windKw.toFixed(1)} kW</strong>
                  {metrics.batteryKwh > 0 && (
                    <>
                      {' '}مع سعة تخزين بطاريات منفصلة <strong>{metrics.batteryKwh.toFixed(1)} kWh</strong> (حيث تمثل سعة البطاريات مخزون الطاقة بالكيلوواط ساعة ولا تساوي قدرة النظام اللحظية بالكيلوواط)
                    </>
                  )}{' '}
                  شاملاً الهياكل والتمديدات والحماية في موقع الطرف الثاني المبين أعلاه، مع صيانة رسمية مدمجة لمدة{' '}
                  <strong>{embeddedMaintLabel}</strong>.
                </>
              )}
              {renderClauseBlock(
                'المادة (3): مدة التنفيذ والقيمة الإجمالية وجدول الدفعات',
                <>
                  مدة التنفيذ والتركيب المتفق عليها هي <strong>({state.executionDays || 10})</strong> يوم عمل من تاريخ
                  التوقيع واستلام الدفعة الأولى (ما لم تحل ظروف جوية قاهرة). والقيمة الإجمالية للعقد هي{' '}
                  <strong>{formatMoney(state.contractTotal)}</strong> ({currencyFull} — {taxClauseText})، تدفع كالتالي:
                  دفعة أولى <strong>{formatMoney(state.downPayment)}</strong> عند التوقيع، والرصيد المتبقي{' '}
                  <strong>{formatMoney(remaining)}</strong> على <strong>{state.installmentsCount}</strong> أقساط (
                  {state.paymentNotes}). وتعد الشيكات أداة وفاء وفق قانون التجارة رقم (12) لسنة 1966م ولا تبرأ الذمة
                  إلا بالتحصيل الفعلي.
                </>
              )}
              {renderClauseBlock(
                'المادة (4): احتفاظ الطرف الأول بالملكية (القرار بقانون رقم 11 لسنة 2016م)',
                'يحتفظ الطرف الأول بالملكية القانونية الكاملة لكافة المعدات والأجهزة الموردة والمركبة لحين تحصيل كامل قيمة العقد وجميع الشيكات فعلياً وفق القرار بقانون رقم (11) لسنة 2016م بشأن حقوق الضمان في الأموال المنقولة.'
              )}
            </div>
            {renderPageFooter(1, totalPages, copyLabel)}
          </div>

          {/* Page 2 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة (5): التزامات الطرف الأول (الروافد) والمعايير الهندسية',
                'يلتزم الطرف الأول بتنفيذ الأعمال وفق الأصول الهندسية ومتطلبات سلطة الطاقة والموارد الطبيعية الفلسطينية وشركات توزيع الكهرباء، وتثبيت الهياكل المعدنية بمقاومة عالية للرياح، وبرمجة العاكس وتفعيل نظام المراقبة الذكي عبر Wi-Fi، وتسليم النظام جاهزاً للعمل بموجب محضر استلام وتشغيل.'
              )}
              {renderClauseBlock(
                'المادة (6): التزامات الطرف الثاني (العميل) والتأريض والموافقات',
                'يلتزم الطرف الثاني بتجهيز الموقع وتوفير نقطة تأريض (Earthing) مطابقة للمواصفات وتصاريح/رسوم شركة الكهرباء البلدية أو الإقليمية عند الربط على الشبكة، وتمكين الطواقم الفنية من الوصول للموقع، وسداد الدفعات في مواعيد استحقاقها.'
              )}
              {renderClauseBlock(
                `المادة (7): الصيانة الوقائية الرسمية المدمجة لمدة (${embeddedMaintLabel})`,
                <>
                  يعد هذا العقد <strong>عقداً موحداً شاملاً للتوريد والتركيب والصيانة</strong> دون حاجة لإبرام عقد صيانة
                  منفصل؛ وتلتزم <strong>{settings.companyNameAr}</strong> بموجبه بتقديم خدمات الصيانة الوقائية والدورية
                  والمتابعة والمراقبة الحثيثة للنظام عن بعد وميدانياً{' '}
                  <strong>لمدة رسمية معتمدة قدرها ({embeddedMaintLabel})</strong> تبدأ من تاريخ التشغيل والاستلام الفعلي (
                  <strong>{instStartRef}</strong>) وتنتهي بتاريخ (<strong>{embeddedMaintEnd}</strong>) بواقع (
                  <strong>{state.visitsPerYear || 4}</strong>) زيارات وقائية مجدولة سنوياً حسب الحاجة الفنية دون أي رسوم
                  كشف أو عمالة إضافية.
                </>
              )}
              {renderClauseBlock(
                'المادة (8): تجديد خدمة الصيانة اختيارياً بعد انتهاء المدة الأساسية المدمجة',
                <>
                  عند انقضاء مدة الصيانة الرسمية المدمجة المذكورة في المادة (7) بتاريخ (
                  <strong>{embeddedMaintEnd}</strong>)، يحق للطرف الثاني اختيارياً التعاقد على تجديد الصيانة الدورية
                  بعقد تجديد سنوي منفصل ببدل سنوي تقديري قدره <strong>{formatMoney(estAnnualFee)}</strong> (أو ما يتفق
                  عليه الطرفان حينه) لضمان استمرار المتابعة الوقائية وكفاءة الإنتاج.
                </>
              )}
              {renderClauseBlock(
                'المادة (9): الكفالات المصنعية وحدود الإنتاجية',
                'تسري الكفالات وفق ملحق رقم (1). وتقدر الإنتاجية وفق الظروف المعيارية (STC) وسرعات الرياح التصميمية دون مسؤولية على المقاول عن تقلبات الطقس أو التظليل المستجد أو ارتفاع أحمال المبنى.'
              )}
            </div>
            {renderPageFooter(2, totalPages, copyLabel)}
          </div>

          {/* Page 3 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة (10): سلامة الشبكة الكهربائية الداخلية للمبنى',
                'تخلي الروافد مسؤوليتها عن أي أعطال كهربائية سابقة في شبكة المبنى الداخلية أو أحمال غير متوازنة تتجاوز قدرة النظام التصميمية أو تذبذبات الشبكة العمومية.'
              )}
              {renderClauseBlock(
                'المادة (11): حظر العبث أو التعديل من أطراف خارجية',
                'يلتزم الطرف الثاني بعدم السماح لأي جهة غير معتمدة خطياً من الروافد بفتح الأجهزة أو تعديل برمجة العاكس أو إضافة ألواح أو بطاريات أو توربينات تحت طائلة سقوط كفالة التركيب والصيانة فوراً.'
              )}
              {renderClauseBlock(
                'المادة (12): الإخلال والتأخر في السداد والشيكات',
                'في حال تأخر سداد أي دفعة أو ارتجاع أي شيك لأكثر من (15) يوماً، يحق للطرف الأول تعليق أعمال الصيانة والضمان واستيفاء كامل الرصيد فوراً أو فسخ العقد واسترداد المعدات المملوكة له قانوناً وفق القرار بقانون رقم (11) لسنة 2016م وقانون التجارة رقم (12) لسنة 1966م مع حفظ حقه بالتعويض.'
              )}
              {renderClauseBlock(
                'المادة (13): القوة القاهرة والقانون الفلسطيني والاختصاص القضائي',
                'تسري أحكام القوة القاهرة وفق مجلة الأحكام العدلية، ويخضع هذا العقد للقوانين النافذة في دولة فلسطين وتختص محاكم مدينة الخليل النظامية بالنظر في أي نزاع ينشأ عنه، وحرر من نسختين أصليتين باللغة العربية بيد كل طرف نسخة للعمل بموجبها.'
              )}
              {renderSignatures('الطرف الأول', 'الطرف الثاني')}
            </div>
            {renderPageFooter(3, totalPages, copyLabel)}
          </div>

          {/* Page 4 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('ملحق رقم (1) — مكونات النظام والمواصفات الفنية المعتمدة', [
                `تابع للعقد: ${state.contractNumber}`,
              ])}
              {renderAppendixTable()}
              {renderSignatures('الطرف الأول', 'الطرف الثاني')}
            </div>
            {renderPageFooter(4, totalPages, copyLabel)}
          </div>

          {/* Page 5: Appendix 2 (Steel & Accessories Detailed Estimate) */}
          {showAppendix2InPrint && (
            <div className="contract-a4-page">
              {renderPageWatermark()}
              <div className="relative z-10 flex-1">
                {renderPageHeader(copyLabel)}
                {renderDocTitleBar('ملحق رقم (2) — كشف الحديد والهياكل والكوابل والإكسسوارات التقديرية', [
                  `تابع للعقد: ${state.contractNumber}`,
                ])}
                {renderAppendix2Table()}
                {renderSignatures('الطرف الأول', 'الطرف الثاني')}
              </div>
              {renderPageFooter(5, totalPages, copyLabel)}
            </div>
          )}
        </React.Fragment>
      );
    }

    // Standalone Maintenance Contract (3 pages) — Restricted strictly to (1) Renewal after basic period OR (2) External clients
    const totalPages = 3;
    const maintReason: MaintenanceReason =
      state.maintenanceReason || (state.linkedInstallContract ? 'renewal' : 'external');
    const maintDocTitle =
      maintReason === 'renewal'
        ? 'عقد صيانة دورية ووقائية سنوي (تجديد بعد انتهاء المدة الأساسية)'
        : 'عقد صيانة دورية ووقائية سنوي (عملاء خارجيون)';
    const taxClauseText =
      state.taxMode === 'inclusive'
        ? 'شاملة ضريبة القيمة المضافة'
        : 'غير شاملة ضريبة القيمة المضافة (تضاف 16% حسب الأصول)';

    return (
      <React.Fragment key={copyIndex}>
        {/* Page 1 */}
        <div className="contract-a4-page">
          {renderPageWatermark()}
          <div className="relative z-10 flex-1">
            {renderPageHeader(copyLabel)}
            {renderDocTitleBar(maintDocTitle, [
              `رقم: ${state.contractNumber}`,
              `التاريخ: ${state.contractDate}`,
            ])}
            {renderPartiesTable('مقدم خدمة الصيانة', 'العميل / المستفيد')}
            {renderClauseBlock(
              'المادة الأولى: التمهيد ونطاق الصيانة',
              <>
                تلتزم <strong>{settings.companyNameAr}</strong> بتقديم خدمات الصيانة الدورية والوقائية والفحص الفني
                للأنظمة والمعدات المحددة في <strong>ملحق رقم (1)</strong> في موقع العميل.
                {maintReason === 'renewal' ? (
                  <>
                    {' '}
                    ويصدر هذا العقد بصفته <strong>تجديداً لخدمة الصيانة بعد انتهاء المدة الأساسية المدمجة</strong>
                    {state.linkedInstallContract ? (
                      <>
                        {' '}
                        لعقد التوريد والتركيب المرجعي رقم (<strong>{state.linkedInstallContract}</strong>)
                      </>
                    ) : null}
                    .
                  </>
                ) : (
                  <>
                    {' '}
                    ويصدر هذا العقد بصفته <strong>عقد صيانة لجهة / عميل لم تُنفَّذ له أعمال التوريد والتركيب لدى الطرف الأول سابقاً</strong>، وبعد إجراء المعاينة الفنية الميدانية لحالة المنظومة.
                  </>
                )}
              </>
            )}
            {renderClauseBlock(
              'المادة الثانية: مدة سريان العقد السنوي والتجديد',
              <>
                يبدأ سريان عقد الصيانة السنوي اعتباراً من تاريخ <strong>{state.maintStart}</strong> وينتهي بتاريخ{' '}
                <strong>{state.maintEnd}</strong>، وتبدأ فترة إشعار التجديد السنوي بتاريخ{' '}
                <strong>{state.maintRenew}</strong>.
              </>
            )}
            {renderClauseBlock(
              'المادة الثالثة: برنامج الزيارات التفقدية (Check List) والدعم الفني',
              <ul className="list-disc pr-5 space-y-1">
                <li>
                  يتضمن العقد عدد <strong>({state.visitsPerYear})</strong> زيارات تفقدية مجدولة سنوياً، بالإضافة إلى
                  الزيارات الطارئة عند البلاغ الفني والدعم الهاتفي والمراقبة عن بعد.
                </li>
                <li>
                  إعداد تقرير فني موثق في كل زيارة وفق القائمة التفقدية (Check List) لفحص الألواح، العاكس،
                  البطاريات، نقاط التأريض (Earthing)، القواطع والحماية، والتوصيلات الحرارية.
                </li>
                <li>تحديث برمجيات العاكس ومنظمات الشحن (Firmware Upgrade) ومعايرة إعدادات البطاريات عند اللزوم.</li>
              </ul>
            )}
            {renderClauseBlock(
              'المادة الرابعة: الرسوم السنوية وآلية السداد',
              <>
                قيمة عقد الصيانة السنوية هي <strong>{formatMoney(state.contractTotal)}</strong> ({currencyFull} —{' '}
                {taxClauseText})، تسدد عند توقيع العقد. ولا تشمل قيمة العقد أثمان قطع الغيار المستبدلة خارج نطاق
                الكفالة المصنعية أو أعمال التنظيف المتكرر للألواح ما لم ينص على ذلك في الملحق.
              </>
            )}
          </div>
          {renderPageFooter(1, totalPages, copyLabel)}
        </div>

        {/* Page 2 */}
        <div className="contract-a4-page">
          {renderPageWatermark()}
          <div className="relative z-10 flex-1">
            {renderPageHeader(copyLabel)}
            {renderClauseBlock(
              'المادة الخامسة: التنقلات والتغطية الميدانية',
              'يشمل هذا العقد كافة مصاريف تنقلات الطواقم الهندسية والفنية التابعة للروافد إلى موقع العميل المحدد في صدر العقد لأغراض الصيانة الدورية أو الأعطال الفنية المشمولة.'
            )}
            {renderClauseBlock(
              'المادة السادسة: قطع الغيار الأصلية وحظر تدخل الغير أو التحويل',
              'لا يجوز تحويل هذا العقد إلى طرف ثالث أو نقل المعدات لموقع آخر دون موافقة خطية مسبقة من الروافد، وفي حال استخدام قطع غيار أو بطاريات غير أصلية أو تدخل فنيين من خارج الروافد يلتغي التزام الصيانة والكفالة فوراً.'
            )}
            {renderClauseBlock(
              'المادة السابعة: التزامات العميل وسلامة الموقع والوصول الآمن',
              'يلتزم العميل بتمكين الطواقم الفنية من الوصول الآمن للسطح وغرفة العاكس والبطاريات، وتوفير مصدر إنارة وتأريض سليم، والإبلاغ الفوري عن أي إنذار أو خلل ظاهر دون محاولة الإصلاح الذاتي.'
            )}
            {renderClauseBlock(
              'المادة الثامنة: حدود المسؤولية والقوة القاهرة',
              'لا تتحمل الروافد أي مسؤولية عن الأعطال الناتجة عن القوة القاهرة وفق مجلة الأحكام العدلية أو الصواعق أو الحريق أو سوء الاستخدام أو ارتفاعات الجهد المفاجئة من الشبكة العامة أو العبث بالأجهزة.'
            )}
            {renderClauseBlock(
              'المادة التاسعة: التجديد والإنهاء والقانون الفلسطيني والاختصاص',
              'يجدد هذا العقد سنوياً بموافقة الطرفين ما لم يخطر أحد الطرفين الآخر خطياً بعدم رغبته بالتجديد قبل (30) يوماً على الأقل من انتهاء المدة. ويخضع العقد للقوانين النافذة في دولة فلسطين وتختص محاكم مدينة الخليل النظامية بالنظر في أي نزاع، وحرر من نسختين أصليتين بيد كل طرف نسخة.'
            )}
            {renderSignatures('الطرف الأول (الروافد)', 'الطرف الثاني (العميل)')}
          </div>
          {renderPageFooter(2, totalPages, copyLabel)}
        </div>

        {/* Page 3 */}
        <div className="contract-a4-page">
          {renderPageWatermark()}
          <div className="relative z-10 flex-1">
            {renderPageHeader(copyLabel)}
            {renderDocTitleBar('ملحق رقم (1) — المعدات المشمولة بعقد الصيانة', [
              `تابع لعقد الصيانة: ${state.contractNumber}`,
            ])}
            {renderAppendixTable()}
            {renderSignatures('الطرف الأول (الروافد)', 'الطرف الثاني (العميل)')}
          </div>
          {renderPageFooter(3, totalPages, copyLabel)}
        </div>
      </React.Fragment>
    );
  };

  const quickSelectedEq = catalog.find((e) => e.id === quickEqId);
  const filteredCatalog = catalog.filter((c) => {
    const matchCat = catalogFilter === 'ALL' || c.category === catalogFilter;
    const q = catalogSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.suppliers.some((s) => s.name.toLowerCase().includes(q));
    return matchCat && matchSearch;
  });
  const activeContracts = useMemo(
    () => savedContracts.filter((sc) => !isContractArchived(sc.state)),
    [savedContracts]
  );

  const archivedContracts = useMemo(
    () => savedContracts.filter((sc) => isContractArchived(sc.state)),
    [savedContracts]
  );

  const olderActiveContracts = useMemo(
    () => activeContracts.filter((sc) => isContractOlderThanDays(sc.state, 90)),
    [activeContracts]
  );

  type ContractExpirationSeverity = 'expired' | 'urgent' | 'upcoming';
  interface ContractExpirationAlert {
    contract: SavedContract;
    expiryDate: string;
    daysLeft: number;
    thresholdDays: number;
    severity: ContractExpirationSeverity;
  }

  const contractExpirationAlerts = useMemo<ContractExpirationAlert[]>(() => {
    const items: ContractExpirationAlert[] = [];
    activeContracts.forEach((sc) => {
      const expiryDate = getContractExpiryDate(sc.state);
      if (!expiryDate) return;
      const daysLeft = getDaysUntilIso(expiryDate);
      if (daysLeft === null) return;
      const thresholdDays = getContractAlertWindowDays(sc.state, expiryAlertWindowDays);
      if (daysLeft <= thresholdDays) {
        const severity: ContractExpirationSeverity =
          daysLeft < 0 ? 'expired' : daysLeft <= 7 ? 'urgent' : 'upcoming';
        items.push({ contract: sc, expiryDate, daysLeft, thresholdDays, severity });
      }
    });
    return items.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [activeContracts, expiryAlertWindowDays]);

  const expiringAlertById = useMemo(() => {
    const map = new Map<string, ContractExpirationAlert>();
    contractExpirationAlerts.forEach((a) => map.set(a.contract.id, a));
    return map;
  }, [contractExpirationAlerts]);

  const expiredContractsCount = contractExpirationAlerts.filter((a) => a.severity === 'expired').length;
  const urgentContractsCount = contractExpirationAlerts.filter((a) => a.severity === 'urgent').length;

  const scheduledWhatsAppQueue = useMemo(() => {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const [schedH, schedM] = (waScheduleConfig.sendTime || '09:00').split(':').map(Number);
    const schedMinutes = (Number.isFinite(schedH) ? schedH : 9) * 60 + (Number.isFinite(schedM) ? schedM : 0);
    const cooldownMs = Math.max(1, waScheduleConfig.repeatEveryDays) * 24 * 60 * 60 * 1000;

    return activeContracts
      .map((sc) => {
        const expiryDate = getContractExpiryDate(sc.state);
        if (!expiryDate) return null;
        const daysLeft = getDaysUntilIso(expiryDate);
        if (daysLeft === null || daysLeft >= waScheduleConfig.triggerDaysBefore) return null;

        const matchedClient = clients.find(
          (c) => (c.name || '').trim().toLowerCase() === (sc.state.clientName || '').trim().toLowerCase()
        );
        const phone = (sc.state.clientPhone || matchedClient?.phone || '').trim();
        const hasValidPhone = Boolean(normalizeWhatsAppPhone(phone));
        const log = waReminderLogs[sc.id];
        const sentRecently = Boolean(
          log && now.getTime() - new Date(log.lastSentAt).getTime() < cooldownMs
        );

        const status: 'missing_phone' | 'sent' | 'due_now' | 'scheduled' = !hasValidPhone
          ? 'missing_phone'
          : sentRecently
          ? 'sent'
          : waScheduleConfig.enabled && nowMinutes >= schedMinutes
          ? 'due_now'
          : 'scheduled';

        const tplKey = daysLeft <= 7 ? 'urgent' : waScheduleConfig.templateKey;
        const message = buildRenewalReminderMessage(sc.state, tplKey, expiryDate, daysLeft);
        const waUrl = buildWhatsAppUrl(phone, message);

        return {
          contract: sc,
          expiryDate,
          daysLeft,
          phone,
          hasValidPhone,
          log,
          status,
          message,
          waUrl,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [activeContracts, clients, waScheduleConfig, waReminderLogs]);

  const dueWhatsAppRemindersCount = scheduledWhatsAppQueue.filter((item) => item.status === 'due_now').length;

  const filteredSavedContracts = activeContracts.filter((sc) => {
    if (savedFilterMode === 'expiring' && !expiringAlertById.has(sc.id)) return false;
    const q = savedSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      sc.state.clientName.toLowerCase().includes(q) ||
      sc.state.contractNumber.toLowerCase().includes(q) ||
      sc.state.clientAddress.toLowerCase().includes(q)
    );
  });

  const filteredArchivedContracts = archivedContracts.filter((sc) => {
    const lifecycle = getContractLifecycleStatus(sc.state);
    if (archiveStatusFilter !== 'all' && lifecycle !== archiveStatusFilter) return false;
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      sc.state.clientName.toLowerCase().includes(q) ||
      sc.state.contractNumber.toLowerCase().includes(q) ||
      sc.state.clientAddress.toLowerCase().includes(q)
    );
  });

  const archivedCompletedCount = archivedContracts.filter(
    (sc) => getContractLifecycleStatus(sc.state) === 'completed'
  ).length;
  const archivedCanceledCount = archivedContracts.filter(
    (sc) => getContractLifecycleStatus(sc.state) === 'canceled'
  ).length;
  const archivedOnlyCount = archivedContracts.filter(
    (sc) => getContractLifecycleStatus(sc.state) === 'archived'
  ).length;

  const activeContractPowerBadge = useMemo(
    () => deriveContractPowerSourceBadge(state, catalog),
    [state, catalog]
  );

  const batteryWarrantyMonitor = useMemo(
    () => monitorActiveContractsBatteryWarranty(activeContracts, catalog, { alertDaysBefore: 90 }),
    [activeContracts, catalog]
  );

  const activePowerSummary = useMemo(() => {
    let batteryBased = 0;
    let gridBased = 0;
    activeContracts.forEach((sc) => {
      const info = deriveContractPowerSourceBadge(sc.state, catalog);
      if (info.mode === 'battery' || info.mode === 'hybrid') batteryBased += 1;
      else if (info.mode === 'grid') gridBased += 1;
    });
    return { batteryBased, gridBased };
  }, [activeContracts, catalog]);

  const subTabsConfig: {
    id: ContractsSubTab;
    label: string;
    count?: number;
    alertCount?: number;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'editor', label: 'محرر العقد و A4', icon: FileSignature },
    { id: 'wizard', label: 'معالج العقود والقوالب', count: wizardTemplates.length, icon: Sparkles },
    {
      id: 'saved',
      label: 'العقود النشطة',
      count: activeContracts.length,
      alertCount: contractExpirationAlerts.length + batteryWarrantyMonitor.alerts.length,
      icon: BookmarkCheck,
    },
    { id: 'archive', label: 'الأرشيف', count: archivedContracts.length, icon: Archive },
    { id: 'quotations', label: 'عروض الأسعار', icon: FileText },
  ];

  return (
    <div className="space-y-4">
      {/* Dedicated Contracts Module Header & Sub-Navigation (Hidden in Print) */}
      <div className="no-print bg-slate-900/95 p-4 sm:p-5 rounded-2xl border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FileSignature className="w-5 h-5 text-amber-400" />
                إدارة عقود المشاريع وعروض الأسعار
              </h2>
              <ContractPowerSourceBadge info={activeContractPowerBadge} />
            </div>
            <p className="text-xs text-slate-400">
              وحدة متخصصة لتحرير العقود القانونية A4، معالج الأنظمة الذكي، أرشيف العقود المحفوظة، وعروض الأسعار — النشطة: {activePowerSummary.batteryBased} يعتمد على البطاريات/هجين · {activePowerSummary.gridBased} على الشبكة (On-Grid).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsScheduleModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/35 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap tabular-nums"
              title="جدولة إرسال رسائل WhatsApp التذكيرية تلقائياً للعقود القريبة من الانتهاء"
            >
              <Clock className="w-4 h-4" />
              جدولة واتساب التلقائي ({dueWhatsAppRemindersCount > 0 ? `${dueWhatsAppRemindersCount} مستحق` : scheduledWhatsAppQueue.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('wizard')}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              معالج عقد جديد
            </button>
            <button
              type="button"
              onClick={() => {
                handleCreateBlankContract();
                setSubTab('editor');
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              عقد فارغ A4
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800/80">
          {subTabsConfig.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                style={active ? { color: 'var(--t-on-accent)' } : undefined}
                className={`relative px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap ${
                  active ? '' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="contracts-subtab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-amber-500 shadow-md"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4" />
                <span className="relative z-10">{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`relative z-10 text-[10px] px-1.5 py-0.5 rounded-md font-mono tabular-nums ${
                      active ? 'bg-black/20 text-current' : 'bg-slate-800 text-amber-400'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
                {t.alertCount !== undefined && t.alertCount > 0 && (
                  <span
                    title={`${t.alertCount} عقد يقترب انتهاؤه أو منتهي الصلاحية`}
                    className={`relative z-10 text-[10px] px-1.5 py-0.5 rounded-md font-mono tabular-nums flex items-center gap-1 ${
                      active
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                    }`}
                  >
                    <BellRing className="w-2.5 h-2.5" />
                    {t.alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contract Expiration & Renewal Alerts Panel (Hidden in Print) */}
      {contractExpirationAlerts.length > 0 && (
        <div className="no-print bg-slate-900/95 border border-amber-500/40 rounded-2xl shadow-lg overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-l from-amber-500/10 via-rose-500/10 to-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-black text-white">
                    تنبيهات انتهاء وتجديد العقود ({contractExpirationAlerts.length})
                  </h3>
                  <span className="text-[11px] font-bold text-slate-300">
                    {expiredContractsCount > 0 && (
                      <span className="text-rose-300">{expiredContractsCount} منتهي الصلاحية</span>
                    )}
                    {expiredContractsCount > 0 && urgentContractsCount > 0 && ' · '}
                    {urgentContractsCount > 0 && (
                      <span className="text-amber-300">{urgentContractsCount} خلال 7 أيام</span>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  عقود نشطة تقترب من تاريخ انتهاء الصلاحية أو تجاوزته — جدّد العقد أو أرسل تذكيراً للعميل في وقته.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-700 rounded-xl px-2.5 py-1 text-[11px]">
                <span className="text-slate-400 font-bold">نافذة التنبيه:</span>
                {[15, 30, 60].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setExpiryAlertWindowDays(d)}
                    className={`px-2 py-0.5 rounded-lg font-mono font-bold transition tabular-nums ${
                      expiryAlertWindowDays === d
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {d} يوم
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSavedFilterMode('expiring');
                  setSubTab('saved');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[11px] font-bold transition"
              >
                تصفية في القائمة
              </button>
              <button
                type="button"
                onClick={() => setShowExpiryAlertsPanel((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold flex items-center gap-1 transition"
              >
                {showExpiryAlertsPanel ? (
                  <>
                    إخفاء
                    <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    عرض ({contractExpirationAlerts.length})
                    <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {showExpiryAlertsPanel && (
            <div className="p-3 sm:p-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto">
              {contractExpirationAlerts.map(({ contract: sc, expiryDate, daysLeft, severity }) => {
                const isExpired = severity === 'expired';
                const isUrgent = severity === 'urgent';
                const typeLabel =
                  sc.state.contractType === 'turnkey'
                    ? 'توريد وتركيب'
                    : sc.state.contractType === 'supply'
                    ? 'شراء وتوريد'
                    : 'صيانة سنوية';

                return (
                  <div
                    key={sc.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                      isExpired
                        ? 'bg-rose-950/35 border-rose-500/45'
                        : isUrgent
                        ? 'bg-amber-950/30 border-amber-500/45'
                        : 'bg-slate-950/75 border-slate-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-amber-400 tabular-nums">
                            {sc.state.contractNumber}
                          </span>
                          {daysLeft < 30 && (
                            <button
                              type="button"
                              onClick={() => openWhatsAppReminderModal(sc)}
                              title="متبقي أقل من 30 يوماً — إرسال تذكير WhatsApp"
                              aria-label={`تذكير واتساب للعقد ${sc.state.contractNumber}`}
                              className="p-1 rounded-md bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35 border border-emerald-500/35 transition"
                            >
                              <MessageCircle className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <span
                          className={`font-bold tabular-nums flex items-center gap-1 ${
                            isExpired ? 'text-rose-300' : isUrgent ? 'text-amber-300' : 'text-sky-300'
                          }`}
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          {formatExpiryCountdown(daysLeft)}
                        </span>
                      </div>
                      <div className="text-xs font-black text-white truncate">{sc.state.clientName}</div>
                      <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
                        <span>{typeLabel}</span>
                        <span className="font-mono tabular-nums text-slate-300">ينتهي: {expiryDate}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-800/80 text-[11px]">
                      <button
                        type="button"
                        onClick={() => handleRenewContract(sc, true)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center justify-center gap-1 transition"
                      >
                        <RefreshCw className="w-3 h-3" />
                        تجديد العقد
                      </button>
                      <button
                        type="button"
                        onClick={() => openWhatsAppReminderModal(sc)}
                        title="تخصيص وإرسال تذكير التجديد عبر واتساب"
                        className="py-1.5 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/35 font-bold flex items-center justify-center gap-1 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        تذكير واتساب
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadSavedContract(sc)}
                        className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold transition"
                      >
                        فتح
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Active Battery Warranty Alerts Banner inside Contracts Dashboard */}
      {batteryWarrantyMonitor.alerts.length > 0 && (
        <div className="no-print bg-amber-950/25 border border-amber-500/40 rounded-2xl p-3.5 shadow-lg space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-amber-300">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                تنبيهات ضمان البطاريات في العقود النشطة ({batteryWarrantyMonitor.alerts.length})
              </span>
            </div>
            <span className="text-[11px] text-slate-300 font-mono tabular-nums">
              منتهي: {batteryWarrantyMonitor.expiredCount} · يقترب خلال 90 يوم: {batteryWarrantyMonitor.criticalCount + batteryWarrantyMonitor.upcomingCount}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {batteryWarrantyMonitor.alerts.slice(0, 6).map((alert) => {
              const targetSc = activeContracts.find((c) => c.id === alert.contractId);
              return (
                <button
                  key={`bat-warn-${alert.contractId}`}
                  type="button"
                  onClick={() => targetSc && handleLoadSavedContract(targetSc)}
                  className="text-right bg-slate-950/75 hover:bg-slate-950 border border-slate-800 hover:border-amber-500/45 rounded-xl px-3 py-2 text-[11px] flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-amber-400 truncate">
                      {alert.contractNumber} · {alert.clientName}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      انتهاء ضمان البطاريات: {alert.warrantyEndDate} ({alert.batteryKwh.toFixed(1)} kWh)
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-bold shrink-0 tabular-nums ${
                      alert.status === 'expired'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {alert.daysRemaining < 0
                      ? `منتهي (${Math.abs(alert.daysRemaining)}ي)`
                      : `متبقي ${alert.daysRemaining}ي`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="no-print bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {statusMessage}
          </span>
          <button onClick={() => setStatusMessage(null)} className="text-emerald-300 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {subTab === 'wizard' && (
        <div className="no-print">
          <ContractQuestionWizard
            clients={clients}
            catalog={catalog}
            suppliersDirectory={suppliersDirectory}
            suggestedContractNumber={`RW-2026-${String(savedContracts.length + 101).padStart(4, '0')}`}
            templates={wizardTemplates}
            onSaveTemplate={(tpl) => {
              if (onSaveWizardTemplate) {
                onSaveWizardTemplate(tpl);
              } else {
                setLocalFallbackTemplates((prev) => [tpl, ...prev]);
              }
              showNotice(`تم حفظ قالب المعالج "${tpl.name}" للاستخدام المستقبلي.`);
            }}
            onDeleteTemplate={(tplId) => {
              if (onDeleteWizardTemplate) {
                onDeleteWizardTemplate(tplId);
              } else {
                setLocalFallbackTemplates((prev) => prev.filter((t) => t.id !== tplId));
              }
              showNotice('تم حذف القالب من القائمة.');
            }}
            onCancel={() => setSubTab('editor')}
            onCompleteBuildContract={(builtState) => {
              const newId = `sc-${Date.now()}`;
              setActiveContractId(newId);
              setState(builtState);
              persistContractRecord({ id: newId, updatedAt: new Date().toISOString(), state: builtState });
              setSubTab('editor');
              showNotice(
                `تم بناء النظام وتوليد العقد رقم ${builtState.contractNumber} للزبون (${builtState.clientName}) وحفظه تلقائياً.`
              );
            }}
          />
        </div>
      )}

      {subTab === 'saved' && (
        <div className="no-print space-y-5">
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <BookmarkCheck className="w-6 h-6 text-amber-400" />
                العقود النشطة في مسار العمل ({activeContracts.length})
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                تظهر هنا العقود الجارية فقط؛ انقل العقود المكتملة أو الملغاة أو القديمة إلى الأرشيف لإبقاء القائمة مرتبة.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={savedSearch}
                  onChange={(e) => setSavedSearch(e.target.value)}
                  placeholder="بحث باسم الزبون أو رقم العقد..."
                  className="bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-xl p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSavedFilterMode('all')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition tabular-nums ${
                    savedFilterMode === 'all'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  الكل ({activeContracts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSavedFilterMode('expiring')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1.5 tabular-nums ${
                    savedFilterMode === 'expiring'
                      ? 'bg-amber-500 text-slate-950'
                      : contractExpirationAlerts.length > 0
                      ? 'text-amber-300 hover:bg-slate-800'
                      : 'text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <BellRing className="w-3.5 h-3.5" />
                  قريبة الانتهاء ({contractExpirationAlerts.length})
                </button>
              </div>
              {olderActiveContracts.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleArchiveOlderContracts(90)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5"
                >
                  <CalendarClock className="w-4 h-4" />
                  أرشفة الأقدم من 90 يوماً ({olderActiveContracts.length})
                </button>
              )}
              {archivedContracts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSubTab('archive')}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 tabular-nums"
                >
                  <Archive className="w-4 h-4 text-slate-400" />
                  فتح الأرشيف ({archivedContracts.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubTab('wizard')}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                عقد جديد
              </button>
            </div>
          </div>

          {filteredSavedContracts.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <BookmarkCheck className="w-10 h-10 text-slate-500 mx-auto" />
              <h3 className="text-base font-bold text-white">
                {savedFilterMode === 'expiring'
                  ? 'لا توجد عقود تقترب من انتهاء الصلاحية حالياً'
                  : savedSearch.trim()
                  ? 'لا توجد عقود نشطة مطابقة للبحث'
                  : 'لا توجد عقود نشطة في المسار الحالي'}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {savedFilterMode === 'expiring'
                  ? `جميع العقود النشطة سارية خارج نافذة التنبيه (${expiryAlertWindowDays} يوماً). يمكنك عرض الكل أو تعديل نافذة التنبيه.`
                  : savedSearch.trim()
                  ? 'جرّب تعديل كلمات البحث أو تصفح قسم الأرشيف للعقود المكتملة والملغاة.'
                  : 'تم نقل العقود السابقة إلى الأرشيف لتقليل الازدحام. يمكنك بدء عقد جديد أو استعادة أي عقد من الأرشيف.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {savedFilterMode === 'expiring' && (
                  <button
                    type="button"
                    onClick={() => setSavedFilterMode('all')}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black"
                  >
                    عرض كل العقود النشطة ({activeContracts.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubTab('wizard')}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black"
                >
                  إنشاء عقد عبر المعالج
                </button>
                {archivedContracts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSubTab('archive')}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold"
                  >
                    عرض الأرشيف ({archivedContracts.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSavedContracts.map((sc) => {
                const isCurrent = sc.id === activeContractId;
                const isOlder = isContractOlderThanDays(sc.state, 90);
                const expiryDate = getContractExpiryDate(sc.state);
                const daysRemaining = expiryDate ? getDaysUntilIso(expiryDate) : null;
                const isUnder30Days = daysRemaining !== null && daysRemaining < 30;
                const expiryAlert = expiringAlertById.get(sc.id);
                const waLog = waReminderLogs[sc.id];
                const typeLabel =
                  sc.state.contractType === 'turnkey'
                    ? 'توريد وتركيب وصيانة'
                    : sc.state.contractType === 'supply'
                    ? 'شراء وتوريد (بدون تركيب)'
                    : sc.state.maintenanceReason === 'external'
                    ? 'صيانة (عميل خارجي)'
                    : 'صيانة (تجديد)';
                return (
                  <div
                    key={sc.id}
                    className={`rounded-2xl border p-5 shadow-lg flex flex-col justify-between space-y-4 transition ${
                      expiryAlert?.severity === 'expired'
                        ? 'bg-slate-900 border-rose-500/70 ring-1 ring-rose-500/30'
                        : expiryAlert
                        ? 'bg-slate-900 border-amber-500/70 ring-1 ring-amber-500/30'
                        : isCurrent
                        ? 'bg-slate-900 border-amber-500 ring-1 ring-amber-500/40'
                        : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-amber-400 tabular-nums">{sc.state.contractNumber}</span>
                          {isUnder30Days && (
                            <button
                              type="button"
                              onClick={() => openWhatsAppReminderModal(sc)}
                              title={`متبقي أقل من 30 يوماً (${formatExpiryCountdown(daysRemaining)}) — إرسال تذكير WhatsApp`}
                              aria-label={`إرسال تذكير واتساب للعقد ${sc.state.contractNumber}`}
                              className="p-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 transition inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {typeLabel}
                          {isOlder ? ' · قديم (>90 يوم)' : ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="text-base font-black text-white">{sc.state.clientName}</h3>
                        <ContractPowerSourceBadge
                          info={deriveContractPowerSourceBadge(sc.state, catalog)}
                          compact
                        />
                      </div>
                      <p className="text-xs text-slate-400">
                        {sc.state.clientAddress} · {sc.state.clientPhone || 'بدون هاتف'}
                        {waLog ? ` · آخر تذكير: ${new Date(waLog.lastSentAt).toLocaleDateString('ar-EG')}` : ''}
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                          <span className="text-[10px] text-slate-400 block">قيمة العقد</span>
                          <strong className="text-emerald-400 font-mono tabular-nums">
                            {formatMoney(sc.state.contractTotal, sc.state.currency)}
                          </strong>
                        </div>
                        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                          <span className="text-[10px] text-slate-400 block">البنود والمعدات</span>
                          <strong className="text-white font-mono tabular-nums">{sc.state.selectedItems.length} أصناف</strong>
                        </div>
                      </div>
                      {sc.state.smartPricingSnapshot && (
                        <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-slate-950/75 border border-amber-500/25 rounded-xl p-2">
                          <div>
                            <span className="text-slate-400 block">إجمالي التكلفة</span>
                            <strong className="text-white font-mono tabular-nums">
                              {formatMoney(sc.state.smartPricingSnapshot.totalCost, sc.state.currency)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">صافي الربح</span>
                            <strong
                              className={`font-mono tabular-nums ${
                                sc.state.smartPricingSnapshot.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {formatMoney(sc.state.smartPricingSnapshot.netProfit, sc.state.currency)} ({sc.state.smartPricingSnapshot.profitMarginPercent}%)
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">الألواح / الدفع</span>
                            <strong className="text-amber-300 tabular-nums">
                              {sc.state.smartPricingSnapshot.panelCount} لوح · {sc.state.smartPricingSnapshot.paymentMethod === 'cheques' ? 'شيكات' : 'كاش'}
                            </strong>
                          </div>
                        </div>
                      )}
                      {(() => {
                        const cardCounts = extractPanelAndSystemCounts(sc.state.selectedItems || [], catalog);
                        const hasAnyPower =
                          cardCounts.inverterKw > 0 ||
                          cardCounts.solarKwp > 0 ||
                          cardCounts.windKw > 0 ||
                          cardCounts.batteryKwh > 0;
                        if (!hasAnyPower) return null;
                        return (
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="bg-slate-950/60 border border-slate-800/90 rounded-xl p-2">
                              <span className="text-[10px] text-slate-400 block">قدرة النظام</span>
                              <strong className="text-amber-300 font-mono tabular-nums">
                                {cardCounts.inverterKw > 0
                                  ? `${cardCounts.inverterKw.toFixed(1)} kW`
                                  : `${(cardCounts.solarKwp + cardCounts.windKw).toFixed(2)} kWp`}
                              </strong>
                            </div>
                            <div className="bg-slate-950/60 border border-emerald-500/25 rounded-xl p-2">
                              <span className="text-[10px] text-emerald-300 flex items-center gap-1">
                                <span>سعة البطاريات</span>
                                <BatteryCapacityInfoTooltip align="right" />
                              </span>
                              <strong className="text-emerald-400 font-mono tabular-nums">
                                {cardCounts.batteryKwh.toFixed(1)} kWh
                              </strong>
                            </div>
                          </div>
                        );
                      })()}
                      {expiryAlert && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
                            expiryAlert.severity === 'expired'
                              ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                              : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                          }`}
                        >
                          <span className="font-bold flex items-center gap-1.5 tabular-nums">
                            <BellRing className="w-3.5 h-3.5 shrink-0" />
                            {formatExpiryCountdown(expiryAlert.daysLeft)}
                          </span>
                          <span className="font-mono tabular-nums text-[10px] opacity-90">
                            {expiryAlert.expiryDate}
                          </span>
                        </div>
                      )}
                      <div className="text-[10px] text-slate-500 flex items-center justify-between gap-2 tabular-nums">
                        <span>تاريخ العقد: {sc.state.contractDate}</span>
                        <span>
                          {expiryDate
                            ? `ينتهي: ${expiryDate}`
                            : `آخر تحديث: ${new Date(sc.updatedAt).toLocaleDateString('ar-EG')}`}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-slate-800 text-xs">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleLoadSavedContract(sc)}
                          className="flex-1 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center justify-center gap-1.5"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          {isCurrent ? 'مفتوح حالياً' : 'فتح وتعديل'}
                        </button>
                        {(expiryAlert || expiryDate) && (
                          <button
                            type="button"
                            onClick={() => handleRenewContract(sc, true)}
                            className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/35 font-bold flex items-center justify-center gap-1.5 transition"
                            title="تجديد العقد لسنة إضافية وأرشفة الحالي كمكتمل"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            تجديد
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openContractWhatsAppShareModal(sc)}
                          className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5 transition"
                          title="إرسال نسخة العقد PDF مع جدول / صورة المعلومات عبر واتساب"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          واتساب (PDF + جدول)
                        </button>
                        <button
                          type="button"
                          onClick={() => openWhatsAppReminderModal(sc)}
                          className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-bold flex items-center justify-center gap-1.5 transition"
                          title="إرسال تذكير تجديد العقد عبر WhatsApp برسالة مخصصة"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          تذكير تجديد
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReuseContractForNewClient(sc)}
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold flex items-center justify-center gap-1.5"
                          title="نسخ مواصفات النظام لزبون آخر"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          نسخ لزبون آخر
                        </button>
                        {onRegisterProjectFromContract && (
                          <button
                            type="button"
                            onClick={() => handleSyncContractToProjects(sc.state)}
                            className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                            title="ترحيل إلى إدارة المشاريع"
                          >
                            <FolderPlus className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleSetContractStatus(sc.id, 'completed')}
                          className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 font-semibold flex items-center justify-center gap-1 transition"
                          title="نقل إلى الأرشيف كعقد مكتمل"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          مكتمل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetContractStatus(sc.id, 'archived')}
                          className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-semibold flex items-center justify-center gap-1 transition"
                          title="نقل إلى الأرشيف"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          أرشفة
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetContractStatus(sc.id, 'canceled')}
                          className="flex-1 py-1.5 px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 font-semibold flex items-center justify-center gap-1 transition"
                          title="نقل إلى الأرشيف كعقد ملغي"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          ملغي
                        </button>
                        {confirmDeleteContractId === sc.id ? (
                          <div className="flex items-center gap-1 bg-rose-500/15 border border-rose-500/35 rounded-lg p-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedContract(sc.id)}
                              className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px]"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteContractId(null)}
                              className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteContractId(sc.id)}
                            className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20"
                            title="حذف نهائي"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'archive' && (
        <div className="no-print space-y-5">
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Archive className="w-6 h-6 text-amber-400" />
                  أرشيف العقود المكتملة والملغاة والقديمة ({archivedContracts.length})
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  يُبعد هذا القسم العقود المنتهية أو الملغاة أو القديمة عن مسار العمل النشط، مع إمكانية المعاينة والطباعة أو الاستعادة في أي وقت.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={archiveSearch}
                    onChange={(e) => setArchiveSearch(e.target.value)}
                    placeholder="بحث في الأرشيف..."
                    className="bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                {olderActiveContracts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleArchiveOlderContracts(90)}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
                  >
                    <CalendarClock className="w-4 h-4" />
                    أرشفة العقود الأقدم من 90 يوماً ({olderActiveContracts.length})
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
                {[
                  { id: 'all' as const, label: 'الكل', count: archivedContracts.length },
                  { id: 'completed' as const, label: 'مكتملة', count: archivedCompletedCount },
                  { id: 'canceled' as const, label: 'ملغاة', count: archivedCanceledCount },
                  { id: 'archived' as const, label: 'مؤرشفة / قديمة', count: archivedOnlyCount },
                ].map((f) => {
                  const isActive = archiveStatusFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setArchiveStatusFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 tabular-nums ${
                        isActive
                          ? 'bg-amber-500 text-slate-950 shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                          isActive ? 'bg-black/20 text-current' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {f.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 tabular-nums">
                <span>
                  إجمالي المؤرشف: <strong className="text-white font-mono">{archivedContracts.length}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  مكتملة: <strong className="text-emerald-400 font-mono">{archivedCompletedCount}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  ملغاة: <strong className="text-rose-400 font-mono">{archivedCanceledCount}</strong>
                </span>
              </div>
            </div>
          </div>

          {filteredArchivedContracts.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <Archive className="w-10 h-10 text-slate-500 mx-auto" />
              <h3 className="text-base font-bold text-white">
                {archivedContracts.length === 0
                  ? 'الأرشيف فارغ حالياً'
                  : 'لا توجد عقود مؤرشفة مطابقة للتصفية'}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {archivedContracts.length === 0
                  ? 'عند تمييز أي عقد كمكتمل أو ملغي أو عند أرشفة العقود القديمة سينتقل تلقائياً إلى هنا لتخفيف الازدحام عن العقود النشطة.'
                  : 'غيّر فئة التصفية أو ابحث برقم العقد أو اسم الزبون.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubTab('saved')}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-bold"
                >
                  عرض العقود النشطة ({activeContracts.length})
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredArchivedContracts.map((sc) => {
                const lifecycle = getContractLifecycleStatus(sc.state);
                const statusMeta =
                  lifecycle === 'completed'
                    ? {
                        label: 'عقد مكتمل',
                        color: 'text-emerald-400',
                        borderClass: 'border-emerald-500/30',
                        Icon: CheckCircle2,
                      }
                    : lifecycle === 'canceled'
                    ? {
                        label: 'عقد ملغي',
                        color: 'text-rose-400',
                        borderClass: 'border-rose-500/30',
                        Icon: Ban,
                      }
                    : {
                        label: 'عقد مؤرشف',
                        color: 'text-amber-300',
                        borderClass: 'border-slate-700',
                        Icon: Archive,
                      };
                const StatusIcon = statusMeta.Icon;
                const typeLabel =
                  sc.state.contractType === 'turnkey'
                    ? 'توريد وتركيب وصيانة'
                    : sc.state.contractType === 'supply'
                    ? 'شراء وتوريد'
                    : sc.state.maintenanceReason === 'external'
                    ? 'صيانة (عميل خارجي)'
                    : 'صيانة (تجديد)';
                return (
                  <div
                    key={sc.id}
                    className={`rounded-2xl border bg-slate-900/80 p-5 shadow-lg flex flex-col justify-between space-y-4 ${statusMeta.borderClass}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-300 tabular-nums">
                          {sc.state.contractNumber}
                        </span>
                        <span className={`flex items-center gap-1 font-bold text-[11px] ${statusMeta.color}`}>
                          <StatusIcon className="w-3.5 h-3.5" />
                          {statusMeta.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="text-base font-black text-white">{sc.state.clientName}</h3>
                        <ContractPowerSourceBadge
                          info={deriveContractPowerSourceBadge(sc.state, catalog)}
                          compact
                        />
                      </div>
                      <p className="text-xs text-slate-400">
                        {typeLabel} · {sc.state.clientAddress}
                      </p>

                      <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                          <span className="text-[10px] text-slate-400 block">قيمة العقد</span>
                          <strong className="text-slate-200 font-mono tabular-nums">
                            {formatMoney(sc.state.contractTotal, sc.state.currency)}
                          </strong>
                        </div>
                        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                          <span className="text-[10px] text-slate-400 block">تاريخ العقد</span>
                          <strong className="text-slate-300 font-mono tabular-nums">{sc.state.contractDate}</strong>
                        </div>
                      </div>

                      {sc.state.archivedAt && (
                        <div className="text-[10px] text-slate-500">
                          تاريخ الأرشفة: {new Date(sc.state.archivedAt).toLocaleDateString('ar-EG')}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 pt-3 border-t border-slate-800 text-xs">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleSetContractStatus(sc.id, 'active', false)}
                          className="flex-1 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" />
                          استعادة للنشط
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadSavedContract(sc)}
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          معاينة A4
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleReuseContractForNewClient(sc)}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-amber-300 font-semibold flex items-center justify-center gap-1.5 transition"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          نسخ كعقد نشط جديد
                        </button>
                        {confirmDeleteContractId === sc.id ? (
                          <div className="flex items-center gap-1 bg-rose-500/15 border border-rose-500/35 rounded-lg p-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedContract(sc.id)}
                              className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px]"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteContractId(null)}
                              className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteContractId(sc.id)}
                            className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20"
                            title="حذف نهائي"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'quotations' && (
        <QuotationBuilderView
          products={products}
          clients={clients}
          solarSystems={solarSystems}
          savedQuotations={savedQuotations}
          onSaveQuotation={(q) => {
            if (onSaveQuotation) {
              onSaveQuotation(q);
            } else {
              setLocalFallbackQuotations((prev) => {
                const idx = prev.findIndex((x) => x.id === q.id);
                return idx >= 0 ? prev.map((x, i) => (i === idx ? q : x)) : [q, ...prev];
              });
            }
          }}
          onDeleteQuotation={(qId) => {
            if (onDeleteQuotation) {
              onDeleteQuotation(qId);
            } else {
              setLocalFallbackQuotations((prev) => prev.filter((x) => x.id !== qId));
            }
          }}
          onConvertToContract={(draft) => {
            lastHandledDraftNonceRef.current = null;
            // Apply inline immediately so it works cleanly inside ContractsView
            const newContractNum = `RW-2026-${String(savedContracts.length + 101).padStart(4, '0')}`;
            const mappedSelected = draft.items.map((qi) => {
              const found = catalog.find(
                (c) => c.linkedProductId === qi.productId || findLinkedProduct(c)?.id === qi.productId
              );
              if (found) {
                return {
                  eqId: found.id,
                  qty: Math.max(1, Number(qi.qty) || 1),
                  supplierId: found.suppliers[0]?.supplierId || '',
                };
              }
              const prod = products.find((p) => p.id === qi.productId);
              const newEqId = `eq-qt-${qi.productId}-${Date.now()}`;
              const createdEq: ContractEquipmentItem = {
                id: newEqId,
                category: prod ? mapWarehouseCategoryToContractCategory(prod.category) : 'هياكل وتركيب',
                name: qi.name,
                warranty: '5 سنوات',
                power: 0,
                powerType: 'none',
                linkedProductId: prod?.id,
                suppliers: [
                  {
                    supplierId: suppliersDirectory[0]?.id || 'sup-default',
                    name: prod?.supplierName || suppliersDirectory[0]?.name || 'مورد',
                    cost: prod?.supplierPrice || prod?.costPrice || Number((qi.price * 0.78).toFixed(2)),
                    term: 'credit',
                    days: 30,
                  },
                ],
              };
              setCatalog((prev) => [createdEq, ...prev]);
              return {
                eqId: newEqId,
                qty: Math.max(1, Number(qi.qty) || 1),
                supplierId: createdEq.suppliers[0].supplierId,
              };
            });

            const totalIls = Number(draft.totalAmountIls) || 0;
            const newId = `sc-${Date.now()}`;
            const convertedState: ContractState = {
              ...DEFAULT_CONTRACT_STATE,
              contractType: 'turnkey',
              currency: 'ILS',
              contractNumber: newContractNum,
              contractDate: new Date().toISOString().split('T')[0],
              clientName: draft.clientName,
              clientId: draft.clientId || '',
              clientPhone: draft.clientPhone || '',
              clientAddress: draft.clientAddress || 'الخليل - فلسطين',
              contractTotal: Number(totalIls.toFixed(2)),
              downPayment: Number((totalIls * 0.5).toFixed(2)),
              installmentsCount: 2,
              clientNeedsSummary: draft.projectName,
              selectedItems: mappedSelected,
              contractStatus: 'active',
              archivedAt: undefined,
            };
            setActiveContractId(newId);
            setState(convertedState);
            persistContractRecord({ id: newId, updatedAt: new Date().toISOString(), state: convertedState });
            setSubTab('editor');
            showNotice(`تم تحويل عرض السعر لـ "${draft.clientName}" إلى عقد رسمي رقم ${newContractNum}.`);
          }}
        />
      )}

      {subTab === 'editor' && (
        <>
          {isContractArchived(state) && (
            <div className="no-print bg-amber-500/10 border border-amber-500/35 text-amber-200 px-4 py-2.5 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-bold">
                <Archive className="w-4 h-4 text-amber-400 shrink-0" />
                هذا العقد موجود حالياً في الأرشيف ({getContractLifecycleStatus(state) === 'completed' ? 'مكتمل' : getContractLifecycleStatus(state) === 'canceled' ? 'ملغي' : 'مؤرشف'}).
              </span>
              <button
                type="button"
                onClick={() => handleSetContractStatus(activeContractId, 'active', false)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center gap-1.5 transition"
              >
                <ArchiveRestore className="w-3.5 h-3.5" />
                استعادة للعقود النشطة
              </button>
            </div>
          )}

          {!isContractArchived(state) && (() => {
            const currentExpiry = getContractExpiryDate(state);
            const daysLeft = currentExpiry ? getDaysUntilIso(currentExpiry) : null;
            const threshold = getContractAlertWindowDays(state, expiryAlertWindowDays);
            if (!currentExpiry || daysLeft === null || daysLeft > threshold) return null;
            const isExpired = daysLeft < 0;
            const activeSc = savedContracts.find((c) => c.id === activeContractId) || {
              id: activeContractId,
              updatedAt: new Date().toISOString(),
              state,
            };
            return (
              <div
                className={`no-print px-4 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2.5 ${
                  isExpired
                    ? 'bg-rose-950/60 border-rose-500/45 text-rose-100'
                    : 'bg-amber-950/50 border-amber-500/45 text-amber-100'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  <BellRing className={`w-4 h-4 shrink-0 ${isExpired ? 'text-rose-400' : 'text-amber-400'}`} />
                  <span className="tabular-nums">
                    {isExpired
                      ? `تنبيه: هذا العقد منتهي الصلاحية (${formatExpiryCountdown(daysLeft)}) بتاريخ ${currentExpiry}.`
                      : `تنبيه اقتراب انتهاء العقد: ${formatExpiryCountdown(daysLeft)} — تاريخ الانتهاء ${currentExpiry}.`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openWhatsAppReminderModal(activeSc)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    تذكير العميل واتساب
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRenewContract(activeSc, true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center gap-1.5 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    تجديد العقد (+12 شهر)
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Compact Editor Toolbar (Hidden in Print) */}
          <div className="no-print bg-slate-900/95 text-white p-3 rounded-2xl border border-slate-800 shadow-lg flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeContractId}
                onChange={(e) => {
                  const found = savedContracts.find((sc) => sc.id === e.target.value);
                  if (found) handleLoadSavedContract(found);
                }}
                aria-label="التبديل بين العقود النشطة"
                className="bg-slate-950 text-white text-xs font-bold px-3 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-amber-500 max-w-[230px]"
              >
                {activeContracts.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.state.contractNumber} — {sc.state.clientName}
                  </option>
                ))}
                {isContractArchived(state) && (
                  <option value={activeContractId}>
                    {state.contractNumber} — {state.clientName} (مؤرشف)
                  </option>
                )}
              </select>

              {(() => {
                if (isContractArchived(state)) return null;
                const exp = getContractExpiryDate(state);
                const daysLeft = exp ? getDaysUntilIso(exp) : null;
                if (daysLeft === null || daysLeft >= 30) return null;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      openWhatsAppReminderModal({
                        id: activeContractId,
                        updatedAt: new Date().toISOString(),
                        state,
                      })
                    }
                    title={`متبقي أقل من 30 يوماً (${formatExpiryCountdown(daysLeft)}) — تذكير واتساب`}
                    aria-label="تذكير واتساب للعقد المفتوح"
                    className="p-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 transition inline-flex items-center justify-center"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                );
              })()}

              <select
                value={getContractLifecycleStatus(state)}
                onChange={(e) =>
                  handleSetContractStatus(activeContractId, e.target.value as ContractLifecycleStatus, true)
                }
                aria-label="حالة العقد في المسار"
                className="bg-slate-950 text-amber-300 text-xs font-bold px-2.5 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="active">نشط (بالمسار الرئيسي)</option>
                <option value="completed">مكتمل ← نقل للأرشيف</option>
                <option value="archived">مؤرشف ← نقل للأرشيف</option>
                <option value="canceled">ملغي ← نقل للأرشيف</option>
              </select>

              <button
                type="button"
                onClick={handleCreateBlankContract}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                عقد جديد
              </button>

              {confirmDeleteContractId === activeContractId ? (
                <div className="flex items-center gap-1 bg-rose-500/15 border border-rose-500/40 rounded-xl px-2 py-1 text-xs">
                  <span className="text-rose-200 font-bold text-[11px]">تأكيد الحذف؟</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteSavedContract(activeContractId)}
                    className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
                  >
                    حذف
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteContractId(null)}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteContractId(activeContractId)}
                  className="px-2.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-xs font-bold transition inline-flex items-center gap-1"
                  title="حذف العقد المفتوح حالياً"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">حذف</span>
                </button>
              )}

              <select
                value={state.currency}
                onChange={(e) => updateField('currency', e.target.value as ContractCurrencyCode)}
                className="bg-slate-950 text-white text-xs font-bold px-2.5 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ILS">شيكل (₪)</option>
                <option value="USD">دولار ($)</option>
                <option value="JOD">دينار (د.أ)</option>
              </select>

              <select
                value={state.copies}
                onChange={(e) => updateField('copies', parseInt(e.target.value, 10))}
                className="bg-slate-950 text-white text-xs font-bold px-2.5 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value={2}>نسختان للطرفين</option>
                <option value={1}>نسخة واحدة</option>
              </select>

              <div className="hidden sm:flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-xl px-2 py-1 text-[11px]">
                <ZoomIn className="w-3.5 h-3.5 text-amber-400 ml-1" />
                {[0.7, 0.85, 1].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPreviewZoom(z)}
                    className={`px-1.5 py-0.5 rounded font-mono font-bold transition ${
                      previewZoom === z ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                <PackagePlus className="w-4 h-4" />
                كتالوج البضائع ({catalog.length})
              </button>

              {(onConvertContractToPipeline || onRegisterProjectFromContract) && (
                <button
                  type="button"
                  onClick={() => handleSyncContractToProjects(state)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition inline-flex items-center gap-1.5"
                >
                  <FolderPlus className="w-4 h-4" />
                  ترحيل للمشاريع والفواتير
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  openWhatsAppReminderModal({
                    id: activeContractId,
                    updatedAt: new Date().toISOString(),
                    state,
                  })
                }
                title="تخصيص وإرسال تذكير تجديد العقد عبر WhatsApp"
                className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/35 text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                <BellRing className="w-4 h-4" />
                تذكير تجديد
              </button>

              <button
                type="button"
                onClick={() =>
                  openContractWhatsAppShareModal({
                    id: activeContractId,
                    updatedAt: new Date().toISOString(),
                    state,
                  })
                }
                title="إرسال نسخة العقد PDF مع صورة أو جدول البيانات عبر واتساب"
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition inline-flex items-center gap-1.5 shadow-md shadow-emerald-600/20"
              >
                <MessageCircle className="w-4 h-4" />
                إرسال واتساب ومرفقات (نسخة العميل)
              </button>

              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleExportContractPdf}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition inline-flex items-center gap-1.5 shadow-lg disabled:opacity-60"
              >
                <FileDown className="w-4 h-4" />
                {isExportingPdf ? 'جاري التصدير...' : 'تصدير PDF (A4)'}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                طباعة رسمية
              </button>
            </div>
          </div>

          {/* Mobile Form/Preview Toggle */}
          <div className="no-print flex xl:hidden items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-2">
            <button
              type="button"
              onClick={() => setEditorMobilePane('form')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                editorMobilePane === 'form'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              خطوات تعديل العقد
            </button>
            <button
              type="button"
              onClick={() => setEditorMobilePane('preview')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                editorMobilePane === 'preview'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              معاينة الورق الرسمي A4
            </button>
          </div>

          {/* Workspace Grid: Editor Controls + A4 Live Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-5 items-start print:block">
            {/* Editor Controls Panel (Accordion Steps) */}
            <aside
              className={`no-print bg-slate-900/95 text-white rounded-2xl border border-slate-800 shadow-xl p-3.5 space-y-2.5 xl:sticky xl:top-20 xl:max-h-[calc(100vh-100px)] xl:overflow-y-auto ${
                editorMobilePane === 'preview' ? 'hidden xl:block' : 'block'
              }`}
            >
              {/* Accordion Header Controls */}
              <div className="flex items-center justify-between gap-2 px-1 pb-2 border-b border-slate-800 text-xs">
                <span className="font-black text-slate-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                  إعداد العقد خطوة بخطوة
                </span>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAllSidebarSteps(true)}
                    className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition"
                  >
                    توسيع الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllSidebarSteps(false)}
                    className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 font-bold transition"
                  >
                    طي الكل
                  </button>
                </div>
              </div>

              {/* STEP 1: Contract Type, Dates & Client */}
              <div className="border border-slate-800 rounded-xl bg-slate-950/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSidebarStep('basics')}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-right hover:bg-slate-900/70 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-400">
                      1. نوع العقد وبيانات العميل
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {state.contractNumber} · {state.clientName || 'عميل جديد'}
                    </div>
                  </div>
                  {sidebarSteps.basics ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </button>
                {sidebarSteps.basics && (
                  <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-slate-800/80">
                    <div>
                      <h3 className="text-xs font-extrabold text-slate-300 mb-2">
                        نوع العقد والإعدادات الأساسية
                      </h3>

                <div className="grid grid-cols-3 gap-1.5 mb-3">
                  {[
                    { id: 'supply' as ContractType, title: 'عقد شراء وتوريد', sub: '(بدون تركيب • 9 مواد)' },
                    { id: 'turnkey' as ContractType, title: 'توريد وتركيب وصيانة', sub: '(صيانة مدمجة 6ش أو سنة)' },
                    { id: 'maintenance' as ContractType, title: 'عقد صيانة منفصل', sub: '(تجديد أو عميل خارجي)' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSwitchContractType(t.id)}
                      className={`p-2 rounded-lg border text-center text-[11px] font-bold transition ${
                        state.contractType === t.id
                          ? 'bg-amber-500 text-slate-950 border-amber-500 shadow'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50 hover:text-white'
                      }`}
                    >
                      <div>{t.title}</div>
                      <div className="text-[10px] opacity-80 font-normal">{t.sub}</div>
                    </button>
                  ))}
                </div>
                {state.contractType === 'supply' && (
                  <div className="mb-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
                    عقد بيع وتوريد معدات فقط — لا يشمل رسوم تركيب أو هياكل أو أجور عمالة.
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">رقم العقد</label>
                    <input
                      type="text"
                      value={state.contractNumber}
                      onChange={(e) => updateField('contractNumber', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">تاريخ التحرير</label>
                    <input
                      type="date"
                      value={state.contractDate}
                      onChange={(e) => updateField('contractDate', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">مكان التوقيع</label>
                    <input
                      type="text"
                      value={state.signingLocation}
                      onChange={(e) => updateField('signingLocation', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-300">تاريخ انتهاء الصلاحية</label>
                      <button
                        type="button"
                        onClick={() => {
                          const base =
                            getContractExpiryDate(state) || state.contractDate || formatLocalIso(new Date());
                          const nextExp = addMonthsIso(base, 12);
                          const alertDays = getContractAlertWindowDays(state, expiryAlertWindowDays);
                          setState((prev) => ({
                            ...prev,
                            expiryDate: nextExp,
                            ...(prev.contractType === 'maintenance'
                              ? { maintEnd: nextExp, maintRenew: addDaysIso(nextExp, -alertDays) }
                              : {}),
                          }));
                        }}
                        className="text-[10px] font-bold text-amber-400 hover:text-amber-300"
                        title="تعيين أو تمديد الصلاحية سنة (+12 شهر)"
                      >
                        +سنة
                      </button>
                    </div>
                    <input
                      type="date"
                      value={getContractExpiryDate(state) || ''}
                      onChange={(e) => {
                        const nextExp = e.target.value;
                        const alertDays = getContractAlertWindowDays(state, expiryAlertWindowDays);
                        setState((prev) => ({
                          ...prev,
                          expiryDate: nextExp || undefined,
                          ...(prev.contractType === 'maintenance' && nextExp
                            ? { maintEnd: nextExp, maintRenew: addDaysIso(nextExp, -alertDays) }
                            : {}),
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">تنبيه الانتهاء قبل (يوم)</label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={state.renewalAlertDays ?? expiryAlertWindowDays}
                      onChange={(e) => {
                        const daysVal = Math.max(1, Math.min(180, parseInt(e.target.value, 10) || 30));
                        setState((prev) => {
                          const exp = getContractExpiryDate(prev);
                          return {
                            ...prev,
                            renewalAlertDays: daysVal,
                            ...(prev.contractType === 'maintenance' && exp
                              ? { maintRenew: addDaysIso(exp, -daysVal) }
                              : {}),
                          };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono tabular-nums focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Client Details */}
              <div className="border-t border-slate-800 pt-3">
                <div className="flex flex-col gap-2 border-b border-slate-800 pb-2 mb-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-amber-400">بيانات الطرف الثاني (العميل)</h3>
                  </div>
                  {clients.length > 0 && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={clientQuickSearch}
                        onChange={(e) => setClientQuickSearch(e.target.value)}
                        placeholder="بحث زبون..."
                        className="text-[11px] px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                      />
                      <select
                        defaultValue=""
                        onChange={(e) => handleSelectExistingClient(e.target.value)}
                        className="text-[11px] px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-amber-300 font-bold"
                      >
                        <option value="" disabled>
                          استيراد زبون ({filteredClientsForContract.length})...
                        </option>
                        {filteredClientsForContract.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">اسم العميل / الشركة</label>
                    <input
                      type="text"
                      value={state.clientName}
                      onChange={(e) => updateField('clientName', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">رقم الهوية / التسجيل</label>
                    <input
                      type="text"
                      value={state.clientId}
                      onChange={(e) => updateField('clientId', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">رقم الهاتف</label>
                    <input
                      type="text"
                      value={state.clientPhone}
                      onChange={(e) => updateField('clientPhone', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">العنوان وموقع التركيب</label>
                    <input
                      type="text"
                      value={state.clientAddress}
                      onChange={(e) => updateField('clientAddress', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>
                  </div>
                )}
              </div>

              {/* STEP 2: Embedded or Standalone Maintenance */}
              {(state.contractType === 'turnkey' || state.contractType === 'maintenance') && (
                <div className="border border-emerald-500/30 rounded-xl bg-slate-950/60 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSidebarStep('extras')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-right hover:bg-slate-900/70 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-emerald-400">
                        2. الصيانة الرسمية والمتابعة الدورية
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {state.contractType === 'turnkey'
                          ? `مدمجة ${Number(state.freeMaintMonths) === 12 ? '12 شهراً' : '6 أشهر'}`
                          : `عقد صيانة (${state.visitsPerYear} زيارات/سنة)`}
                      </div>
                    </div>
                    {sidebarSteps.extras ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                  </button>
                  {sidebarSteps.extras && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-800/80 space-y-2.5">
              {/* Turnkey Unified Embedded Maintenance Duration (6 Months or 1 Year) */}
              {state.contractType === 'turnkey' && (() => {
                const instDate = state.installationDate || state.contractDate;
                const freeM = Number(state.freeMaintMonths) === 12 ? 12 : 6;
                const embeddedEnd = addMonthsIso(instDate, freeM);
                return (
                  <div className="border border-emerald-500/35 rounded-xl p-3 bg-emerald-500/5 space-y-2.5">
                    <h3 className="text-xs font-extrabold text-emerald-400 border-b border-emerald-500/20 pb-1.5">
                      الصيانة الرسمية المدمجة (6 أشهر أو سنة)
                    </h3>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                      {[
                        { months: 6, label: '6 أشهر (نصف سنة)' },
                        { months: 12, label: '12 شهراً (سنة كاملة)' },
                      ].map((opt) => (
                        <button
                          key={opt.months}
                          type="button"
                          onClick={() => {
                            const nextEnd = addMonthsIso(instDate, opt.months);
                            const alertDays = getContractAlertWindowDays(state, expiryAlertWindowDays);
                            setState((prev) => ({
                              ...prev,
                              isCompanionMaintenance: false,
                              freeMaintMonths: opt.months,
                              installationDate: instDate,
                              maintStart: instDate,
                              maintEnd: nextEnd,
                              maintRenew: addDaysIso(nextEnd, -alertDays),
                            }));
                          }}
                          className={`py-2 px-2.5 rounded-lg border transition ${
                            freeM === opt.months
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 mb-1">تاريخ التشغيل الفعلي</label>
                        <input
                          type="date"
                          value={instDate}
                          onChange={(e) => {
                            const nextInst = e.target.value;
                            const nextEnd = addMonthsIso(nextInst, freeM);
                            const alertDays = getContractAlertWindowDays(state, expiryAlertWindowDays);
                            setState((prev) => ({
                              ...prev,
                              isCompanionMaintenance: false,
                              installationDate: nextInst,
                              maintStart: nextInst,
                              maintEnd: nextEnd,
                              maintRenew: addDaysIso(nextEnd, -alertDays),
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px] focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 mb-1">
                          بدل التجديد التقديري بعد انتهائها ({CONTRACT_CURRENCY_META[state.currency].symbol})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={state.annualMaintFee ?? 1800}
                          onChange={(e) => updateField('annualMaintFee', Math.max(0, parseFloat(e.target.value) || 0))}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-emerald-300 font-mono text-[11px] font-bold focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-300 bg-slate-950/70 border border-slate-800 rounded-lg p-2 leading-relaxed">
                      الصيانة الوقائية المدمجة ضمن العقد لمدة{' '}
                      <strong className="text-emerald-300">{freeM === 12 ? 'سنة كاملة (12 شهراً)' : '6 أشهر'}</strong>:{' '}
                      <strong className="text-emerald-300 font-mono">{instDate}</strong> ←{' '}
                      <strong className="text-amber-300 font-mono">{embeddedEnd}</strong>
                      <div className="text-[10px] text-slate-400 mt-1">
                        ملاحظة: لا حاجة لإنشاء عقد صيانة منفصل؛ يُجدّد عقد الصيانة لاحقاً عند انتهاء هذه المدة فقط.
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Standalone Maintenance Specific Controls (Strictly Renewal or External Client) */}
              {state.contractType === 'maintenance' && (() => {
                const maintReason: MaintenanceReason =
                  state.maintenanceReason === 'external' ? 'external' : 'renewal';
                return (
                  <div className="border border-amber-500/35 rounded-xl p-3.5 bg-amber-500/5 space-y-2.5">
                    <h3 className="text-sm font-extrabold text-amber-400 border-b border-amber-500/20 pb-1.5">
                      عقد الصيانة المنفصل (حالات معتمدة فقط)
                    </h3>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          const dates = recalcMaintDates(state.contractDate, 0);
                          setState((prev) => ({
                            ...prev,
                            isCompanionMaintenance: false,
                            maintenanceReason: 'renewal',
                            freeMaintMonths: 0,
                            expiryDate: dates.maintEnd,
                            ...dates,
                          }));
                        }}
                        className={`py-2 px-2 rounded-lg border transition ${
                          maintReason === 'renewal'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 font-black'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        تجديد بعد انتهاء المدة الأساسية
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const dates = recalcMaintDates(state.contractDate, 0);
                          setState((prev) => ({
                            ...prev,
                            isCompanionMaintenance: false,
                            maintenanceReason: 'external',
                            freeMaintMonths: 0,
                            linkedInstallContract: '',
                            expiryDate: dates.maintEnd,
                            ...dates,
                          }));
                        }}
                        className={`py-2 px-2 rounded-lg border transition ${
                          maintReason === 'external'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 font-black'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        عميل بدون تركيب سابق لدينا
                      </button>
                    </div>

                    {maintReason === 'renewal' && (
                      <div className="text-xs">
                        <label className="block text-[10px] font-bold text-slate-300 mb-1">
                          مرجع عقد التوريد والتركيب السابق (للتجديد)
                        </label>
                        <input
                          type="text"
                          value={state.linkedInstallContract || ''}
                          placeholder="RW-2026-0100"
                          onChange={(e) => updateField('linkedInstallContract', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-amber-300 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">عدد الزيارات السنوية</label>
                        <input
                          type="number"
                          min={1}
                          value={state.visitsPerYear}
                          onChange={(e) => updateField('visitsPerYear', Math.max(1, parseInt(e.target.value, 10) || 1))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">بدء السنة المدفوعة</label>
                        <input
                          type="date"
                          value={state.maintStart}
                          onChange={(e) => {
                            const nextStart = e.target.value;
                            const nextEnd = addMonthsIso(nextStart, 12);
                            const alertDays = getContractAlertWindowDays(state, expiryAlertWindowDays);
                            const nextRenew = addDaysIso(nextEnd, -alertDays);
                            setState((prev) => ({
                              ...prev,
                              maintStart: nextStart,
                              maintEnd: nextEnd,
                              expiryDate: nextEnd,
                              maintRenew: nextRenew,
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">تاريخ انتهاء السنة</label>
                        <input
                          type="date"
                          value={state.maintEnd}
                          onChange={(e) => {
                            const nextEnd = e.target.value;
                            const alertDays = getContractAlertWindowDays(state, expiryAlertWindowDays);
                            setState((prev) => ({
                              ...prev,
                              maintEnd: nextEnd,
                              expiryDate: nextEnd || prev.expiryDate,
                              ...(nextEnd ? { maintRenew: addDaysIso(nextEnd, -alertDays) } : {}),
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">موعد إشعار التجديد</label>
                        <input
                          type="date"
                          value={state.maintRenew}
                          onChange={(e) => updateField('maintRenew', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: Capacities, Supplier Pricing, Warehouse Items & Payments */}
              <div className="border border-slate-800 rounded-xl bg-slate-950/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSidebarStep('pricing')}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-right hover:bg-slate-900/70 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-400">
                      3. القدرات، التسعير، والدفعات
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5 font-mono tabular-nums">
                      {metrics.inverterKw.toFixed(1)} kW · الإجمالي: {formatMoney(state.contractTotal)}
                    </div>
                  </div>
                  {sidebarSteps.pricing ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </button>
                {sidebarSteps.pricing && (
                  <div className="px-3.5 pb-3.5 pt-2 space-y-3 border-t border-slate-800/80">
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-2 text-center">
                    <div className="text-sm font-extrabold text-amber-400 font-mono">{metrics.inverterKw.toFixed(1)} kW</div>
                    <div className="text-[10px] font-semibold text-slate-400">قدرة النظام (System Capacity)</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-2 text-center">
                    <div className="text-sm font-extrabold text-sky-400 font-mono">{metrics.solarKwp.toFixed(2)} kWp</div>
                    <div className="text-[10px] font-semibold text-slate-400">الألواح ({systemCounts.panelCount})</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-2 text-center">
                    <div className="text-sm font-extrabold text-indigo-300 font-mono">{metrics.windKw.toFixed(1)} kW</div>
                    <div className="text-[10px] font-semibold text-slate-400">طاقة الرياح</div>
                  </div>
                </div>

                {/* Battery Capacity + Side-by-Side Explanatory Field */}
                <div className="grid grid-cols-1 sm:grid-cols-[0.85fr_1.45fr] gap-2 items-stretch">
                  <div className="bg-slate-900 border border-emerald-500/35 rounded-xl p-2.5 flex flex-col items-center justify-center text-center">
                    <div className="text-sm font-extrabold text-emerald-400 font-mono">{metrics.batteryKwh.toFixed(1)} kWh</div>
                    <div className="text-[10px] font-bold text-emerald-300 mt-0.5 flex items-center justify-center gap-1">
                      <span>سعة البطاريات (Battery Capacity)</span>
                      <BatteryCapacityInfoTooltip />
                    </div>
                  </div>
                  <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-2.5 space-y-1">
                    <div className="text-[10px] font-extrabold text-sky-200 flex items-center justify-between gap-2">
                      <span>توضيح فني للعميل</span>
                      <span className="font-mono text-amber-300">kW ≠ kWh</span>
                    </div>
                    <p className="text-[10px] text-slate-200 leading-relaxed">
                      <strong>قدرة النظام (System Capacity)</strong> تختلف تقنياً عن{' '}
                      <strong>سعة البطاريات (Battery Capacity)</strong>؛ الأولى لقدرة التشغيل اللحظية والثانية لحجم تخزين الطاقة لتجنب أي سوء فهم مع العميل.
                    </p>
                  </div>
                </div>

                {/* Power Source Mode (powerType) Badge & Selector + Battery Warranty Date */}
                {(() => {
                  const batWarrantyInfo = computeBatteryWarrantyInfo(state, catalog);
                  return (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-300">
                          مؤشر الاعتماد (powerType):
                        </span>
                        <ContractPowerSourceBadge info={activeContractPowerBadge} compact />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5">
                            تصنيف اعتماد النظام (powerType)
                          </label>
                          <select
                            value={state.powerType || 'auto'}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateField(
                                'powerType',
                                val === 'auto' ? undefined : (val as ContractPowerSourceType)
                              );
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px] font-bold focus:outline-none focus:border-amber-500"
                          >
                            <option value="auto">تلقائي من powerType المعدات</option>
                            <option value="hybrid">بطاريات + الشبكة (هجين)</option>
                            <option value="battery">يعتمد على البطاريات (Off-Grid)</option>
                            <option value="grid">يعتمد على الشبكة (On-Grid)</option>
                          </select>
                        </div>
                        {batWarrantyInfo && (
                          <div>
                            <label className="block text-[10px] text-emerald-300 mb-0.5">
                              انتهاء ضمان البطاريات ({batWarrantyInfo.warrantyLabel})
                            </label>
                            <input
                              type="date"
                              value={state.batteryWarrantyEndDate || batWarrantyInfo.warrantyEndDate}
                              onChange={(e) =>
                                updateField('batteryWarrantyEndDate', e.target.value || undefined)
                              }
                              className="w-full px-2 py-1 rounded-lg border border-emerald-500/35 bg-slate-950 text-emerald-200 font-mono text-[11px] focus:outline-none focus:border-emerald-400"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Professional Contract Summary PDF Export Button */}
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={isExportingSummaryPdf}
                    onClick={handleExportSelectedContractSummaryPdf}
                    className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-amber-500/15 transition disabled:opacity-60"
                  >
                    <FileDown className="w-4 h-4 shrink-0" />
                    {isExportingSummaryPdf
                      ? 'جاري تصميم وتصدير ملف PDF...'
                      : 'تصدير بيانات العقد المختار PDF (تصميم مهني)'}
                  </button>
                  <p className="text-[10px] text-amber-200/85 text-center leading-relaxed">
                    يتضمن شعار الشركة، قدرة النظام، سعة البطاريات، نوع النظام ({activeContractPowerBadge.shortText})، وعدد الألواح ({systemCounts.panelCount}).
                  </p>
                </div>

                {/* Smart Contract Costing, Linked Products & Dual Auto/Manual Pricing */}
                <div className="rounded-xl border border-amber-500/40 bg-slate-900/95 p-3 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <span className="font-black text-amber-400 flex items-center gap-1.5 text-[12px]">
                      <Coins className="w-4 h-4" />
                      حاسبة التسعير الذكية وربط الأصناف
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      {smartPricing.priceMode === 'auto' ? 'Auto Price' : 'Manual Price'}
                    </span>
                  </div>

                  {/* Warehouse Products Selector (Searchable) */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 space-y-2">
                    <div className="text-[11px] font-bold text-sky-300">
                      ربط أصناف المستودع (يسحب سعر البيع تلقائياً)
                    </div>
                    <input
                      type="text"
                      value={smartProdSearch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSmartProdSearch(val);
                        const match = products.find(
                          (p) =>
                            p.name.toLowerCase().includes(val.trim().toLowerCase()) ||
                            (p.brand || '').toLowerCase().includes(val.trim().toLowerCase())
                        );
                        if (match) setSmartProdId(match.id);
                      }}
                      placeholder="ابحث عن صنف بالمستودع..."
                      className="w-full px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 text-white text-[11px] focus:outline-none focus:border-sky-400"
                    />
                    <div className="grid grid-cols-[1fr_56px_auto] gap-1.5 items-end">
                      <select
                        value={smartProdId}
                        onChange={(e) => setSmartProdId(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-white text-[11px]"
                      >
                        {filteredSmartProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — بيع {p.sellingPrice}₪ / شراء {p.costPrice}₪ ({p.unit}) [متوفر: {p.stockQty}]
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={smartProdQty}
                        onChange={(e) => setSmartProdQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-1.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-white font-mono text-center text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddSmartWarehouseProduct()}
                        className="h-[31px] px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px]"
                      >
                        + صنف
                      </button>
                    </div>

                    {(state.selectedWarehouseProducts || []).length > 0 && (
                      <div className="space-y-1 max-h-36 overflow-y-auto pt-1">
                        {(state.selectedWarehouseProducts || []).map((line) => (
                          <div
                            key={line.productId}
                            className="flex items-center justify-between gap-1.5 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[10px]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-white truncate">{line.name}</div>
                              <div className="text-slate-400 font-mono">
                                بيع: {formatMoney(line.unitSellingPrice)} / {line.unit}
                              </div>
                            </div>
                            <input
                              type="number"
                              min={1}
                              value={line.qty}
                              onChange={(e) => handleUpdateSmartProductQty(line.productId, Number(e.target.value) || 1)}
                              className="w-12 px-1 py-0.5 rounded bg-slate-950 border border-slate-700 text-white font-mono text-center"
                            />
                            <span className="font-mono font-bold text-emerald-300 w-16 text-left">
                              {formatMoney(line.qty * line.unitSellingPrice)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSmartProduct(line.productId)}
                              className="p-1 rounded text-red-400 hover:bg-red-500/15"
                              aria-label="حذف الصنف"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Panel Count + Steel + Breakers + Additional Costs */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 mb-0.5">
                        عدد الألواح
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={state.panelCountOverride ?? systemCounts.panelCount}
                        onChange={(e) =>
                          applySmartPricingUpdate(
                            {
                              panelCountOverride:
                                e.target.value === '' ? undefined : Math.max(0, parseInt(e.target.value, 10) || 0),
                            },
                            state.steelMountingCost === undefined
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-sky-300 font-mono font-bold focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <label className="text-[10px] font-bold text-slate-300">
                          الحديد والتثبيت ({CONTRACT_CURRENCY_META[state.currency].symbol})
                        </label>
                        {state.steelMountingCost !== undefined ? (
                          <button
                            type="button"
                            onClick={() => applySmartPricingUpdate({ steelMountingCost: undefined }, true)}
                            className="text-[9px] text-amber-400 hover:text-amber-300 font-bold"
                          >
                            تلقائي (120/لوح)
                          </button>
                        ) : (
                          <span className="text-[9px] text-sky-400 font-mono">120×{smartPricing.panelCount}</span>
                        )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={state.steelMountingCost ?? smartPricing.steelMountingCost}
                        onChange={(e) =>
                          applySmartPricingUpdate(
                            {
                              steelMountingCost:
                                e.target.value === '' ? undefined : Math.max(0, Number(e.target.value) || 0),
                            },
                            true
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 mb-0.5">
                        القواطع والاسكوارات ({CONTRACT_CURRENCY_META[state.currency].symbol})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={state.breakersAccessoriesCost ?? 0}
                        onChange={(e) =>
                          applySmartPricingUpdate(
                            { breakersAccessoriesCost: Math.max(0, Number(e.target.value) || 0) },
                            true
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 mb-0.5">
                        التكاليف الإضافية ({CONTRACT_CURRENCY_META[state.currency].symbol})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={state.additionalCosts ?? 0}
                        onChange={(e) =>
                          applySmartPricingUpdate({ additionalCosts: Math.max(0, Number(e.target.value) || 0) }, true)
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  {/* Payment Method -> Auto Profit + Manual Profit Override */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span className="font-bold">طريقة الدفع (تحدد الربح الافتراضي تلقائياً):</span>
                      <span className="font-mono text-amber-300">
                        {smartPricing.paymentMethod === 'cheques' ? 'شيكات (15,000 ₪)' : 'كاش (10,000 ₪)'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 font-bold text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          applySmartPricingUpdate(
                            { pricingPaymentMethod: 'cash', defaultProfitOverride: undefined },
                            true
                          )
                        }
                        className={`py-1.5 px-2 rounded-lg border transition ${
                          smartPricing.paymentMethod === 'cash'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        كاش (ربح 10,000 ₪)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applySmartPricingUpdate(
                            { pricingPaymentMethod: 'cheques', defaultProfitOverride: undefined },
                            true
                          )
                        }
                        className={`py-1.5 px-2 rounded-lg border transition ${
                          smartPricing.paymentMethod === 'cheques'
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-black'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        شيكات (ربح 15,000 ₪)
                      </button>
                    </div>

                    {/* Editable Profit Override */}
                    <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2 space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <label className="font-bold text-emerald-300">
                          تعديل قيمة الربح يدوياً ({CONTRACT_CURRENCY_META[state.currency].symbol}):
                        </label>
                        {state.defaultProfitOverride !== undefined && (
                          <button
                            type="button"
                            onClick={() => applySmartPricingUpdate({ defaultProfitOverride: undefined }, true)}
                            className="text-[9px] text-amber-400 hover:text-amber-300 font-bold"
                          >
                            استعادة الافتراضي
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={
                          state.defaultProfitOverride ??
                          Math.round(
                            convertIlsToContractCurrency(
                              smartPricing.paymentMethod === 'cheques' ? 15000 : 10000,
                              state.currency,
                              settings.ilsPerUsd,
                              settings.ilsPerJod
                            )
                          )
                        }
                        onChange={(e) =>
                          applySmartPricingUpdate(
                            {
                              priceMode: 'auto',
                              defaultProfitOverride:
                                e.target.value === '' ? undefined : Math.max(0, Number(e.target.value) || 0),
                            },
                            true
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-emerald-300 font-mono font-bold focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Auto Price vs Manual Price Switch */}
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5 font-bold text-[11px]">
                      <button
                        type="button"
                        onClick={() => applySmartPricingUpdate({ priceMode: 'auto' }, true)}
                        className={`py-1.5 px-2 rounded-lg border transition ${
                          smartPricing.priceMode === 'auto'
                            ? 'bg-sky-500 text-slate-950 border-sky-400 font-black'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        Auto Price (حساب تلقائي)
                      </button>
                      <button
                        type="button"
                        onClick={() => applySmartPricingUpdate({ priceMode: 'manual' }, false)}
                        className={`py-1.5 px-2 rounded-lg border transition ${
                          smartPricing.priceMode === 'manual'
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-black'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        Manual Price (تعديل يدوي)
                      </button>
                    </div>
                    {smartPricing.priceMode === 'manual' && (
                      <div className="bg-amber-500/10 border border-amber-500/35 rounded-lg p-2 space-y-1">
                        <label className="block text-[10px] font-bold text-amber-300">
                          السعر النهائي اليدوي للعقد ({CONTRACT_CURRENCY_META[state.currency].symbol}):
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={state.contractTotal}
                          onChange={(e) =>
                            applySmartPricingUpdate(
                              {
                                priceMode: 'manual',
                                contractTotal: Math.max(0, Number(e.target.value) || 0),
                              },
                              false
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-amber-500/50 bg-slate-950 text-amber-300 font-mono font-black focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    )}
                  </div>

                  {/* 11 Required Contract Results Breakdown */}
                  <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-2.5 space-y-1 text-[11px]">
                    <div className="font-black text-amber-300 border-b border-slate-800 pb-1 mb-1">
                      نتائج العقد والملخص المالي الكامل:
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">1. عدد الألواح:</span>
                      <strong className="font-mono text-white">{smartPricing.panelCount} لوح</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">2. تكلفة المواد (الأصناف):</span>
                      <strong className="font-mono text-sky-300">{formatMoney(smartPricing.materialsCost)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">3. تكلفة الحديد والتثبيت:</span>
                      <strong className="font-mono text-slate-200">{formatMoney(smartPricing.steelMountingCost)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">4. تكلفة القواطع والاسكوارات:</span>
                      <strong className="font-mono text-slate-200">{formatMoney(smartPricing.breakersAccessoriesCost)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">5. التكاليف الإضافية:</span>
                      <strong className="font-mono text-slate-200">{formatMoney(smartPricing.additionalCosts)}</strong>
                    </div>
                    <div className="flex justify-between border-t border-slate-800 pt-1">
                      <span className="text-slate-300 font-bold">6. إجمالي التكلفة الفعلية:</span>
                      <strong className="font-mono text-white font-black">{formatMoney(smartPricing.totalCost)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">7. قيمة الربح:</span>
                      <strong className="font-mono text-emerald-300">{formatMoney(smartPricing.profitValue)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">8. طريقة الدفع:</span>
                      <strong className="text-amber-300">
                        {smartPricing.paymentMethod === 'cheques' ? 'شيكات' : 'كاش'}
                      </strong>
                    </div>
                    <div className="flex justify-between border-t border-slate-800 pt-1">
                      <span className="text-amber-300 font-bold">9. السعر النهائي للعقد:</span>
                      <strong className="font-mono text-amber-400 font-black">{formatMoney(smartPricing.finalPrice)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">10. هامش الربح:</span>
                      <strong className="font-mono text-emerald-300">{smartPricing.profitMarginPercent}%</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-emerald-400 font-bold">11. صافي الربح:</span>
                      <strong
                        className={`font-mono font-black ${
                          smartPricing.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatMoney(smartPricing.netProfit)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Client Payment Mode (Cash % vs Checks %) -> Auto-match Suppliers */}
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-2.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-emerald-300 flex items-center gap-1 text-[11px]">
                      <Coins className="w-3.5 h-3.5" />
                      دفع الزبون (كاش % / شيكات %)
                    </span>
                    <span className="font-mono font-bold text-[11px] text-amber-300">
                      كاش {state.clientCashPercent ?? 50}% • شيكات {100 - (state.clientCashPercent ?? 50)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-[10px] font-bold">
                    {[
                      { pct: 100, label: '100% كاش' },
                      { pct: 50, label: '50 / 50' },
                      { pct: 30, label: '30% كاش' },
                      { pct: 0, label: '100% شيكات' },
                    ].map((opt) => (
                      <button
                        key={opt.pct}
                        type="button"
                        onClick={() => handleMatchSuppliersAndPrice(opt.pct, false)}
                        className={`py-1 px-1.5 rounded-lg border transition ${
                          (state.clientCashPercent ?? 50) === opt.pct
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">نسبة الكاش %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={state.clientCashPercent ?? 50}
                        onChange={(e) => updateField('clientCashPercent', Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                        className="w-full px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-emerald-300 font-mono text-center"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">هامش الربح %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={state.targetMarginPercent ?? 18}
                        onChange={(e) => updateField('targetMarginPercent', Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-amber-300 font-mono text-center"
                      />
                    </div>
                  </div>
                  {state.contractType === 'turnkey' && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-300">أجور التركيب والنقل التقديرية:</span>
                      <input
                        type="number"
                        min={0}
                        value={state.laborCost ?? 0}
                        onChange={(e) => updateField('laborCost', Math.max(0, Number(e.target.value) || 0))}
                        className="w-24 px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono text-center"
                      />
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMatchSuppliersAndPrice(state.clientCashPercent ?? 50, false)}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      مطابقة الموردين
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMatchSuppliersAndPrice(state.clientCashPercent ?? 50, true)}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black"
                    >
                      اعتماد ({formatMoney(pricingSummary.suggestedContractTotal)})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      إجمالي العقد ({CONTRACT_CURRENCY_META[state.currency].symbol})
                    </label>
                    <input
                      type="number"
                      value={state.contractTotal}
                      onChange={(e) =>
                        applySmartPricingUpdate(
                          {
                            contractTotal: parseFloat(e.target.value) || 0,
                            priceMode: 'manual',
                          },
                          false
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-emerald-400 font-mono font-bold focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">الضريبة (VAT)</label>
                    <select
                      value={state.taxMode}
                      onChange={(e) => updateField('taxMode', e.target.value as 'inclusive' | 'exclusive')}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="inclusive">شامل الضريبة</option>
                      <option value="exclusive">يضاف 16% ضريبة</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">الدفعة الأولى (كاش)</label>
                    <input
                      type="number"
                      value={state.downPayment}
                      onChange={(e) => updateField('downPayment', parseFloat(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">عدد الأقساط / الشيكات</label>
                    <input
                      type="number"
                      min={0}
                      value={state.installmentsCount}
                      onChange={(e) => updateField('installmentsCount', Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  {state.installmentsCount > 0 && (
                    <div className="col-span-2 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">قيمة كل شيك / قسط ({state.installmentsCount}):</span>
                      <strong className="font-mono text-amber-300">
                        {formatMoney(
                          Math.max(0, (Number(state.contractTotal) || 0) - (Number(state.downPayment) || 0)) /
                            state.installmentsCount
                        )}
                      </strong>
                    </div>
                  )}
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">آلية السداد وتواريخ الاستحقاق</label>
                    <input
                      type="text"
                      value={state.paymentNotes}
                      onChange={(e) => updateField('paymentNotes', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  {state.contractType !== 'maintenance' && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        {state.contractType === 'supply' ? 'مدة التوريد والتسليم (أيام)' : 'مدة التنفيذ والتركيب (أيام)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={state.executionDays || ''}
                        placeholder={state.contractType === 'supply' ? '3' : '10'}
                        onChange={(e) => updateField('executionDays', e.target.value ? parseInt(e.target.value, 10) : undefined)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">ملخص احتياج العميل</label>
                    <input
                      type="text"
                      value={state.clientNeedsSummary || ''}
                      placeholder="منزل / تجاري..."
                      onChange={(e) => updateField('clientNeedsSummary', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">شروط إضافية بالملحق</label>
                    <textarea
                      rows={2}
                      value={state.customTerms || ''}
                      placeholder="أضف شروطاً خاصة تظهر في الملحق..."
                      onChange={(e) => updateField('customTerms', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

              {/* 3B. Steel & Accessories Calculator (Appendix 2) */}
              {state.contractType !== 'supply' && (
                <div className="border border-sky-500/35 rounded-xl p-3.5 bg-sky-500/5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-sky-500/20 pb-1.5">
                    <h3 className="text-sm font-extrabold text-sky-300 flex items-center gap-1.5">
                      <Wrench className="w-4 h-4" />
                      حساب الحديد والإكسسوارات (ملحق 2)
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showAppendix2InPrint}
                        onChange={(e) => updateField('includeAppendix2', e.target.checked)}
                        className="accent-sky-400"
                      />
                      طباعة ملحق 2
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 mb-1">مكان تثبيت الألواح</label>
                      <select
                        value={effectiveSurface}
                        onChange={(e) =>
                          handleRecalcSteelAndAccessories(e.target.value as ContractMountingSurface)
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px]"
                      >
                        <option value="concrete_roof">سطح باطون مسلح</option>
                        <option value="metal_roof">سقف صاج / زينكو</option>
                        <option value="tile_roof">سقف قرميد</option>
                        <option value="ground">تركيب أرضي</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 mb-1">مسافة الكوابل (متر)</label>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={state.cableDistanceMeters ?? 20}
                        onChange={(e) =>
                          handleRecalcSteelAndAccessories(effectiveSurface, Math.max(5, Number(e.target.value) || 20))
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-sky-300 font-mono text-center text-[11px]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] text-slate-300">
                      لـ <strong>{systemCounts.panelCount}</strong> لوح ({appendix2Lines.length} بنود):{' '}
                      <strong className="text-sky-300 font-mono">{formatMoney(pricingSummary.accessoriesTotalCost)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRecalcSteelAndAccessories()}
                      className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 text-[10px] font-bold"
                    >
                      إعادة الحساب
                    </button>
                  </div>

                  {appendix2Lines.length > 0 && (
                    <div className="space-y-1.5 max-h-[175px] overflow-y-auto pr-0.5">
                      {appendix2Lines.map((acc) => (
                        <div
                          key={acc.id}
                          className="bg-slate-950/80 border border-slate-800 rounded-lg px-2 py-1.5 flex items-center justify-between gap-1.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] font-semibold text-white truncate" title={acc.name}>
                              {acc.name}
                            </div>
                            <div className="text-[9px] text-slate-400">
                              {acc.category} • {acc.unit}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="number"
                              min={0}
                              value={acc.qty}
                              onChange={(e) => {
                                const qty = Math.max(0, Number(e.target.value) || 0);
                                const nextList = appendix2Lines.map((x) => (x.id === acc.id ? { ...x, qty } : x));
                                updateField('appendix2Items', nextList);
                              }}
                              className="w-11 px-1 py-0.5 rounded border border-slate-700 bg-slate-900 text-white text-center font-mono text-[10px]"
                              title="الكمية"
                            />
                            <span className="text-slate-500 text-[10px]">×</span>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={acc.unitCost}
                              onChange={(e) => {
                                const unitCost = Math.max(0, Number(e.target.value) || 0);
                                const nextList = appendix2Lines.map((x) => (x.id === acc.id ? { ...x, unitCost } : x));
                                updateField('appendix2Items', nextList);
                              }}
                              className="w-12 px-1 py-0.5 rounded border border-slate-700 bg-slate-900 text-emerald-300 text-center font-mono text-[10px]"
                              title="تكلفة الوحدة"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Internal Confidential Profit, Liquidity & Solar Production Box */}
              <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-3 text-xs space-y-2">
                <button
                  type="button"
                  onClick={() => setShowProfitBox((v) => !v)}
                  className="w-full flex items-center justify-between font-extrabold text-amber-300"
                >
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    التكلفة والسيولة والربح (سري)
                  </span>
                  <span className="flex items-center gap-1.5 font-mono text-emerald-400">
                    {formatMoney(metrics.netProfit)}
                    {showProfitBox ? <ChevronUp className="w-3.5 h-3.5 text-amber-300" /> : <ChevronDown className="w-3.5 h-3.5 text-amber-300" />}
                  </span>
                </button>

                {showProfitBox && (
                  <div className="pt-2 border-t border-amber-500/20 space-y-1 text-slate-200">
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">معدات (نقدي فقط):</span>
                      <strong className="font-mono text-red-300">{formatMoney(metrics.cashOnlyCost)}</strong>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">معدات (شيكات / آجل):</span>
                      <strong className="font-mono text-sky-300">{formatMoney(metrics.deferredCost)}</strong>
                    </div>
                    {metrics.accessoriesCost > 0 && (
                      <div className="flex justify-between py-0.5">
                        <span className="text-slate-400">الحديد والإكسسوارات (ملحق 2):</span>
                        <strong className="font-mono text-sky-300">{formatMoney(metrics.accessoriesCost)}</strong>
                      </div>
                    )}
                    {metrics.laborCost > 0 && (
                      <div className="flex justify-between py-0.5">
                        <span className="text-slate-400">أجور التركيب والنقل:</span>
                        <strong className="font-mono text-slate-200">{formatMoney(metrics.laborCost)}</strong>
                      </div>
                    )}
                    <div className="flex justify-between py-0.5 border-b border-dashed border-amber-500/20 pb-1">
                      <span className="text-slate-400">إجمالي التكلفة الحقيقية:</span>
                      <strong className="font-mono text-white">{formatMoney(metrics.totalCost)}</strong>
                    </div>
                    <div className="flex justify-between pt-0.5 font-extrabold text-emerald-400">
                      <span>صافي الهامش المتوقع:</span>
                      <strong className="font-mono">{formatMoney(metrics.netProfit)}</strong>
                    </div>
                    <div
                      className={`mt-1.5 px-2 py-1 rounded-lg border text-[10px] font-bold flex justify-between ${
                        pricingSummary.liquidityGap >= 0
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : 'bg-red-500/15 border-red-500/35 text-red-300'
                      }`}
                    >
                      <span>{pricingSummary.liquidityGap >= 0 ? 'فائض سيولة الكاش:' : 'عجز سيولة الكاش:'}</span>
                      <span className="font-mono">
                        {pricingSummary.liquidityGap >= 0 ? '+' : ''}
                        {formatMoney(pricingSummary.liquidityGap)}
                      </span>
                    </div>
                    {systemCounts.solarKwp > 0 && (
                      <div className="mt-1.5 px-2 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between text-[10px]">
                        <span className="text-sky-300 flex items-center gap-1">
                          <Sun className="w-3 h-3 text-amber-400" />
                          إنتاج تقديري: {productionEstimate.monthlyKwh} kWh/شهر
                        </span>
                        <strong className="text-emerald-300 font-mono">
                          توفير ~{formatMoney(productionEstimate.monthlySavings)}/شهر
                        </strong>
                      </div>
                    )}
                  </div>
                )}

                {settings.showPriceWarnings && (state.contractTotal < metrics.totalCost || state.contractTotal <= 0) && (
                  <div className="p-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 flex items-center gap-1.5 text-[11px] font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>تنبيه تسعير: قيمة العقد أقل من إجمالي التكلفة ({formatMoney(metrics.totalCost)})!</span>
                  </div>
                )}
              </div>
                  </div>
                )}
              </div>

              {/* STEP 4: Selected Goods & Suppliers */}
              <div className="border border-slate-800 rounded-xl bg-slate-950/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSidebarStep('equipment')}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-right hover:bg-slate-900/70 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-400">
                      4. معدات الملحق والكتالوج ({state.selectedItems.length})
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {systemCounts.panelCount} لوح · {metrics.batteryKwh.toFixed(1)} kWh بطاريات
                    </div>
                  </div>
                  {sidebarSteps.equipment ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </button>
                {sidebarSteps.equipment && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2.5">
                      <span className="text-[11px] font-bold text-slate-300">إدارة البنود المختارة</span>
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(true)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[11px] font-bold transition"
                      >
                        + تصفح الكتالوج
                      </button>
                    </div>

                    {/* Quick Add Bar (with Search) */}
                    <div className="bg-slate-900 border border-dashed border-slate-700 rounded-xl p-2.5 mb-2.5 space-y-2 text-xs">
                      <div className="text-[11px] font-bold text-slate-300">إضافة سريعة لبند إلى العقد</div>
                      <input
                        type="text"
                        value={quickEqSearch}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuickEqSearch(val);
                          const match = catalog.find(
                            (eq) =>
                              eq.name.toLowerCase().includes(val.trim().toLowerCase()) ||
                              eq.category.toLowerCase().includes(val.trim().toLowerCase())
                          );
                          if (match) setQuickEqId(match.id);
                        }}
                        placeholder="ابحث بالكتالوج (مثال: Deye، لوح، بطارية)..."
                        className="w-full px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px] focus:outline-none focus:border-amber-500"
                      />
                      <div className="grid grid-cols-[1fr_62px_auto] gap-1.5 items-end">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">البضاعة / المعدة</label>
                          <select
                            value={quickEqId}
                            onChange={(e) => setQuickEqId(e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px]"
                          >
                            {filteredQuickCatalog.map((eq) => {
                              const prod = findLinkedProduct(eq);
                              return (
                                <option key={eq.id} value={eq.id}>
                                  {eq.category}: {eq.name}
                                  {prod ? ` [${prod.stockQty}]` : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-0.5">الكمية</label>
                      <input
                        type="number"
                        min={1}
                        value={quickQty}
                        onChange={(e) => setQuickQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px] text-center font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleQuickAddItem}
                      className="h-[31px] px-3 rounded-lg bg-amber-500 text-slate-950 font-black text-[11px] hover:bg-amber-400"
                    >
                      إضافة
                    </button>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                      المورد وشروط الدفع
                    </label>
                    <select
                      value={quickSupId}
                      onChange={(e) => setQuickSupId(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px]"
                    >
                      {(quickSelectedEq?.suppliers || []).map((s) => {
                        const termText =
                          s.term === 'cash' ? 'نقدي فقط' : s.term === 'cheque' ? `شيكات ${s.days} يوم` : `آجل ${s.days} يوم`;
                        return (
                          <option key={s.supplierId} value={s.supplierId}>
                            {s.name} — {formatMoney(s.cost)} ({termText})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* Selected Items List */}
                {state.selectedItems.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-3">
                    لم يتم إضافة أي بضائع بعد. استخدم الإضافة السريعة بالأعلى.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {state.selectedItems.map((item, idx) => {
                      const eq = catalog.find((c) => c.id === item.eqId);
                      if (!eq) return null;
                      const linkedProd = findLinkedProduct(eq);
                      const insufficientStock = linkedProd ? linkedProd.stockQty < item.qty : false;
                      return (
                        <div key={item.eqId} className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs">
                          <div className="flex justify-between items-start font-bold text-white gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] leading-snug">
                                {idx + 1}. {eq.name}
                              </span>
                              {linkedProd && (
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                                    insufficientStock
                                      ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  }`}
                                >
                                  {insufficientStock
                                    ? `نقص (${linkedProd.stockQty}/${item.qty})`
                                    : `متوفر: ${linkedProd.stockQty}`}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveSelectedItem(item.eqId)}
                              className="p-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 shrink-0"
                              title="حذف من العقد"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-slate-300">
                            <label className="font-bold text-slate-400">الكمية:</label>
                            <input
                              type="number"
                              min={1}
                              value={item.qty}
                              onChange={(e) => handleUpdateItemQty(item.eqId, parseInt(e.target.value, 10))}
                              className="w-14 px-1.5 py-1 rounded-lg border border-slate-700 bg-slate-950 text-white text-center font-mono"
                            />
                            <label className="font-bold text-slate-400">المورد:</label>
                            <select
                              value={item.supplierId}
                              onChange={(e) => handleUpdateItemSupplier(item.eqId, e.target.value)}
                              className="flex-1 min-w-[140px] px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-white text-[11px]"
                            >
                              {eq.suppliers.map((s) => {
                                const termLabel =
                                  s.term === 'cash'
                                    ? 'نقدي فقط'
                                    : s.term === 'cheque'
                                    ? `شيكات ${s.days} يوم`
                                    : `آجل ${s.days} يوم`;
                                return (
                                  <option key={s.supplierId} value={s.supplierId}>
                                    {s.name} ({formatMoney(s.cost)} - {termLabel})
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                  </div>
                )}
              </div>
            </aside>

            {/* Right A4 Preview Container */}
            <main
              className={`print-only-container flex-col items-center gap-4 overflow-x-auto pb-8 print:!flex ${
                editorMobilePane === 'form' ? 'hidden xl:flex' : 'flex'
              }`}
            >
              <div
                ref={contractPrintRef}
                className="contract-preview-stage flex flex-col items-center gap-6"
                style={{ zoom: previewZoom }}
              >
                {Array.from({ length: state.copies }, (_, idx) => idx + 1).map((copyIndex) => {
                  const isClientCopy = copyIndex === state.copies;
                  return (
                    <div
                      key={copyIndex}
                      className={`${
                        isClientCopy ? 'contract-copy-client' : 'contract-copy-company'
                      } flex flex-col items-center gap-6 print:block`}
                    >
                      {state.copies === 2 && (
                        <div className="no-print bg-[#06294e] text-white px-4 py-1.5 rounded-full text-xs font-bold shadow">
                          {copyIndex === 1
                            ? '📄 النسخة الأولى (1/2) — خاصة بالروافد لحلول الطاقة البديلة'
                            : '📄 النسخة الثانية (2/2) — خاصة بالعميل / المشتري'}
                        </div>
                      )}
                      {renderCopyPages(copyIndex, state.copies)}
                    </div>
                  );
                })}
              </div>
            </main>
          </div>
        </>
      )}

      {/* Interactive Goods Catalog Modal (Theme-Safe Contrast) */}
      {isModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 text-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-slate-950 border-b border-slate-800 px-5 py-3.5 flex justify-between items-center">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <PackagePlus className="w-5 h-5 text-amber-400" />
                كتالوج البضائع والمعدات وربطها بالعقد
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* Add New Equipment Form */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                <h4 className="font-extrabold text-sm text-amber-400 mb-3 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  إضافة بضاعة / معدة جديدة وربطها بمورد
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">التصنيف</label>
                    <select
                      value={newEqCategory}
                      onChange={(e) => setNewEqCategory(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-950 text-white"
                    >
                      {EQUIPMENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-bold text-slate-300 mb-1">اسم البضاعة والمواصفات الفنية</label>
                    <input
                      type="text"
                      value={newEqName}
                      onChange={(e) => setNewEqName(e.target.value)}
                      placeholder="مثال: توربين رياح 5kW أو قاطع DC 1000V أو بطارية ليثيوم"
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-950 text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">الكفالة</label>
                    <input
                      type="text"
                      value={newEqWarranty}
                      onChange={(e) => setNewEqWarranty(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-950 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">نوع القدرة المؤثرة</label>
                    <select
                      value={newEqPowerType}
                      onChange={(e) => handlePowerTypeChange(e.target.value as PowerType)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-950 text-white"
                    >
                      <option value="none">بدون قدرة إنتاجية</option>
                      <option value="solar_w">لوح شمسي (واط W)</option>
                      <option value="inverter_kw">عاكس (كيلوواط kW)</option>
                      <option value="wind_kw">توربين رياح (كيلوواط kW)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">قيمة القدرة الرقمية</label>
                    <input
                      type="number"
                      min={0}
                      disabled={newEqPowerType === 'none'}
                      value={newEqPower}
                      onChange={(e) => setNewEqPower(parseFloat(e.target.value) || 0)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">المورد</label>
                    <select
                      value={newEqSupplierVal}
                      onChange={(e) => setNewEqSupplierVal(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-950 text-white"
                    >
                      {suppliersDirectory.map((s) => {
                        const termText =
                          s.term === 'cash'
                            ? 'نقدي فقط'
                            : s.term === 'cheque'
                            ? `شيكات ${s.days} يوم`
                            : `آجل ${s.days} يوم`;
                        return (
                          <option key={s.id} value={s.id}>
                            {s.name} ({termText})
                          </option>
                        );
                      })}
                      <option value="__NEW__">+ إضافة مورد جديد مباشرة...</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">سعر التكلفة</label>
                    <input
                      type="number"
                      min={0}
                      value={newEqCost}
                      onChange={(e) => setNewEqCost(parseFloat(e.target.value) || 0)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono"
                    />
                  </div>

                  {newEqSupplierVal === '__NEW__' && (
                    <div className="md:col-span-4 bg-slate-900 p-3 rounded-xl border border-slate-700 grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-bold text-slate-300 mb-1">اسم الشركة الموردة *</label>
                        <input
                          type="text"
                          value={inlineSupCompany}
                          onChange={(e) => setInlineSupCompany(e.target.value)}
                          placeholder="مثال: شركة النور للطاقة"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-300 mb-1">اسم المورد / المسؤول</label>
                        <input
                          type="text"
                          value={inlineSupPerson}
                          onChange={(e) => setInlineSupPerson(e.target.value)}
                          placeholder="مثال: أ. سامر الجعبري"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-300 mb-1">طريقة دفع هذه البضاعة</label>
                        <select
                          value={inlineSupTerm}
                          onChange={(e) => setInlineSupTerm(e.target.value as PaymentTermType)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white"
                        >
                          <option value="cheque">يقبل شيكات (دفع آجل)</option>
                          <option value="cash">نقدي فقط (Cash Only)</option>
                          <option value="credit">ذمم / آجل</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-300 mb-1">مدة الأجل (أيام)</label>
                        <input
                          type="number"
                          min={0}
                          disabled={inlineSupTerm === 'cash'}
                          value={inlineSupTerm === 'cash' ? 0 : inlineSupDays}
                          onChange={(e) => setInlineSupDays(parseInt(e.target.value, 10) || 0)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-white font-mono disabled:opacity-50"
                        />
                      </div>
                    </div>
                  )}

                  <div className="md:col-span-4 flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddNewEquipment}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black transition"
                    >
                      حفظ البضاعة وإضافتها للعقد
                    </button>
                  </div>
                </div>
              </div>

              {/* Search + Filter + Sync Warehouse */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="بحث في الكتالوج أو المورد..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-8 pl-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <select
                    value={catalogFilter}
                    onChange={(e) => setCatalogFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-950 text-white"
                  >
                    <option value="ALL">جميع الفئات ({catalog.length})</option>
                    {EQUIPMENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleSyncWarehouseToCatalog}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-bold flex items-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  مزامنة أصناف المستودع ({products.length})
                </button>
              </div>

              {/* Catalog Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredCatalog.map((eq) => {
                  const isSel = state.selectedItems.some((i) => i.eqId === eq.id);
                  const linkedProd = findLinkedProduct(eq);
                  return (
                    <div
                      key={eq.id}
                      className={`border rounded-xl p-3 flex flex-col justify-between gap-2 transition ${
                        isSel
                          ? 'border-amber-500 bg-amber-500/10'
                          : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-amber-300">
                            {eq.category}
                          </span>
                          <div className="flex items-center gap-1">
                            {linkedProd && (
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  linkedProd.stockQty <= linkedProd.minLimit
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-emerald-500/15 text-emerald-300'
                                }`}
                              >
                                المستودع: {linkedProd.stockQty} {linkedProd.unit}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteCatalogItem(eq.id)}
                              className="p-1 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition"
                              title="حذف من الكتالوج"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="font-extrabold text-xs text-white mt-1.5">{eq.name}</div>
                        <div className="text-[11px] text-slate-400 mt-1">الكفالة: {eq.warranty}</div>
                        <div className="mt-2 space-y-1">
                          <div className="text-[11px] font-bold text-slate-300">
                            الموردون والتكلفة:
                          </div>
                          {eq.suppliers.map((s) => (
                            <div
                              key={s.supplierId}
                              className="border border-slate-800 rounded-lg p-1.5 bg-slate-900 text-[11px] flex justify-between items-center gap-1.5"
                            >
                              <div>
                                <div className="font-bold text-slate-200">{s.name}</div>
                                {getTermBadge(s.term, s.days)}
                              </div>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  value={s.cost}
                                  onChange={(e) =>
                                    handleUpdateEquipmentSupplierCost(
                                      eq.id,
                                      s.supplierId,
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="w-16 px-1.5 py-0.5 rounded border border-slate-700 bg-slate-950 text-white text-center font-mono"
                                />
                                <span className="font-bold text-amber-400">{CONTRACT_CURRENCY_META[state.currency].symbol}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleSelectEquipment(eq.id)}
                        className={`w-full py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
                          isSel
                            ? 'bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25'
                            : 'bg-amber-500 text-slate-950 font-black hover:bg-amber-400'
                        }`}
                      >
                        {isSel ? (
                          <>
                            <Trash2 className="w-3.5 h-3.5" /> مضاف للعقد (إزالة)
                          </>
                        ) : (
                          '+ إضافة للعقد'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex justify-between items-center text-xs">
              <span className="text-slate-400">يتم تحديث الملحق رقم (1) وحسابات الموردين والربحية فوراً.</span>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
              >
                اعتماد وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Contract Renewal Reminder Composer Modal */}
      {reminderDraft && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="إرسال تذكير تجديد العقد عبر WhatsApp"
        >
          <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">تذكير العميل قبل تجديد العقد عبر WhatsApp</h3>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {reminderDraft.contractNumber} · {reminderDraft.clientName} · {reminderDraft.contractTypeLabel}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReminderDraft(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    رقم هاتف العميل (WhatsApp)
                  </label>
                  <input
                    type="text"
                    value={reminderDraft.phone}
                    onChange={(e) => setReminderDraft({ ...reminderDraft, phone: e.target.value })}
                    placeholder="مثال: 0599123456"
                    className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-slate-950 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                  <div className="text-[10px] text-slate-400 mt-1 font-mono tabular-nums">
                    {normalizeWhatsAppPhone(reminderDraft.phone)
                      ? `الرقم الدولي: +${normalizeWhatsAppPhone(reminderDraft.phone)}`
                      : 'أدخل رقم الهاتف لإرسال الرسالة مباشرة للعميل'}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">موعد انتهاء / تجديد العقد</label>
                  <div className="px-3 py-2 rounded-xl border border-slate-800 bg-slate-950/70 text-slate-200 flex items-center justify-between gap-2 tabular-nums">
                    <span className="font-mono font-bold">{reminderDraft.expiryDate}</span>
                    {reminderDraft.daysLeft !== null && (
                      <span
                        className={`font-bold ${
                          reminderDraft.daysLeft < 0
                            ? 'text-rose-300'
                            : reminderDraft.daysLeft <= 7
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        {formatExpiryCountdown(reminderDraft.daysLeft)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-[11px] font-bold text-slate-300">نموذج رسالة التذكير</label>
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { id: 'friendly' as const, label: 'تذكير ودي' },
                      { id: 'urgent' as const, label: 'تنبيه عاجل' },
                      { id: 'maintenance' as const, label: 'تجديد + فحص صيانة' },
                    ].map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyReminderTemplate(tpl.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                          reminderDraft.templateKey === tpl.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={5}
                  value={reminderDraft.message}
                  onChange={(e) => setReminderDraft({ ...reminderDraft, message: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white leading-relaxed focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard) {
                      void navigator.clipboard.writeText(reminderDraft.message);
                    }
                    setReminderCopied(true);
                    setTimeout(() => setReminderCopied(false), 2500);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold flex items-center gap-1.5 transition"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {reminderCopied ? 'تم النسخ' : 'نسخ النص'}
                </button>
                <button
                  type="button"
                  onClick={() => setReminderDraft(null)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition"
                >
                  إلغاء
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetSc =
                      savedContracts.find((c) => c.id === reminderDraft.contractId) || {
                        id: activeContractId,
                        updatedAt: new Date().toISOString(),
                        state,
                      };
                    const introMsg = reminderDraft.message;
                    setReminderDraft(null);
                    openContractWhatsAppShareModal(targetSc, { introNote: introMsg, mode: 'image' });
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-1.5 transition"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  إرفاق العقد PDF + صورة الجدول
                </button>
                <a
                  href={buildWhatsAppUrl(reminderDraft.phone, reminderDraft.message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (reminderDraft.phone.trim()) {
                      handleSyncReminderPhoneToContract(reminderDraft.contractId, reminderDraft.phone);
                    }
                    recordWhatsAppReminderSent(reminderDraft.contractId, reminderDraft.phone);
                    showNotice(
                      `تم تجهيز رسالة التذكير لعقد (${reminderDraft.contractNumber}) وفتح WhatsApp للعميل ${reminderDraft.clientName}.`
                    );
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  إرسال التذكير عبر WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Scheduled Automatic WhatsApp Reminders Modal */}
      {isScheduleModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="جدولة إرسال رسائل WhatsApp التذكيرية تلقائياً"
        >
          <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    جدولة إرسال رسائل WhatsApp التذكيرية للعقود القريبة من الانتهاء
                  </h3>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    إجمالي المجدولة: {scheduledWhatsAppQueue.length} · المستحقة للإرسال الآن: {dueWhatsAppRemindersCount}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Schedule Rules Bar */}
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div className="flex flex-col justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">حالة الجدولة التلقائية</span>
                  <button
                    type="button"
                    onClick={() =>
                      setWaScheduleConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
                    }
                    className={`px-3 py-2 rounded-xl font-black text-xs border transition ${
                      waScheduleConfig.enabled
                        ? 'bg-emerald-600/25 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {waScheduleConfig.enabled ? 'مفعّلة تلقائياً' : 'متوقفة مؤقتاً'}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    تفعيل قبل الانتهاء بـ
                  </label>
                  <select
                    value={waScheduleConfig.triggerDaysBefore}
                    onChange={(e) =>
                      setWaScheduleConfig((prev) => ({
                        ...prev,
                        triggerDaysBefore: Number(e.target.value) || 30,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 text-white font-bold tabular-nums focus:outline-none focus:border-emerald-500"
                  >
                    <option value={30}>أقل من 30 يوماً</option>
                    <option value={15}>أقل من 15 يوماً</option>
                    <option value={7}>أقل من 7 أيام</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    ساعة الإرسال اليومية
                  </label>
                  <input
                    type="time"
                    value={waScheduleConfig.sendTime}
                    onChange={(e) =>
                      setWaScheduleConfig((prev) => ({
                        ...prev,
                        sendTime: e.target.value || '09:00',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    تكرار التذكير التلقائي
                  </label>
                  <select
                    value={waScheduleConfig.repeatEveryDays}
                    onChange={(e) =>
                      setWaScheduleConfig((prev) => ({
                        ...prev,
                        repeatEveryDays: Number(e.target.value) || 7,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 text-white font-bold tabular-nums focus:outline-none focus:border-emerald-500"
                  >
                    <option value={3}>كل 3 أيام</option>
                    <option value={7}>كل 7 أيام</option>
                    <option value={14}>كل 14 يوماً</option>
                    <option value={30}>مرة واحدة كل 30 يوماً</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    قالب الرسالة الافتراضي
                  </label>
                  <select
                    value={waScheduleConfig.templateKey}
                    onChange={(e) =>
                      setWaScheduleConfig((prev) => ({
                        ...prev,
                        templateKey: e.target.value as 'friendly' | 'urgent' | 'maintenance',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 text-white font-bold focus:outline-none focus:border-emerald-500"
                  >
                    <option value="friendly">تذكير ودي بالتجديد</option>
                    <option value="urgent">تنبيه عاجل بالانتهاء</option>
                    <option value="maintenance">تجديد + فحص صيانة</option>
                  </select>
                </div>
              </div>

              {/* Scheduled Queue List */}
              {scheduledWhatsAppQueue.length === 0 ? (
                <div className="py-10 text-center border border-slate-800 rounded-xl bg-slate-950/50 text-slate-400">
                  لا توجد عقود نشطة متبقي على انتهائها أقل من {waScheduleConfig.triggerDaysBefore} يوماً حالياً.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-800 rounded-xl">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="p-3">العقد والعميل</th>
                        <th className="p-3">المدة المتبقية</th>
                        <th className="p-3">رقم WhatsApp</th>
                        <th className="p-3">حالة الجدولة</th>
                        <th className="p-3 text-center">إجراء الإرسال</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-200">
                      {scheduledWhatsAppQueue.map((item) => {
                        const statusLabel =
                          item.status === 'due_now'
                            ? `مستحق اليوم (${waScheduleConfig.sendTime})`
                            : item.status === 'sent'
                            ? `أُرسل (${item.log?.sentCount || 1}×)`
                            : item.status === 'missing_phone'
                            ? 'رقم الهاتف مفقود'
                            : `مجدول الساعة ${waScheduleConfig.sendTime}`;
                        const statusCls =
                          item.status === 'due_now'
                            ? 'text-emerald-300'
                            : item.status === 'sent'
                            ? 'text-sky-300'
                            : item.status === 'missing_phone'
                            ? 'text-rose-300'
                            : 'text-amber-300';

                        return (
                          <tr key={`sched-${item.contract.id}`} className="hover:bg-slate-800/40 transition">
                            <td className="p-3">
                              <div className="font-mono font-bold text-amber-400 tabular-nums">
                                {item.contract.state.contractNumber}
                              </div>
                              <div className="font-bold text-white">{item.contract.state.clientName}</div>
                            </td>
                            <td className="p-3 tabular-nums">
                              <div
                                className={`font-bold ${
                                  item.daysLeft < 0 ? 'text-rose-300' : 'text-amber-300'
                                }`}
                              >
                                {formatExpiryCountdown(item.daysLeft)}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono">{item.expiryDate}</div>
                            </td>
                            <td className="p-3 font-mono text-slate-300 tabular-nums">
                              {item.hasValidPhone ? item.phone : '—'}
                            </td>
                            <td className="p-3">
                              <div className={`font-bold tabular-nums ${statusCls}`}>{statusLabel}</div>
                              {item.log && (
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  آخر إرسال: {new Date(item.log.lastSentAt).toLocaleDateString('ar-EG')}
                                </div>
                              )}
                            </td>
                            <td className="p-3">
                              <div className="flex items-center justify-center gap-1.5">
                                {item.hasValidPhone && (
                                  <a
                                    href={item.waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => {
                                      recordWhatsAppReminderSent(item.contract.id, item.phone);
                                      showNotice(
                                        `تم إرسال التذكير المجدول لعقد (${item.contract.state.contractNumber}) عبر WhatsApp.`
                                      );
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 transition"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    إرسال
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsScheduleModalOpen(false);
                                    openWhatsAppReminderModal(item.contract);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold transition"
                                >
                                  تخصيص
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-400">
                تظهر أيقونة WhatsApp تلقائياً بجانب أي عقد تقل مدته المتبقية عن 30 يوماً مع تتبع حالة الإرسال المجدول.
              </span>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
              >
                حفظ وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Contract PDF + Table/Image Share Modal */}
      {waShareDraft && (
        <ContractWhatsAppShareModal
          isOpen={Boolean(waShareDraft)}
          onClose={() => setWaShareDraft(null)}
          contractId={waShareDraft.contractId}
          contractState={
            waShareDraft.contractId === activeContractId ? state : waShareDraft.contractState
          }
          metrics={
            waShareDraft.contractId === activeContractId
              ? metrics
              : extractPanelAndSystemCounts(waShareDraft.contractState.selectedItems || [], catalog)
          }
          catalog={catalog}
          initialPhone={waShareDraft.phone}
          companyNameAr={settings.companyNameAr}
          companyPhone={(settings.managers[0] || COMPANY_INFO.managers[0])?.phone}
          companyAddress={settings.locationAr}
          customLogoUrl={settings.logoDataUrl}
          contractA4ContainerRef={contractPrintRef}
          initialMode={waShareDraft.mode || 'image'}
          initialIntroNote={waShareDraft.introNote}
          contractAttachments={contractAttachments}
          projects={projects}
          products={products}
          onAddContractAttachment={onAddContractAttachment}
          onDeleteContractAttachment={onDeleteContractAttachment}
          onSyncPhoneToContract={handleSyncReminderPhoneToContract}
          onRecordSent={recordWhatsAppReminderSent}
          onNotify={showNotice}
        />
      )}

      {/* Off-screen Professionally Designed Contract Details PDF Sheet */}
      <div
        ref={summaryPdfRef}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 pointer-events-none opacity-0"
      >
        {(() => {
          const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
          const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
          const batWarranty = computeBatteryWarrantyInfo(state, catalog);
          const remainingVal = Math.max(
            0,
            (Number(state.contractTotal) || 0) - (Number(state.downPayment) || 0)
          );
          const instVal =
            state.installmentsCount > 0 ? remainingVal / state.installmentsCount : 0;
          const totalGenerationKw = Number((metrics.solarKwp + metrics.windKw).toFixed(2));
          const contractKindLabel =
            state.contractType === 'turnkey'
              ? 'عقد توريد وتركيب وتشغيل'
              : state.contractType === 'supply'
              ? 'عقد بيع وتوريد معدات'
              : 'عقد صيانة سنوي';
          const expiryStr = getContractExpiryDate(state);

          return (
            <div
              dir="rtl"
              className="contract-summary-a4-page w-[794px] min-h-[1122px] bg-white text-slate-900 p-8 flex flex-col justify-between"
              style={{ fontFamily: 'Cairo, sans-serif' }}
            >
              <div className="space-y-5">
                {/* Executive Brand Header with Company Logo */}
                <div className="bg-[#06294e] text-white rounded-2xl px-6 py-5 border-b-4 border-[#f37021] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="bg-white rounded-xl p-1.5 shadow shrink-0">
                      <RawafidLogo
                        variant="full"
                        width={112}
                        height={74}
                        customSrc={effectiveLogoUrl || undefined}
                      />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-xl font-black tracking-tight leading-snug">
                        {settings.companyNameAr}
                      </h2>
                      <div className="text-xs font-bold text-amber-300">{settings.taglineAr}</div>
                      <div className="text-[11px] text-slate-200">
                        {settings.locationAr} · {settings.agentsAr}
                      </div>
                    </div>
                  </div>
                  <div className="text-left shrink-0 space-y-1">
                    <div className="inline-block px-3 py-1 rounded-lg bg-[#f37021] text-white text-xs font-black">
                      {contractKindLabel}
                    </div>
                    <div className="text-lg font-black font-mono tabular-nums">
                      {state.contractNumber}
                    </div>
                    <div className="text-[11px] text-slate-200 font-mono tabular-nums">
                      تاريخ التحرير: {state.contractDate}
                    </div>
                    {expiryStr && (
                      <div className="text-[11px] text-amber-200 font-mono tabular-nums">
                        الانتهاء: {expiryStr}
                      </div>
                    )}
                  </div>
                </div>

                {/* Document Title */}
                <div className="flex items-center justify-between border-b-2 border-[#06294e] pb-2">
                  <h3 className="text-base font-black text-[#06294e]">
                    بطاقة تفاصيل العقد والمواصفات الفنية المعتمدة للنظام
                  </h3>
                  <span className="text-xs font-bold text-slate-500">
                    {state.signingLocation || settings.locationAr}
                  </span>
                </div>

                {/* Section 1: Client Details */}
                <table className="w-full border-collapse text-xs">
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-2 w-32">
                        اسم العميل / الجهة
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-black text-slate-900">
                        {state.clientName || '—'}
                      </td>
                      <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-2 w-32">
                        رقم الهاتف
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-mono font-bold tabular-nums">
                        {state.clientPhone || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-2">
                        العنوان وموقع التركيب
                      </td>
                      <td className="border border-slate-300 px-3 py-2">
                        {state.clientAddress || '—'}
                      </td>
                      <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-2">
                        رقم الهوية / التسجيل
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-mono tabular-nums">
                        {state.clientId || '—'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Section 2: System Technical Highlights (Capacity, Storage, Type, Panel Count) */}
                <div className="space-y-2.5">
                  <div className="text-sm font-black text-[#06294e]">
                    تفاصيل النظام الهندسية (القدرة، السعة، النوع، وعدد الألواح)
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    <div className="rounded-xl border-2 border-[#06294e] bg-slate-50 p-3 text-center">
                      <div className="text-[11px] font-bold text-slate-600">قدرة النظام الكلية</div>
                      <div className="text-lg font-black text-[#06294e] font-mono tabular-nums mt-1">
                        {metrics.inverterKw > 0
                          ? `${metrics.inverterKw.toFixed(1)} kW`
                          : `${totalGenerationKw} kWp`}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        ألواح {metrics.solarKwp.toFixed(2)} kWp
                        {metrics.windKw > 0 ? ` · رياح ${metrics.windKw.toFixed(1)} kW` : ''}
                      </div>
                    </div>

                    <div className="rounded-xl border-2 border-emerald-600 bg-emerald-50/70 p-3 text-center">
                      <div className="text-[11px] font-bold text-emerald-900">سعة البطاريات (التخزين)</div>
                      <div className="text-lg font-black text-emerald-700 font-mono tabular-nums mt-1">
                        {metrics.batteryKwh.toFixed(1)} kWh
                      </div>
                      <div className="text-[10px] text-emerald-800 mt-0.5">
                        {systemCounts.batteryCount > 0
                          ? `${systemCounts.batteryCount} وحدة تخزين`
                          : 'بدون بطاريات تخزين'}
                      </div>
                    </div>

                    <div className="rounded-xl border-2 border-[#f37021] bg-orange-50/70 p-3 text-center">
                      <div className="text-[11px] font-bold text-orange-950">عدد الألواح الشمسية</div>
                      <div className="text-lg font-black text-[#f37021] font-mono tabular-nums mt-1">
                        {systemCounts.panelCount} لوح
                      </div>
                      <div className="text-[10px] text-orange-900 mt-0.5">
                        إجمالي قدرة الألواح {metrics.solarKwp.toFixed(2)} kWp
                      </div>
                    </div>

                    <div className="rounded-xl border-2 border-sky-700 bg-sky-50/70 p-3 text-center">
                      <div className="text-[11px] font-bold text-sky-950">نوع واعتماد النظام</div>
                      <div className="text-sm font-black text-sky-900 mt-1.5 leading-snug">
                        {activeContractPowerBadge.shortText}
                      </div>
                      <div className="text-[10px] text-sky-800 mt-0.5">
                        {activeContractPowerBadge.badgeText}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-100 border border-slate-300 px-3.5 py-2 text-[11px] text-slate-700 flex items-center justify-between gap-3">
                    <span>
                      <strong className="text-[#06294e]">توضيح فني:</strong> قدرة النظام (kW) تمثل أقصى استطاعة تشغيلية لحظية، بينما سعة البطاريات (kWh) تمثل كمية الطاقة المخزنة.
                    </span>
                    {batWarranty && (
                      <span className="font-mono font-bold text-emerald-800 shrink-0">
                        ضمان البطاريات حتى: {state.batteryWarrantyEndDate || batWarranty.warrantyEndDate}
                      </span>
                    )}
                  </div>
                </div>

                {/* Section 3: Selected Equipment Table */}
                <div className="space-y-2">
                  <div className="text-sm font-black text-[#06294e]">
                    جدول المعدات والمكونات المشمولة بالعقد
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#06294e] text-white">
                        <th className="border border-[#06294e] px-2.5 py-2 text-center w-10">#</th>
                        <th className="border border-[#06294e] px-3 py-2 text-right">الصنف / المعدة</th>
                        <th className="border border-[#06294e] px-3 py-2 text-right w-32">التصنيف</th>
                        <th className="border border-[#06294e] px-2.5 py-2 text-center w-20">الكمية</th>
                        <th className="border border-[#06294e] px-3 py-2 text-center w-28">الكفالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.selectedItems.slice(0, 12).map((item, idx) => {
                        const eq = catalog.find((c) => c.id === item.eqId);
                        return (
                          <tr key={`${item.eqId}-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                            <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono">
                              {idx + 1}
                            </td>
                            <td className="border border-slate-300 px-3 py-1.5 font-bold text-slate-900">
                              {eq?.name || item.eqId}
                            </td>
                            <td className="border border-slate-300 px-3 py-1.5 text-slate-700">
                              {eq?.category || '—'}
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono font-black">
                              {item.qty}
                            </td>
                            <td className="border border-slate-300 px-3 py-1.5 text-center text-slate-700">
                              {eq?.warranty || 'حسب شروط العقد'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Section 4: Financial Summary */}
                <div className="space-y-2">
                  <div className="text-sm font-black text-[#06294e]">الملخص المالي للعقد</div>
                  <table className="w-full border-collapse text-xs text-center">
                    <thead>
                      <tr className="bg-amber-50 text-[#06294e]">
                        <th className="border border-slate-300 px-3 py-2">قيمة العقد الإجمالية</th>
                        <th className="border border-slate-300 px-3 py-2">الدفعة الأولى</th>
                        <th className="border border-slate-300 px-3 py-2">المبلغ المتبقي</th>
                        <th className="border border-slate-300 px-3 py-2">جدولة الأقساط</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-black font-mono tabular-nums">
                        <td className="border border-slate-300 px-3 py-2.5 text-sm text-[#06294e]">
                          {formatMoney(state.contractTotal)}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-emerald-700">
                          {formatMoney(state.downPayment)}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-slate-900">
                          {formatMoney(remainingVal)}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-slate-800">
                          {state.installmentsCount > 0
                            ? `${state.installmentsCount} × ${formatMoney(instVal)}`
                            : 'دفعة واحدة'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Official Footer */}
              <div className="pt-4 border-t-2 border-[#06294e] flex items-center justify-between text-[11px] text-slate-600 font-bold">
                <div>
                  {settings.companyNameAr} — {settings.locationAr} | {m0.name} ({m0.phone})
                  {m1 ? ` · ${m1.name} (${m1.phone})` : ''}
                </div>
                <div className="text-[#06294e]">مستند تفاصيل العقد الرسمي (PDF)</div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
