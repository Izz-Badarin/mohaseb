import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Client,
  Product,
  QuotationComparisonOffer,
  QuotationContractDraft,
  QuotationExtraCharges,
  QuotationItem,
  QuotationPricingBreakdown,
  QuotationPricingMode,
  QuotationSystemSpec,
  QuotationTemplateType,
  SavedContract,
  SavedQuotation,
  SolarSystemPackage,
} from '../types';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BatteryCharging,
  BookmarkPlus,
  CheckCircle2,
  Coins,
  Copy,
  Cpu,
  Edit3,
  ExternalLink,
  Eye,
  FileDown,
  FilePlus2,
  FileSignature,
  FileText,
  GitBranch,
  GitCompare,
  GripVertical,
  Kanban,
  LayoutGrid,
  Lock,
  Mail,
  MapPin,
  Minus,
  MoreVertical,
  Package,
  Percent,
  Phone,
  Plus,
  PlusCircle,
  Printer,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trash2,
  TrendingUp,
  User,
  UserPlus,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { exportA4PagesToPdf } from '../utils/pdfExport';
import {
  appendQuotationLog,
  BMS_SELL_PRICE_ILS,
  buildAutoProjectTitle,
  buildContractDraftFromQuotation,
  buildEquipmentItemsFromSpec,
  buildQuotationVersionSnapshot,
  CABINET_SELL_PRICE_ILS,
  calculateMaterialCost,
  calculateProjectCost,
  calculateProfit,
  calculateProfitMargin,
  canConvertQuotationToContract,
  computeItemLineFinancials,
  computePricingFromBreakdown,
  computeQuotationInternalCosting,
  computeSolarArrayKwp,
  DEFAULT_KWH_TARIFF_ILS,
  DEFAULT_QUOTATION_NOTES,
  ensureQuotationVersionsInitialized,
  estimateMonthlyKwhFromPanels,
  generateUniqueQuotationNumber,
  getEffectiveQuotationStatus,
  getPrimaryComparisonOffer,
  getQuotationExpiryDate,
  isQuotationLockedForDirectEdit,
  KANBAN_COLUMNS,
  NormalizedQuotationStatus,
  normalizeQuotationStatus,
  QUOTATION_CURRENCY_META,
  QUOTATION_STATUS_META,
  READY_CAPACITY_PRESETS,
  ReadyCapacityPreset,
  resolveQuotationFinancials,
  sanitizeQuotationNotes,
  splitLegacyServiceItems,
  sumQuotationExtraCharges,
  summarizeQuotationSystem,
  validateQuotationTransition,
} from '../services/quotationWorkflow';
import { loadLocalEnergySettings } from '../services/energySettingsService';
import { getProductAvailability } from '../services/inventoryReservation';
import { QuotationDetailsDrawer } from './quotation/QuotationDetailsDrawer';
import { VersionComparisonModal } from './quotation/VersionComparisonModal';
import { QuickQuotationModal } from './quotation/QuickQuotationModal';
import { QuotationOfficialReportSheet } from './quotation/QuotationOfficialReportSheet';
import { ProductCardPicker } from './quotation/ProductCardPicker';

interface QuotationBuilderViewProps {
  products: Product[];
  reservedByProductId?: Record<string, number>;
  clients?: Client[];
  solarSystems?: SolarSystemPackage[];
  savedQuotations: SavedQuotation[];
  savedContracts?: SavedContract[];
  actorName?: string;
  initialFocusQuoteId?: string | null;
  onClearFocusQuoteId?: () => void;
  onAddClient?: (client: Client) => void;
  onSaveQuotation: (quotation: SavedQuotation) => void;
  onDeleteQuotation: (id: string) => void;
  onConvertToContract?: (draft: QuotationContractDraft) => { contractId: string; contractNumber: string } | void;
}

type QuoteSubView = 'kanban' | 'cards' | 'builder' | 'archive';
type BuilderStep = 'customer' | 'components' | 'pricing' | 'terms';

const QUICK_WARRANTY_OPTIONS = [
  '12 سنة مصنعية + 25 سنة إنتاج',
  '5 سنوات على الانفيرتر',
  '5 سنوات للبطارية',
  '5 سنوات استبدال',
  'كفالة تركيب وتشغيل',
];

const QUICK_NOTE_CLAUSES = [
  'الأسعار تشمل التوريد والتركيب.',
  'يشمل الفحص والتشغيل.',
  'يشمل جميع مستلزمات الربط والحماية.',
  'يخضع التنفيذ للكشف الفني النهائي في الموقع.',
  'مدة التوريد والتركيب 5–7 أيام عمل من توقيع العقد.',
];

export const QuotationBuilderView: React.FC<QuotationBuilderViewProps> = ({
  products,
  reservedByProductId = {},
  clients = [],
  solarSystems = [],
  savedQuotations,
  savedContracts = [],
  actorName = 'الإدارة',
  initialFocusQuoteId,
  onClearFocusQuoteId,
  onAddClient,
  onSaveQuotation,
  onDeleteQuotation,
  onConvertToContract,
}) => {
  const { settings, currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();
  const vatRate = settings.vatRate ?? 16;

  const normalizedQuotations = useMemo(
    () => savedQuotations.map((q) => ensureQuotationVersionsInitialized(q, actorName)),
    [savedQuotations, actorName]
  );

  // Builder core state
  const [activeQuoteId, setActiveQuoteId] = useState<string>('');
  const [quotationNumber, setQuotationNumber] = useState<string>(
    () => generateUniqueQuotationNumber(savedQuotations)
  );
  const [quoteDate, setQuoteDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [validityDays, setValidityDays] = useState<number>(15);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [projectName, setProjectName] = useState('');
  const [quoteStatus, setQuoteStatus] = useState<NormalizedQuotationStatus>('draft');
  const [assignedEngineer, setAssignedEngineer] = useState<string>(
    settings.managers[0]?.name || actorName
  );
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive' | 'none'>('inclusive');
  const [discountIls, setDiscountIls] = useState<number>(0);
  const [notes, setNotes] = useState<string>(DEFAULT_QUOTATION_NOTES);
  const [paymentTerms, setPaymentTerms] = useState<string>('50% دفعة مقدمة عند التوقيع و50% عند التوريد والتشغيل.');
  const [deliveryTerms, setDeliveryTerms] = useState<string>('مدة التوريد والتركيب 5-7 أيام عمل من تاريخ الدفعة الأولى.');
  const [warrantyTerms, setWarrantyTerms] = useState<string>('حسب كفالة المصنع والوكيل الموضحة في جدول المواصفات.');
  const [quoteCurrency, setQuoteCurrency] = useState<'ILS' | 'USD' | 'JOD'>('ILS');
  const [quoteExchangeRate, setQuoteExchangeRate] = useState<number>(1);
  const [extraCharges, setExtraCharges] = useState<QuotationExtraCharges>({
    installation: 0,
    transport: 0,
    labor: 0,
    other: 0,
  });
  const [templateType, setTemplateType] = useState<QuotationTemplateType>('professional');
  const [preparedBy, setPreparedBy] = useState<string>(
    settings.managers[0]?.name || 'مالك حريبات'
  );
  const [reviewedBy, setReviewedBy] = useState<string>(
    settings.managers[1]?.name || 'عزالدين بدارين'
  );
  const [companyPhone, setCompanyPhone] = useState<string>('');
  const [companyEmail, setCompanyEmail] = useState<string>('');
  const [companyWebsite, setCompanyWebsite] = useState<string>('https://rawafid-nu.vercel.app');
  const [systemDescription, setSystemDescription] = useState<string>('');
  const [kwhTariffIls, setKwhTariffIls] = useState<number>(
    () => loadLocalEnergySettings().defaultKwhPrice || DEFAULT_KWH_TARIFF_ILS
  );
  const [bmsCountOverride, setBmsCountOverride] = useState<string>('');
  const [cabinetCountOverride, setCabinetCountOverride] = useState<string>('');
  const [phaseTypeOverride, setPhaseTypeOverride] = useState<'' | '1-Phase' | '3-Phase'>('');
  const [showItemPrices, setShowItemPrices] = useState<boolean>(false);
  const [isComparisonOffer, setIsComparisonOffer] = useState<boolean>(false);
  const [comparisonOffers, setComparisonOffers] = useState<QuotationComparisonOffer[]>([]);
  const [comparisonCatalogPickId, setComparisonCatalogPickId] = useState<string>('');
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [currentVersion, setCurrentVersion] = useState<number>(1);
  const [systemSpec, setSystemSpec] = useState<QuotationSystemSpec | undefined>(undefined);

  // Inline Quick Customer Creation State
  const [inlineClientOpen, setInlineClientOpen] = useState(false);
  const [newClientForm, setNewClientForm] = useState({
    name: '',
    phone: '',
    address: 'الخليل - فلسطين',
    email: '',
    taxNumber: '',
  });

  // Unified Live Pricing State
  const [pricingMode, setPricingMode] = useState<QuotationPricingMode>('sell_prices');
  const [steelCost, setSteelCost] = useState<number>(0);
  const [breakersCost, setBreakersCost] = useState<number>(0);
  const [extraCosts, setExtraCosts] = useState<number>(0);
  const [profitCost, setProfitCost] = useState<number>(3000);
  const [versionReasonInput, setVersionReasonInput] = useState<string>('');

  // Builder Navigation & Pickers
  const [builderStep, setBuilderStep] = useState<BuilderStep>('components');
  const [catalogPickerOpen, setCatalogPickerOpen] = useState<boolean>(false);
  const [customFormOpen, setCustomFormOpen] = useState<boolean>(false);
  const [builderMoreMenuOpen, setBuilderMoreMenuOpen] = useState<boolean>(false);

  const [clientSearch, setClientSearch] = useState('');
  const [selectedSystemId, setSelectedSystemId] = useState('');

  const [customName, setCustomName] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customUnit, setCustomUnit] = useState('قطعة');
  const [customWarranty, setCustomWarranty] = useState('حسب مواصفات الوكيل');
  const [customQty, setCustomQty] = useState(1);
  const [customCostDisplay, setCustomCostDisplay] = useState(400);
  const [customPriceDisplay, setCustomPriceDisplay] = useState(500);

  // Views, Filters & Modals
  const [quoteSubView, setQuoteSubView] = useState<QuoteSubView>('kanban');
  const [savedSearch, setSavedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | NormalizedQuotationStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [engineerFilter, setEngineerFilter] = useState<string>('all');

  const [drawerQuoteId, setDrawerQuoteId] = useState<string | null>(null);
  const [compareQuoteId, setCompareQuoteId] = useState<string | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [newQuotePromptOpen, setNewQuotePromptOpen] = useState(false);
  const [previewModalQuote, setPreviewModalQuote] = useState<SavedQuotation | null>(null);
  const [printRenderQuote, setPrintRenderQuote] = useState<SavedQuotation | null>(null);
  const [pendingDeleteQuote, setPendingDeleteQuote] = useState<SavedQuotation | null>(null);
  const [pendingDeleteItemIndex, setPendingDeleteItemIndex] = useState<number | null>(null);
  const [pendingConvertQuote, setPendingConvertQuote] = useState<{
    quote: SavedQuotation;
    versionNo?: number;
  } | null>(null);
  const [isDragOverItemsZone, setIsDragOverItemsZone] = useState(false);
  const [swapItemIndex, setSwapItemIndex] = useState<number | null>(null);
  const [openMenuQuoteId, setOpenMenuQuoteId] = useState<string | null>(null);
  const [newVersionTargetQuote, setNewVersionTargetQuote] = useState<SavedQuotation | null>(null);
  const [newVersionReason, setNewVersionReason] = useState<string>('تعديل المواصفات والسعر بعد التفاوض');

  // Kanban Drag & Drop
  const [draggingQuoteId, setDraggingQuoteId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<NormalizedQuotationStatus | null>(null);

  const [shareToast, setShareToast] = useState<string | null>(null);
  const [transitionWarning, setTransitionWarning] = useState<string | null>(null);
  const [waPanelOpen, setWaPanelOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfRenderQuote, setPdfRenderQuote] = useState<SavedQuotation | null>(null);
  const pdfExportRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setTransitionWarning(null);
    setShareToast(msg);
    setTimeout(() => setShareToast(null), 4000);
  };

  const showWarning = (msg: string) => {
    setTransitionWarning(msg);
    setTimeout(() => setTransitionWarning(null), 5000);
  };

  useEffect(() => {
    if (!initialFocusQuoteId) return;
    const found = normalizedQuotations.find((q) => q.id === initialFocusQuoteId);
    if (found) {
      setDrawerQuoteId(found.id);
      setQuoteSubView('kanban');
      onClearFocusQuoteId?.();
    }
  }, [initialFocusQuoteId, normalizedQuotations, onClearFocusQuoteId]);

  const nextQuotationNumber = useMemo(
    () => generateUniqueQuotationNumber(normalizedQuotations),
    [normalizedQuotations]
  );

  const loadedQuoteRecord = useMemo(
    () => (activeQuoteId ? normalizedQuotations.find((q) => q.id === activeQuoteId) : undefined),
    [activeQuoteId, normalizedQuotations]
  );
  const isEditingLockedRecord = useMemo(
    () => isQuotationLockedForDirectEdit(loadedQuoteRecord?.status),
    [loadedQuoteRecord]
  );

  // Dashboard KPIs
  const dashboardKpis = useMemo(() => {
    const activeList = normalizedQuotations.filter((q) => !q.isArchived);
    let negotiationCount = 0;
    let acceptedCount = 0;
    let rejectedCount = 0;
    let convertedCount = 0;
    let totalValueIls = 0;
    let convertedValueIls = 0;

    activeList.forEach((sq) => {
      const st = getEffectiveQuotationStatus(sq);
      const sum = summarizeQuotationSystem(sq, products, vatRate);
      totalValueIls += sum.finalPrice;
      if (st === 'negotiation' || st === 'pending' || st === 'sent') negotiationCount += 1;
      if (st === 'accepted') acceptedCount += 1;
      if (st === 'rejected' || st === 'expired') rejectedCount += 1;
      if (st === 'converted') {
        convertedCount += 1;
        convertedValueIls += sum.finalPrice;
      }
    });

    return {
      totalCount: activeList.length,
      negotiationCount,
      acceptedCount,
      rejectedCount,
      totalValueIls,
      convertedCount,
      convertedValueIls,
      archivedCount: normalizedQuotations.filter(
        (q) => q.isArchived || normalizeQuotationStatus(q.status) === 'cancelled'
      ).length,
    };
  }, [normalizedQuotations, products, vatRate]);

  const availableEngineers = useMemo(() => {
    const set = new Set<string>();
    settings.managers.forEach((m) => {
      if (m.name?.trim()) set.add(m.name.trim());
    });
    normalizedQuotations.forEach((sq) => {
      if (sq.assignedEngineer?.trim()) set.add(sq.assignedEngineer.trim());
    });
    return Array.from(set);
  }, [settings.managers, normalizedQuotations]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const selectedQtyByProductId = useMemo(() => {
    const map: Record<string, number> = {};
    items.forEach((it) => {
      if (it.productId) {
        map[it.productId] = (map[it.productId] || 0) + Math.max(0, Number(it.qty) || 0);
      }
    });
    return map;
  }, [items]);

  const filteredQuotations = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    const now = new Date();
    const todayIso = now.toISOString().split('T')[0];

    return normalizedQuotations.filter((sq) => {
      const st = getEffectiveQuotationStatus(sq);
      if (quoteSubView === 'archive') {
        if (!sq.isArchived && st !== 'cancelled') return false;
      } else {
        if (sq.isArchived || st === 'cancelled') return false;
      }

      if (quoteSubView === 'cards' && statusFilter !== 'all' && st !== statusFilter) {
        return false;
      }
      if (engineerFilter !== 'all' && (sq.assignedEngineer || '') !== engineerFilter) return false;

      if (dateFilter !== 'all' && sq.date) {
        if (dateFilter === 'today' && sq.date !== todayIso) return false;
        if (dateFilter === '7d' || dateFilter === '30d') {
          const days = dateFilter === '7d' ? 7 : 30;
          const d = new Date(sq.date);
          if (!Number.isNaN(d.getTime())) {
            const diffDays = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
            if (diffDays > days) return false;
          }
        }
      }

      if (!q) return true;
      return (
        sq.quotationNumber.toLowerCase().includes(q) ||
        sq.clientName.toLowerCase().includes(q) ||
        (sq.clientPhone || '').toLowerCase().includes(q) ||
        (sq.clientAddress || '').toLowerCase().includes(q) ||
        (sq.projectName || '').toLowerCase().includes(q)
      );
    });
  }, [normalizedQuotations, quoteSubView, savedSearch, statusFilter, dateFilter, engineerFilter]);

  const activeDrawerQuote = useMemo(
    () => (drawerQuoteId ? normalizedQuotations.find((q) => q.id === drawerQuoteId) || null : null),
    [drawerQuoteId, normalizedQuotations]
  );

  const activeCompareQuote = useMemo(
    () => (compareQuoteId ? normalizedQuotations.find((q) => q.id === compareQuoteId) || null : null),
    [compareQuoteId, normalizedQuotations]
  );

  // =========================================================================
  // UNIFIED LIVE COSTING & PRICING ENGINE (Every edit reflects immediately!)
  // =========================================================================
  const builderMaterialPurchaseCost = useMemo(
    () => Math.round(calculateMaterialCost(items, products)),
    [items, products]
  );

  const builderItemsSellTotal = useMemo(
    () =>
      items.reduce(
        (sum, it) => sum + computeItemLineFinancials(it).netTotal,
        0
      ),
    [items]
  );

  const builderStructuredExtrasTotal = useMemo(
    () => sumQuotationExtraCharges(extraCharges),
    [extraCharges]
  );

  const builderOverheadCost = useMemo(
    () =>
      Math.max(0, Number(steelCost) || 0) +
      Math.max(0, Number(breakersCost) || 0) +
      Math.max(0, Number(extraCosts) || 0) +
      builderStructuredExtrasTotal,
    [steelCost, breakersCost, extraCosts, builderStructuredExtrasTotal]
  );

  const builderProjectCost = useMemo(
    () =>
      calculateProjectCost({
        items,
        products,
        steelCost,
        protectionCost: breakersCost,
        extraCost: extraCosts + builderStructuredExtrasTotal,
      }),
    [items, products, steelCost, breakersCost, extraCosts, builderStructuredExtrasTotal]
  );

  const currentPricingSnapshot: QuotationPricingBreakdown = useMemo(() => {
    if (isComparisonOffer && comparisonOffers.length > 0 && items.length === 0) {
      const primaryOffer = getPrimaryComparisonOffer(comparisonOffers);
      const cmpTotal = Math.max(0, Number(primaryOffer?.finalPriceIls) || 0);
      return {
        materials: Math.round(cmpTotal * 0.8),
        steelAndInstallation: 0,
        breakersAndAccessories: 0,
        extraCosts: 0,
        profit: Math.round(cmpTotal * 0.2),
        totalPrice: cmpTotal,
        pricingMode: 'cost_plus',
      };
    }

    if (pricingMode === 'cost_plus') {
      return computePricingFromBreakdown({
        materials: builderMaterialPurchaseCost,
        steelAndInstallation: steelCost,
        breakersAndAccessories: breakersCost,
        extraCosts: extraCosts + builderStructuredExtrasTotal,
        profit: profitCost,
        pricingMode: 'cost_plus',
      });
    }

    // sell_prices mode
    const grossSell = builderItemsSellTotal + builderOverheadCost;
    const netBeforeExclusiveVat = Math.max(0, grossSell - Math.max(0, Number(discountIls) || 0));
    const estProfit = Math.round(netBeforeExclusiveVat - builderProjectCost);
    return {
      materials: builderMaterialPurchaseCost,
      steelAndInstallation: Math.max(0, Number(steelCost) || 0),
      breakersAndAccessories: Math.max(0, Number(breakersCost) || 0),
      extraCosts: Math.max(0, Number(extraCosts) || 0) + builderStructuredExtrasTotal,
      profit: estProfit,
      totalPrice: Math.round(
        taxMode === 'exclusive'
          ? netBeforeExclusiveVat * (1 + (vatRate ?? 16) / 100)
          : netBeforeExclusiveVat
      ),
      pricingMode: 'sell_prices',
    };
  }, [
    isComparisonOffer,
    comparisonOffers,
    items.length,
    pricingMode,
    builderMaterialPurchaseCost,
    builderItemsSellTotal,
    builderOverheadCost,
    builderProjectCost,
    steelCost,
    breakersCost,
    extraCosts,
    builderStructuredExtrasTotal,
    profitCost,
    discountIls,
    taxMode,
    vatRate,
  ]);

  const activeBuilderFinancials = useMemo(
    () =>
      resolveQuotationFinancials(
        {
          items,
          discount: discountIls,
          taxMode,
          pricing: currentPricingSnapshot,
          extraCharges,
          isComparisonOffer,
          comparisonOffers,
        },
        vatRate
      ),
    [items, discountIls, taxMode, currentPricingSnapshot, extraCharges, isComparisonOffer, comparisonOffers, vatRate]
  );

  const revenueExclAddedVat =
    taxMode === 'exclusive' ? activeBuilderFinancials.subTotal : activeBuilderFinancials.finalTotal;

  const builderActualProfit = useMemo(
    () => calculateProfit(revenueExclAddedVat, builderProjectCost),
    [revenueExclAddedVat, builderProjectCost]
  );

  const builderProfitMargin = useMemo(
    () => calculateProfitMargin(builderActualProfit, revenueExclAddedVat),
    [builderActualProfit, revenueExclAddedVat]
  );

  const builderMarkupPercent = useMemo(() => {
    if (builderProjectCost <= 0) return 0;
    return Number((((Math.max(0, profitCost) || 0) / builderProjectCost) * 100).toFixed(1));
  }, [profitCost, builderProjectCost]);

  const parsedBmsOverride =
    bmsCountOverride.trim() !== '' && Number.isFinite(Number(bmsCountOverride))
      ? Math.max(0, Number(bmsCountOverride))
      : undefined;
  const parsedCabinetOverride =
    cabinetCountOverride.trim() !== '' && Number.isFinite(Number(cabinetCountOverride))
      ? Math.max(0, Number(cabinetCountOverride))
      : undefined;

  const currentSystemSummary = useMemo(
    () =>
      summarizeQuotationSystem(
        {
          items,
          systemSpec,
          pricing: currentPricingSnapshot,
          discount: discountIls,
          taxMode,
          kwhTariffIls,
          bmsCountOverride: parsedBmsOverride,
          cabinetCountOverride: parsedCabinetOverride,
          phaseTypeOverride: phaseTypeOverride || undefined,
          isComparisonOffer,
          comparisonOffers,
        },
        products,
        vatRate
      ),
    [
      items,
      systemSpec,
      currentPricingSnapshot,
      discountIls,
      taxMode,
      kwhTariffIls,
      parsedBmsOverride,
      parsedCabinetOverride,
      phaseTypeOverride,
      isComparisonOffer,
      comparisonOffers,
      products,
      vatRate,
    ]
  );

  const activeAdminCosting = useMemo(
    () =>
      computeQuotationInternalCosting(
        {
          items,
          systemSpec,
          pricing: currentPricingSnapshot,
          discount: discountIls,
          taxMode,
          kwhTariffIls,
          bmsCountOverride: parsedBmsOverride,
          cabinetCountOverride: parsedCabinetOverride,
          phaseTypeOverride: phaseTypeOverride || undefined,
          isComparisonOffer,
          comparisonOffers,
        },
        products,
        vatRate
      ),
    [
      items,
      systemSpec,
      currentPricingSnapshot,
      discountIls,
      taxMode,
      kwhTariffIls,
      parsedBmsOverride,
      parsedCabinetOverride,
      phaseTypeOverride,
      isComparisonOffer,
      comparisonOffers,
      products,
      vatRate,
    ]
  );

  const autoProjectTitleHint = useMemo(
    () =>
      buildAutoProjectTitle({
        isComparisonOffer,
        comparisonOffers,
        totalKwp: currentSystemSummary.totalKwp,
        totalBatteryKwh: currentSystemSummary.totalBatteryKwh,
        systemType: currentSystemSummary.systemType,
        phaseType: currentSystemSummary.phaseType,
      }),
    [
      isComparisonOffer,
      comparisonOffers,
      currentSystemSummary.totalKwp,
      currentSystemSummary.totalBatteryKwh,
      currentSystemSummary.systemType,
      currentSystemSummary.phaseType,
    ]
  );

  const buildCurrentQuoteSnapshot = (overrideId?: string, overrideVer?: number): SavedQuotation => {
    const existing = activeQuoteId
      ? normalizedQuotations.find((q) => q.id === activeQuoteId)
      : undefined;
    const targetVer = overrideVer || currentVersion || 1;
    const nowIso = new Date().toISOString();

    return {
      id: overrideId || activeQuoteId || `qt-${Date.now()}`,
      quotationNumber: quotationNumber.trim() || nextQuotationNumber,
      date: quoteDate,
      validityDays: Math.max(1, Number(validityDays) || 15),
      clientId: selectedClientId || undefined,
      clientName: clientName.trim() || 'عميل جديد',
      clientPhone,
      clientAddress,
      clientEmail: clientEmail.trim() || undefined,
      projectName: projectName.trim() || autoProjectTitleHint,
      taxMode,
      discount: discountIls,
      currency: quoteCurrency,
      exchangeRate: quoteCurrency === 'ILS' ? 1 : Math.max(0.01, Number(quoteExchangeRate) || 1),
      extraCharges:
        sumQuotationExtraCharges(extraCharges) > 0 ? extraCharges : undefined,
      paymentTerms: paymentTerms.trim() || undefined,
      deliveryTerms: deliveryTerms.trim() || undefined,
      warrantyTerms: warrantyTerms.trim() || undefined,
      notes: sanitizeQuotationNotes(notes),
      items,
      status: quoteStatus,
      assignedEngineer: assignedEngineer.trim() || actorName,
      templateType,
      preparedBy: preparedBy.trim() || assignedEngineer.trim() || actorName,
      reviewedBy: reviewedBy.trim() || 'عزالدين بدارين',
      companyPhone: companyPhone.trim() || undefined,
      companyEmail: companyEmail.trim() || undefined,
      companyWebsite: companyWebsite.trim() || undefined,
      systemDescription: systemDescription.trim() || undefined,
      kwhTariffIls: kwhTariffIls > 0 ? kwhTariffIls : DEFAULT_KWH_TARIFF_ILS,
      bmsCountOverride: parsedBmsOverride,
      cabinetCountOverride: parsedCabinetOverride,
      phaseTypeOverride: phaseTypeOverride || undefined,
      showItemPrices,
      isComparisonOffer,
      comparisonOffers: isComparisonOffer ? comparisonOffers : undefined,
      currentVersion: targetVer,
      systemSpec,
      pricing: {
        ...currentPricingSnapshot,
        totalPrice: Math.round(activeBuilderFinancials.finalTotal),
      },
      versions: existing?.versions,
      activityLogs: existing?.activityLogs,
      approvedAt:
        existing?.approvedAt || (quoteStatus === 'accepted' ? nowIso : undefined),
      approvedBy:
        existing?.approvedBy || (quoteStatus === 'accepted' ? actorName : undefined),
      isArchived: existing?.isArchived,
      archivedAt: existing?.archivedAt,
      convertedContractId: existing?.convertedContractId,
      convertedContractNumber: existing?.convertedContractNumber,
      createdBy: existing?.createdBy || actorName,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

  // =========================================================================
  // PRICING INTERACTIONS (Direct Target Final Price, Markup %, Presets)
  // =========================================================================
  const handleDirectFinalPriceChange = (desiredFinalDisplay: number) => {
    const desiredFinalIls = convertToIls(Math.max(0, Number(desiredFinalDisplay) || 0));
    const netNeededBeforeAddedVat =
      taxMode === 'exclusive'
        ? desiredFinalIls / (1 + (vatRate ?? 16) / 100)
        : desiredFinalIls;

    if (pricingMode === 'cost_plus') {
      const neededGrossBeforeDiscount = netNeededBeforeAddedVat + Math.max(0, discountIls);
      const neededProfit = Math.max(0, Math.round(neededGrossBeforeDiscount - builderProjectCost));
      setProfitCost(neededProfit);
      return;
    }

    // sell_prices mode: if lower than gross sell + overhead, adjust discount; if higher, switch cleanly to cost_plus
    const grossSell = builderItemsSellTotal + builderOverheadCost;
    if (netNeededBeforeAddedVat <= grossSell) {
      setDiscountIls(Math.max(0, Math.round(grossSell - netNeededBeforeAddedVat)));
    } else {
      setDiscountIls(0);
      setPricingMode('cost_plus');
      setProfitCost(Math.max(0, Math.round(netNeededBeforeAddedVat - builderProjectCost)));
    }
  };

  const handleApplyProfitPreset = (targetProfitIls: number) => {
    setPricingMode('cost_plus');
    setProfitCost(Math.max(0, Math.round(targetProfitIls)));
  };

  const handleApplyProfitPercent = (pct: number) => {
    setPricingMode('cost_plus');
    const safePct = Math.max(0, Number(pct) || 0);
    setProfitCost(Math.max(0, Math.round((builderProjectCost * safePct) / 100)));
  };

  const handleApplyReadyPresetInBuilder = (preset: ReadyCapacityPreset) => {
    const spec: QuotationSystemSpec = {
      mode: 'ready',
      readySystemName: preset.label,
      systemType: 'Hybrid',
      phaseType: preset.phase,
      panel: {
        brand: 'Jinko',
        power: preset.panelW,
        quantity: preset.panels,
        unitPrice: preset.panelPrice,
      },
      inverter: {
        brand: 'Deye',
        model: preset.inverter,
        powerKw: preset.kw,
        quantity: 1,
        unitPrice: preset.inverterPrice,
      },
      battery: {
        type: preset.batteryType,
        model: preset.batteryModel,
        quantity: preset.batteries,
        capacityPerBattery: 5,
        unitPrice: preset.batteryPrice,
      },
      bms: { quantity: preset.bms, unitPrice: BMS_SELL_PRICE_ILS },
      storageCabinet: { quantity: preset.cabinet, unitPrice: CABINET_SELL_PRICE_ILS },
    };

    const nextItems = buildEquipmentItemsFromSpec(spec);
    setSystemSpec(spec);
    setItems(nextItems);
    setSteelCost(preset.steel);
    setBreakersCost(preset.breakers);
    setExtraCosts(0);
    setProfitCost(preset.profit);
    setDiscountIls(0);
    setTaxMode('inclusive');
    setPricingMode('cost_plus');
    setBmsCountOverride('');
    setCabinetCountOverride('');
    setPhaseTypeOverride('');
    showToast(`تم تحميل باقة «${preset.label}» بالكامل (${formatMoney(preset.total)}).`);
  };

  const handleSaveQuotationInPlace = (asNewVersion = false, customReason?: string) => {
    const id = activeQuoteId || `qt-${Date.now()}`;
    const existing = activeQuoteId
      ? normalizedQuotations.find((q) => q.id === activeQuoteId)
      : undefined;

    if (!asNewVersion && existing && isQuotationLockedForDirectEdit(existing.status)) {
      showWarning(
        'هذا العرض معتمد أو محول لعقد — لا يُسمح بالكتابة فوقه مباشرة حفاظاً على السجل التجاري. اختر «حفظ كنسخة جديدة» أو «نسخ العرض».'
      );
      return;
    }

    const nextVer = asNewVersion && existing ? (existing.currentVersion || 1) + 1 : currentVersion || 1;
    const base = buildCurrentQuoteSnapshot(id, nextVer);
    if (asNewVersion && existing && isQuotationLockedForDirectEdit(existing.status)) {
      base.status = 'negotiation';
      setQuoteStatus('negotiation');
    }
    const reason =
      customReason?.trim() ||
      versionReasonInput.trim() ||
      (asNewVersion ? `تحديث وإنشاء النسخة V${nextVer}` : `تحديث الإصدار V${nextVer}`);

    const snap = buildQuotationVersionSnapshot(base, nextVer, actorName, reason);
    const existingVersions = existing?.versions ? [...existing.versions] : [];
    const idxVer = existingVersions.findIndex((v) => v.version === nextVer);
    const updatedVersions =
      idxVer >= 0
        ? existingVersions.map((v) => (v.version === nextVer ? snap : v))
        : [...existingVersions, snap];

    const updatedLogs = appendQuotationLog(existing?.activityLogs, {
      action: asNewVersion ? `إنشاء نسخة جديدة V${nextVer}` : existing ? 'تعديل عرض السعر' : 'إنشاء عرض سعر',
      details: `${reason} — الإجمالي: ${formatMoney(activeBuilderFinancials.finalTotal)}`,
      actor: actorName,
      newStatus: base.status,
      version: nextVer,
    });

    const finalRecord: SavedQuotation = {
      ...base,
      currentVersion: nextVer,
      versions: updatedVersions,
      activityLogs: updatedLogs,
    };

    setActiveQuoteId(id);
    setCurrentVersion(nextVer);
    setVersionReasonInput('');
    setBuilderMoreMenuOpen(false);
    onSaveQuotation(finalRecord);
    showToast(
      asNewVersion
        ? `تم حفظ النسخة الجديدة V${nextVer} من العرض ${finalRecord.quotationNumber}.`
        : `تم حفظ عرض السعر ${finalRecord.quotationNumber} (V${nextVer}).`
    );
  };

  const handleCreateNewVersionFromCard = (q: SavedQuotation, reasonText: string) => {
    const nextVer = (q.currentVersion || 1) + 1;
    const nowIso = new Date().toISOString();
    const nextQuote: SavedQuotation = {
      ...q,
      currentVersion: nextVer,
      status: normalizeQuotationStatus(q.status) === 'converted' ? 'negotiation' : normalizeQuotationStatus(q.status),
      updatedAt: nowIso,
    };
    const snap = buildQuotationVersionSnapshot(nextQuote, nextVer, actorName, reasonText);
    nextQuote.versions = [...(q.versions || []), snap];
    nextQuote.activityLogs = appendQuotationLog(q.activityLogs, {
      action: `إنشاء نسخة جديدة V${nextVer}`,
      details: reasonText || `تم إنشاء نسخة جديدة V${nextVer} من العرض`,
      actor: actorName,
      version: nextVer,
    });
    onSaveQuotation(nextQuote);
    setNewVersionTargetQuote(null);
    showToast(`تم إنشاء الإصدار V${nextVer} للعرض ${q.quotationNumber}.`);
  };

  const handleRestoreVersion = (q: SavedQuotation, targetVerNo: number) => {
    const foundVer = q.versions?.find((v) => v.version === targetVerNo);
    if (!foundVer) return;
    const nextVer = (q.currentVersion || 1) + 1;
    const nowIso = new Date().toISOString();
    const restored: SavedQuotation = {
      ...q,
      clientName: foundVer.customer.name,
      clientPhone: foundVer.customer.phone,
      clientAddress: foundVer.customer.location,
      clientEmail: foundVer.customer.email,
      projectName: foundVer.projectName,
      systemSpec: foundVer.system,
      pricing: foundVer.pricing,
      items: foundVer.items.map((it) => ({ ...it })),
      discount: foundVer.discount,
      taxMode: foundVer.taxMode,
      notes: sanitizeQuotationNotes(foundVer.notes),
      templateType: foundVer.templateType || q.templateType,
      preparedBy: foundVer.preparedBy || q.preparedBy,
      reviewedBy: foundVer.reviewedBy || q.reviewedBy,
      systemDescription: foundVer.systemDescription || q.systemDescription,
      showItemPrices: foundVer.showItemPrices ?? q.showItemPrices,
      isComparisonOffer: foundVer.isComparisonOffer ?? q.isComparisonOffer,
      comparisonOffers: foundVer.comparisonOffers ?? q.comparisonOffers,
      status: normalizeQuotationStatus(foundVer.status) === 'converted' ? 'negotiation' : normalizeQuotationStatus(foundVer.status),
      currentVersion: nextVer,
      updatedAt: nowIso,
    };
    const snap = buildQuotationVersionSnapshot(
      restored,
      nextVer,
      actorName,
      `استعادة النسخة V${targetVerNo} كنسخة نشطة V${nextVer}`
    );
    restored.versions = [...(q.versions || []), snap];
    restored.activityLogs = appendQuotationLog(q.activityLogs, {
      action: `استعادة نسخة قديمة (V${targetVerNo})`,
      details: `تمت استعادة مواصفات وتسعير V${targetVerNo} في الإصدار الجديد V${nextVer}`,
      actor: actorName,
      version: nextVer,
    });
    onSaveQuotation(restored);
    showToast(`تمت استعادة النسخة V${targetVerNo} إلى الإصدار النشط V${nextVer}.`);
  };

  const handleLoadQuotationIntoBuilder = (q: SavedQuotation) => {
    const split = splitLegacyServiceItems(q.items, q.pricing);
    let initialItems = split.equipmentItems;
    // If quote came purely from systemSpec with zero items yet, hydrate editable equipment items
    if (initialItems.length === 0 && q.systemSpec && !q.isComparisonOffer) {
      initialItems = buildEquipmentItemsFromSpec(q.systemSpec);
    }

    setActiveQuoteId(q.id);
    setQuotationNumber(q.quotationNumber);
    setQuoteDate(q.date);
    setValidityDays(q.validityDays || 15);
    setSelectedClientId(q.clientId || '');
    setClientName(q.clientName);
    setClientPhone(q.clientPhone);
    setClientAddress(q.clientAddress);
    setClientEmail(q.clientEmail || '');
    setProjectName(q.projectName);
    setQuoteStatus(normalizeQuotationStatus(q.status));
    setAssignedEngineer(q.assignedEngineer || actorName);
    setTaxMode(q.taxMode);
    setDiscountIls(q.discount || 0);
    setQuoteCurrency(q.currency || 'ILS');
    setQuoteExchangeRate(q.exchangeRate || QUOTATION_CURRENCY_META[q.currency || 'ILS'].defaultRate);
    setExtraCharges(q.extraCharges || { installation: 0, transport: 0, labor: 0, other: 0 });
    setPaymentTerms(q.paymentTerms || '50% دفعة مقدمة عند التوقيع و50% عند التوريد والتشغيل.');
    setDeliveryTerms(q.deliveryTerms || 'مدة التوريد والتركيب 5-7 أيام عمل من تاريخ الدفعة الأولى.');
    setWarrantyTerms(q.warrantyTerms || 'حسب كفالة المصنع والوكيل الموضحة في جدول المواصفات.');
    setNotes(sanitizeQuotationNotes(q.notes));
    setTemplateType(q.templateType || 'professional');
    setPreparedBy(q.preparedBy || q.assignedEngineer || settings.managers[0]?.name || 'مالك حريبات');
    setReviewedBy(q.reviewedBy || settings.managers[1]?.name || 'عزالدين بدارين');
    setCompanyPhone(q.companyPhone || '');
    setCompanyEmail(q.companyEmail || '');
    setCompanyWebsite(q.companyWebsite || 'https://rawafid-nu.vercel.app');
    setSystemDescription(q.systemDescription || '');
    setKwhTariffIls(
      q.kwhTariffIls || loadLocalEnergySettings().defaultKwhPrice || DEFAULT_KWH_TARIFF_ILS
    );
    setBmsCountOverride(
      typeof q.bmsCountOverride === 'number' ? String(q.bmsCountOverride) : ''
    );
    setCabinetCountOverride(
      typeof q.cabinetCountOverride === 'number' ? String(q.cabinetCountOverride) : ''
    );
    setPhaseTypeOverride(q.phaseTypeOverride || '');
    setShowItemPrices(Boolean(q.showItemPrices));
    setIsComparisonOffer(Boolean(q.isComparisonOffer));
    setComparisonOffers(q.comparisonOffers ? q.comparisonOffers.map((o) => ({ ...o })) : []);
    setItems(initialItems);
    setCurrentVersion(q.currentVersion || 1);
    setSystemSpec(q.systemSpec);
    setSteelCost(split.steelCost);
    setBreakersCost(split.breakersCost);
    setExtraCosts(split.extraCosts);
    setProfitCost(split.profitCost);
    setPricingMode(split.detectedPricingMode);
    setBuilderStep('components');
    setCatalogPickerOpen(false);
    setCustomFormOpen(false);
    setPendingDeleteItemIndex(null);
    setSwapItemIndex(null);
    setQuoteSubView('builder');
    setDrawerQuoteId(null);
    setOpenMenuQuoteId(null);
    showToast(`تم فتح العرض ${q.quotationNumber} (V${q.currentVersion || 1}) في المحرر.`);
  };

  const handleDuplicateQuotation = (q: SavedQuotation) => {
    const nowIso = new Date().toISOString();
    const newId = `qt-${Date.now()}`;
    const newNum = nextQuotationNumber;
    const copy: SavedQuotation = {
      ...q,
      id: newId,
      quotationNumber: newNum,
      date: nowIso.split('T')[0],
      status: 'draft',
      currentVersion: 1,
      isArchived: false,
      archivedAt: undefined,
      convertedContractId: undefined,
      convertedContractNumber: undefined,
      createdBy: actorName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    copy.versions = [
      buildQuotationVersionSnapshot(copy, 1, actorName, `نسخ من العرض ${q.quotationNumber}`),
    ];
    copy.activityLogs = [
      {
        id: `qlog-${Date.now()}`,
        action: 'نسخ عرض السعر',
        details: `تم نسخ هذا العرض من ${q.quotationNumber}`,
        actor: actorName,
        newStatus: 'draft',
        version: 1,
        timestampIso: nowIso,
      },
    ];
    onSaveQuotation(copy);
    setOpenMenuQuoteId(null);
    showToast(`تم نسخ عرض السعر (${q.clientName}) برقم جديد ${newNum}.`);
  };

  const handleTransitionStatus = (
    q: SavedQuotation,
    targetStatus: NormalizedQuotationStatus,
    strictDragValidation = false
  ) => {
    const currentStatus = normalizeQuotationStatus(q.status);
    if (currentStatus === targetStatus) return;

    if (strictDragValidation) {
      const check = validateQuotationTransition(currentStatus, targetStatus);
      if (!check.allowed) {
        showWarning(check.reason || 'هذا الانتقال غير مسموح.');
        return;
      }
    }

    const updatedLogs = appendQuotationLog(q.activityLogs, {
      action: 'تحديث حالة العرض',
      details: `نقل العرض من «${QUOTATION_STATUS_META[currentStatus].label}» إلى «${QUOTATION_STATUS_META[targetStatus].label}»`,
      actor: actorName,
      oldStatus: currentStatus,
      newStatus: targetStatus,
      version: q.currentVersion || 1,
    });

    const nowIso = new Date().toISOString();
    const updated: SavedQuotation = {
      ...q,
      status: targetStatus,
      ...(targetStatus === 'accepted'
        ? { approvedAt: q.approvedAt || nowIso, approvedBy: q.approvedBy || actorName }
        : {}),
      activityLogs: updatedLogs,
      updatedAt: nowIso,
    };
    onSaveQuotation(updated);
    if (activeQuoteId === q.id) setQuoteStatus(targetStatus);
    showToast(`تم تحديث حالة العرض ${q.quotationNumber} إلى «${QUOTATION_STATUS_META[targetStatus].label}».`);
  };

  const handleArchiveToggle = (q: SavedQuotation) => {
    const nextArch = !q.isArchived;
    const updated: SavedQuotation = {
      ...q,
      isArchived: nextArch,
      archivedAt: nextArch ? new Date().toISOString() : undefined,
      activityLogs: appendQuotationLog(q.activityLogs, {
        action: nextArch ? 'أرشفة العرض' : 'استعادة من الأرشيف',
        details: nextArch ? 'تم نقل عرض السعر إلى الأرشيف' : 'تمت استعادة عرض السعر للوحة النشطة',
        actor: actorName,
        version: q.currentVersion || 1,
      }),
      updatedAt: new Date().toISOString(),
    };
    onSaveQuotation(updated);
    setOpenMenuQuoteId(null);
    if (nextArch && drawerQuoteId === q.id) setDrawerQuoteId(null);
    showToast(nextArch ? `تمت أرشفة العرض ${q.quotationNumber}.` : `تمت استعادة العرض ${q.quotationNumber}.`);
  };

  const handleConvertSavedToContract = (q: SavedQuotation, versionNo?: number) => {
    if (!onConvertToContract) return;
    const convertGuard = canConvertQuotationToContract(q, savedContracts);
    if (!convertGuard.allowed) {
      showWarning(convertGuard.reason || 'لا يمكن تحويل عرض السعر هذا إلى عقد رسمي.');
      return;
    }
    const normStatus = normalizeQuotationStatus(q.status);
    const targetVer = versionNo || q.currentVersion || 1;
    const draft = buildContractDraftFromQuotation(q, vatRate, targetVer);
    const conversionResult = onConvertToContract(draft);

    const updated: SavedQuotation = {
      ...q,
      status: 'converted',
      ...(conversionResult?.contractId ? { convertedContractId: conversionResult.contractId } : {}),
      ...(conversionResult?.contractNumber
        ? { convertedContractNumber: conversionResult.contractNumber }
        : {}),
      activityLogs: appendQuotationLog(q.activityLogs, {
        action: 'تحويل إلى عقد رسمي',
        details: `تم تحويل الإصدار V${targetVer} إلى عقد رسمي${
          conversionResult?.contractNumber ? ` رقم ${conversionResult.contractNumber}` : ''
        } بقيمة ${formatMoney(draft.totalAmountIls)}`,
        actor: actorName,
        oldStatus: normStatus,
        newStatus: 'converted',
        version: targetVer,
      }),
      updatedAt: new Date().toISOString(),
    };
    onSaveQuotation(updated);
    if (activeQuoteId === q.id) setQuoteStatus('converted');
    setDrawerQuoteId(null);
    setCompareQuoteId(null);
    setOpenMenuQuoteId(null);
    setPendingConvertQuote(null);
  };

  const handleNewBlankQuotation = (mode: 'single' | 'comparison' = 'single') => {
    setActiveQuoteId('');
    setQuotationNumber(nextQuotationNumber);
    setQuoteDate(new Date().toISOString().split('T')[0]);
    setValidityDays(15);
    setSelectedClientId('');
    setClientName('');
    setClientPhone('');
    setClientAddress('');
    setClientEmail('');
    setProjectName('');
    setQuoteStatus('draft');
    setAssignedEngineer(settings.managers[0]?.name || actorName);
    setTaxMode('inclusive');
    setDiscountIls(0);
    setQuoteCurrency('ILS');
    setQuoteExchangeRate(1);
    setExtraCharges({ installation: 0, transport: 0, labor: 0, other: 0 });
    setPaymentTerms('50% دفعة مقدمة عند التوقيع و50% عند التوريد والتشغيل.');
    setDeliveryTerms('مدة التوريد والتركيب 5-7 أيام عمل من تاريخ الدفعة الأولى.');
    setWarrantyTerms('حسب كفالة المصنع والوكيل الموضحة في جدول المواصفات.');
    setNotes(DEFAULT_QUOTATION_NOTES);
    setTemplateType('professional');
    setPreparedBy(settings.managers[0]?.name || 'مالك حريبات');
    setReviewedBy(settings.managers[1]?.name || 'عزالدين بدارين');
    setCompanyPhone('');
    setCompanyEmail('');
    setCompanyWebsite('https://rawafid-nu.vercel.app');
    setSystemDescription('');
    setKwhTariffIls(loadLocalEnergySettings().defaultKwhPrice || DEFAULT_KWH_TARIFF_ILS);
    setBmsCountOverride('');
    setCabinetCountOverride('');
    setPhaseTypeOverride('');
    setShowItemPrices(false);
    setIsComparisonOffer(mode === 'comparison');
    setComparisonOffers([]);
    setItems([]);
    setCurrentVersion(1);
    setSystemSpec(undefined);
    setSteelCost(0);
    setBreakersCost(0);
    setExtraCosts(0);
    setProfitCost(3000);
    setPricingMode('sell_prices');
    setBuilderStep('customer');
    setCatalogPickerOpen(false);
    setCustomFormOpen(false);
    setPendingDeleteItemIndex(null);
    setSwapItemIndex(null);
    setNewQuotePromptOpen(false);
    setQuoteSubView('builder');
    showToast(
      mode === 'comparison'
        ? 'تم فتح محرر عرض مقارنة عدة أنظمة للعميل.'
        : 'تم فتح محرر عرض سعر جديد.'
    );
  };

  // =========================================================================
  // COMPARISON MODE HANDLERS (100% live kWh / savings / discount syncing)
  // =========================================================================
  const handleAddCurrentBuilderSystemAsOffer = () => {
    const capKw = computeSolarArrayKwp(
      currentSystemSummary.panelCount,
      currentSystemSummary.panelPower,
      currentSystemSummary.totalKwp || currentSystemSummary.inverterPowerKw || 10
    );
    const batKwh = currentSystemSummary.totalBatteryKwh || 0;
    const batLabel =
      batKwh > 0
        ? `${currentSystemSummary.batteryCount > 0 ? `${currentSystemSummary.batteryCount} بطارية · ` : ''}${batKwh} kWh`
        : 'بدون بطاريات';
    const nextIdx = comparisonOffers.length + 1;
    const monthlyKwh = estimateMonthlyKwhFromPanels(
      currentSystemSummary.panelCount,
      currentSystemSummary.panelPower,
      capKw
    );
    const tariff = kwhTariffIls > 0 ? kwhTariffIls : DEFAULT_KWH_TARIFF_ILS;
    setIsComparisonOffer(true);
    setComparisonOffers((prev) => [
      ...prev,
      {
        id: `cmp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        label: `الخيار ${nextIdx}`,
        title: `منظومة ${capKw}kWp${batKwh > 0 ? ` · تخزين ${batKwh} kWh` : ''}`,
        systemType: (currentSystemSummary.systemType as 'On-Grid' | 'Hybrid' | 'Off-Grid') || 'Hybrid',
        phaseType: (currentSystemSummary.phaseType as '1-Phase' | '3-Phase') || '3-Phase',
        capacityKw: capKw,
        panelCount: currentSystemSummary.panelCount,
        panelPowerW: currentSystemSummary.panelPower || 620,
        panelBrand: currentSystemSummary.panelLabel || 'Jinko',
        inverterLabel: currentSystemSummary.inverterLabel || `${currentSystemSummary.inverterPowerKw || capKw}kW`,
        batterySummary: batLabel,
        batteryKwh: batKwh,
        bmsCount: currentSystemSummary.bmsCount,
        cabinetCount: currentSystemSummary.cabinetCount,
        warrantySummary: '12/25 سنة للألواح · 5 سنوات للانفيرتر والبطاريات',
        expectedMonthlyKwh: monthlyKwh,
        expectedMonthlySavingsIls: Math.round(monthlyKwh * tariff),
        finalPriceIls: Math.max(0, Math.round(activeBuilderFinancials.finalTotal)),
        isRecommended: nextIdx === 1,
      },
    ]);
    showToast(`تمت إضافة النظام الحالي كـ «الخيار ${nextIdx}» في المقارنة.`);
  };

  const handleAddPresetAsComparisonOffer = (preset: ReadyCapacityPreset) => {
    const capKw = computeSolarArrayKwp(preset.panels, preset.panelW, preset.kw);
    const batKwh = preset.batteries * 5 + preset.cabinet * 16;
    const monthlyKwh = estimateMonthlyKwhFromPanels(preset.panels, preset.panelW, preset.kw);
    const tariff = kwhTariffIls > 0 ? kwhTariffIls : DEFAULT_KWH_TARIFF_ILS;
    const nextIdx = comparisonOffers.length + 1;
    setIsComparisonOffer(true);
    setComparisonOffers((prev) => [
      ...prev,
      {
        id: `cmp-${Date.now()}-${preset.kw}-${prev.length}`,
        label: `الخيار ${nextIdx}`,
        title: `${preset.label}${batKwh > 0 ? ` · تخزين ${batKwh} kWh` : ''}`,
        systemType: 'Hybrid',
        phaseType: preset.phase,
        capacityKw: capKw,
        panelCount: preset.panels,
        panelPowerW: preset.panelW,
        panelBrand: 'Jinko',
        inverterLabel: `Deye ${preset.inverter}`,
        batterySummary: preset.batteryModel,
        batteryKwh: batKwh,
        bmsCount: preset.bms,
        cabinetCount: preset.cabinet,
        warrantySummary: '12/25 سنة للألواح · 5 سنوات للانفيرتر والبطاريات',
        expectedMonthlyKwh: monthlyKwh,
        expectedMonthlySavingsIls: Math.round(monthlyKwh * tariff),
        finalPriceIls: preset.total,
        isRecommended: prev.length === 0,
      },
    ]);
  };

  const handleAddBlankComparisonOffer = () => {
    const nextIdx = comparisonOffers.length + 1;
    const tariff = kwhTariffIls > 0 ? kwhTariffIls : DEFAULT_KWH_TARIFF_ILS;
    const defaultPanels = 16;
    const defaultPanelW = 620;
    const capKw = computeSolarArrayKwp(defaultPanels, defaultPanelW, 10);
    const monthlyKwh = estimateMonthlyKwhFromPanels(defaultPanels, defaultPanelW, 10);
    setIsComparisonOffer(true);
    setComparisonOffers((prev) => [
      ...prev,
      {
        id: `cmp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        label: `الخيار ${nextIdx}`,
        title: `منظومة شمسية ${capKw}kWp`,
        systemType: 'Hybrid',
        phaseType: '1-Phase',
        capacityKw: capKw,
        panelCount: defaultPanels,
        panelPowerW: defaultPanelW,
        panelBrand: 'Jinko',
        inverterLabel: 'Deye 10kW Hybrid',
        batterySummary: '10 kWh ليثيوم',
        batteryKwh: 10,
        warrantySummary: '12/25 سنة للألواح · 5 سنوات للانفيرتر والبطاريات',
        expectedMonthlyKwh: monthlyKwh,
        expectedMonthlySavingsIls: Math.round(monthlyKwh * tariff),
        finalPriceIls: 25000,
        isRecommended: nextIdx === 1,
      },
    ]);
  };

  const handleAddSolarCatalogAsComparisonOffer = () => {
    const sys = solarSystems.find((s) => s.id === comparisonCatalogPickId);
    if (!sys) return;
    const invKw = Number(sys.capacityKW) || 10;
    const estPanels = Math.max(2, Math.round((invKw * 1000) / 620));
    const capKw = computeSolarArrayKwp(estPanels, 620, invKw);
    const batText = sys.components.find((c) => /بطاري|kwh|تخزين|battery/i.test(c)) || 'حسب الباقة';
    const kwhMatch = batText.match(/(\d+(?:\.\d+)?)\s*kwh/i);
    const batKwh = kwhMatch ? Number(kwhMatch[1]) : 10;
    const monthlyKwh = estimateMonthlyKwhFromPanels(estPanels, 620, invKw);
    const tariff = kwhTariffIls > 0 ? kwhTariffIls : DEFAULT_KWH_TARIFF_ILS;
    const nextIdx = comparisonOffers.length + 1;

    setIsComparisonOffer(true);
    setComparisonOffers((prev) => [
      ...prev,
      {
        id: `cmp-${Date.now()}-${sys.id}`,
        label: `الخيار ${nextIdx}`,
        title: sys.name,
        systemType: 'Hybrid',
        phaseType: invKw >= 20 ? '3-Phase' : '1-Phase',
        capacityKw: capKw,
        panelCount: estPanels,
        panelPowerW: 620,
        panelBrand: 'Jinko',
        inverterLabel: sys.components.find((c) => /انفيرتر|عاكس|deye|inverter/i.test(c)) || `Deye ${invKw}kW`,
        batterySummary: batText,
        batteryKwh: batKwh,
        warrantySummary: '12/25 سنة للألواح · 5 سنوات للانفيرتر والبطاريات',
        expectedMonthlyKwh: monthlyKwh,
        expectedMonthlySavingsIls: Math.round(monthlyKwh * tariff),
        finalPriceIls: Math.max(0, Number(sys.price) || 0),
        isRecommended: nextIdx === 1,
      },
    ]);
    setComparisonCatalogPickId('');
    showToast(`تمت إضافة باقة «${sys.name}» إلى جدول المقارنة.`);
  };

  const handleUpdateBuilderComparisonOffer = (
    idx: number,
    patch: Partial<QuotationComparisonOffer>
  ) => {
    const tariff = kwhTariffIls > 0 ? kwhTariffIls : DEFAULT_KWH_TARIFF_ILS;
    setComparisonOffers((prev) =>
      prev.map((o, i) => {
        if (patch.isRecommended) {
          return i === idx ? { ...o, ...patch, isRecommended: true } : { ...o, isRecommended: false };
        }
        if (i !== idx) return o;
        const merged = { ...o, ...patch };
        // Production MUST be computed strictly from Solar Panel DC Array Power (panelCount * panelPowerW),
        // falling back to manual capacityKw only when panelCount === 0.
        const arrayKwp = computeSolarArrayKwp(
          merged.panelCount,
          merged.panelPowerW,
          merged.capacityKw
        );
        merged.capacityKw = arrayKwp;
        const mKwh = estimateMonthlyKwhFromPanels(
          merged.panelCount,
          merged.panelPowerW,
          merged.capacityKw
        );
        merged.expectedMonthlyKwh = mKwh;
        merged.expectedMonthlySavingsIls = Math.round(mKwh * tariff);
        return merged;
      })
    );
  };

  const handleMoveComparisonOffer = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= comparisonOffers.length) return;
    setComparisonOffers((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleCloneComparisonOffer = (idx: number) => {
    const source = comparisonOffers[idx];
    if (!source) return;
    setComparisonOffers((prev) => [
      ...prev,
      {
        ...source,
        id: `cmp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        label: `الخيار ${prev.length + 1}`,
        isRecommended: false,
      },
    ]);
  };

  const handleConfirmDeleteQuotation = () => {
    if (!pendingDeleteQuote) return;
    const deletedId = pendingDeleteQuote.id;
    onDeleteQuotation(deletedId);
    if (activeQuoteId === deletedId) setActiveQuoteId('');
    if (drawerQuoteId === deletedId) setDrawerQuoteId(null);
    if (compareQuoteId === deletedId) setCompareQuoteId(null);
    setPendingDeleteQuote(null);
    showToast('تم حذف عرض السعر نهائياً.');
  };

  const handleImportSolarSystem = () => {
    const sys = solarSystems.find((s) => s.id === selectedSystemId);
    if (!sys) return;
    setProjectName((prev) => prev.trim() || `${sys.name} (${sys.capacityKW} kW)`);
    const price = Number(sys.price) || 0;
    setItems((prev) => [
      ...prev,
      {
        productId: `sys-${sys.id}`,
        name: `${sys.name} — ${sys.capacityKW} kW (${sys.components.slice(0, 3).join(' + ')})`,
        qty: 1,
        price,
        costPriceSnapshot: Math.round(price * 0.78),
        sellingPriceSnapshot: price,
      },
    ]);
    setSelectedSystemId('');
    showToast(`تمت إضافة منظومة "${sys.name}" إلى بنود عرض السعر.`);
  };

  const inferWarrantyForProduct = (prod: Product): string => {
    if (prod.category === 'panels') return '12 سنة مصنعية + 25 سنة كفالة إنتاج';
    if (prod.category === 'inverters') return '5 سنوات على الانفيرتر';
    if (prod.category === 'batteries') return '5 سنوات للبطارية';
    if (prod.category === 'mounting') return '5 سنوات ضد التآكل';
    if (prod.category === 'breakers' || prod.category === 'cables') return '5 سنوات استبدال';
    return 'حسب مواصفات الوكيل';
  };

  const getStatusForProduct = (prod: Product): QuotationItem['status'] => {
    const avail = getProductAvailability(prod, reservedByProductId);
    if (avail.availableQty <= 0) return 'out_of_stock';
    if (avail.availableQty <= 20) return 'low_stock';
    return 'selected';
  };

  const handleAddProductFromPicker = (prod: Product, qtyToAdd: number) => {
    const avail = getProductAvailability(prod, reservedByProductId);
    const qtySafe = Math.max(1, Math.floor(Number(qtyToAdd) || 1));
    const existingQty = selectedQtyByProductId[prod.id] || 0;
    if (avail.availableQty <= 0 || existingQty + qtySafe > avail.availableQty) {
      showWarning('الكمية المطلوبة أكبر من الكمية المتوفرة بالمستودع.');
      return;
    }

    const costSnapshot = Number(prod.costPrice || prod.supplierPrice || 0);
    const sellingSnapshot = Number(prod.sellingPrice || 0);
    const existingIndex = items.findIndex((i) => i.productId === prod.id);
    if (existingIndex >= 0) {
      const updated = [...items];
      updated[existingIndex] = {
        ...updated[existingIndex],
        qty: updated[existingIndex].qty + qtySafe,
        status: 'modified',
        costPriceSnapshot: updated[existingIndex].costPriceSnapshot ?? costSnapshot,
        sellingPriceSnapshot: updated[existingIndex].sellingPriceSnapshot ?? sellingSnapshot,
      };
      setItems(updated);
    } else {
      setItems((prev) => [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.brand ? `${prod.brand} - ${prod.name}` : prod.name,
          description: prod.specs || (prod.model ? `موديل ${prod.model}` : ''),
          specs: prod.specs,
          unit: prod.unit || 'قطعة',
          warranty: prod.warranty || inferWarrantyForProduct(prod),
          qty: qtySafe,
          price: sellingSnapshot,
          discountPercent: prod.defaultDiscountPercent || 0,
          costPriceSnapshot: costSnapshot,
          sellingPriceSnapshot: sellingSnapshot,
          status: getStatusForProduct(prod),
          category: prod.category,
          brand: prod.brand,
          model: prod.model,
        },
      ]);
    }
    showToast(`تمت إضافة ${prod.name} (الكمية: ${qtySafe}) إلى عرض السعر.`);
  };

  const handleSwapItemProduct = (idx: number, newProductId: string) => {
    const prod = products.find((p) => p.id === newProductId);
    if (!prod) return;
    const avail = getProductAvailability(prod, reservedByProductId);
    const currentItem = items[idx];
    if (!currentItem) return;
    const targetQty = Math.max(1, Number(currentItem.qty) || 1);
    const otherQtyForProd = items.reduce(
      (s, it, i) => (i !== idx && it.productId === prod.id ? s + (Number(it.qty) || 0) : s),
      0
    );
    if (avail.availableQty <= 0 || otherQtyForProd + targetQty > avail.availableQty) {
      showWarning('الكمية المطلوبة أكبر من الكمية المتوفرة بالمستودع.');
      return;
    }

    const costSnapshot = Number(prod.costPrice || prod.supplierPrice || 0);
    const sellingSnapshot = Number(prod.sellingPrice || 0);
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx
          ? {
              ...it,
              productId: prod.id,
              sku: prod.sku,
              name: prod.brand ? `${prod.brand} - ${prod.name}` : prod.name,
              description: prod.specs || (prod.model ? `موديل ${prod.model}` : ''),
              specs: prod.specs,
              unit: prod.unit || 'قطعة',
              warranty: prod.warranty || inferWarrantyForProduct(prod),
              price: sellingSnapshot,
              discountPercent: prod.defaultDiscountPercent || 0,
              costPriceSnapshot: costSnapshot,
              sellingPriceSnapshot: sellingSnapshot,
              status: 'modified',
              category: prod.category,
              brand: prod.brand,
              model: prod.model,
            }
          : it
      )
    );
    setSwapItemIndex(null);
    showToast(`تم تبديل الصنف إلى ${prod.name}.`);
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    const priceIls = convertToIls(Math.max(0, Number(customPriceDisplay) || 0));
    const costIls = convertToIls(Math.max(0, Number(customCostDisplay) || 0));
    setItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        name: trimmed,
        description: customDescription.trim() || undefined,
        unit: customUnit.trim() || 'قطعة',
        warranty: customWarranty.trim() || 'حسب المواصفات المعتمدة',
        qty: Math.max(1, Number(customQty) || 1),
        price: priceIls,
        costPriceSnapshot: costIls > 0 ? costIls : Math.round(priceIls * 0.78),
        sellingPriceSnapshot: priceIls,
        status: 'selected',
        isCustom: true,
      },
    ]);
    setCustomName('');
    setCustomDescription('');
    setCustomUnit('قطعة');
    setCustomWarranty('حسب مواصفات الوكيل');
    setCustomQty(1);
    setCustomFormOpen(false);
    showToast(`تمت إضافة البند «${trimmed}».`);
  };

  const handleUpdateItem = (idx: number, patch: Partial<QuotationItem>) => {
    const target = items[idx];
    if (!target) return;
    if (typeof patch.qty === 'number') {
      const nextQty = Math.max(1, Math.floor(patch.qty) || 1);
      const linkedProd = products.find((p) => p.id === target.productId);
      if (linkedProd) {
        const avail = getProductAvailability(linkedProd, reservedByProductId);
        const otherQty = items.reduce(
          (s, it, i) => (i !== idx && it.productId === linkedProd.id ? s + (Number(it.qty) || 0) : s),
          0
        );
        if (otherQty + nextQty > avail.availableQty) {
          showWarning('الكمية المطلوبة أكبر من الكمية المتوفرة بالمستودع.');
          return;
        }
      }
      patch = { ...patch, qty: nextQty, status: 'modified' };
    } else if (
      typeof patch.price === 'number' ||
      typeof patch.costPriceSnapshot === 'number' ||
      typeof patch.name === 'string'
    ) {
      patch = { ...patch, status: 'modified' };
    }
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
    setPendingDeleteItemIndex(null);
    if (swapItemIndex === index) setSwapItemIndex(null);
  };

  const handleMoveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const buildQuotationWaTextFor = (q: SavedQuotation) => {
    if (q.isComparisonOffer && q.comparisonOffers && q.comparisonOffers.length > 0) {
      const offerLines = q.comparisonOffers
        .map((o, idx) => {
          const rec = o.isRecommended ? ' ⭐ (الموصى به)' : '';
          const storage = o.batteryKwh > 0 ? `تخزين ${o.batteryKwh} kWh` : 'بدون بطاريات';
          return [
            `${idx + 1}. *${o.label}: ${o.title}*${rec}`,
            `   • القدرة: ${o.capacityKw} kWp (${o.panelCount} لوح) · ${storage}`,
            `   • الانفيرتر: ${o.inverterLabel}`,
            `   • *السعر النهائي: ${formatMoney(o.finalPriceIls)}*`,
          ].join('\n');
        })
        .join('\n\n');

      return [
        `*${settings.companyNameAr}* — عرض مقارنة أنظمة (${q.quotationNumber} · V${q.currentVersion || 1})`,
        `إلى السادة: ${q.clientName}`,
        q.clientPhone ? `هاتف: ${q.clientPhone}` : '',
        q.clientAddress ? `الموقع: ${q.clientAddress}` : '',
        q.projectName ? `المشروع: ${q.projectName}` : '',
        `---`,
        offerLines,
        `---`,
        `صالح لمدة ${q.validityDays} يوماً من تاريخ ${q.date}`,
      ]
        .filter(Boolean)
        .join('\n');
    }

    const sum = summarizeQuotationSystem(q, products, vatRate);
    const showPrices = Boolean(q.showItemPrices);
    const beforeDiscountPrice = resolveQuotationFinancials(
      { ...q, discount: 0 },
      vatRate
    ).finalTotal;
    const effectiveDiscount = Math.max(0, Math.round(beforeDiscountPrice - sum.finalPrice));
    const lines = q.items
      .map((it, idx) =>
        showPrices
          ? `${idx + 1}. ${it.name} — الكمية: ${it.qty} × ${formatMoney(it.price)}`
          : `${idx + 1}. ${it.name} — الكمية: ${it.qty}${it.warranty ? ` (الكفالة: ${it.warranty})` : ''}`
      )
      .join('\n');
    return [
      `*${settings.companyNameAr}* — عرض سعر (${q.quotationNumber} · V${q.currentVersion || 1})`,
      `إلى السادة: ${q.clientName}`,
      q.clientPhone ? `هاتف: ${q.clientPhone}` : '',
      q.clientAddress ? `الموقع: ${q.clientAddress}` : '',
      q.projectName ? `المشروع: ${q.projectName}` : '',
      `---`,
      lines,
      `---`,
      effectiveDiscount > 0 ? `السعر قبل الخصم: ${formatMoney(beforeDiscountPrice)}` : '',
      effectiveDiscount > 0 ? `الخصم: -${formatMoney(effectiveDiscount)}` : '',
      effectiveDiscount > 0
        ? `*السعر النهائي: ${formatMoney(sum.finalPrice)}*`
        : `*المجموع النهائي المطلوب: ${formatMoney(sum.finalPrice)}*`,
      `صالح لمدة ${q.validityDays} يوماً من تاريخ ${q.date}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const buildMailtoUrlFor = (q: SavedQuotation) => {
    const subject = encodeURIComponent(
      `عرض سعر (${q.quotationNumber} V${q.currentVersion || 1}) — ${settings.companyNameAr}`
    );
    const body = encodeURIComponent(buildQuotationWaTextFor(q).replace(/\*/g, ''));
    const toEmail = q.clientEmail ? encodeURIComponent(q.clientEmail) : '';
    return `mailto:${toEmail}?subject=${subject}&body=${body}`;
  };

  const handleExportQuotationPdf = async (q: SavedQuotation) => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfRenderQuote(q);
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 140)));
    try {
      const safeName = (q.clientName || q.quotationNumber || 'quotation').replace(
        /[^\u0600-\u06FFa-zA-Z0-9_-]+/g,
        '_'
      );
      await exportA4PagesToPdf(
        pdfExportRef.current,
        `عرض_سعر_${q.quotationNumber}_V${q.currentVersion || 1}_${safeName}.pdf`,
        { pageSelector: '.official-a4-page' }
      );
      showToast(`تم تصدير PDF لعرض السعر ${q.quotationNumber} (V${q.currentVersion || 1}).`);
    } catch (err) {
      showWarning(err instanceof Error ? err.message : 'تعذر تصدير عرض السعر كملف PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrintQuotation = (q: SavedQuotation) => {
    setPrintRenderQuote(q);
    requestAnimationFrame(() => {
      setTimeout(() => window.print(), 120);
    });
  };

  const activePdfQuote = pdfRenderQuote || previewModalQuote || buildCurrentQuoteSnapshot();
  const activePrintQuote = printRenderQuote || previewModalQuote || buildCurrentQuoteSnapshot();

  const marginToneClass =
    builderProfitMargin >= 15
      ? 'text-emerald-400'
      : builderProfitMargin >= 5
        ? 'text-amber-400'
        : 'text-rose-400';

  return (
    <div
      className="space-y-4"
      onClick={() => {
        if (openMenuQuoteId) setOpenMenuQuoteId(null);
        if (builderMoreMenuOpen) setBuilderMoreMenuOpen(false);
      }}
    >
      {/* Top KPI Strip (Shown on Kanban / Cards / Archive, hidden inside focused Builder Studio) */}
      {quoteSubView !== 'builder' && (
        <div className="no-print grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] text-slate-400">إجمالي العروض</div>
            <div className="text-2xl font-black font-mono tabular-nums text-white mt-1">
              {dashboardKpis.totalCount}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] text-amber-300">قيد التفاوض</div>
            <div className="text-2xl font-black font-mono tabular-nums text-amber-400 mt-1">
              {dashboardKpis.negotiationCount}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] text-emerald-300">مقبولة</div>
            <div className="text-2xl font-black font-mono tabular-nums text-emerald-400 mt-1">
              {dashboardKpis.acceptedCount}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] text-rose-300">مرفوضة</div>
            <div className="text-2xl font-black font-mono tabular-nums text-rose-400 mt-1">
              {dashboardKpis.rejectedCount}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] text-slate-300">إجمالي قيمة العروض</div>
            <div className="text-lg font-black font-mono tabular-nums text-amber-400 mt-1 truncate">
              {formatMoney(dashboardKpis.totalValueIls)}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] text-sky-300">
              محوّلة لعقود ({dashboardKpis.convertedCount})
            </div>
            <div className="text-lg font-black font-mono tabular-nums text-sky-400 mt-1 truncate">
              {formatMoney(dashboardKpis.convertedValueIls)}
            </div>
          </div>
        </div>
      )}

      {/* Main Header & Sub-Navigation */}
      <div className="no-print bg-slate-900 p-4 rounded-2xl border border-slate-800 space-y-3">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-400 shrink-0" />
              <span>إدارة عروض الأسعار</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              جهّز عرض سعر لنظام واحد أو مقارنة أنظمة خلال ثوانٍ، مع تحديث فوري للتسعير والأرباح وملف PDF الرسمي.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <Zap className="w-4 h-4" />
              <span>عرض سريع (30 ثانية)</span>
            </button>
            <button
              type="button"
              onClick={() => setNewQuotePromptOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4 text-amber-400" />
              <span>إنشاء بالمحرر</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs + Board Filters */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-slate-800">
          <div className="inline-flex flex-wrap bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1 w-fit">
            <button
              type="button"
              onClick={() => setQuoteSubView('kanban')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                quoteSubView === 'kanban'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>لوحة المتابعة ({dashboardKpis.totalCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setQuoteSubView('cards')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                quoteSubView === 'cards'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>البطاقات</span>
            </button>
            <button
              type="button"
              onClick={() => setQuoteSubView('builder')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                quoteSubView === 'builder'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                استوديو المحرر {activeQuoteId ? `(${quotationNumber} · V${currentVersion})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setQuoteSubView('archive')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                quoteSubView === 'archive'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>الأرشيف ({dashboardKpis.archivedCount})</span>
            </button>
          </div>

          {quoteSubView !== 'builder' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={savedSearch}
                  onChange={(e) => setSavedSearch(e.target.value)}
                  placeholder="بحث بالاسم، الهاتف، الموقع، الرقم..."
                  className="w-full min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              {quoteSubView === 'cards' && (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | NormalizedQuotationStatus)}
                  className="min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                >
                  <option value="all">كل الحالات</option>
                  {KANBAN_COLUMNS.map((st) => (
                    <option key={st} value={st}>
                      {QUOTATION_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
                className="min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
              >
                <option value="all">كل التواريخ</option>
                <option value="today">اليوم</option>
                <option value="7d">آخر 7 أيام</option>
                <option value="30d">آخر 30 يوماً</option>
              </select>

              <select
                value={engineerFilter}
                onChange={(e) => setEngineerFilter(e.target.value)}
                className="min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
              >
                <option value="all">كل المهندسين</option>
                {availableEngineers.map((eng) => (
                  <option key={eng} value={eng}>
                    {eng}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {shareToast && (
        <div className="no-print px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{shareToast}</span>
        </div>
      )}

      {transitionWarning && (
        <div className="no-print px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{transitionWarning}</span>
        </div>
      )}

      {/* VIEW 1: KANBAN BOARD */}
      {quoteSubView === 'kanban' && (
        <div className="no-print overflow-x-auto pb-3">
          <div className="grid grid-flow-col auto-cols-[minmax(285px,1fr)] gap-3 min-w-full">
            {KANBAN_COLUMNS.map((colKey) => {
              const meta = QUOTATION_STATUS_META[colKey];
              const colQuotes = filteredQuotations.filter(
                (q) => getEffectiveQuotationStatus(q) === colKey
              );
              const colSum = colQuotes.reduce(
                (s, q) => s + summarizeQuotationSystem(q, products, vatRate).finalPrice,
                0
              );
              const isDropActive = dragOverCol === colKey;

              return (
                <div
                  key={colKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverCol !== colKey) setDragOverCol(colKey);
                  }}
                  onDragLeave={() => {
                    if (dragOverCol === colKey) setDragOverCol(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverCol(null);
                    const qId = draggingQuoteId || e.dataTransfer.getData('text/plain');
                    setDraggingQuoteId(null);
                    const dragged = normalizedQuotations.find((x) => x.id === qId);
                    if (dragged) {
                      handleTransitionStatus(dragged, colKey, true);
                    }
                  }}
                  className={`rounded-2xl border bg-slate-900/90 flex flex-col max-h-[75vh] transition ${
                    isDropActive ? 'border-amber-500 ring-2 ring-amber-500/30' : 'border-slate-800'
                  }`}
                >
                  <div className={`p-3 border-b rounded-t-2xl ${meta.columnHeaderClass}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-xs">{meta.label}</span>
                      <span className="font-mono text-xs font-black tabular-nums px-2 py-0.5 rounded-md bg-slate-950/60 border border-slate-800">
                        {colQuotes.length}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums opacity-85 mt-1">
                      {formatMoney(colSum)}
                    </div>
                  </div>

                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {colQuotes.length === 0 ? (
                      <div className="text-center py-8 px-2 text-[11px] text-slate-500 border border-dashed border-slate-800 rounded-xl">
                        اسحب بطاقة إلى هنا أو أنشئ عرضاً جديداً
                      </div>
                    ) : (
                      colQuotes.map((sq) => {
                        const sys = summarizeQuotationSystem(sq, products, vatRate);
                        const verNo = sq.currentVersion || 1;
                        const menuOpen = openMenuQuoteId === sq.id;

                        return (
                          <div
                            key={sq.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggingQuoteId(sq.id);
                              e.dataTransfer.setData('text/plain', sq.id);
                            }}
                            onDragEnd={() => {
                              setDraggingQuoteId(null);
                              setDragOverCol(null);
                            }}
                            onClick={() => setDrawerQuoteId(sq.id)}
                            className={`relative p-3.5 rounded-xl border bg-slate-950/90 hover:border-amber-500/50 cursor-pointer space-y-2.5 transition ${
                              draggingQuoteId === sq.id
                                ? 'opacity-50 border-amber-500'
                                : 'border-slate-800'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[11px] text-slate-400 font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-amber-400">{sq.quotationNumber}</span>
                                  <span>·</span>
                                  <span>V{verNo}</span>
                                  {sq.isComparisonOffer && (sq.comparisonOffers?.length || 0) > 0 && (
                                    <>
                                      <span>·</span>
                                      <span className="font-sans font-bold text-amber-300">
                                        مقارنة ({sq.comparisonOffers?.length})
                                      </span>
                                    </>
                                  )}
                                </div>
                                <h4 className="font-black text-white text-sm truncate mt-1">
                                  {sq.clientName}
                                </h4>
                              </div>

                              <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  aria-label="المزيد من الإجراءات"
                                  onClick={() => setOpenMenuQuoteId(menuOpen ? null : sq.id)}
                                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>
                                {menuOpen && (
                                  <div className="absolute left-0 top-8 z-30 w-44 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 text-xs space-y-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuQuoteId(null);
                                        setPreviewModalQuote(sq);
                                      }}
                                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-sky-300 flex items-center gap-2"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>معاينة التقرير الرسمي</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleLoadQuotationIntoBuilder(sq)}
                                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-amber-300 font-bold flex items-center gap-2"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>فتح في المحرر</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuQuoteId(null);
                                        handlePrintQuotation(sq);
                                      }}
                                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2"
                                    >
                                      <Printer className="w-3.5 h-3.5 text-amber-400" />
                                      <span>طباعة مباشرة</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuQuoteId(null);
                                        setNewVersionTargetQuote(sq);
                                        setNewVersionReason('تعديل بعد التفاوض مع العميل');
                                      }}
                                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-indigo-300 flex items-center gap-2"
                                    >
                                      <PlusCircle className="w-3.5 h-3.5" />
                                      <span>نسخة جديدة V{verNo + 1}</span>
                                    </button>
                                    {(sq.versions?.length || 0) >= 2 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuQuoteId(null);
                                          setCompareQuoteId(sq.id);
                                        }}
                                        className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-sky-300 flex items-center gap-2"
                                      >
                                        <GitCompare className="w-3.5 h-3.5" />
                                        <span>مقارنة النسخ</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleDuplicateQuotation(sq)}
                                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-teal-300 flex items-center gap-2"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>نسخ عرض السعر</span>
                                    </button>
                                    {onConvertToContract && (
                                      <button
                                        type="button"
                                        disabled={normalizeQuotationStatus(sq.status) !== 'accepted'}
                                        onClick={() => {
                                          setOpenMenuQuoteId(null);
                                          if (normalizeQuotationStatus(sq.status) === 'accepted') {
                                            setPendingConvertQuote({ quote: sq });
                                          } else {
                                            showWarning('يجب تغيير حالة العرض إلى «مقبول» قبل التحويل إلى عقد رسمي.');
                                          }
                                        }}
                                        className={`w-full text-right px-2.5 py-1.5 rounded-lg flex items-center gap-2 ${
                                          normalizeQuotationStatus(sq.status) === 'accepted'
                                            ? 'hover:bg-slate-800 text-sky-400 font-bold'
                                            : 'text-slate-500 cursor-not-allowed opacity-60'
                                        }`}
                                      >
                                        <FileSignature className="w-3.5 h-3.5" />
                                        <span>
                                          {normalizeQuotationStatus(sq.status) === 'converted'
                                            ? 'محول لعقد مسبقاً'
                                            : 'تحويل لعقد'}
                                        </span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleArchiveToggle(sq)}
                                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-300 flex items-center gap-2"
                                    >
                                      <Archive className="w-3.5 h-3.5" />
                                      <span>أرشفة</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuQuoteId(null);
                                        setPendingDeleteQuote(sq);
                                      }}
                                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400 flex items-center gap-2"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>حذف</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            {(sq.clientPhone || sq.clientAddress) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                                {sq.clientPhone && (
                                  <span className="inline-flex items-center gap-1 font-mono tabular-nums" dir="ltr">
                                    <Phone className="w-3 h-3 text-sky-400" />
                                    {sq.clientPhone}
                                  </span>
                                )}
                                {sq.clientAddress && (
                                  <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                                    <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                                    {sq.clientAddress}
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="border-t border-b border-slate-800/80 py-2 space-y-1 text-[11px] text-slate-300">
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">القدرة / الألواح:</span>
                                <span className="font-mono font-bold tabular-nums">
                                  {sys.totalKwp > 0 ? `${sys.totalKwp} kWp` : '—'} · {sys.panelCount} لوح
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-400 shrink-0">الانفيرتر:</span>
                                <span className="font-semibold truncate" title={sys.inverterLabel}>
                                  {sys.inverterLabel}
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">التخزين:</span>
                                <span className="font-mono font-semibold tabular-nums">
                                  {sys.totalBatteryKwh > 0 ? `${sys.totalBatteryKwh} kWh` : 'بدون'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div>
                                <div className="font-mono font-black text-amber-400 tabular-nums text-sm">
                                  {formatMoney(sys.finalPrice)}
                                </div>
                                <div className="text-[11px] text-emerald-400 font-mono tabular-nums flex items-center gap-1">
                                  <TrendingUp className="w-3 h-3" />
                                  ربح: {formatMoney(sys.profit)}
                                </div>
                              </div>
                              <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                                {(sq.updatedAt || sq.date).split('T')[0]}
                              </span>
                            </div>

                            <div
                              className="grid grid-cols-3 gap-1.5 pt-1 text-[11px]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleLoadQuotationIntoBuilder(sq)}
                                className="min-h-[34px] py-1 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-center transition whitespace-nowrap"
                              >
                                تعديل
                              </button>
                              <button
                                type="button"
                                disabled={isExportingPdf}
                                onClick={() => void handleExportQuotationPdf(sq)}
                                className="min-h-[34px] py-1 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold text-center transition whitespace-nowrap"
                              >
                                PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => setDrawerQuoteId(sq.id)}
                                className="min-h-[34px] py-1 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-center transition whitespace-nowrap"
                              >
                                عرض
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2 & 4: CARDS GRID OR ARCHIVE */}
      {(quoteSubView === 'cards' || quoteSubView === 'archive') && (
        <div className="no-print bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          {filteredQuotations.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <p className="text-xs text-slate-400">
                {quoteSubView === 'archive'
                  ? 'الأرشيف فارغ حالياً.'
                  : 'لا توجد عروض مطابقة لمعايير البحث. يمكنك إنشاء عرض سعر جديد خلال ثوانٍ.'}
              </p>
              {quoteSubView !== 'archive' && (
                <button
                  type="button"
                  onClick={() => setQuickModalOpen(true)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black hover:bg-amber-400 inline-flex items-center gap-1.5"
                >
                  <Zap className="w-4 h-4" /> إنشاء عرض سعر سريع
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredQuotations.map((sq) => {
                const statusKey = getEffectiveQuotationStatus(sq);
                const statusMeta = QUOTATION_STATUS_META[statusKey];
                const sys = summarizeQuotationSystem(sq, products, vatRate);
                const verNo = sq.currentVersion || 1;

                return (
                  <div
                    key={sq.id}
                    onClick={() => setDrawerQuoteId(sq.id)}
                    className="p-4 rounded-2xl border border-slate-800 hover:border-amber-500/45 bg-slate-950/80 text-xs flex flex-col justify-between gap-3.5 cursor-pointer transition"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-amber-400">{sq.quotationNumber}</span>
                            <span>·</span>
                            <span>V{verNo}</span>
                            {sq.isComparisonOffer && (sq.comparisonOffers?.length || 0) > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-sans font-bold text-amber-300">
                                  مقارنة {sq.comparisonOffers?.length} أنظمة
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="font-black text-white text-base mt-0.5 truncate">{sq.clientName}</h4>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {sq.projectName || 'بدون عنوان مشروع'}
                          </p>
                        </div>
                        <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold border shrink-0 ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-slate-900/90 border border-slate-800 rounded-xl p-2.5">
                        <div>
                          <span className="text-[10px] text-slate-400 block">السعر النهائي</span>
                          <span className="font-mono font-black text-amber-400 text-sm tabular-nums">
                            {formatMoney(sys.finalPrice)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">الربح التقديري</span>
                          <span className="font-mono font-bold text-emerald-400 tabular-nums">
                            {formatMoney(sys.profit)}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex items-center justify-between gap-2 text-[11px] text-slate-400"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-mono tabular-nums">
                          {sys.totalKwp > 0 ? `${sys.totalKwp} kWp` : `${sys.panelCount} لوح`} · {sq.date}
                        </span>
                        <select
                          value={statusKey}
                          onChange={(e) =>
                            handleTransitionStatus(sq, e.target.value as NormalizedQuotationStatus, false)
                          }
                          aria-label="تغيير حالة العرض"
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-slate-200"
                        >
                          {KANBAN_COLUMNS.map((st) => (
                            <option key={st} value={st}>
                              {QUOTATION_STATUS_META[st].label}
                            </option>
                          ))}
                          <option value="cancelled">ملغي</option>
                        </select>
                      </div>
                    </div>

                    <div
                      className="space-y-2 pt-2.5 border-t border-slate-800"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDrawerQuoteId(sq.id)}
                          className="min-h-[36px] py-1.5 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold flex items-center justify-center gap-1 transition whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" /> عرض
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadQuotationIntoBuilder(sq)}
                          className="min-h-[36px] py-1.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center justify-center gap-1 transition whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteQuote(sq)}
                          className="min-h-[36px] py-1.5 px-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-400 font-bold flex items-center justify-center gap-1 transition whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> حذف
                        </button>
                      </div>

                      <div className="grid grid-cols-5 gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuotation(sq)}
                          className="min-h-[32px] py-1 px-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-teal-500/40 text-teal-300 font-bold flex items-center justify-center transition"
                          title="نسخ العرض"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {onConvertToContract ? (
                          <button
                            type="button"
                            disabled={statusKey !== 'accepted'}
                            onClick={() => {
                              if (statusKey === 'accepted') {
                                setPendingConvertQuote({ quote: sq });
                              } else {
                                showWarning('يجب أن تكون حالة العرض «مقبول» قبل التحويل لعقد رسمي.');
                              }
                            }}
                            className={`min-h-[32px] py-1 px-1 rounded-lg border font-bold flex items-center justify-center transition ${
                              statusKey === 'accepted'
                                ? 'bg-sky-500/15 border-sky-500/30 hover:bg-sky-500/25 text-sky-300'
                                : 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed opacity-60'
                            }`}
                            title={
                              statusKey === 'accepted'
                                ? 'تحويل إلى عقد'
                                : 'التحويل يتطلب حالة «مقبول» أولاً'
                            }
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          disabled={isExportingPdf}
                          onClick={() => void handleExportQuotationPdf(sq)}
                          className="min-h-[32px] py-1 px-1 rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center transition"
                          title="PDF"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={buildWhatsAppUrl(sq.clientPhone || '', buildQuotationWaTextFor(sq))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[32px] py-1 px-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 text-emerald-300 font-bold flex items-center justify-center transition"
                          title="واتساب"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle(sq)}
                          className="min-h-[32px] py-1 px-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-600 text-slate-300 font-bold flex items-center justify-center transition"
                          title={sq.isArchived ? 'استعادة من الأرشيف' : 'أرشفة'}
                        >
                          {sq.isArchived ? (
                            <ArchiveRestore className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: INTUITIVE LIVE QUOTATION STUDIO */}
      {quoteSubView === 'builder' && (
        <div className="no-print space-y-4">
          {/* Focused Studio Action Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setQuoteSubView('kanban')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة للوحة</span>
              </button>

              <div className="h-6 w-px bg-slate-800 hidden sm:block" />

              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span className="font-black text-amber-400 text-sm">{quotationNumber}</span>
                <span className="text-slate-500">·</span>
                <span className="font-bold text-slate-200">V{currentVersion}</span>
              </div>

              <select
                value={quoteStatus}
                onChange={(e) => setQuoteStatus(e.target.value as NormalizedQuotationStatus)}
                aria-label="حالة العرض"
                className="min-h-[36px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-white"
              >
                {KANBAN_COLUMNS.map((st) => (
                  <option key={st} value={st}>
                    {QUOTATION_STATUS_META[st].label}
                  </option>
                ))}
                <option value="cancelled">ملغي</option>
              </select>

              {/* Single System vs Comparison Mode Segmented Switch */}
              <div className="inline-flex bg-slate-950 border border-slate-800 rounded-xl p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setIsComparisonOffer(false)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                    !isComparisonOffer
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  نظام واحد
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsComparisonOffer(true);
                    setBuilderStep('components');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition flex items-center gap-1 whitespace-nowrap ${
                    isComparisonOffer
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-amber-300 hover:bg-amber-500/10'
                  }`}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>مقارنة أنظمة ({comparisonOffers.length})</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPreviewModalQuote(buildCurrentQuoteSnapshot())}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Eye className="w-4 h-4" />
                <span>معاينة A4</span>
              </button>

              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => void handleExportQuotationPdf(buildCurrentQuoteSnapshot())}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                <span>{isExportingPdf ? 'جاري التصدير...' : 'تحميل PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSaveQuotationInPlace(isEditingLockedRecord)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-1.5 whitespace-nowrap"
              >
                <BookmarkPlus className="w-4 h-4" />
                <span>
                  {isEditingLockedRecord
                    ? `حفظ كنسخة جديدة (V${currentVersion + 1})`
                    : `حفظ العرض (V${currentVersion})`}
                </span>
              </button>

              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setBuilderMoreMenuOpen((p) => !p)}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  <MoreVertical className="w-4 h-4" />
                  <span>المزيد</span>
                </button>
                {builderMoreMenuOpen && (
                  <div className="absolute left-0 top-11 z-40 w-56 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 text-xs space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleSaveQuotationInPlace(Boolean(activeQuoteId))}
                      className="w-full text-right px-3 py-2 rounded-lg hover:bg-slate-800 text-indigo-300 font-bold flex items-center gap-2"
                    >
                      <GitBranch className="w-4 h-4" />
                      <span>
                        {activeQuoteId ? `حفظ كنسخة جديدة (V${currentVersion + 1})` : 'حفظ كنسخة V1'}
                      </span>
                    </button>
                    {activeQuoteId && (
                      <button
                        type="button"
                        onClick={() => {
                          setBuilderMoreMenuOpen(false);
                          setCompareQuoteId(activeQuoteId);
                        }}
                        className="w-full text-right px-3 py-2 rounded-lg hover:bg-slate-800 text-sky-300 flex items-center gap-2"
                      >
                        <GitCompare className="w-4 h-4" />
                        <span>مقارنة النسخ المحفوظة</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setBuilderMoreMenuOpen(false);
                        setWaPanelOpen((prev) => !prev);
                      }}
                      className="w-full text-right px-3 py-2 rounded-lg hover:bg-slate-800 text-emerald-300 flex items-center gap-2"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>مشاركة واتساب وبريد</span>
                    </button>
                    <a
                      href={buildMailtoUrlFor(buildCurrentQuoteSnapshot())}
                      className="w-full text-right px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2"
                    >
                      <Mail className="w-4 h-4 text-indigo-300" />
                      <span>فتح في البريد الإلكتروني</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setBuilderMoreMenuOpen(false);
                        handlePrintQuotation(buildCurrentQuoteSnapshot());
                      }}
                      className="w-full text-right px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2"
                    >
                      <Printer className="w-4 h-4 text-amber-400" />
                      <span>طباعة مباشرة</span>
                    </button>
                    {onConvertToContract && (
                      <button
                        type="button"
                        disabled={quoteStatus !== 'accepted'}
                        onClick={() => {
                          setBuilderMoreMenuOpen(false);
                          if (quoteStatus === 'accepted') {
                            setPendingConvertQuote({ quote: buildCurrentQuoteSnapshot() });
                          } else {
                            showWarning('يجب تغيير حالة العرض إلى «مقبول» قبل التحويل إلى عقد رسمي.');
                          }
                        }}
                        className={`w-full text-right px-3 py-2 rounded-lg flex items-center gap-2 ${
                          quoteStatus === 'accepted'
                            ? 'hover:bg-slate-800 text-sky-300 font-bold'
                            : 'text-slate-500 cursor-not-allowed opacity-60'
                        }`}
                      >
                        <FileSignature className="w-4 h-4" />
                        <span>{quoteStatus === 'converted' ? 'محول لعقد مسبقاً' : 'تحويل إلى عقد رسمي'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {isEditingLockedRecord && (
            <div className="bg-emerald-950/40 border border-emerald-500/45 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-emerald-200 font-bold">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  سجل معتمد / محول لعقد — للحفاظ على الأرشيف التجاري المعتمد، يُمنع التعديل المباشر على النسخة الحالية. استخدم زر «حفظ كنسخة جديدة V{currentVersion + 1}» لتسجيل أي تعديلات.
                </span>
              </div>
              {loadedQuoteRecord?.approvedAt && (
                <span className="font-mono text-[11px] text-emerald-300">
                  تاريخ الاعتماد: {loadedQuoteRecord.approvedAt.split('T')[0]}
                </span>
              )}
            </div>
          )}

          {waPanelOpen && (
            <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Share2 className="w-4 h-4" /> مشاركة عرض السعر عبر واتساب
                </span>
                <button
                  type="button"
                  onClick={() => setWaPanelOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="رقم هاتف العميل (مثال: 0599123456)"
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                />
                <a
                  href={buildWhatsAppUrl(clientPhone, buildQuotationWaTextFor(buildCurrentQuoteSnapshot()))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" /> فتح في واتساب
                </a>
              </div>
            </div>
          )}

          {/* 2-Column Clean Workspace: Main 8 cols + Sticky Financial Summary 4 cols */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* MAIN STUDIO WORKSPACE (8 cols) */}
            <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              {/* 4 Crisp Workflow Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-800 bg-slate-950/70 p-1.5 gap-1.5">
                {[
                  {
                    id: 'customer' as const,
                    num: '1',
                    label: 'العميل والمشروع',
                    meta: clientName.trim() || 'جديد',
                    icon: User,
                  },
                  {
                    id: 'components' as const,
                    num: '2',
                    label: isComparisonOffer ? 'أنظمة المقارنة' : 'النظام والمكونات',
                    meta: isComparisonOffer
                      ? `${comparisonOffers.length} خيارات`
                      : `${items.length} بند`,
                    icon: isComparisonOffer ? GitCompare : Package,
                  },
                  {
                    id: 'pricing' as const,
                    num: '3',
                    label: 'التسعير والربحية',
                    meta: formatMoney(activeBuilderFinancials.finalTotal),
                    icon: Coins,
                  },
                  {
                    id: 'terms' as const,
                    num: '4',
                    label: 'الفنيات والشروط',
                    meta: templateType === 'executive' ? 'تنفيذي' : templateType === 'compact' ? 'مختصر' : 'احترافي',
                    icon: Wrench,
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = builderStep === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBuilderStep(tab.id)}
                      className={`px-3 py-2.5 rounded-xl text-right transition flex items-center gap-2.5 border ${
                        active
                          ? 'bg-amber-500/15 border-amber-500/50 text-white'
                          : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 ${
                          active ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {tab.num}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-black flex items-center gap-1 truncate">
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-400' : ''}`} />
                          <span className="truncate">{tab.label}</span>
                        </div>
                        <div className="text-[10px] font-mono tabular-nums opacity-75 truncate mt-0.5">
                          {tab.meta}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: CUSTOMER, METADATA & TEMPLATE */}
              {builderStep === 'customer' && (
                <div className="p-5 space-y-5 text-xs">
                  {/* Customer Picker + Fields */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                      <div>
                        <h3 className="text-sm font-black text-white">بيانات العميل</h3>
                        <span className="text-[11px] text-slate-400">اختر عميلاً مسجلاً أو أضف عميلاً جديداً دون مغادرة الصفحة</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInlineClientOpen((p) => !p)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] flex items-center gap-1.5 transition"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{inlineClientOpen ? 'إغلاق نموذج العميل' : '+ عميل جديد للنظام'}</span>
                      </button>
                    </div>

                    {inlineClientOpen && (
                      <div className="bg-emerald-950/25 border border-emerald-500/35 rounded-xl p-3.5 space-y-2.5">
                        <div className="font-bold text-emerald-300 text-xs">تسجيل عميل جديد وحفظه مباشرة بقاعدة العملاء:</div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={newClientForm.name}
                            onChange={(e) => setNewClientForm((p) => ({ ...p, name: e.target.value }))}
                            placeholder="اسم العميل الكامل *"
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white"
                          />
                          <input
                            type="tel"
                            dir="ltr"
                            value={newClientForm.phone}
                            onChange={(e) => setNewClientForm((p) => ({ ...p, phone: e.target.value }))}
                            placeholder="رقم الهاتف *"
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono"
                          />
                          <input
                            type="text"
                            value={newClientForm.address}
                            onChange={(e) => setNewClientForm((p) => ({ ...p, address: e.target.value }))}
                            placeholder="العنوان / المدينة"
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white"
                          />
                          <input
                            type="email"
                            dir="ltr"
                            value={newClientForm.email}
                            onChange={(e) => setNewClientForm((p) => ({ ...p, email: e.target.value }))}
                            placeholder="البريد الإلكتروني"
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono"
                          />
                          <input
                            type="text"
                            value={newClientForm.taxNumber}
                            onChange={(e) => setNewClientForm((p) => ({ ...p, taxNumber: e.target.value }))}
                            placeholder="الرقم الضريبي (اختياري)"
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newClientForm.name.trim()) {
                                showWarning('يرجى إدخال اسم العميل أولاً.');
                                return;
                              }
                              const newClientObj: Client = {
                                id: `c-qt-${Date.now()}`,
                                name: newClientForm.name.trim(),
                                phone: newClientForm.phone.trim(),
                                address: newClientForm.address.trim() || 'الخليل - فلسطين',
                                email: newClientForm.email.trim(),
                                balance: 0,
                                clientType: 'residential',
                                taxNumber: newClientForm.taxNumber.trim() || undefined,
                              };
                              onAddClient?.(newClientObj);
                              setSelectedClientId(newClientObj.id);
                              setClientName(newClientObj.name);
                              setClientPhone(newClientObj.phone);
                              setClientAddress(newClientObj.address);
                              setClientEmail(newClientObj.email || '');
                              setNewClientForm({
                                name: '',
                                phone: '',
                                address: 'الخليل - فلسطين',
                                email: '',
                                taxNumber: '',
                              });
                              setInlineClientOpen(false);
                              showToast(`تم حفظ العميل «${newClientObj.name}» وتحديده في عرض السعر.`);
                            }}
                            className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black"
                          >
                            حفظ وتحديد العميل
                          </button>
                        </div>
                      </div>
                    )}

                    {clients.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={clientSearch}
                            onChange={(e) => setClientSearch(e.target.value)}
                            placeholder="بحث سريع عن عميل بالاسم أو الهاتف..."
                            className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-white"
                          />
                        </div>
                        <select
                          value={selectedClientId}
                          onChange={(e) => {
                            const c = clients.find((cl) => cl.id === e.target.value);
                            setSelectedClientId(e.target.value);
                            if (c) {
                              setClientName(c.name);
                              setClientPhone(c.phone);
                              setClientAddress(c.address);
                              setClientEmail(c.email || '');
                            }
                          }}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        >
                          <option value="">-- عميل جديد ({filteredClients.length}) --</option>
                          {filteredClients.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} {c.phone ? `(${c.phone})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-300 font-bold mb-1">اسم العميل *</label>
                        <input
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="مثال: أحمد محمود أبو عيشة"
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 font-bold mb-1">رقم الهاتف</label>
                        <input
                          type="tel"
                          dir="ltr"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="059xxxxxxx"
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 font-bold mb-1">الموقع / العنوان</label>
                        <input
                          type="text"
                          value={clientAddress}
                          onChange={(e) => setClientAddress(e.target.value)}
                          placeholder="الخليل - ..."
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 font-bold mb-1">البريد الإلكتروني (اختياري)</label>
                        <input
                          type="email"
                          dir="ltr"
                          value={clientEmail}
                          onChange={(e) => setClientEmail(e.target.value)}
                          placeholder="client@example.com"
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-300 font-bold">
                          عنوان المشروع / النظام{' '}
                          <span className="text-[11px] font-normal text-amber-400">
                            (تلقائي حسب القدرة والتخزين عند تركه فارغاً)
                          </span>
                        </label>
                        {projectName.trim() && (
                          <button
                            type="button"
                            onClick={() => setProjectName('')}
                            className="text-[11px] text-amber-400 hover:underline font-bold"
                          >
                            العودة للعنوان التلقائي
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={projectName}
                        onChange={(e) => setProjectName(e.target.value)}
                        placeholder={autoProjectTitleHint}
                        className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      />
                      {!projectName.trim() && (
                        <div className="text-[11px] text-slate-400 mt-1">
                          سيظهر في التقرير: <span className="text-slate-200 font-semibold">{autoProjectTitleHint}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quote Metadata */}
                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <h3 className="text-sm font-black text-white">تفاصيل العرض والمسؤولون</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-slate-400 mb-1">رقم العرض</label>
                        <input
                          type="text"
                          value={quotationNumber}
                          onChange={(e) => setQuotationNumber(e.target.value)}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">تاريخ العرض</label>
                        <input
                          type="date"
                          value={quoteDate}
                          onChange={(e) => setQuoteDate(e.target.value)}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">صلاحية العرض (يوم)</label>
                        <input
                          type="number"
                          min={1}
                          value={validityDays}
                          onChange={(e) => setValidityDays(Math.max(1, Number(e.target.value) || 15))}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-center"
                        />
                        <div className="text-[10px] text-amber-300 font-mono mt-1">
                          تاريخ الانتهاء: {getQuotationExpiryDate(quoteDate, validityDays)}
                        </div>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">المهندس المسؤول</label>
                        <input
                          type="text"
                          list="quote-engineers-list"
                          value={assignedEngineer}
                          onChange={(e) => setAssignedEngineer(e.target.value)}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        />
                        <datalist id="quote-engineers-list">
                          {availableEngineers.map((eng) => (
                            <option key={eng} value={eng} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">إعداد التقرير</label>
                        <input
                          type="text"
                          value={preparedBy}
                          onChange={(e) => setPreparedBy(e.target.value)}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">مراجعة واعتماد</label>
                        <input
                          type="text"
                          value={reviewedBy}
                          onChange={(e) => setReviewedBy(e.target.value)}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* PDF Template & Display */}
                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <h3 className="text-sm font-black text-white">شكل التقرير الرسمي للعميل (PDF والطباعة)</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { key: 'compact' as const, title: 'مختصر', desc: 'صفحة واحدة سريعة ومباشرة' },
                        { key: 'professional' as const, title: 'احترافي', desc: 'تقرير رسمي متكامل المواصفات' },
                        { key: 'executive' as const, title: 'تنفيذي', desc: 'يتضمن رسوم الإنتاج والعائد ROI' },
                      ].map((tpl) => {
                        const active = templateType === tpl.key;
                        return (
                          <button
                            key={tpl.key}
                            type="button"
                            onClick={() => setTemplateType(tpl.key)}
                            className={`p-3 rounded-xl border text-right transition ${
                              active
                                ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="font-black text-xs">{tpl.title}</div>
                            <div className="text-[11px] opacity-75 mt-0.5">{tpl.desc}</div>
                          </button>
                        );
                      })}
                    </div>

                    {!isComparisonOffer && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <div>
                          <div className="font-bold text-white">طريقة عرض الأسعار للعميل في ملف PDF</div>
                          <div className="text-[11px] text-slate-400">
                            اختر إخفاء أسعار البنود لإظهار الإجمالي النهائي فقط، أو إظهار سعر كل بند.
                          </div>
                        </div>
                        <div className="inline-flex bg-slate-900 border border-slate-700 rounded-xl p-1 gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowItemPrices(false)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                              !showItemPrices
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            السعر النهائي فقط
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowItemPrices(true)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                              showItemPrices
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            تفصيل سعر كل بند
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => setBuilderStep('components')}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black whitespace-nowrap"
                    >
                      التالي: {isComparisonOffer ? 'أنظمة المقارنة' : 'النظام والمكونات'}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2A: SINGLE SYSTEM COMPONENTS */}
              {builderStep === 'components' && !isComparisonOffer && (
                <div className="p-5 space-y-5 text-xs">
                  {/* 1-Click Ready Capacity Presets Bar */}
                  <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                          <Zap className="w-4 h-4 text-amber-400" />
                          <span>تعبئة سريعة حسب قدرة النظام (6kW — 60kW)</span>
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          اختر أي قدرة لتحميل مكوناتها وأسعار الحديد والقواطع فوراً، ثم عدّل أي كمية أو سعر بحرية.
                        </p>
                      </div>
                      {solarSystems.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={selectedSystemId}
                            onChange={(e) => setSelectedSystemId(e.target.value)}
                            className="min-h-[36px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1 text-[11px] text-white"
                          >
                            <option value="">-- أو استورد باقة من الكتالوج --</option>
                            {solarSystems.map((sys) => (
                              <option key={sys.id} value={sys.id}>
                                {sys.name} ({sys.capacityKW} kW — {formatMoney(sys.price)})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!selectedSystemId}
                            onClick={handleImportSolarSystem}
                            className="min-h-[36px] px-3 py-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black whitespace-nowrap"
                          >
                            إدراج
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {READY_CAPACITY_PRESETS.map((preset) => {
                        const active = systemSpec?.readySystemName === preset.label;
                        return (
                          <button
                            key={preset.kw}
                            type="button"
                            onClick={() => handleApplyReadyPresetInBuilder(preset)}
                            className={`p-2.5 rounded-xl border text-center transition ${
                              active
                                ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                                : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-600'
                            }`}
                          >
                            <div className="font-mono font-black text-sm tabular-nums">{preset.kw}kW</div>
                            <div className="text-[11px] font-mono text-emerald-400 font-bold tabular-nums mt-0.5">
                              {formatMoney(preset.total)}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {preset.panels} لوح · {preset.phase === '3-Phase' ? '3 فاز' : '1 فاز'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Add from Inventory Cards or Custom Item Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCatalogPickerOpen((p) => !p)}
                        className={`min-h-[40px] px-4 py-2 rounded-xl border font-black flex items-center gap-1.5 transition whitespace-nowrap ${
                          catalogPickerOpen
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700'
                        }`}
                      >
                        <Package className="w-4 h-4" />
                        <span>
                          {catalogPickerOpen
                            ? 'إخفاء كتالوج المستودع'
                            : `إضافة من المستودع (${products.length})`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCustomFormOpen((p) => !p)}
                        className={`min-h-[40px] px-4 py-2 rounded-xl border font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                          customFormOpen
                            ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                            : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border-slate-700'
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                        <span>إضافة بند مخصص</span>
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      وضع التسعير الحالي:{' '}
                      <strong className="text-amber-300 font-sans">
                        {pricingMode === 'cost_plus' ? 'التكلفة + الربح' : 'أسعار البيع + التكاليف'}
                      </strong>
                    </div>
                  </div>

                  {/* Expandable Spacious Product Catalog Picker */}
                  {catalogPickerOpen && (
                    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-amber-400 text-xs">
                          منتجات المستودع (اضغط إضافة أو اسحب المنتج إلى قائمة البنود بالأسفل)
                        </span>
                        <button
                          type="button"
                          onClick={() => setCatalogPickerOpen(false)}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <ProductCardPicker
                        products={products}
                        reservedByProductId={reservedByProductId}
                        selectedQtyByProductId={selectedQtyByProductId}
                        formatMoney={formatMoney}
                        showCostPrice={true}
                        enforceStockLimit={true}
                        maxCardsHeightClass="max-h-[360px]"
                        onAddProduct={handleAddProductFromPicker}
                      />
                    </div>
                  )}

                  {/* Inline Add Custom Item Form */}
                  {customFormOpen && (
                    <form
                      onSubmit={handleAddCustomItem}
                      className="bg-slate-950 border border-sky-500/35 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-sky-300">إضافة بند مخصص جديد</span>
                        <button
                          type="button"
                          onClick={() => setCustomFormOpen(false)}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={customName}
                          onChange={(e) => setCustomName(e.target.value)}
                          placeholder="اسم البند *"
                          required
                          className="min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                        />
                        <input
                          type="text"
                          value={customUnit}
                          onChange={(e) => setCustomUnit(e.target.value)}
                          placeholder="الوحدة (قطعة / خدمة / متر)"
                          className="min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-slate-200"
                        />
                        <input
                          type="text"
                          value={customWarranty}
                          onChange={(e) => setCustomWarranty(e.target.value)}
                          placeholder="الكفالة (مثال: 5 سنوات)"
                          className="min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-emerald-300"
                        />
                        <input
                          type="text"
                          value={customDescription}
                          onChange={(e) => setCustomDescription(e.target.value)}
                          placeholder="الوصف الفني (يظهر في PDF)"
                          className="sm:col-span-3 min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                        />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">الكمية</label>
                          <input
                            type="number"
                            min={1}
                            value={customQty}
                            onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white text-center font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            تكلفة الوحدة ({currencySymbol})
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={customCostDisplay}
                            onChange={(e) => setCustomCostDisplay(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-200 text-center font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-amber-400 mb-1 font-bold">
                            سعر البيع ({currencySymbol})
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={customPriceDisplay}
                            onChange={(e) => setCustomPriceDisplay(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full min-h-[38px] bg-slate-900 border border-amber-500/40 rounded-xl px-2.5 py-1.5 text-amber-300 text-center font-mono font-bold"
                          />
                        </div>
                        <button
                          type="submit"
                          className="min-h-[38px] py-2 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black whitespace-nowrap"
                        >
                          إدراج البند
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Selected Equipment Items Zone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!isDragOverItemsZone) setIsDragOverItemsZone(true);
                    }}
                    onDragLeave={() => {
                      if (isDragOverItemsZone) setIsDragOverItemsZone(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOverItemsZone(false);
                      const prodId =
                        e.dataTransfer.getData('application/x-rawafid-product') ||
                        e.dataTransfer.getData('text/plain');
                      const droppedProd = products.find((p) => p.id === prodId);
                      if (droppedProd) {
                        handleAddProductFromPicker(droppedProd, 1);
                      }
                    }}
                    className={`rounded-2xl border p-4 space-y-3 transition ${
                      isDragOverItemsZone
                        ? 'border-amber-400 bg-amber-500/10 ring-2 ring-amber-400/40'
                        : 'border-slate-800 bg-slate-950/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-white text-sm flex items-center gap-1.5">
                        <GripVertical className="w-4 h-4 text-amber-400" />
                        <span>مكونات النظام المختارة ({items.length})</span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        تكلفة المواد: <strong className="text-slate-200">{formatMoney(builderMaterialPurchaseCost)}</strong>
                        {' · '}
                        سعر بيع البنود: <strong className="text-amber-300">{formatMoney(builderItemsSellTotal)}</strong>
                      </span>
                    </div>

                    {items.length === 0 ? (
                      <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-700 space-y-2">
                        <p className="text-slate-300 font-bold">لم يتم اختيار مكونات بعد</p>
                        <p className="text-[11px] text-slate-400">
                          اختر إحدى الباقات الجاهزة بالأعلى (6kW–60kW) أو أضف منتجات من المستودع.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {items.map((item, idx) => {
                          const linkedProd = products.find((p) => p.id === item.productId);
                          const avail = linkedProd
                            ? getProductAvailability(linkedProd, reservedByProductId)
                            : null;
                          const unitCostIls =
                            typeof item.costPriceSnapshot === 'number' && item.costPriceSnapshot >= 0
                              ? item.costPriceSnapshot
                              : linkedProd
                                ? Number(linkedProd.costPrice || linkedProd.supplierPrice || 0)
                                : Math.round((Number(item.price) || 0) * 0.78);
                          const lineFin = computeItemLineFinancials(item);
                          const effectiveUnitPrice =
                            lineFin.qty > 0 ? lineFin.netTotal / lineFin.qty : lineFin.unitPrice;
                          const lineDisplayTotal =
                            pricingMode === 'cost_plus'
                              ? item.qty * unitCostIls
                              : lineFin.netTotal;
                          const belowMinPrice =
                            linkedProd?.minSellingPrice &&
                            linkedProd.minSellingPrice > 0 &&
                            effectiveUnitPrice < linkedProd.minSellingPrice;

                          return (
                            <div
                              key={`${item.productId}-${idx}`}
                              className="rounded-xl border border-slate-800 hover:border-slate-700 bg-slate-900 p-3.5 space-y-2.5 transition"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-[11px]">
                                  <span className="w-6 h-6 rounded-lg bg-slate-950 border border-slate-800 text-amber-400 font-mono font-black flex items-center justify-center">
                                    {idx + 1}
                                  </span>
                                  {avail ? (
                                    <span
                                      className={`font-bold ${
                                        avail.availableQty <= 0
                                          ? 'text-rose-400'
                                          : avail.availableQty <= 20
                                            ? 'text-amber-300'
                                            : 'text-emerald-400'
                                      }`}
                                    >
                                      {avail.availableQty <= 0
                                        ? 'نفذ بالمستودع'
                                        : `متاح بالمستودع: ${avail.availableQty}`}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">بند نظام</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveItem(idx, -1)}
                                    className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-35 text-slate-300"
                                    title="نقل للأعلى"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === items.length - 1}
                                    onClick={() => handleMoveItem(idx, 1)}
                                    className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-35 text-slate-300"
                                    title="نقل للأسفل"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  {products.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setSwapItemIndex(swapItemIndex === idx ? null : idx)}
                                      className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-sky-300 text-[11px] font-bold flex items-center gap-1"
                                    >
                                      <RefreshCw className="w-3 h-3" />
                                      <span>تبديل</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteItemIndex(idx)}
                                    className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                                    title="حذف البند"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {swapItemIndex === idx && (
                                <div className="bg-slate-950 border border-sky-500/40 rounded-lg p-2 flex items-center gap-2">
                                  <select
                                    defaultValue=""
                                    onChange={(e) => {
                                      if (e.target.value) handleSwapItemProduct(idx, e.target.value);
                                    }}
                                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-white"
                                  >
                                    <option value="">-- اختر منتجاً بديلاً من المستودع --</option>
                                    {products.map((p) => {
                                      const pAvail = getProductAvailability(p, reservedByProductId);
                                      return (
                                        <option key={p.id} value={p.id} disabled={pAvail.availableQty <= 0}>
                                          {p.name} ({formatMoney(p.sellingPrice)}) — متاح: {pAvail.availableQty}
                                        </option>
                                      );
                                    })}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => setSwapItemIndex(null)}
                                    className="px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) => handleUpdateItem(idx, { name: e.target.value })}
                                  placeholder="اسم البند"
                                  className="w-full min-h-[36px] bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-white font-bold"
                                />
                                <input
                                  type="text"
                                  list="quick-warranty-suggestions"
                                  value={item.warranty || ''}
                                  onChange={(e) => handleUpdateItem(idx, { warranty: e.target.value })}
                                  placeholder="الكفالة"
                                  className="w-full min-h-[36px] bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-emerald-400 font-medium"
                                />
                              </div>

                              <input
                                type="text"
                                value={item.description || ''}
                                onChange={(e) => handleUpdateItem(idx, { description: e.target.value })}
                                placeholder="الوصف الفني (يظهر أسفل اسم البند في التقرير)"
                                className="w-full min-h-[32px] bg-slate-950/60 border border-slate-800 focus:border-sky-500 rounded-lg px-2.5 py-1 text-[11px] text-slate-300"
                              />

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-center pt-2 border-t border-slate-800/80">
                                {/* Qty Stepper */}
                                <div>
                                  <span className="block text-[10px] text-slate-400 mb-1">
                                    الكمية ({item.unit || 'قطعة'})
                                  </span>
                                  <div className="inline-flex w-full items-center bg-slate-950 border border-slate-700 rounded-lg overflow-hidden">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateItem(idx, { qty: Math.max(1, item.qty - 1) })
                                      }
                                      className="px-2 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                                      aria-label="إنقاص الكمية"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <input
                                      type="number"
                                      min={1}
                                      value={item.qty}
                                      onChange={(e) =>
                                        handleUpdateItem(idx, {
                                          qty: Math.max(1, Number(e.target.value) || 1),
                                        })
                                      }
                                      className="w-full bg-transparent text-white text-center font-mono font-bold text-xs py-1 focus:outline-none tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateItem(idx, { qty: item.qty + 1 })}
                                      className="px-2 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                                      aria-label="زيادة الكمية"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>

                                {/* Unit Cost */}
                                <div>
                                  <label className="block text-[10px] text-slate-400 mb-1">
                                    التكلفة ({currencySymbol})
                                    {pricingMode === 'cost_plus' ? ' ★' : ''}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={Number(convertFromIls(unitCostIls).toFixed(2))}
                                    onChange={(e) =>
                                      handleUpdateItem(idx, {
                                        costPriceSnapshot: convertToIls(
                                          Math.max(0, Number(e.target.value) || 0)
                                        ),
                                      })
                                    }
                                    className={`w-full min-h-[34px] bg-slate-950 rounded-lg px-2 py-1 text-center font-mono tabular-nums border ${
                                      pricingMode === 'cost_plus'
                                        ? 'border-sky-500/60 text-sky-200 font-bold'
                                        : 'border-slate-700 text-slate-300'
                                    }`}
                                  />
                                </div>

                                {/* Unit Sell Price */}
                                <div>
                                  <label className="block text-[10px] text-slate-400 mb-1">
                                    سعر البيع ({currencySymbol})
                                    {pricingMode === 'sell_prices' ? ' ★' : ''}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={Number(convertFromIls(item.price).toFixed(2))}
                                    onChange={(e) => {
                                      const nextSell = convertToIls(
                                        Math.max(0, Number(e.target.value) || 0)
                                      );
                                      if (pricingMode === 'cost_plus') {
                                        setPricingMode('sell_prices');
                                        showToast('تم التحويل إلى «أسعار بيع البنود» لينعكس تعديل سعر البيع فوراً على السعر النهائي.');
                                      }
                                      handleUpdateItem(idx, { price: nextSell });
                                    }}
                                    className={`w-full min-h-[34px] bg-slate-950 rounded-lg px-2 py-1 text-center font-mono tabular-nums border ${
                                      belowMinPrice
                                        ? 'border-rose-500 text-rose-300 font-bold'
                                        : pricingMode === 'sell_prices'
                                          ? 'border-amber-500/60 text-amber-300 font-bold'
                                          : 'border-slate-700 text-slate-300'
                                    }`}
                                  />
                                </div>

                                {/* Per-Item Discount % & Unit */}
                                <div>
                                  <label className="block text-[10px] text-rose-300 mb-1">خصم البند (%)</label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.5"
                                    value={item.discountPercent || 0}
                                    onChange={(e) =>
                                      handleUpdateItem(idx, {
                                        discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                                      })
                                    }
                                    className="w-full min-h-[34px] bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-center font-mono text-rose-300 tabular-nums"
                                  />
                                </div>

                                {/* Line Subtotal */}
                                <div className="text-left">
                                  <span className="block text-[10px] text-slate-400">
                                    {pricingMode === 'cost_plus' ? 'إجمالي التكلفة' : 'صافي البيع'}
                                  </span>
                                  <div className="font-black font-mono text-amber-400 text-sm tabular-nums mt-0.5">
                                    {formatMoney(lineDisplayTotal)}
                                  </div>
                                  {belowMinPrice && linkedProd?.minSellingPrice && (
                                    <div className="text-[10px] text-rose-400 font-bold mt-0.5">
                                      أقل من الحد الأدنى ({formatMoney(linkedProd.minSellingPrice)})
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        <datalist id="quick-warranty-suggestions">
                          {QUICK_WARRANTY_OPTIONS.map((w) => (
                            <option key={w} value={w} />
                          ))}
                        </datalist>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setBuilderStep('customer')}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold whitespace-nowrap"
                    >
                      السابق: العميل
                    </button>
                    <button
                      type="button"
                      onClick={() => setBuilderStep('pricing')}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black whitespace-nowrap"
                    >
                      التالي: التسعير والربحية المباشر
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2B: MULTI-SYSTEM COMPARISON BUILDER */}
              {builderStep === 'components' && isComparisonOffer && (
                <div className="p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
                        <GitCompare className="w-4 h-4" />
                        <span>جدول مقارنة الأنظمة للعميل ({comparisonOffers.length} خيارات)</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        تُحسب الإنتاجية تلقائياً على قدرة الألواح الشمسية (عدد الألواح × قدرة اللوح) وليس قدرة الانفيرتر.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1">
                        <span className="text-[10px] text-slate-400 whitespace-nowrap">سعر الكيلو (₪/kWh):</span>
                        <input
                          type="number"
                          step="0.01"
                          min={0.1}
                          dir="ltr"
                          value={kwhTariffIls}
                          onChange={(e) => {
                            const nextTariff = Math.max(0.1, Number(e.target.value) || DEFAULT_KWH_TARIFF_ILS);
                            setKwhTariffIls(nextTariff);
                            setComparisonOffers((prev) =>
                              prev.map((o) => {
                                const mKwh = estimateMonthlyKwhFromPanels(
                                  o.panelCount,
                                  o.panelPowerW,
                                  o.capacityKw
                                );
                                return {
                                  ...o,
                                  capacityKw: computeSolarArrayKwp(o.panelCount, o.panelPowerW, o.capacityKw),
                                  expectedMonthlyKwh: mKwh,
                                  expectedMonthlySavingsIls: Math.round(mKwh * nextTariff),
                                };
                              })
                            );
                          }}
                          className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-0.5 text-amber-300 font-mono font-bold text-center"
                        />
                      </div>
                      {items.length > 0 && (
                        <button
                          type="button"
                          onClick={handleAddCurrentBuilderSystemAsOffer}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 font-bold flex items-center gap-1 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>استيراد النظام الحالي ({formatMoney(activeBuilderFinancials.finalTotal)})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleAddBlankComparisonOffer}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>خيار مخصص</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick 1-click presets for comparison */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-bold text-slate-300">
                      إضافة فورية للمقارنة من الباقات الجاهزة:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {READY_CAPACITY_PRESETS.map((preset) => (
                        <button
                          key={`cmp-preset-${preset.kw}`}
                          type="button"
                          onClick={() => handleAddPresetAsComparisonOffer(preset)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-amber-500/50 text-slate-200 font-mono text-[11px] font-bold transition whitespace-nowrap"
                        >
                          + {preset.kw}kW ({formatMoney(preset.total)})
                        </button>
                      ))}
                    </div>

                    {solarSystems.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                        <select
                          value={comparisonCatalogPickId}
                          onChange={(e) => setComparisonCatalogPickId(e.target.value)}
                          className="flex-1 min-h-[36px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white text-[11px]"
                        >
                          <option value="">-- أو أضف باقة من كتالوج الأنظمة --</option>
                          {solarSystems.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.capacityKW} kW — {formatMoney(s.price)})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!comparisonCatalogPickId}
                          onClick={handleAddSolarCatalogAsComparisonOffer}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold disabled:opacity-40 whitespace-nowrap"
                        >
                          + إضافة للجدول
                        </button>
                      </div>
                    )}
                  </div>

                  {comparisonOffers.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-700 text-slate-400">
                      لا توجد خيارات مقارنة بعد. اضغط على أي باقة بالأعلى أو «خيار مخصص» لإضافة الخيارين الأول والثاني.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {comparisonOffers.map((offer, idx) => (
                        <div
                          key={offer.id}
                          className={`rounded-2xl border p-4 space-y-3 ${
                            offer.isRecommended
                              ? 'bg-amber-500/10 border-amber-500/50'
                              : 'bg-slate-950/75 border-slate-800'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={offer.label}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, { label: e.target.value })
                                }
                                className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-amber-300 font-bold"
                                placeholder="الخيار 1"
                              />
                              <input
                                type="text"
                                value={offer.title}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, { title: e.target.value })
                                }
                                className="min-w-[200px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-bold"
                                placeholder="عنوان النظام"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveComparisonOffer(idx, -1)}
                                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-35 text-slate-300"
                                title="تحريك للأعلى"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === comparisonOffers.length - 1}
                                onClick={() => handleMoveComparisonOffer(idx, 1)}
                                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-35 text-slate-300"
                                title="تحريك للأسفل"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCloneComparisonOffer(idx)}
                                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-teal-300 hover:bg-slate-800"
                                title="تكرار هذا الخيار"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateBuilderComparisonOffer(idx, { isRecommended: true })
                                }
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border whitespace-nowrap ${
                                  offer.isRecommended
                                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-amber-300'
                                }`}
                              >
                                <Star className="w-3 h-3" />
                                <span>{offer.isRecommended ? 'موصى به' : 'توصية'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setComparisonOffers((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                                title="حذف الخيار"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">نوع النظام</label>
                              <select
                                value={offer.systemType}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    systemType: e.target.value as 'On-Grid' | 'Hybrid' | 'Off-Grid',
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white"
                              >
                                <option value="Hybrid">هجين (Hybrid)</option>
                                <option value="On-Grid">أون-جريد (On-Grid)</option>
                                <option value="Off-Grid">أوف-جريد (Off-Grid)</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">التوصيل</label>
                              <select
                                value={offer.phaseType}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    phaseType: e.target.value as '1-Phase' | '3-Phase',
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white"
                              >
                                <option value="1-Phase">1 فاز</option>
                                <option value="3-Phase">3 فاز</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">عدد الألواح</label>
                              <input
                                type="number"
                                min={0}
                                value={offer.panelCount}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    panelCount: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">قدرة اللوح (W)</label>
                              <input
                                type="number"
                                min={100}
                                value={offer.panelPowerW}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    panelPowerW: Math.max(100, Number(e.target.value) || 620),
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">
                                {offer.panelCount > 0 ? 'قدرة الألواح (kWp — تلقائي)' : 'القدرة (kWp)'}
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                readOnly={offer.panelCount > 0}
                                value={computeSolarArrayKwp(
                                  offer.panelCount,
                                  offer.panelPowerW,
                                  offer.capacityKw
                                )}
                                onChange={(e) => {
                                  if (offer.panelCount > 0) return;
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    capacityKw: Math.max(0, Number(e.target.value) || 0),
                                  });
                                }}
                                title={
                                  offer.panelCount > 0
                                    ? 'تُحسب تلقائياً من عدد الألواح × قدرة اللوح لتعكس الإنتاجية الحقيقية'
                                    : undefined
                                }
                                className={`w-full border rounded-lg px-2 py-1.5 font-mono tabular-nums ${
                                  offer.panelCount > 0
                                    ? 'bg-slate-950/60 border-slate-800 text-emerald-300 cursor-not-allowed'
                                    : 'bg-slate-900 border-slate-700 text-white'
                                }`}
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">التخزين (kWh)</label>
                              <input
                                type="number"
                                step="0.5"
                                value={offer.batteryKwh}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    batteryKwh: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-mono tabular-nums"
                              />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-[10px] text-slate-400 mb-1">الانفيرتر</label>
                              <input
                                type="text"
                                value={offer.inverterLabel}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    inverterLabel: e.target.value,
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white"
                              />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-[10px] text-slate-400 mb-1">تفاصيل البطاريات</label>
                              <input
                                type="text"
                                value={offer.batterySummary}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    batterySummary: e.target.value,
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white"
                              />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-[10px] text-slate-400 mb-1">الكفالة</label>
                              <input
                                type="text"
                                value={offer.warrantySummary}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    warrantySummary: e.target.value,
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-emerald-300"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">قبل الخصم (اختياري)</label>
                              <input
                                type="number"
                                value={
                                  offer.beforeDiscountPriceIls
                                    ? Number(convertFromIls(offer.beforeDiscountPriceIls).toFixed(2))
                                    : ''
                                }
                                placeholder="—"
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    beforeDiscountPriceIls: e.target.value
                                      ? convertToIls(Math.max(0, Number(e.target.value) || 0))
                                      : undefined,
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-300 font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-amber-400 font-bold mb-1">
                                السعر النهائي ({currencySymbol})
                              </label>
                              <input
                                type="number"
                                value={Number(convertFromIls(offer.finalPriceIls).toFixed(2))}
                                onChange={(e) =>
                                  handleUpdateBuilderComparisonOffer(idx, {
                                    finalPriceIls: convertToIls(Math.max(0, Number(e.target.value) || 0)),
                                  })
                                }
                                className="w-full bg-slate-900 border border-amber-500/60 rounded-lg px-2 py-1.5 text-amber-300 font-mono font-black tabular-nums"
                              />
                            </div>
                            <div className="col-span-2 flex items-center justify-between bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px]">
                              <span className="text-slate-400">الإنتاج والتوفير التقديري (حسب الألواح):</span>
                              <span className="font-mono text-emerald-300 font-bold tabular-nums">
                                ≈ {estimateMonthlyKwhFromPanels(
                                  offer.panelCount,
                                  offer.panelPowerW,
                                  offer.capacityKw
                                ).toLocaleString('en-US')} kWh ·{' '}
                                {formatMoney(
                                  Math.round(
                                    estimateMonthlyKwhFromPanels(
                                      offer.panelCount,
                                      offer.panelPowerW,
                                      offer.capacityKw
                                    ) * (kwhTariffIls > 0 ? kwhTariffIls : DEFAULT_KWH_TARIFF_ILS)
                                  )
                                )}
                                /شهر
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setBuilderStep('customer')}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                    >
                      السابق: العميل
                    </button>
                    <button
                      type="button"
                      onClick={() => setBuilderStep('terms')}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
                    >
                      التالي: الفنيات والشروط
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: LIVE INTERACTIVE PRICING & PROFIT ENGINE */}
              {builderStep === 'pricing' && (
                <div className="p-5 space-y-5 text-xs">
                  {isComparisonOffer && comparisonOffers.length > 0 && items.length === 0 ? (
                    <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-4 space-y-3">
                      <div className="font-black text-amber-300 text-sm">
                        أنت الآن في وضع مقارنة عدة أنظمة
                      </div>
                      <p className="text-slate-200 leading-relaxed">
                        في وضع المقارنة يتم تعديل السعر النهائي لكل نظام مباشرة من تبويب «أنظمة المقارنة»، بينما تستخدم إعدادات الضريبة أدناه لتحديد الملاحظة الضريبية بالتقرير.
                      </p>
                      <button
                        type="button"
                        onClick={() => setBuilderStep('components')}
                        className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
                      >
                        الانتقال لتعديل أسعار أنظمة المقارنة
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Pricing Mode Switcher */}
                      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-black text-white">آلية احتساب السعر النهائي</h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              أي رقم تعدّله هنا (حديد، قواطع، ربح، خصم، ضريبة، أو سعر نهائي) ينعكس فوراً في التقرير والملخص.
                            </p>
                          </div>
                          <div className="inline-flex bg-slate-900 border border-slate-700 rounded-xl p-1 gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPricingMode('sell_prices')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                                pricingMode === 'sell_prices'
                                  ? 'bg-amber-500 text-slate-950 font-black'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              أسعار بيع البنود + التكاليف
                            </button>
                            <button
                              type="button"
                              onClick={() => setPricingMode('cost_plus')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                                pricingMode === 'cost_plus'
                                  ? 'bg-amber-500 text-slate-950 font-black'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              التكلفة + الربح المستهدف
                            </button>
                          </div>
                        </div>

                        {/* Cost Layers Inputs */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
                          <div>
                            <label className="block text-slate-400 mb-1">
                              {pricingMode === 'cost_plus' ? 'تكلفة شراء المواد' : 'مجموع بيع البنود'}
                            </label>
                            <div className="min-h-[40px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 font-mono font-bold text-slate-200 tabular-nums flex items-center">
                              {formatMoney(
                                pricingMode === 'cost_plus'
                                  ? builderMaterialPurchaseCost
                                  : builderItemsSellTotal
                              )}
                            </div>
                          </div>
                          <div>
                            <label className="block text-slate-300 font-bold mb-1">الحديد والتركيب ({currencySymbol})</label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={Number(convertFromIls(steelCost).toFixed(2))}
                              onChange={(e) =>
                                setSteelCost(convertToIls(Math.max(0, Number(e.target.value) || 0)))
                              }
                              className="w-full min-h-[40px] bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-white font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-300 font-bold mb-1">القواطع والمستلزمات ({currencySymbol})</label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={Number(convertFromIls(breakersCost).toFixed(2))}
                              onChange={(e) =>
                                setBreakersCost(convertToIls(Math.max(0, Number(e.target.value) || 0)))
                              }
                              className="w-full min-h-[40px] bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-white font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-300 font-bold mb-1">تكاليف إضافية ({currencySymbol})</label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={Number(convertFromIls(extraCosts).toFixed(2))}
                              onChange={(e) =>
                                setExtraCosts(convertToIls(Math.max(0, Number(e.target.value) || 0)))
                              }
                              className="w-full min-h-[40px] bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-white font-mono tabular-nums"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Target Profit + Quick Presets */}
                      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-black text-emerald-400 text-sm flex items-center gap-1.5">
                            <TrendingUp className="w-4 h-4" />
                            <span>الربح والهامش (ينعكس فوراً على السعر)</span>
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-400">
                            التكلفة الكلية للمشروع: <strong className="text-sky-300">{formatMoney(builderProjectCost)}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-emerald-300 font-bold mb-1">
                              الربح المستهدف ({currencySymbol})
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={Number(
                                convertFromIls(
                                  pricingMode === 'cost_plus' ? profitCost : Math.max(0, builderActualProfit)
                                ).toFixed(2)
                              )}
                              onChange={(e) => {
                                setPricingMode('cost_plus');
                                setProfitCost(convertToIls(Math.max(0, Number(e.target.value) || 0)));
                              }}
                              className="w-full min-h-[42px] bg-slate-900 border border-emerald-500/45 rounded-xl px-3 py-2 text-emerald-300 font-mono font-black text-sm tabular-nums"
                            />
                          </div>

                          <div>
                            <label className="block text-slate-300 font-bold mb-1">
                              نسبة الربح فوق التكلفة (%)
                            </label>
                            <div className="relative">
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                value={
                                  pricingMode === 'cost_plus'
                                    ? builderMarkupPercent
                                    : builderProjectCost > 0
                                      ? Number(((builderActualProfit / builderProjectCost) * 100).toFixed(1))
                                      : 0
                                }
                                onChange={(e) => handleApplyProfitPercent(Number(e.target.value) || 0)}
                                className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 pl-8 text-white font-mono font-bold text-sm tabular-nums"
                              />
                              <Percent className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            </div>
                          </div>

                          <div>
                            <label className="block text-amber-400 font-black mb-1">
                              السعر النهائي للعميل ({currencySymbol}) — تحرير مباشر
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={Number(convertFromIls(activeBuilderFinancials.finalTotal).toFixed(2))}
                              onChange={(e) => handleDirectFinalPriceChange(Number(e.target.value) || 0)}
                              className="w-full min-h-[42px] bg-amber-500/10 border border-amber-500/70 rounded-xl px-3 py-2 text-amber-300 font-mono font-black text-base tabular-nums"
                            />
                          </div>
                        </div>

                        {/* Quick Margin / Profit Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] text-slate-400 ml-1">تطبيق سريع:</span>
                          {[12, 15, 20, 25, 30].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => handleApplyProfitPercent(pct)}
                              className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-mono text-[11px] font-bold transition"
                            >
                              +{pct}%
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleApplyProfitPreset(10000)}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] transition"
                          >
                            كاش (10,000)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplyProfitPreset(15000)}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-300 font-bold text-[11px] transition"
                          >
                            شيكات (15,000)
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Structured Extra Charges (Installation, Transport, Labor, Other) & Document Currency */}
                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-black text-sky-300">
                      تكاليف التشغيل الإضافية وعملة المستند الرسمية
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">رسوم التركيب ({currencySymbol})</label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={Number(convertFromIls(extraCharges.installation || 0).toFixed(2))}
                          onChange={(e) =>
                            setExtraCharges((p) => ({
                              ...p,
                              installation: convertToIls(Math.max(0, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">النقل والتوصيل ({currencySymbol})</label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={Number(convertFromIls(extraCharges.transport || 0).toFixed(2))}
                          onChange={(e) =>
                            setExtraCharges((p) => ({
                              ...p,
                              transport: convertToIls(Math.max(0, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">أجور العمالة ({currencySymbol})</label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={Number(convertFromIls(extraCharges.labor || 0).toFixed(2))}
                          onChange={(e) =>
                            setExtraCharges((p) => ({
                              ...p,
                              labor: convertToIls(Math.max(0, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">مصاريف أخرى ({currencySymbol})</label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={Number(convertFromIls(extraCharges.other || 0).toFixed(2))}
                          onChange={(e) =>
                            setExtraCharges((p) => ({
                              ...p,
                              other: convertToIls(Math.max(0, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                      <div>
                        <label className="block text-[11px] text-slate-300 font-bold mb-1">عملة عرض السعر الرسمية</label>
                        <select
                          value={quoteCurrency}
                          onChange={(e) => {
                            const nextCur = e.target.value as 'ILS' | 'USD' | 'JOD';
                            setQuoteCurrency(nextCur);
                            setQuoteExchangeRate(QUOTATION_CURRENCY_META[nextCur].defaultRate);
                          }}
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                        >
                          <option value="ILS">شيكل إسرائيلي (ILS ₪)</option>
                          <option value="USD">دولار أمريكي (USD $)</option>
                          <option value="JOD">دينار أردني (JOD د.أ)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-300 font-bold mb-1">سعر الصرف مقابل الشيكل</label>
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          disabled={quoteCurrency === 'ILS'}
                          value={quoteCurrency === 'ILS' ? 1 : quoteExchangeRate}
                          onChange={(e) => setQuoteExchangeRate(Math.max(0.01, Number(e.target.value) || 1))}
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-amber-300 font-mono disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Tax & Discount Controls (Applies to Single & Comparison reports) */}
                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">احتساب الضريبة</label>
                      <select
                        value={taxMode}
                        onChange={(e) => setTaxMode(e.target.value as 'exclusive' | 'inclusive' | 'none')}
                        className="w-full min-h-[40px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="inclusive">شامل الضريبة ({vatRate}%)</option>
                        <option value="exclusive">إضافة {vatRate}% ضريبة</option>
                        <option value="none">بدون ضريبة</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">
                        الخصم الخاص ({currencySymbol})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={Number(convertFromIls(discountIls).toFixed(2))}
                        onChange={(e) =>
                          setDiscountIls(convertToIls(Math.max(0, Number(e.target.value) || 0)))
                        }
                        className="w-full min-h-[40px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-rose-300 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">نسبة الخصم (%)</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={
                            activeBuilderFinancials.rawSubTotal > 0
                              ? Number(
                                  ((discountIls / activeBuilderFinancials.rawSubTotal) * 100).toFixed(1)
                                )
                              : 0
                          }
                          onChange={(e) => {
                            const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                            setDiscountIls(
                              Math.round((activeBuilderFinancials.rawSubTotal * pct) / 100)
                            );
                          }}
                          className="w-full min-h-[40px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 pl-8 text-rose-300 font-mono tabular-nums"
                        />
                        <Percent className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                  </div>

                  {/* Admin Costing Breakdown Waterfall */}
                  {!isComparisonOffer && (
                    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <span className="font-bold text-slate-200 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                          <span>تفصيل التسعير والربحية (للإدارة فقط)</span>
                        </span>
                        <span className={`font-mono font-black tabular-nums ${marginToneClass}`}>
                          هامش الربح: {builderProfitMargin}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                          <span className="text-slate-400 block">الألواح</span>
                          <strong className="text-white font-mono tabular-nums">
                            {formatMoney(activeAdminCosting.panelsPrice)}
                          </strong>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                          <span className="text-slate-400 block">الانفيرتر</span>
                          <strong className="text-white font-mono tabular-nums">
                            {formatMoney(activeAdminCosting.inverterPrice)}
                          </strong>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                          <span className="text-slate-400 block">البطاريات والتخزين</span>
                          <strong className="text-white font-mono tabular-nums">
                            {formatMoney(activeAdminCosting.batteriesPrice)}
                          </strong>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                          <span className="text-slate-400 block">التكلفة الكلية</span>
                          <strong className="text-sky-300 font-mono tabular-nums">
                            {formatMoney(builderProjectCost)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setBuilderStep('components')}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                    >
                      السابق: المكونات
                    </button>
                    <button
                      type="button"
                      onClick={() => setBuilderStep('terms')}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
                    >
                      التالي: الفنيات والشروط
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 4: TECHNICAL OVERRIDES, LETTERHEAD & TERMS */}
              {builderStep === 'terms' && (
                <div className="p-5 space-y-5 text-xs">
                  <div className="space-y-3">
                    <h3 className="text-sm font-black text-white">المؤشرات الفنية وتقديرات التوفير</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-slate-400 mb-1">عدد BMS</label>
                        <input
                          type="number"
                          min={0}
                          placeholder={String(currentSystemSummary.bmsCount)}
                          value={bmsCountOverride}
                          onChange={(e) => setBmsCountOverride(e.target.value)}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">عدد Cabinet</label>
                        <input
                          type="number"
                          min={0}
                          placeholder={String(currentSystemSummary.cabinetCount)}
                          value={cabinetCountOverride}
                          onChange={(e) => setCabinetCountOverride(e.target.value)}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">نوع التوصيل</label>
                        <select
                          value={phaseTypeOverride}
                          onChange={(e) => setPhaseTypeOverride(e.target.value as '' | '1-Phase' | '3-Phase')}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        >
                          <option value="">تلقائي ({currentSystemSummary.phaseType})</option>
                          <option value="3-Phase">3 فاز</option>
                          <option value="1-Phase">1 فاز</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">تعرفة الكهرباء (₪/kWh)</label>
                        <input
                          type="number"
                          step="0.01"
                          min={0.1}
                          value={kwhTariffIls}
                          onChange={(e) => {
                            const nextTariff = Math.max(0.1, Number(e.target.value) || DEFAULT_KWH_TARIFF_ILS);
                            setKwhTariffIls(nextTariff);
                            if (isComparisonOffer && comparisonOffers.length > 0) {
                              setComparisonOffers((prev) =>
                                prev.map((o) => {
                                  const mKwh = estimateMonthlyKwhFromPanels(
                                    o.panelCount,
                                    o.panelPowerW,
                                    o.capacityKw
                                  );
                                  return {
                                    ...o,
                                    capacityKw: computeSolarArrayKwp(
                                      o.panelCount,
                                      o.panelPowerW,
                                      o.capacityKw
                                    ),
                                    expectedMonthlyKwh: mKwh,
                                    expectedMonthlySavingsIls: Math.round(mKwh * nextTariff),
                                  };
                                })
                              );
                            }
                          }}
                          className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-center"
                        />
                      </div>
                    </div>

                    {templateType === 'executive' && (
                      <div>
                        <label className="block text-amber-300 font-bold mb-1">
                          الوصف التنفيذي للنظام (يظهر في الصفحة الأولى للتقرير التنفيذي)
                        </label>
                        <textarea
                          rows={2}
                          value={systemDescription}
                          onChange={(e) => setSystemDescription(e.target.value)}
                          placeholder="ملخص تنفيذي عن كفاءة المنظومة وأهداف التوفير..."
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <h3 className="text-sm font-black text-white">شروط الدفع والتوريد والكفالة</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">شروط الدفع</label>
                        <input
                          type="text"
                          value={paymentTerms}
                          onChange={(e) => setPaymentTerms(e.target.value)}
                          className="w-full min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">التوريد والتركيب</label>
                        <input
                          type="text"
                          value={deliveryTerms}
                          onChange={(e) => setDeliveryTerms(e.target.value)}
                          className="w-full min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">ملخص الكفالة</label>
                        <input
                          type="text"
                          value={warrantyTerms}
                          onChange={(e) => setWarrantyTerms(e.target.value)}
                          className="w-full min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                        />
                      </div>
                    </div>
                    <h3 className="text-sm font-black text-white pt-1">الشروط والملاحظات الإضافية بالتقرير</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_NOTE_CLAUSES.map((clause) => (
                        <button
                          key={clause}
                          type="button"
                          onClick={() =>
                            setNotes((prev) =>
                              prev.includes(clause) ? prev : `${prev ? `${prev}\n` : ''}${clause}`
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] transition"
                        >
                          + {clause}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setNotes(DEFAULT_QUOTATION_NOTES)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 text-amber-300 text-[11px] font-bold"
                      >
                        استعادة الافتراضي
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white leading-relaxed"
                    />
                  </div>

                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <h3 className="text-sm font-black text-white">ترويسة الشركة وملاحظة النسخة</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={companyPhone}
                        onChange={(e) => setCompanyPhone(e.target.value)}
                        placeholder="هاتف الشركة بالتقرير"
                        className="min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={companyEmail}
                        onChange={(e) => setCompanyEmail(e.target.value)}
                        placeholder="بريد الشركة"
                        className="min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={companyWebsite}
                        onChange={(e) => setCompanyWebsite(e.target.value)}
                        placeholder="الموقع الإلكتروني"
                        className="min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">سبب التعديل / ملاحظة النسخة</label>
                      <input
                        type="text"
                        value={versionReasonInput}
                        onChange={(e) => setVersionReasonInput(e.target.value)}
                        placeholder="مثال: تعديل عدد الألواح وتخفيض السعر للعميل"
                        className="w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setBuilderStep('pricing')}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                    >
                      السابق: التسعير
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveQuotationInPlace(false)}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-1.5"
                    >
                      <BookmarkPlus className="w-4 h-4" />
                      <span>حفظ العرض الآن</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* STICKY LIVE FINANCIAL & SPEC SUMMARY SIDEBAR (4 cols) */}
            <aside className="lg:col-span-4 xl:sticky xl:top-20 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              {/* Client & Project Overview */}
              <div className="border-b border-slate-800 pb-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-amber-400 font-bold tabular-nums">
                    {quotationNumber} · V{currentVersion}
                  </span>
                  <span className="text-[11px] font-bold text-slate-300">
                    {isComparisonOffer
                      ? `مقارنة (${comparisonOffers.length} أنظمة)`
                      : `${currentSystemSummary.systemType} · ${currentSystemSummary.phaseType}`}
                  </span>
                </div>
                <div className="font-black text-white text-base truncate">
                  {clientName.trim() || 'عميل جديد'}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {projectName.trim() || autoProjectTitleHint}
                </div>
              </div>

              {/* Authoritative Customer Final Price Card */}
              <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-4 space-y-2 text-center">
                <div className="text-xs font-bold text-amber-200">
                  {isComparisonOffer ? 'سعر الخيار الموصى به للعميل' : 'السعر النهائي للعميل'}
                </div>
                <div className="text-3xl font-black font-mono text-amber-400 tabular-nums">
                  {formatMoney(activeBuilderFinancials.finalTotal)}
                </div>
                <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                  {taxMode === 'none'
                    ? 'بدون ضريبة مضافة'
                    : taxMode === 'exclusive'
                      ? `شامل ضريبة ${vatRate}% (${formatMoney(activeBuilderFinancials.taxAmount)})`
                      : `شامل ضريبة القيمة المضافة (${vatRate}%)`}
                  {activeBuilderFinancials.discount > 0
                    ? ` · خصم ${formatMoney(activeBuilderFinancials.discount)}`
                    : ''}
                </div>
              </div>

              {/* System Specs Live Metrics */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Sun className="w-3 h-3 text-amber-400" /> الألواح والقدرة
                  </div>
                  <div className="font-mono font-black text-white tabular-nums mt-1">
                    {currentSystemSummary.totalKwp} kWp
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {currentSystemSummary.panelCount} لوح
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <BatteryCharging className="w-3 h-3 text-emerald-400" /> التخزين
                  </div>
                  <div className="font-mono font-black text-white tabular-nums mt-1">
                    {currentSystemSummary.totalBatteryKwh > 0
                      ? `${currentSystemSummary.totalBatteryKwh} kWh`
                      : 'بدون'}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {currentSystemSummary.batteryCount > 0
                      ? `${currentSystemSummary.batteryCount} بطارية`
                      : currentSystemSummary.cabinetCount > 0
                        ? `${currentSystemSummary.cabinetCount} خزانة`
                        : 'On-Grid'}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Cpu className="w-3 h-3 text-sky-400" /> الانفيرتر
                  </div>
                  <div className="font-bold text-white text-[11px] truncate mt-1" title={currentSystemSummary.inverterLabel}>
                    {currentSystemSummary.inverterLabel}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] text-slate-400">الإنتاج والتوفير</div>
                  <div className="font-mono font-black text-emerald-400 tabular-nums mt-1">
                    ≈ {currentSystemSummary.expectedMonthlyKwh.toLocaleString('en-US')} kWh
                  </div>
                  <div className="text-[11px] text-sky-300 font-mono tabular-nums">
                    {formatMoney(currentSystemSummary.expectedMonthlySavingsIls)} / شهر
                  </div>
                </div>
              </div>

              {/* Admin Cost & Margin Live Check */}
              {!isComparisonOffer && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-300">
                    <span>التكلفة الإجمالية:</span>
                    <span className="font-mono font-bold tabular-nums text-sky-300">
                      {formatMoney(builderProjectCost)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span>الحديد والقواطع والإضافي:</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(builderOverheadCost)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800 font-black">
                    <span className="text-slate-200">صافي الربح ({builderProfitMargin}%):</span>
                    <span className={`font-mono tabular-nums ${marginToneClass}`}>
                      {formatMoney(builderActualProfit)}
                    </span>
                  </div>
                </div>
              )}

              {/* Quick Actions */}
              <div className="space-y-2 text-xs pt-1">
                <button
                  type="button"
                  onClick={() => handleSaveQuotationInPlace(isEditingLockedRecord)}
                  className="w-full min-h-[42px] py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                >
                  <BookmarkPlus className="w-4 h-4" />
                  <span>
                    {isEditingLockedRecord
                      ? `حفظ كنسخة جديدة (V${currentVersion + 1})`
                      : `حفظ العرض (V${currentVersion})`}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewModalQuote(buildCurrentQuoteSnapshot())}
                    className="min-h-[40px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4" />
                    <span>معاينة A4</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={() => void handleExportQuotationPdf(buildCurrentQuoteSnapshot())}
                    className="min-h-[40px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition whitespace-nowrap"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>{isExportingPdf ? 'تصدير...' : 'تحميل PDF'}</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Slide-Over Details Drawer */}
      <QuotationDetailsDrawer
        quotation={activeDrawerQuote}
        products={products}
        savedContracts={savedContracts}
        formatMoney={formatMoney}
        vatRate={vatRate}
        isExportingPdf={isExportingPdf}
        buildWaText={buildQuotationWaTextFor}
        buildMailtoUrl={buildMailtoUrlFor}
        onClose={() => setDrawerQuoteId(null)}
        onPreview={(q) => setPreviewModalQuote(q)}
        onPrint={handlePrintQuotation}
        onEdit={handleLoadQuotationIntoBuilder}
        onDuplicate={handleDuplicateQuotation}
        onExportPdf={(q) => void handleExportQuotationPdf(q)}
        onArchiveToggle={handleArchiveToggle}
        onDelete={(q) => setPendingDeleteQuote(q)}
        onCreateNewVersion={(q) => {
          setNewVersionTargetQuote(q);
          setNewVersionReason('تعديل السعر أو المواصفات للنسخة الجديدة');
        }}
        onRestoreVersion={handleRestoreVersion}
        onOpenCompare={(q) => setCompareQuoteId(q.id)}
        onConvertToContract={onConvertToContract ? handleConvertSavedToContract : undefined}
      />

      {/* Version Comparison Modal */}
      <VersionComparisonModal
        quotation={activeCompareQuote}
        products={products}
        formatMoney={formatMoney}
        vatRate={vatRate}
        onClose={() => setCompareQuoteId(null)}
        onApproveVersion={(verNo) => {
          if (!activeCompareQuote) return;
          handleTransitionStatus(activeCompareQuote, 'accepted', false);
          showToast(`تم اعتماد النسخة V${verNo} كعرض مقبول.`);
        }}
        onCreateNewVersion={() => {
          if (!activeCompareQuote) return;
          setNewVersionTargetQuote(activeCompareQuote);
          setNewVersionReason('نسخة معدلة بعد مقارنة الإصدارات');
        }}
        onExportPdf={() => {
          if (activeCompareQuote) void handleExportQuotationPdf(activeCompareQuote);
        }}
        onConvertToContract={
          onConvertToContract
            ? (verNo) => {
                if (activeCompareQuote) handleConvertSavedToContract(activeCompareQuote, verNo);
              }
            : undefined
        }
        onArchive={() => {
          if (activeCompareQuote) {
            handleArchiveToggle(activeCompareQuote);
            setCompareQuoteId(null);
          }
        }}
      />

      {/* New Quotation Type Prompt */}
      {newQuotePromptOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNewQuotePromptOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <GitCompare className="w-5 h-5 text-amber-400" />
                  <span>هل يطلب العميل مقارنة بين عدة أنظمة مع الأسعار النهائية؟</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  اختر «مقارنة عدة أنظمة» لإعداد جدول مقارنة رسمي بأسعارهم النهائية وتصديره بملف PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewQuotePromptOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                onClick={() => handleNewBlankQuotation('single')}
                className="p-4 rounded-xl border border-slate-700 hover:border-sky-500/60 bg-slate-950/80 text-right space-y-1.5 transition"
              >
                <div className="font-black text-white text-sm flex items-center gap-1.5">
                  <FilePlus2 className="w-4 h-4 text-sky-400" />
                  <span>نظام واحد (عرض قياسي)</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  إنشاء عرض سعر لنظام شمسي واحد بمكوناته وتسعيره المباشر.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleNewBlankQuotation('comparison')}
                className="p-4 rounded-xl border border-amber-500/60 hover:bg-amber-500/15 bg-amber-500/10 text-right space-y-1.5 transition"
              >
                <div className="font-black text-amber-300 text-sm flex items-center gap-1.5">
                  <GitCompare className="w-4 h-4 text-amber-400" />
                  <span>مقارنة عدة أنظمة + PDF</span>
                </div>
                <p className="text-[11px] text-slate-300">
                  إضافة أكثر من نظام للعميل مع الأسعار النهائية وتصدير جدول مقارنة PDF.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick < 30s Quotation Creation Modal */}
      <QuickQuotationModal
        open={quickModalOpen}
        clients={clients}
        products={products}
        solarSystems={solarSystems}
        nextQuotationNumber={nextQuotationNumber}
        actorName={actorName}
        formatMoney={formatMoney}
        onClose={() => setQuickModalOpen(false)}
        onSaveFastQuotation={(quote, options) => {
          onSaveQuotation(quote);
          if (options?.openInEditorAfterSave) {
            handleLoadQuotationIntoBuilder(quote);
          } else {
            setDrawerQuoteId(quote.id);
            showToast(
              quote.isComparisonOffer
                ? `تم حفظ عرض المقارنة ${quote.quotationNumber} (${quote.comparisonOffers?.length || 0} أنظمة) بنجاح.`
                : `تم حفظ عرض السعر ${quote.quotationNumber} (V1) بنجاح.`
            );
            if (options?.exportPdfAfterSave) {
              void handleExportQuotationPdf(quote);
            }
          }
        }}
      />

      {/* Create New Version Reason Modal */}
      {newVersionTargetQuote && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNewVersionTargetQuote(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-indigo-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <GitBranch className="w-5 h-5 text-indigo-400" />
                <span>
                  إنشاء نسخة جديدة V{(newVersionTargetQuote.currentVersion || 1) + 1}
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                سيتم حفظ النسخة السابقة دون فقدان أي بيانات وإتاحة المقارنة بين الإصدارات.
              </p>
            </div>
            <div>
              <label className="block text-xs text-slate-300 font-bold mb-1">سبب التعديل / ملاحظة النسخة</label>
              <input
                type="text"
                value={newVersionReason}
                onChange={(e) => setNewVersionReason(e.target.value)}
                placeholder="مثال: تخفيض السعر أو تغيير عدد الألواح"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setNewVersionTargetQuote(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleCreateNewVersionFromCard(newVersionTargetQuote, newVersionReason)}
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black"
              >
                إنشاء وحفظ النسخة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Delete Quotation Confirmation Modal */}
      {pendingDeleteQuote && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingDeleteQuote(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-white">هل أنت متأكد من حذف عرض السعر؟</h3>
                <p className="text-xs text-slate-300">
                  {pendingDeleteQuote.quotationNumber} —{' '}
                  <strong className="text-amber-400">{pendingDeleteQuote.clientName}</strong>
                </p>
                <p className="text-xs text-rose-300 font-medium">لن يمكن التراجع عن العملية.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setPendingDeleteQuote(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteQuotation}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black"
              >
                حذف العرض
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Delete Item Confirmation Modal */}
      {pendingDeleteItemIndex !== null && items[pendingDeleteItemIndex] && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingDeleteItemIndex(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-white">حذف بند من عرض السعر</h3>
                <p className="text-xs text-slate-300">
                  هل تريد حذف البند{' '}
                  <strong className="text-amber-400">{items[pendingDeleteItemIndex].name}</strong>؟
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setPendingDeleteItemIndex(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleRemoveItem(pendingDeleteItemIndex)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Convert-to-Contract Confirmation Modal */}
      {pendingConvertQuote && onConvertToContract && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingConvertQuote(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-sky-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 text-xs">
                <h3 className="text-base font-black text-white">تحويل عرض السعر إلى عقد رسمي</h3>
                <p className="text-slate-300">
                  العرض: <strong className="font-mono text-amber-400">{pendingConvertQuote.quote.quotationNumber}</strong>{' '}
                  — العميل: <strong className="text-white">{pendingConvertQuote.quote.clientName}</strong>
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  سيتم نسخ جميع المكونات والتسعير والخصم والضريبة تلقائياً إلى قسم العقود الرسمية وحجز الكميات المطلوبة في المستودع.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setPendingConvertQuote(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() =>
                  handleConvertSavedToContract(pendingConvertQuote.quote, pendingConvertQuote.versionNo)
                }
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black flex items-center gap-1.5"
              >
                <FileSignature className="w-4 h-4" />
                <span>تأكيد التحويل للعقد</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official White A4 Quotation Preview Modal */}
      {previewModalQuote && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex flex-col overflow-hidden"
          onClick={() => setPreviewModalQuote(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-black text-white text-sm">
                معاينة التقرير الرسمي لعرض السعر — {previewModalQuote.quotationNumber}
              </span>
              <div className="inline-flex bg-slate-950 border border-slate-700 rounded-xl p-1 gap-1">
                {[
                  { key: 'compact' as const, label: 'مختصر' },
                  { key: 'professional' as const, label: 'احترافي' },
                  { key: 'executive' as const, label: 'تنفيذي' },
                ].map((tpl) => {
                  const isActive = (previewModalQuote.templateType || 'professional') === tpl.key;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => {
                        setPreviewModalQuote({ ...previewModalQuote, templateType: tpl.key });
                        if (quoteSubView === 'builder') {
                          setTemplateType(tpl.key);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                        isActive ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  );
                })}
              </div>
              {!previewModalQuote.isComparisonOffer && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !Boolean(previewModalQuote.showItemPrices);
                    setPreviewModalQuote({ ...previewModalQuote, showItemPrices: next });
                    if (quoteSubView === 'builder') {
                      setShowItemPrices(next);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition ${
                    previewModalQuote.showItemPrices
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-950 border-slate-700 text-amber-300 hover:border-amber-500/50'
                  }`}
                >
                  {previewModalQuote.showItemPrices ? 'الوضع: تفصيل أسعار البنود' : 'الوضع: السعر النهائي فقط'}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => void handleExportQuotationPdf(previewModalQuote)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-1.5 disabled:opacity-50"
              >
                <FileDown className="w-4 h-4" />
                <span>{isExportingPdf ? 'جاري التصدير...' : 'تحميل PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintQuotation(previewModalQuote)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>طباعة مباشرة</span>
              </button>
              <a
                href={buildWhatsAppUrl(
                  previewModalQuote.clientPhone || '',
                  buildQuotationWaTextFor(previewModalQuote)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                <span>واتساب</span>
              </a>
              <a
                href={buildMailtoUrlFor(previewModalQuote)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-indigo-600/25 border border-indigo-500/40 text-indigo-200 font-bold flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4" />
                <span>إيميل</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewModalQuote(null)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                <span>إغلاق</span>
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 overflow-auto p-4 sm:p-8 flex justify-center items-start bg-slate-800/80"
          >
            <div className="contract-preview-stage">
              <QuotationOfficialReportSheet
                quotation={previewModalQuote}
                products={products}
                settings={settings}
                formatMoney={formatMoney}
                vatRate={vatRate}
              />
            </div>
          </div>
        </div>
      )}

      {/* Print-Only Authoritative Official A4 Pages */}
      <div className="hidden print:block print-only-container">
        <QuotationOfficialReportSheet
          quotation={activePrintQuote}
          products={products}
          settings={settings}
          formatMoney={formatMoney}
          vatRate={vatRate}
        />
      </div>

      {/* Offscreen White A4 Quotation Sheet for Direct PDF Export */}
      <div
        ref={pdfExportRef}
        aria-hidden="true"
        style={{ position: 'fixed', left: '-20000px', top: 0, width: '210mm', pointerEvents: 'none', opacity: 1 }}
      >
        <QuotationOfficialReportSheet
          quotation={activePdfQuote}
          products={products}
          settings={settings}
          formatMoney={formatMoney}
          vatRate={vatRate}
        />
      </div>
    </div>
  );
};
