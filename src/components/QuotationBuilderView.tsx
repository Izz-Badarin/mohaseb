import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Client,
  Product,
  QuotationContractDraft,
  QuotationItem,
  QuotationPricingBreakdown,
  QuotationSystemSpec,
  QuotationTemplateType,
  SavedQuotation,
  SolarSystemPackage,
} from '../types';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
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
  FolderOpen,
  GitBranch,
  GitCompare,
  Kanban,
  LayoutGrid,
  Lock,
  Mail,
  MapPin,
  MoreVertical,
  Phone,
  Plus,
  PlusCircle,
  Printer,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { RawafidLogo } from './RawafidLogo';
import { useAppSettings } from '../contexts/SettingsContext';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { exportA4PagesToPdf } from '../utils/pdfExport';
import {
  appendQuotationLog,
  buildContractDraftFromQuotation,
  buildQuotationVersionSnapshot,
  computePricingFromBreakdown,
  computeQuotationInternalCosting,
  computeQuotationTotals,
  DEFAULT_QUOTATION_NOTES,
  ensureQuotationVersionsInitialized,
  KANBAN_COLUMNS,
  NormalizedQuotationStatus,
  normalizeQuotationStatus,
  QUOTATION_STATUS_META,
  resolveQuotationFinancials,
  sanitizeQuotationNotes,
  summarizeQuotationSystem,
  validateQuotationTransition,
} from '../services/quotationWorkflow';
import { QuotationDetailsDrawer } from './quotation/QuotationDetailsDrawer';
import { VersionComparisonModal } from './quotation/VersionComparisonModal';
import { QuickQuotationModal } from './quotation/QuickQuotationModal';
import { QuotationOfficialReportSheet } from './quotation/QuotationOfficialReportSheet';

interface QuotationBuilderViewProps {
  products: Product[];
  clients?: Client[];
  solarSystems?: SolarSystemPackage[];
  savedQuotations: SavedQuotation[];
  actorName?: string;
  initialFocusQuoteId?: string | null;
  onClearFocusQuoteId?: () => void;
  onSaveQuotation: (quotation: SavedQuotation) => void;
  onDeleteQuotation: (id: string) => void;
  onConvertToContract?: (draft: QuotationContractDraft) => void;
}

type QuoteSubView = 'kanban' | 'cards' | 'builder' | 'archive';

export const QuotationBuilderView: React.FC<QuotationBuilderViewProps> = ({
  products,
  clients = [],
  solarSystems = [],
  savedQuotations,
  actorName = 'الإدارة',
  initialFocusQuoteId,
  onClearFocusQuoteId,
  onSaveQuotation,
  onDeleteQuotation,
  onConvertToContract,
}) => {
  const { settings, currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();
  const vatRate = settings.vatRate ?? 16;

  // Normalize all saved quotations so every item has initialized versions & normalized status
  const normalizedQuotations = useMemo(
    () => savedQuotations.map((q) => ensureQuotationVersionsInitialized(q, actorName)),
    [savedQuotations, actorName]
  );

  // Builder state
  const [activeQuoteId, setActiveQuoteId] = useState<string>('');
  const [quotationNumber, setQuotationNumber] = useState<string>(
    () => `QT-2026-${String(savedQuotations.length + 1001).padStart(4, '0')}`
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
  const [kwhTariffIls, setKwhTariffIls] = useState<number>(0.58);
  const [bmsCountOverride, setBmsCountOverride] = useState<string>('');
  const [cabinetCountOverride, setCabinetCountOverride] = useState<string>('');
  const [phaseTypeOverride, setPhaseTypeOverride] = useState<'' | '1-Phase' | '3-Phase'>('');
  const [showItemPrices, setShowItemPrices] = useState<boolean>(false);
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [currentVersion, setCurrentVersion] = useState<number>(1);
  const [systemSpec, setSystemSpec] = useState<QuotationSystemSpec | undefined>(undefined);
  const [steelCost, setSteelCost] = useState<number>(0);
  const [breakersCost, setBreakersCost] = useState<number>(0);
  const [extraCosts, setExtraCosts] = useState<number>(0);
  const [profitCost, setProfitCost] = useState<number>(0);
  const [versionReasonInput, setVersionReasonInput] = useState<string>('');

  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [addQty, setAddQty] = useState(1);
  const [productSearch, setProductSearch] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [selectedSystemId, setSelectedSystemId] = useState('');

  const [customName, setCustomName] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customWarranty, setCustomWarranty] = useState('حسب مواصفات الوكيل');
  const [customQty, setCustomQty] = useState(1);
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
  const [previewModalQuote, setPreviewModalQuote] = useState<SavedQuotation | null>(null);
  const [printRenderQuote, setPrintRenderQuote] = useState<SavedQuotation | null>(null);
  const [pendingDeleteQuote, setPendingDeleteQuote] = useState<SavedQuotation | null>(null);
  const [openMenuQuoteId, setOpenMenuQuoteId] = useState<string | null>(null);
  const [newVersionTargetQuote, setNewVersionTargetQuote] = useState<SavedQuotation | null>(null);
  const [newVersionReason, setNewVersionReason] = useState<string>('تعديل المواصفات والسعر بعد التفاوض');

  // Kanban Drag & Drop
  const [draggingQuoteId, setDraggingQuoteId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<NormalizedQuotationStatus | null>(null);

  const [shareToast, setShareToast] = useState<string | null>(null);
  const [transitionWarning, setTransitionWarning] = useState<string | null>(null);
  const [waPanelOpen, setWaPanelOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'form' | 'preview'>('form');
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

  // Focus newly created quotation from Smart Calculator automatically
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
    () => `QT-2026-${String(normalizedQuotations.length + 1001).padStart(4, '0')}`,
    [normalizedQuotations.length]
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
      const st = normalizeQuotationStatus(sq.status);
      const sum = summarizeQuotationSystem(sq, products, vatRate);
      totalValueIls += sum.finalPrice;
      if (st === 'negotiation') negotiationCount += 1;
      if (st === 'accepted') acceptedCount += 1;
      if (st === 'rejected') rejectedCount += 1;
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
      archivedCount: normalizedQuotations.filter((q) => q.isArchived || normalizeQuotationStatus(q.status) === 'cancelled').length,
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

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.model || '').toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const filteredQuotations = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    const now = new Date();
    const todayIso = now.toISOString().split('T')[0];

    return normalizedQuotations.filter((sq) => {
      const st = normalizeQuotationStatus(sq.status);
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

  // Builder totals & optional costing breakdown
  const currentTotals = useMemo(
    () => computeQuotationTotals(items, discountIls, taxMode, vatRate),
    [items, discountIls, taxMode, vatRate]
  );
  const { rawSubTotal, subTotal, taxAmount, totalAmount } = currentTotals;

  const currentPricingSnapshot: QuotationPricingBreakdown = useMemo(() => {
    const hasCustomBreakdown = steelCost > 0 || breakersCost > 0 || extraCosts > 0 || profitCost > 0;
    const itemBasedTotal = items.length > 0 ? Math.round(totalAmount) : 0;
    if (hasCustomBreakdown) {
      return computePricingFromBreakdown({
        materials: Math.max(0, Math.round(rawSubTotal)),
        steelAndInstallation: steelCost,
        breakersAndAccessories: breakersCost,
        extraCosts,
        profit: profitCost,
      });
    }
    return {
      materials: Math.round(itemBasedTotal * 0.78),
      steelAndInstallation: 0,
      breakersAndAccessories: 0,
      extraCosts: 0,
      profit: Math.max(0, Math.round(itemBasedTotal * 0.22)),
      totalPrice: itemBasedTotal,
    };
  }, [items.length, rawSubTotal, totalAmount, steelCost, breakersCost, extraCosts, profitCost]);

  const parsedBmsOverride =
    bmsCountOverride.trim() !== '' && Number.isFinite(Number(bmsCountOverride))
      ? Math.max(0, Number(bmsCountOverride))
      : undefined;
  const parsedCabinetOverride =
    cabinetCountOverride.trim() !== '' && Number.isFinite(Number(cabinetCountOverride))
      ? Math.max(0, Number(cabinetCountOverride))
      : undefined;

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
      projectName,
      taxMode,
      discount: discountIls,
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
      kwhTariffIls: kwhTariffIls > 0 ? kwhTariffIls : 0.58,
      bmsCountOverride: parsedBmsOverride,
      cabinetCountOverride: parsedCabinetOverride,
      phaseTypeOverride: phaseTypeOverride || undefined,
      showItemPrices,
      currentVersion: targetVer,
      systemSpec,
      pricing: currentPricingSnapshot,
      versions: existing?.versions,
      activityLogs: existing?.activityLogs,
      isArchived: existing?.isArchived,
      archivedAt: existing?.archivedAt,
      convertedContractId: existing?.convertedContractId,
      convertedContractNumber: existing?.convertedContractNumber,
      createdBy: existing?.createdBy || actorName,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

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
      products,
      vatRate,
    ]
  );

  const handleSaveQuotationInPlace = (asNewVersion = false, customReason?: string) => {
    const id = activeQuoteId || `qt-${Date.now()}`;
    const existing = activeQuoteId
      ? normalizedQuotations.find((q) => q.id === activeQuoteId)
      : undefined;
    const nextVer = asNewVersion && existing ? (existing.currentVersion || 1) + 1 : currentVersion || 1;
    const base = buildCurrentQuoteSnapshot(id, nextVer);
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
      details: `${reason} — الإجمالي: ${formatMoney(currentPricingSnapshot.totalPrice)}`,
      actor: actorName,
      newStatus: quoteStatus,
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
    setDiscountIls(q.discount);
    setNotes(sanitizeQuotationNotes(q.notes));
    setTemplateType(q.templateType || 'professional');
    setPreparedBy(q.preparedBy || q.assignedEngineer || settings.managers[0]?.name || 'مالك حريبات');
    setReviewedBy(q.reviewedBy || settings.managers[1]?.name || 'عزالدين بدارين');
    setCompanyPhone(q.companyPhone || '');
    setCompanyEmail(q.companyEmail || '');
    setCompanyWebsite(q.companyWebsite || 'https://rawafid-nu.vercel.app');
    setSystemDescription(q.systemDescription || '');
    setKwhTariffIls(q.kwhTariffIls || 0.58);
    setBmsCountOverride(
      typeof q.bmsCountOverride === 'number' ? String(q.bmsCountOverride) : ''
    );
    setCabinetCountOverride(
      typeof q.cabinetCountOverride === 'number' ? String(q.cabinetCountOverride) : ''
    );
    setPhaseTypeOverride(q.phaseTypeOverride || '');
    setShowItemPrices(Boolean(q.showItemPrices));
    setItems(q.items);
    setCurrentVersion(q.currentVersion || 1);
    setSystemSpec(q.systemSpec);
    setSteelCost(q.pricing?.steelAndInstallation || 0);
    setBreakersCost(q.pricing?.breakersAndAccessories || 0);
    setExtraCosts(q.pricing?.extraCosts || 0);
    setProfitCost(q.pricing?.profit || 0);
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

    const updated: SavedQuotation = {
      ...q,
      status: targetStatus,
      activityLogs: updatedLogs,
      updatedAt: new Date().toISOString(),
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
    const targetVer = versionNo || q.currentVersion || 1;
    const draft = buildContractDraftFromQuotation(q, vatRate, targetVer);

    const updated: SavedQuotation = {
      ...q,
      status: 'converted',
      activityLogs: appendQuotationLog(q.activityLogs, {
        action: 'تحويل إلى عقد رسمي',
        details: `تم تحويل الإصدار V${targetVer} إلى عقد رسمي بقيمة ${formatMoney(draft.totalAmountIls)}`,
        actor: actorName,
        oldStatus: normalizeQuotationStatus(q.status),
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
    onConvertToContract(draft);
  };

  const handleNewBlankQuotation = () => {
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
    setNotes(DEFAULT_QUOTATION_NOTES);
    setTemplateType('professional');
    setPreparedBy(settings.managers[0]?.name || 'مالك حريبات');
    setReviewedBy(settings.managers[1]?.name || 'عزالدين بدارين');
    setCompanyPhone('');
    setCompanyEmail('');
    setCompanyWebsite('https://rawafid-nu.vercel.app');
    setSystemDescription('');
    setKwhTariffIls(0.58);
    setBmsCountOverride('');
    setCabinetCountOverride('');
    setPhaseTypeOverride('');
    setShowItemPrices(false);
    setItems([]);
    setCurrentVersion(1);
    setSystemSpec(undefined);
    setSteelCost(0);
    setBreakersCost(0);
    setExtraCosts(0);
    setProfitCost(0);
    setQuoteSubView('builder');
    showToast('تم فتح محرر عرض سعر جديد.');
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
    setItems((prev) => [
      ...prev,
      {
        productId: `sys-${sys.id}`,
        name: `${sys.name} — ${sys.capacityKW} kW (${sys.components.slice(0, 3).join(' + ')})`,
        qty: 1,
        price: Number(sys.price) || 0,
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

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const qtyToAdd = Math.max(1, Number(addQty) || 1);
    const existingIndex = items.findIndex((i) => i.productId === prod.id);
    if (existingIndex >= 0) {
      const updated = [...items];
      updated[existingIndex] = { ...updated[existingIndex], qty: updated[existingIndex].qty + qtyToAdd };
      setItems(updated);
    } else {
      setItems([
        ...items,
        {
          productId: prod.id,
          name: prod.brand ? `${prod.brand} - ${prod.name}` : prod.name,
          description: prod.specs || (prod.model ? `موديل ${prod.model}` : ''),
          warranty: inferWarrantyForProduct(prod),
          qty: qtyToAdd,
          price: prod.sellingPrice,
        },
      ]);
    }
    setAddQty(1);
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    const priceIls = convertToIls(Number(customPriceDisplay) || 0);
    setItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        name: trimmed,
        description: customDescription.trim() || undefined,
        warranty: customWarranty.trim() || 'حسب المواصفات المعتمدة',
        qty: Math.max(1, Number(customQty) || 1),
        price: priceIls,
      },
    ]);
    setCustomName('');
    setCustomDescription('');
    setCustomWarranty('حسب مواصفات الوكيل');
    setCustomQty(1);
  };

  const handleUpdateItem = (idx: number, patch: Partial<QuotationItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const buildQuotationWaTextFor = (q: SavedQuotation) => {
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
  const activeBuilderFinancials = resolveQuotationFinancials(
    {
      items,
      discount: discountIls,
      taxMode,
      pricing: currentPricingSnapshot,
    },
    vatRate
  );
  const activeAdminCosting = computeQuotationInternalCosting(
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
    },
    products,
    vatRate
  );

  return (
    <div className="space-y-5" onClick={() => openMenuQuoteId && setOpenMenuQuoteId(null)}>
      {/* Dashboard KPI Strip Above Kanban */}
      <div className="no-print grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400">إجمالي العروض</div>
          <div className="text-2xl font-black font-mono tabular-nums text-white mt-1">
            {dashboardKpis.totalCount}
          </div>
        </div>
        <div className="bg-slate-900 border border-orange-500/30 rounded-2xl p-3.5">
          <div className="text-[11px] text-orange-300">قيد التفاوض</div>
          <div className="text-2xl font-black font-mono tabular-nums text-orange-400 mt-1">
            {dashboardKpis.negotiationCount}
          </div>
        </div>
        <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-3.5">
          <div className="text-[11px] text-emerald-300">مقبولة</div>
          <div className="text-2xl font-black font-mono tabular-nums text-emerald-400 mt-1">
            {dashboardKpis.acceptedCount}
          </div>
        </div>
        <div className="bg-slate-900 border border-rose-500/30 rounded-2xl p-3.5">
          <div className="text-[11px] text-rose-300">مرفوضة</div>
          <div className="text-2xl font-black font-mono tabular-nums text-rose-400 mt-1">
            {dashboardKpis.rejectedCount}
          </div>
        </div>
        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-3.5">
          <div className="text-[11px] text-amber-300">إجمالي قيمة العروض</div>
          <div className="text-lg font-black font-mono tabular-nums text-amber-400 mt-1 truncate">
            {formatMoney(dashboardKpis.totalValueIls)}
          </div>
        </div>
        <div className="bg-slate-900 border border-sky-500/30 rounded-2xl p-3.5">
          <div className="text-[11px] text-sky-300">محوّلة لعقود ({dashboardKpis.convertedCount})</div>
          <div className="text-lg font-black font-mono tabular-nums text-sky-400 mt-1 truncate">
            {formatMoney(dashboardKpis.convertedValueIls)}
          </div>
        </div>
      </div>

      {/* Header + Sub-Navigation + Fast Quote CTA */}
      <div className="no-print bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-lg space-y-3">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-400" />
              قسم عروض الأسعار والإصدارات (مرحلة ما قبل العقد)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              تجهيز عرض سعر رسمي خلال أقل من 30 ثانية، إدارة التفاوض والإصدارات، المقارنة بالألوان، ثم التحويل لعقد رسمي عند موافقة العميل.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setQuickModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition whitespace-nowrap"
            >
              <Zap className="w-4 h-4" />
              <span>عرض سعر سريع (30 ثانية)</span>
            </button>

            <button
              type="button"
              onClick={handleNewBlankQuotation}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4 text-amber-400" />
              <span>عرض جديد في المحرر</span>
            </button>

            {quoteSubView === 'builder' && (
              <>
                <button
                  type="button"
                  onClick={() => setPreviewModalQuote(buildCurrentQuoteSnapshot())}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/35 hover:bg-sky-500/30 font-bold text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                >
                  <Eye className="w-4 h-4" />
                  <span>معاينة العرض</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveQuotationInPlace(false)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-600/20 text-teal-300 border border-teal-500/30 hover:bg-teal-600/30 font-bold text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                >
                  <BookmarkPlus className="w-4 h-4" />
                  <span>حفظ (V{currentVersion})</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveQuotationInPlace(Boolean(activeQuoteId))}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/35 hover:bg-indigo-500/30 font-bold text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                >
                  <GitBranch className="w-4 h-4" />
                  <span>
                    {activeQuoteId ? `إنشاء نسخة جديدة (V${currentVersion + 1})` : 'حفظ كنسخة V1'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => void handleExportQuotationPdf(buildCurrentQuoteSnapshot())}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 text-amber-300 border border-amber-500/30 font-bold text-xs hover:bg-slate-700 transition flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{isExportingPdf ? 'جاري التصدير...' : 'تحميل PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWaPanelOpen((prev) => !prev)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 font-bold text-xs hover:bg-emerald-600/30 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                  <span>إرسال واتساب</span>
                </button>

                <a
                  href={buildMailtoUrlFor(buildCurrentQuoteSnapshot())}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/35 font-bold text-xs hover:bg-indigo-500/25 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Mail className="w-4 h-4" />
                  <span>إرسال بريد إلكتروني</span>
                </a>

                <button
                  type="button"
                  onClick={() => handlePrintQuotation(buildCurrentQuoteSnapshot())}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 font-bold text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                >
                  <Printer className="w-4 h-4 text-amber-400" />
                  <span>طباعة مباشرة</span>
                </button>

                {onConvertToContract && (
                  <button
                    type="button"
                    onClick={() => handleConvertSavedToContract(buildCurrentQuoteSnapshot())}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-500 text-slate-950 font-black text-xs hover:bg-sky-400 transition flex items-center gap-1.5 shadow whitespace-nowrap shrink-0"
                  >
                    <FileSignature className="w-4 h-4" />
                    <span>تحويل إلى عقد</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* View Tabs + Filters */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-slate-800">
          <div className="inline-flex flex-wrap bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1 w-fit">
            <button
              type="button"
              onClick={() => setQuoteSubView('kanban')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                quoteSubView === 'kanban'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>لوحة Kanban ({dashboardKpis.totalCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setQuoteSubView('cards')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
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
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                quoteSubView === 'builder'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                المحرر التفصيلي {activeQuoteId ? `(${quotationNumber} · V${currentVersion})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setQuoteSubView('archive')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                quoteSubView === 'archive'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>الأرشيف والملغاة ({dashboardKpis.archivedCount})</span>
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
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              {quoteSubView === 'cards' && (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | NormalizedQuotationStatus)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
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
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              >
                <option value="all">كل التواريخ</option>
                <option value="today">اليوم</option>
                <option value="7d">آخر 7 أيام</option>
                <option value="30d">آخر 30 يوماً</option>
              </select>

              <select
                value={engineerFilter}
                onChange={(e) => setEngineerFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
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

          {quoteSubView === 'builder' && (
            <div className="flex lg:hidden bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1">
              <button
                type="button"
                onClick={() => setMobilePane('form')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                  mobilePane === 'form' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                البيانات والأصناف
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('preview')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${
                  mobilePane === 'preview' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <Eye className="w-3 h-3" /> المعاينة ({items.length})
              </button>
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
                (q) => normalizeQuotationStatus(q.status) === colKey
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
                  className={`rounded-2xl border bg-slate-900/80 flex flex-col max-h-[75vh] transition ${
                    isDropActive
                      ? 'border-amber-500 ring-2 ring-amber-500/30'
                      : 'border-slate-800'
                  }`}
                >
                  {/* Column Header */}
                  <div className={`p-3 border-b rounded-t-2xl ${meta.columnHeaderClass}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-black text-xs">
                        <span className={`w-2.5 h-2.5 rounded-full ${meta.dotColorClass}`} />
                        <span>{meta.label}</span>
                      </div>
                      <span className="font-mono text-xs font-black tabular-nums px-2 py-0.5 rounded bg-slate-950/60 border border-slate-800">
                        {colQuotes.length}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums opacity-85 mt-1">
                      {formatMoney(colSum)}
                    </div>
                  </div>

                  {/* Cards Stack */}
                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {colQuotes.length === 0 ? (
                      <div className="text-center py-8 px-2 text-[11px] text-slate-500 border border-dashed border-slate-800 rounded-xl">
                        اسحب بطاقة إلى هنا أو أضف عرضاً جديداً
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
                            className={`relative p-3.5 rounded-xl border bg-slate-950/85 hover:border-amber-500/50 cursor-pointer space-y-2.5 transition ${
                              draggingQuoteId === sq.id
                                ? 'opacity-50 border-amber-500'
                                : 'border-slate-800'
                            }`}
                          >
                            {/* Card Top Row */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotColorClass}`} />
                                  <span className="font-mono text-[11px] font-bold text-amber-400 tabular-nums">
                                    {sq.quotationNumber}
                                  </span>
                                </div>
                                <h4 className="font-black text-white text-sm truncate mt-1">
                                  {sq.clientName}
                                </h4>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 tabular-nums">
                                  V{verNo}
                                </span>
                                <div className="relative" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    aria-label="المزيد من الإجراءات"
                                    onClick={() => setOpenMenuQuoteId(menuOpen ? null : sq.id)}
                                    className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </button>
                                  {menuOpen && (
                                    <div className="absolute left-0 top-7 z-30 w-44 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 text-xs space-y-0.5">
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
                                        onClick={() => handleLoadQuotationIntoBuilder(sq)}
                                        className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2"
                                      >
                                        <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                                        <span>تعديل</span>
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
                                          onClick={() => handleConvertSavedToContract(sq)}
                                          className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-sky-400 font-bold flex items-center gap-2"
                                        >
                                          <FileSignature className="w-3.5 h-3.5" />
                                          <span>تحويل لعقد</span>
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
                            </div>

                            {/* Phone & Location */}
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

                            {/* Technical Highlights */}
                            <div className="border-t border-b border-slate-800/80 py-2 space-y-1 text-[11px] text-slate-300">
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400 flex items-center gap-1">
                                  <Sun className="w-3 h-3 text-amber-400" /> الألواح:
                                </span>
                                <span className="font-bold tabular-nums">{sys.panelCount} لوح</span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-400 flex items-center gap-1 shrink-0">
                                  <Cpu className="w-3 h-3 text-sky-400" /> الانفيرتر:
                                </span>
                                <span className="font-semibold truncate" title={sys.inverterLabel}>
                                  {sys.inverterLabel}
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400 flex items-center gap-1">
                                  <BatteryCharging className="w-3 h-3 text-emerald-400" /> البطاريات:
                                </span>
                                <span className="font-semibold tabular-nums">
                                  {sys.batteryCount > 0
                                    ? `${sys.batteryCount} (${sys.batteryType === 'High Voltage' ? 'HV' : 'LV'})`
                                    : 'بدون'}
                                </span>
                              </div>
                            </div>

                            {/* Value, Profit & Updated Date */}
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

                            {/* Quick Card Buttons */}
                            <div
                              className="grid grid-cols-3 gap-1.5 pt-1 text-[11px]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <a
                                href={buildWhatsAppUrl(sq.clientPhone || '', buildQuotationWaTextFor(sq))}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="py-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold text-center transition"
                              >
                                واتساب
                              </a>
                              <button
                                type="button"
                                disabled={isExportingPdf}
                                onClick={() => void handleExportQuotationPdf(sq)}
                                className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold text-center transition"
                              >
                                PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => setDrawerQuoteId(sq.id)}
                                className="py-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-center transition"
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
        <div className="no-print bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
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
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black hover:bg-amber-400 inline-flex items-center gap-1.5"
                >
                  <Zap className="w-4 h-4" /> إنشاء عرض سعر سريع
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredQuotations.map((sq) => {
                const statusKey = normalizeQuotationStatus(sq.status);
                const statusMeta = QUOTATION_STATUS_META[statusKey];
                const sys = summarizeQuotationSystem(sq, products, vatRate);
                const verNo = sq.currentVersion || 1;

                return (
                  <div
                    key={sq.id}
                    onClick={() => setDrawerQuoteId(sq.id)}
                    className="p-4 rounded-2xl border border-slate-800 hover:border-amber-500/45 bg-slate-950/75 text-xs flex flex-col justify-between gap-3.5 cursor-pointer transition"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-amber-400">
                              {sq.quotationNumber}
                            </span>
                            <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">
                              V{verNo}
                            </span>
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

                      <div className="grid grid-cols-2 gap-2 bg-slate-900/90 border border-slate-800/80 rounded-xl p-2.5">
                        <div>
                          <span className="text-[10px] text-slate-400 block">القيمة</span>
                          <span className="font-mono font-black text-emerald-400 text-sm tabular-nums">
                            {formatMoney(sys.finalPrice)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">تاريخ الإنشاء</span>
                          <span className="font-mono font-bold text-slate-200 tabular-nums">{sq.date}</span>
                        </div>
                      </div>

                      <div
                        className="flex items-center justify-between gap-2 text-[11px] text-slate-400"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="tabular-nums">
                          {sys.panelCount} لوح · {sys.batteryCount} بطارية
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
                          className="py-1.5 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold flex items-center justify-center gap-1 transition"
                        >
                          <Eye className="w-3.5 h-3.5" /> عرض
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadQuotationIntoBuilder(sq)}
                          className="py-1.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center justify-center gap-1 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteQuote(sq)}
                          className="py-1.5 px-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-400 font-bold flex items-center justify-center gap-1 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> حذف
                        </button>
                      </div>

                      <div className="grid grid-cols-5 gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuotation(sq)}
                          className="py-1.5 px-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-teal-500/40 text-teal-300 font-bold flex items-center justify-center gap-1 transition"
                          title="نسخ العرض"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        {onConvertToContract ? (
                          <button
                            type="button"
                            onClick={() => handleConvertSavedToContract(sq)}
                            className="py-1.5 px-1 rounded-lg bg-sky-500/15 border border-sky-500/30 hover:bg-sky-500/25 text-sky-300 font-bold flex items-center justify-center gap-1 transition"
                            title="تحويل إلى عقد"
                          >
                            <FileSignature className="w-3 h-3" />
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          disabled={isExportingPdf}
                          onClick={() => void handleExportQuotationPdf(sq)}
                          className="py-1.5 px-1 rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center gap-1 transition"
                          title="PDF"
                        >
                          <FileDown className="w-3 h-3" />
                        </button>
                        <a
                          href={buildWhatsAppUrl(sq.clientPhone || '', buildQuotationWaTextFor(sq))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-1.5 px-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 text-emerald-300 font-bold flex items-center justify-center gap-1 transition"
                          title="واتساب"
                        >
                          <Share2 className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle(sq)}
                          className="py-1.5 px-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-600 text-slate-300 font-bold flex items-center justify-center gap-1 transition"
                          title={sq.isArchived ? 'استعادة من الأرشيف' : 'أرشفة'}
                        >
                          {sq.isArchived ? (
                            <ArchiveRestore className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Archive className="w-3 h-3" />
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

      {waPanelOpen && (
        <div className="no-print bg-emerald-950/30 border border-emerald-500/35 rounded-2xl p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-emerald-300 flex items-center gap-1.5">
              <Share2 className="w-4 h-4" /> مشاركة عرض السعر عبر واتساب
            </span>
            <button type="button" onClick={() => setWaPanelOpen(false)} className="text-slate-400 hover:text-white">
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
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5 transition"
            >
              <ExternalLink className="w-4 h-4" /> فتح في واتساب
            </a>
            <a
              href={buildMailtoUrlFor(buildCurrentQuoteSnapshot())}
              className="px-4 py-2 rounded-xl bg-indigo-600/20 border border-indigo-500/35 hover:bg-indigo-600/30 text-indigo-300 font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Mail className="w-4 h-4" /> إرسال بالبريد
            </a>
          </div>
        </div>
      )}

      {/* Quick Top Summary Strip Above Details (Builder Mode) */}
      {quoteSubView === 'builder' && (
        <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-400">قيمة العرض (V{currentVersion})</div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-400 truncate">
                {formatMoney(currentSystemSummary.finalPrice)}
              </div>
            </div>
          </div>

          <div className="bg-slate-900 border border-sky-500/25 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 shrink-0">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">عدد الألواح</div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-white">
                {currentSystemSummary.panelCount} <span className="text-xs font-normal text-slate-400">لوح</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-900 border border-teal-500/25 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/15 text-teal-400 shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-400">نوع الانفيرتر</div>
              <div className="text-xs sm:text-sm font-black text-white truncate" title={currentSystemSummary.inverterLabel}>
                {currentSystemSummary.inverterLabel}
              </div>
            </div>
          </div>

          <div className="bg-slate-900 border border-emerald-500/25 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 shrink-0">
              <BatteryCharging className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">عدد البطاريات</div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-white">
                {currentSystemSummary.batteryCount}{' '}
                <span className="text-xs font-normal text-slate-400">بطارية</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: BUILDER CONTROLS & LIVE PREVIEW */}
      {quoteSubView === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:block">
          {/* Controls (1 col) */}
          <div
            className={`no-print bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-4 ${
              mobilePane === 'preview' ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-white">بيانات العرض والعميل</h3>
              {activeQuoteId && (
                <button
                  type="button"
                  onClick={() => setCompareQuoteId(activeQuoteId)}
                  className="text-[11px] text-sky-400 hover:underline font-bold flex items-center gap-1"
                >
                  <GitCompare className="w-3.5 h-3.5" /> مقارنة النسخ
                </button>
              )}
            </div>

            <div className="space-y-3 text-xs">
              {/* Selectable Official PDF/Print Template */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                <label className="block text-amber-400 font-bold text-[11px]">
                  قالب تقرير عرض السعر الرسمي (PDF والطباعة)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { key: 'compact' as const, title: 'مختصر', desc: 'صفحة واحدة' },
                    { key: 'professional' as const, title: 'احترافي', desc: 'رسمي ومفصل' },
                    { key: 'executive' as const, title: 'تنفيذي', desc: 'مع رسومات ROI' },
                  ].map((tpl) => {
                    const active = templateType === tpl.key;
                    return (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => setTemplateType(tpl.key)}
                        className={`p-2 rounded-lg border text-center transition ${
                          active
                            ? 'bg-amber-500/15 border-amber-500 text-amber-300 font-black'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs">{tpl.title}</div>
                        <div className="text-[10px] opacity-75 font-normal">{tpl.desc}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
                  <div className="text-[11px] font-bold text-slate-200">
                    إعدادات القوالب وإظهار الأسعار للعميل:
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300 font-semibold">إظهار الأسعار التفصيلية</span>
                      <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 gap-1">
                        <button
                          type="button"
                          onClick={() => setShowItemPrices(false)}
                          className={`px-2.5 py-0.5 rounded-md font-bold transition ${
                            !showItemPrices
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          ◉ لا
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowItemPrices(true)}
                          className={`px-2.5 py-0.5 rounded-md font-bold transition ${
                            showItemPrices
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          نعم
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/70">
                      <span className="text-slate-300 font-semibold">إظهار السعر النهائي فقط</span>
                      <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 gap-1">
                        <button
                          type="button"
                          onClick={() => setShowItemPrices(false)}
                          className={`px-2.5 py-0.5 rounded-md font-bold transition ${
                            !showItemPrices
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          ◉ نعم
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowItemPrices(true)}
                          className={`px-2.5 py-0.5 rounded-md font-bold transition ${
                            showItemPrices
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          لا
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-medium mb-1">رقم العرض</label>
                  <input
                    type="text"
                    value={quotationNumber}
                    onChange={(e) => setQuotationNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الصلاحية (يوم)</label>
                  <input
                    type="number"
                    min={1}
                    value={validityDays}
                    onChange={(e) => setValidityDays(Math.max(1, Number(e.target.value) || 15))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono text-center"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الإصدار</label>
                  <div className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-amber-400 font-mono font-black text-center">
                    V{currentVersion}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={quoteDate}
                    onChange={(e) => setQuoteDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">حالة العرض</label>
                  <select
                    value={quoteStatus}
                    onChange={(e) => setQuoteStatus(e.target.value as NormalizedQuotationStatus)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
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

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المهندس المسؤول</label>
                  <input
                    type="text"
                    list="quote-engineers-list"
                    value={assignedEngineer}
                    onChange={(e) => setAssignedEngineer(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                  />
                  <datalist id="quote-engineers-list">
                    {availableEngineers.map((eng) => (
                      <option key={eng} value={eng} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">إعداد التقرير</label>
                  <input
                    type="text"
                    value={preparedBy}
                    onChange={(e) => setPreparedBy(e.target.value)}
                    placeholder="مالك حريبات"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">مراجعة واعتماد</label>
                  <input
                    type="text"
                    value={reviewedBy}
                    onChange={(e) => setReviewedBy(e.target.value)}
                    placeholder="عزالدين بدارين"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                  />
                </div>
              </div>

              {clients.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-slate-300 font-medium">استيراد عميل مسجل</label>
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="ابحث باسم العميل أو الهاتف..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px]"
                  />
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
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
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

              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم العميل</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">هاتف العميل</label>
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="059xxxxxxx"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الموقع</label>
                  <input
                    type="text"
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                    placeholder="الخليل - الحي"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">عنوان المشروع / النظام</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              {/* Extra Costing Breakdown */}
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <label className="block text-amber-400 font-bold">تفصيل التسعير الإضافي والربح ({currencySymbol})</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1">الحديد والتثبيت</label>
                    <input
                      type="number"
                      min={0}
                      value={steelCost}
                      onChange={(e) => setSteelCost(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1">القواطع والمستلزمات</label>
                    <input
                      type="number"
                      min={0}
                      value={breakersCost}
                      onChange={(e) => setBreakersCost(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1">تكاليف إضافية</label>
                    <input
                      type="number"
                      min={0}
                      value={extraCosts}
                      onChange={(e) => setExtraCosts(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-emerald-400 text-[11px] mb-1 font-bold">الربح المستهدف</label>
                    <input
                      type="number"
                      min={0}
                      value={profitCost}
                      onChange={(e) => setProfitCost(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-slate-950 border border-emerald-500/40 rounded-xl px-2.5 py-1.5 text-emerald-300 font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Tax & Discount */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">احتساب الضريبة</label>
                  <select
                    value={taxMode}
                    onChange={(e) => setTaxMode(e.target.value as 'exclusive' | 'inclusive' | 'none')}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                  >
                    <option value="inclusive">شامل الضريبة ({vatRate}%)</option>
                    <option value="exclusive">إضافة {vatRate}% ضريبة</option>
                    <option value="none">بدون ضريبة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">خصم خاص ({currencySymbol})</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={convertFromIls(discountIls)}
                    onChange={(e) => setDiscountIls(convertToIls(Math.max(0, Number(e.target.value) || 0)))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-center"
                  />
                </div>
              </div>

              {/* Import Ready Solar System */}
              {solarSystems.length > 0 && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <label className="text-emerald-400 font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    استيراد نظام جاهز
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedSystemId}
                      onChange={(e) => setSelectedSystemId(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-[11px]"
                    >
                      <option value="">-- اختر باقة لإدراجها --</option>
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
                      className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black transition shrink-0"
                    >
                      إدراج
                    </button>
                  </div>
                </div>
              )}

              {/* Add from Inventory */}
              <form onSubmit={handleAddItem} className="pt-3 border-t border-slate-800 space-y-2">
                <label className="block text-amber-400 font-bold">إضافة صنف من المستودع</label>
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProductSearch(val);
                    const firstMatch = products.find(
                      (p) =>
                        p.name.toLowerCase().includes(val.trim().toLowerCase()) ||
                        (p.brand || '').toLowerCase().includes(val.trim().toLowerCase())
                    );
                    if (firstMatch) setSelectedProdId(firstMatch.id);
                  }}
                  placeholder="ابحث باسم الصنف أو العلامة..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px]"
                />
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  {filteredProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatMoney(p.sellingPrice)}) — متوفر: {p.stockQty}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={addQty}
                    onChange={(e) => setAddQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-center font-mono"
                  />
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> إضافة من المستودع
                  </button>
                </div>
              </form>

              {/* Add Custom Line */}
              <form onSubmit={handleAddCustomItem} className="pt-3 border-t border-slate-800 space-y-2">
                <label className="block text-sky-400 font-bold">إضافة بند مخصص</label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="اسم البند (مثال: الهيكل الحديدي، قواطع وحمايات، التركيب...)"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="الوصف الفني (اختياري)"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px]"
                  />
                  <input
                    type="text"
                    value={customWarranty}
                    onChange={(e) => setCustomWarranty(e.target.value)}
                    placeholder="الكفالة (مثال: 5 سنوات)"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-emerald-300 text-[11px]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={customQty}
                    onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white text-center font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={customPriceDisplay}
                    onChange={(e) => setCustomPriceDisplay(Number(e.target.value) || 0)}
                    className="w-28 bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white text-center font-mono"
                  />
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/30 font-bold hover:bg-sky-500/30 transition"
                  >
                    + إضافة
                  </button>
                </div>
              </form>

              {/* Technical Summary Overrides + Company Contact + Executive Brief */}
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <label className="block text-slate-300 font-bold">إعدادات المؤشرات الفنية والتنفيذية بالتقرير</label>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-slate-400 text-[10px] mb-1">عدد BMS</label>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(currentSystemSummary.bmsCount)}
                      value={bmsCountOverride}
                      onChange={(e) => setBmsCountOverride(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-white font-mono text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[10px] mb-1">عدد Cabinet</label>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(currentSystemSummary.cabinetCount)}
                      value={cabinetCountOverride}
                      onChange={(e) => setCabinetCountOverride(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-white font-mono text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[10px] mb-1">نوع التوصيل</label>
                    <select
                      value={phaseTypeOverride}
                      onChange={(e) => setPhaseTypeOverride(e.target.value as '' | '1-Phase' | '3-Phase')}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-white text-[11px]"
                    >
                      <option value="">تلقائي</option>
                      <option value="3-Phase">3 فاز</option>
                      <option value="1-Phase">1 فاز</option>
                    </select>
                  </div>
                </div>

                {templateType === 'executive' && (
                  <div className="space-y-2 bg-amber-500/5 border border-amber-500/20 rounded-xl p-2.5">
                    <div>
                      <label className="block text-amber-300 text-[11px] font-bold mb-1">
                        الوصف التنفيذي للنظام (يظهر في الصفحة الأولى للتقرير التنفيذي)
                      </label>
                      <textarea
                        rows={2}
                        value={systemDescription}
                        onChange={(e) => setSystemDescription(e.target.value)}
                        placeholder="ملخص تنفيذي عن كفاءة المنظومة وأهداف التوفير..."
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 text-[10px] mb-1">
                        تعرفة الكهرباء لحساب التوفير وفترة الاسترداد (₪ / kWh)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min={0.1}
                        value={kwhTariffIls}
                        onChange={(e) => setKwhTariffIls(Math.max(0.1, Number(e.target.value) || 0.58))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={companyPhone}
                    onChange={(e) => setCompanyPhone(e.target.value)}
                    placeholder="هاتف الشركة بالتقرير"
                    className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-white font-mono text-[10px]"
                  />
                  <input
                    type="text"
                    value={companyEmail}
                    onChange={(e) => setCompanyEmail(e.target.value)}
                    placeholder="بريد الشركة"
                    className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-white font-mono text-[10px]"
                  />
                  <input
                    type="text"
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                    placeholder="الموقع الإلكتروني"
                    className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-white font-mono text-[10px]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">سبب التعديل / ملاحظة النسخة</label>
                  <input
                    type="text"
                    value={versionReasonInput}
                    onChange={(e) => setVersionReasonInput(e.target.value)}
                    placeholder="مثال: تعديل عدد الألواح وتخفيض السعر للعميل"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الملاحظات والشروط (كل سطر يظهر كنقطة في PDF)</label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white leading-relaxed"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Live Editable Components & Financial Preview (2 cols) */}
          <div
            className={`no-print lg:col-span-2 bg-slate-900 rounded-2xl border border-amber-500/30 p-6 shadow-2xl space-y-5 ${
              mobilePane === 'form' ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-4 gap-3">
              <div className="flex items-center gap-3">
                <div className="bg-white rounded-xl p-1.5 shadow border border-slate-200 shrink-0">
                  <RawafidLogo variant="full" width={92} height={62} customSrc={settings.logoDataUrl || undefined} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">{settings.companyNameAr}</h3>
                  <p className="text-xs text-slate-400">
                    عرض سعر رسمي — {settings.locationAr} · القالب:{' '}
                    <span className="text-amber-400 font-bold">
                      {templateType === 'compact'
                        ? 'مختصر'
                        : templateType === 'executive'
                          ? 'تنفيذي'
                          : 'احترافي'}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPreviewModalQuote(buildCurrentQuoteSnapshot())}
                  className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black flex items-center gap-1.5 transition"
                >
                  <Eye className="w-4 h-4" />
                  <span>معاينة التقرير الرسمي A4</span>
                </button>
                <div className="text-left font-mono text-xs text-slate-300 space-y-0.5">
                  <p>
                    <strong className="text-white">الرقم:</strong> {quotationNumber} (V{currentVersion})
                  </p>
                  <p>
                    <strong className="text-white">التاريخ:</strong> {quoteDate}
                  </p>
                  <p>
                    <strong className="text-white">الصلاحية:</strong> {validityDays} يوم
                  </p>
                </div>
              </div>
            </div>

            {/* Client Info */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2">
              <p>
                <strong className="text-white">إلى السادة:</strong>{' '}
                <span className="text-slate-200">{clientName || '—'}</span>
              </p>
              <p>
                <strong className="text-white">رقم الهاتف:</strong>{' '}
                <span className="text-slate-200 font-mono">{clientPhone || '—'}</span>
              </p>
              <p>
                <strong className="text-white">المشروع:</strong>{' '}
                <span className="text-slate-200">{projectName || '—'}</span>
              </p>
              <p>
                <strong className="text-white">إعداد / مراجعة:</strong>{' '}
                <span className="text-slate-200">
                  {preparedBy || '—'} · {reviewedBy || '—'}
                </span>
              </p>
              {clientAddress && (
                <p className="sm:col-span-2">
                  <strong className="text-white">الموقع / العنوان:</strong>{' '}
                  <span className="text-slate-200">{clientAddress}</span>
                </p>
              )}
            </div>

            {/* Editable Items Table (Matches Report Columns; unit/line prices are internal unless toggled) */}
            {!showItemPrices && (
              <div className="bg-sky-500/10 border border-sky-500/25 rounded-xl px-3.5 py-2 text-[11px] text-sky-200 flex items-center justify-between gap-2">
                <span>
                  أسعار البنود الفردية أدناه مخصصة للحساب الداخلي فقط — التقرير الرسمي للعميل (PDF والطباعة والواتساب) يعرض{' '}
                  <strong className="text-amber-300">السعر النهائي فقط</strong>.
                </span>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400">
                  <tr>
                    <th className="p-3 w-8">#</th>
                    <th className="p-3 min-w-[220px]">البند / المكون والوصف</th>
                    <th className="p-3 w-36 text-center">الكفالة</th>
                    <th className="p-3 w-16 text-center">الكمية</th>
                    <th className="p-3 w-24 text-center">{showItemPrices ? 'سعر الوحدة' : 'سعر الوحدة (داخلي)'}</th>
                    <th className="p-3 w-24 text-left">{showItemPrices ? 'الإجمالي' : 'الإجمالي (داخلي)'}</th>
                    <th className="p-3 w-10 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400">
                        لا توجد بنود في عرض السعر. أضف أصنافاً من القائمة الجانبية.
                      </td>
                    </tr>
                  ) : (
                    items.map((item, idx) => (
                      <tr key={`${item.productId}-${idx}`} className="hover:bg-slate-800/40 align-top">
                        <td className="p-2.5 text-slate-400 font-mono">{idx + 1}</td>
                        <td className="p-2.5 space-y-1">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => handleUpdateItem(idx, { name: e.target.value })}
                            placeholder="اسم البند"
                            className="w-full bg-slate-950/60 border border-slate-800 focus:border-amber-500 rounded-lg px-2 py-1 text-white font-bold"
                          />
                          <input
                            type="text"
                            value={item.description || ''}
                            onChange={(e) => handleUpdateItem(idx, { description: e.target.value })}
                            placeholder="الوصف الفني (يظهر تحت اسم البند في PDF)"
                            className="w-full bg-transparent border border-transparent hover:border-slate-700 focus:border-sky-500 focus:bg-slate-950 rounded-lg px-2 py-0.5 text-[11px] text-slate-400"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={item.warranty || ''}
                            onChange={(e) => handleUpdateItem(idx, { warranty: e.target.value })}
                            placeholder="مثال: 5 سنوات"
                            className="w-full bg-slate-950/60 border border-slate-800 focus:border-emerald-500 rounded-lg px-2 py-1 text-[11px] text-emerald-400 text-center font-medium"
                          />
                        </td>
                        <td className="p-2.5 text-center">
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) =>
                              handleUpdateItem(idx, { qty: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="w-16 bg-slate-950/70 border border-slate-700 rounded-lg px-1.5 py-1 text-white text-center font-mono"
                          />
                        </td>
                        <td className="p-2.5 text-center">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={Number(convertFromIls(item.price).toFixed(2))}
                            onChange={(e) =>
                              handleUpdateItem(idx, { price: convertToIls(Math.max(0, Number(e.target.value) || 0)) })
                            }
                            className="w-24 bg-slate-950/70 border border-slate-700 rounded-lg px-1.5 py-1 text-white text-center font-mono"
                          />
                        </td>
                        <td className="p-2.5 font-bold font-mono text-amber-400 text-left tabular-nums whitespace-nowrap">
                          {formatMoney(item.qty * item.price)}
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="text-red-400 hover:text-red-300 p-1"
                            title="حذف البند"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Technical Indicators Live Preview Strip */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
              <div>
                <span className="text-slate-400 block">القدرة الإجمالية</span>
                <strong className="text-white font-mono text-xs">{currentSystemSummary.totalKwp} kWp</strong>
              </div>
              <div>
                <span className="text-slate-400 block">إنتاج متوقع</span>
                <strong className="text-emerald-400 font-mono text-xs">
                  ≈ {currentSystemSummary.expectedMonthlyKwh.toLocaleString('en-US')} kWh/شهر
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">نوع التوصيل</span>
                <strong className="text-white text-xs">
                  {currentSystemSummary.phaseType === '3-Phase' ? '3 فاز' : '1 فاز'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">BMS / Cabinet</span>
                <strong className="text-white font-mono text-xs">
                  {currentSystemSummary.bmsCount} BMS · {currentSystemSummary.cabinetCount} Cabinet
                </strong>
              </div>
            </div>

            {/* Totals (Authoritatively synced with saved report calculations) */}
            <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>المجموع الفرعي:</span>
                <span className="font-mono tabular-nums">{formatMoney(activeBuilderFinancials.rawSubTotal)}</span>
              </div>
              {activeBuilderFinancials.discount > 0 && (
                <div className="flex justify-between text-rose-400 font-bold">
                  <span>الخصم الخاص:</span>
                  <span className="font-mono tabular-nums">- {formatMoney(activeBuilderFinancials.discount)}</span>
                </div>
              )}
              {taxMode !== 'none' && (
                <>
                  <div className="flex justify-between text-slate-300">
                    <span>الصافي الخاضع للضريبة:</span>
                    <span className="font-mono tabular-nums">{formatMoney(activeBuilderFinancials.subTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>
                      ضريبة القيمة المضافة ({vatRate}% {taxMode === 'inclusive' ? 'مشمولة' : 'مضافة'}):
                    </span>
                    <span className="font-mono tabular-nums">{formatMoney(activeBuilderFinancials.taxAmount)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-white font-bold text-sm pt-2 border-t border-slate-800">
                <span>المجموع النهائي المطلوب:</span>
                <span className="font-mono tabular-nums text-amber-400 text-base">
                  {formatMoney(activeBuilderFinancials.finalTotal)}
                </span>
              </div>
            </div>

            {/* Admin-Only Internal Pricing & Margin Summary (Never printed to Client PDF) */}
            <div className="bg-slate-950/90 border border-emerald-500/25 rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-200">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>تفصيل التسعير والربحية (داخل الإدارة فقط — لا يظهر للعميل)</span>
                </div>
                <span className="font-mono text-[11px] font-black text-emerald-400">
                  هامش الربح: {activeAdminCosting.marginPercent}%
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <span className="text-slate-400 block">سعر الألواح</span>
                  <strong className="text-white font-mono">{formatMoney(activeAdminCosting.panelsPrice)}</strong>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <span className="text-slate-400 block">سعر الانفيرتر</span>
                  <strong className="text-white font-mono">{formatMoney(activeAdminCosting.inverterPrice)}</strong>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <span className="text-slate-400 block">سعر البطاريات</span>
                  <strong className="text-white font-mono">{formatMoney(activeAdminCosting.batteriesPrice)}</strong>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <span className="text-slate-400 block">الحديد والتثبيت</span>
                  <strong className="text-white font-mono">{formatMoney(activeAdminCosting.steelAndInstallation)}</strong>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <span className="text-slate-400 block">القواطع والمستلزمات</span>
                  <strong className="text-white font-mono">{formatMoney(activeAdminCosting.breakersAndAccessories)}</strong>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <span className="text-slate-400 block">مستلزمات إضافية</span>
                  <strong className="text-white font-mono">{formatMoney(activeAdminCosting.extraCosts)}</strong>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <span className="text-slate-400 block">التكلفة التقديرية</span>
                  <strong className="text-slate-200 font-mono">{formatMoney(activeAdminCosting.totalCost)}</strong>
                </div>
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2">
                  <span className="text-emerald-300 block">الربح الصافي</span>
                  <strong className="text-emerald-400 font-mono">{formatMoney(activeAdminCosting.profit)}</strong>
                </div>
              </div>
            </div>

            {sanitizeQuotationNotes(notes) && (
              <div className="text-[11px] text-slate-300 bg-slate-950/40 border border-slate-800 rounded-xl p-3">
                <strong className="text-white block mb-1">الملاحظات والشروط في التقرير:</strong>
                <div className="whitespace-pre-line text-slate-400 leading-relaxed">
                  {sanitizeQuotationNotes(notes)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Details Drawer */}
      <QuotationDetailsDrawer
        quotation={activeDrawerQuote}
        products={products}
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
        onSaveFastQuotation={(quote, openInEditorAfterSave) => {
          onSaveQuotation(quote);
          if (openInEditorAfterSave) {
            handleLoadQuotationIntoBuilder(quote);
          } else {
            setDrawerQuoteId(quote.id);
            showToast(`تم حفظ عرض السعر ${quote.quotationNumber} (V1) بنجاح.`);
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

      {/* Safe Delete Confirmation Modal */}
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
