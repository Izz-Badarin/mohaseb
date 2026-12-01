import React, { useMemo, useRef, useState } from 'react';
import {
  Client,
  Product,
  QuotationContractDraft,
  QuotationItem,
  SavedQuotation,
  SolarSystemPackage,
} from '../types';
import {
  FileText,
  Plus,
  Printer,
  Share2,
  Trash2,
  CheckCircle2,
  FileSignature,
  ExternalLink,
  Copy,
  X,
  BookmarkPlus,
  FolderOpen,
  FilePlus2,
  Search,
  Sparkles,
  Eye,
  SlidersHorizontal,
  Mail,
  FileDown,
  Edit3,
  AlertTriangle,
  Sun,
  BatteryCharging,
  Cpu,
  Coins,
} from 'lucide-react';
import { RawafidLogo } from './RawafidLogo';
import { useAppSettings } from '../contexts/SettingsContext';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { exportA4PagesToPdf } from '../utils/pdfExport';

interface QuotationBuilderViewProps {
  products: Product[];
  clients?: Client[];
  solarSystems?: SolarSystemPackage[];
  savedQuotations: SavedQuotation[];
  onSaveQuotation: (quotation: SavedQuotation) => void;
  onDeleteQuotation: (id: string) => void;
  onConvertToContract?: (draft: QuotationContractDraft) => void;
}

type QuoteStatus = NonNullable<SavedQuotation['status']>;

const QUOTE_STATUS_META: Record<QuoteStatus, { label: string; badgeClass: string }> = {
  draft: {
    label: 'مسودة',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
  },
  sent: {
    label: 'مرسل للعميل',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  approved: {
    label: 'معتمد',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  converted: {
    label: 'محوّل لعقد',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  rejected: {
    label: 'مرفوض',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

function computeQuotationTotals(
  items: QuotationItem[],
  discountIls: number,
  taxMode: 'exclusive' | 'inclusive' | 'none',
  vatRatePercent: number
) {
  const rawSubTotal = items.reduce((sum, item) => sum + item.qty * item.price, 0);
  const netAfterDiscount = Math.max(0, rawSubTotal - Math.max(0, discountIls || 0));
  const taxRate = (vatRatePercent ?? 16) / 100;

  let subTotal = netAfterDiscount;
  let taxAmount = 0;
  let totalAmount = netAfterDiscount;

  if (taxMode === 'exclusive') {
    taxAmount = netAfterDiscount * taxRate;
    totalAmount = netAfterDiscount + taxAmount;
  } else if (taxMode === 'inclusive') {
    subTotal = netAfterDiscount / (1 + taxRate);
    taxAmount = netAfterDiscount - subTotal;
    totalAmount = netAfterDiscount;
  }

  return { rawSubTotal, subTotal, taxAmount, totalAmount };
}

function summarizeSystemFromItems(items: QuotationItem[], products: Product[]) {
  let panelCount = 0;
  let batteryCount = 0;
  let inverterLabel = '';

  items.forEach((it) => {
    const qty = Math.max(0, Number(it.qty) || 0);
    const prod = products.find((p) => p.id === it.productId);
    const nameLower = it.name.toLowerCase();
    const category = prod?.category || '';

    if (
      category === 'panels' ||
      /لوح|ألواح|solar\s*panel|jinko|longi|trina|canadian/i.test(nameLower)
    ) {
      if (it.productId.startsWith('sys-')) {
        const match = it.name.match(/(\d+)\s*لوح/);
        panelCount += match ? Number(match[1]) * qty : qty;
      } else {
        panelCount += qty;
      }
    }

    if (
      category === 'batteries' ||
      /بطاري|ليثيوم|lithium|gel|battery/i.test(nameLower)
    ) {
      if (it.productId.startsWith('sys-')) {
        const match = it.name.match(/(\d+)\s*بطار/);
        batteryCount += match ? Number(match[1]) * qty : qty;
      } else {
        batteryCount += qty;
      }
    }

    if (
      category === 'inverters' ||
      /انفيرتر|إنفيرتر|عاكس|inverter|deye|growatt|huawei|solis|sungrow/i.test(nameLower)
    ) {
      if (!inverterLabel) {
        inverterLabel = prod ? (prod.brand ? `${prod.brand} ${prod.model || prod.name}` : prod.name) : it.name;
      }
    }
  });

  return {
    panelCount,
    batteryCount,
    inverterLabel: inverterLabel || 'غير محدد',
  };
}

export const QuotationBuilderView: React.FC<QuotationBuilderViewProps> = ({
  products,
  clients = [],
  solarSystems = [],
  savedQuotations,
  onSaveQuotation,
  onDeleteQuotation,
  onConvertToContract,
}) => {
  const { settings, currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();

  const [activeQuoteId, setActiveQuoteId] = useState<string>('');
  const [quotationNumber, setQuotationNumber] = useState<string>(
    () => `QT-2026-${String(Math.floor(100 + Math.random() * 899))}`
  );
  const [quoteDate, setQuoteDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [validityDays, setValidityDays] = useState<number>(14);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [projectName, setProjectName] = useState('');
  const [quoteStatus, setQuoteStatus] = useState<QuoteStatus>('draft');
  const [assignedEngineer, setAssignedEngineer] = useState<string>(settings.managers[0]?.name || '');
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive' | 'none'>('exclusive');
  const [discountIls, setDiscountIls] = useState<number>(0);
  const [notes, setNotes] = useState<string>(
    'يشمل العرض التركيب والتشغيل التجريبي حسب المواصفات المعتمدة • الكفالة حسب بنود العقد.'
  );

  const [items, setItems] = useState<QuotationItem[]>([]);

  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [addQty, setAddQty] = useState(1);
  const [productSearch, setProductSearch] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [selectedSystemId, setSelectedSystemId] = useState('');

  // Manual / Custom line item
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customPriceDisplay, setCustomPriceDisplay] = useState(500);

  const [shareToast, setShareToast] = useState<string | null>(null);
  const [waPanelOpen, setWaPanelOpen] = useState(false);
  const [quoteSubView, setQuoteSubView] = useState<'builder' | 'saved'>(
    savedQuotations.length > 0 ? 'saved' : 'builder'
  );
  const [savedSearch, setSavedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | QuoteStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [engineerFilter, setEngineerFilter] = useState<string>('all');

  const [pendingDeleteQuote, setPendingDeleteQuote] = useState<SavedQuotation | null>(null);
  const [viewingQuote, setViewingQuote] = useState<SavedQuotation | null>(null);
  const [mobilePane, setMobilePane] = useState<'form' | 'preview'>('form');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfRenderQuote, setPdfRenderQuote] = useState<SavedQuotation | null>(null);
  const pdfExportRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setShareToast(msg);
    setTimeout(() => setShareToast(null), 3500);
  };

  const vatRate = settings.vatRate ?? 16;

  // Quick KPI metrics across all saved quotations
  const quoteKpis = useMemo(() => {
    let approvedOrConverted = 0;
    let pendingCount = 0;
    let totalValueIls = 0;

    savedQuotations.forEach((sq) => {
      const st = sq.status || 'draft';
      if (st === 'approved' || st === 'converted') approvedOrConverted += 1;
      else if (st === 'draft' || st === 'sent') pendingCount += 1;
      const t = computeQuotationTotals(sq.items, sq.discount, sq.taxMode, vatRate);
      totalValueIls += t.totalAmount;
    });

    return {
      totalCount: savedQuotations.length,
      approvedOrConverted,
      pendingCount,
      totalValueIls,
    };
  }, [savedQuotations, vatRate]);

  const availableEngineers = useMemo(() => {
    const set = new Set<string>();
    settings.managers.forEach((m) => {
      if (m.name?.trim()) set.add(m.name.trim());
    });
    savedQuotations.forEach((sq) => {
      if (sq.assignedEngineer?.trim()) set.add(sq.assignedEngineer.trim());
    });
    return Array.from(set);
  }, [settings.managers, savedQuotations]);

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

  const filteredSavedQuotations = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    const now = new Date();
    const todayIso = now.toISOString().split('T')[0];

    return savedQuotations.filter((sq) => {
      const st = sq.status || 'draft';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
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
        (sq.projectName || '').toLowerCase().includes(q)
      );
    });
  }, [savedQuotations, savedSearch, statusFilter, dateFilter, engineerFilter]);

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
        qty: Math.max(1, Number(customQty) || 1),
        price: priceIls,
      },
    ]);
    setCustomName('');
    setCustomQty(1);
  };

  const handleUpdateItem = (idx: number, patch: Partial<QuotationItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const currentTotals = useMemo(
    () => computeQuotationTotals(items, discountIls, taxMode, vatRate),
    [items, discountIls, taxMode, vatRate]
  );
  const { rawSubTotal, subTotal, taxAmount, totalAmount } = currentTotals;

  const currentSystemSummary = useMemo(
    () => summarizeSystemFromItems(items, products),
    [items, products]
  );

  const buildCurrentQuoteSnapshot = (overrideId?: string): SavedQuotation => ({
    id: overrideId || activeQuoteId || `qt-${Date.now()}`,
    quotationNumber: quotationNumber.trim() || `QT-${Date.now().toString().slice(-5)}`,
    date: quoteDate,
    validityDays: Math.max(1, Number(validityDays) || 14),
    clientId: selectedClientId || undefined,
    clientName: clientName.trim() || 'عميل',
    clientPhone,
    clientAddress,
    projectName,
    taxMode,
    discount: discountIls,
    notes,
    items,
    status: quoteStatus,
    assignedEngineer: assignedEngineer.trim() || undefined,
    updatedAt: new Date().toISOString(),
  });

  const handleSaveQuotation = () => {
    const id = activeQuoteId || `qt-${Date.now()}`;
    const record = buildCurrentQuoteSnapshot(id);
    setActiveQuoteId(id);
    onSaveQuotation(record);
    showToast(`تم حفظ عرض السعر رقم ${record.quotationNumber} في السجل السحابي.`);
  };

  const handleLoadQuotation = (q: SavedQuotation) => {
    setActiveQuoteId(q.id);
    setQuotationNumber(q.quotationNumber);
    setQuoteDate(q.date);
    setValidityDays(q.validityDays);
    setSelectedClientId(q.clientId || '');
    setClientName(q.clientName);
    setClientPhone(q.clientPhone);
    setClientAddress(q.clientAddress);
    setProjectName(q.projectName);
    setTaxMode(q.taxMode);
    setDiscountIls(q.discount);
    setNotes(q.notes);
    setItems(q.items);
    setQuoteStatus(q.status || 'draft');
    setAssignedEngineer(q.assignedEngineer || '');
    setQuoteSubView('builder');
    setViewingQuote(null);
    showToast(`تم فتح عرض السعر ${q.quotationNumber} (${q.clientName}).`);
  };

  const handleDuplicateQuotation = (q: SavedQuotation) => {
    const copy: SavedQuotation = {
      ...q,
      id: `qt-${Date.now()}`,
      quotationNumber: `QT-2026-${String(savedQuotations.length + 101).padStart(3, '0')}`,
      date: new Date().toISOString().split('T')[0],
      status: 'draft',
      updatedAt: new Date().toISOString(),
    };
    onSaveQuotation(copy);
    showToast(`تم تكرار عرض السعر (${q.clientName}) برقم جديد ${copy.quotationNumber}.`);
  };

  const handleChangeQuotationStatus = (q: SavedQuotation, nextStatus: QuoteStatus) => {
    onSaveQuotation({
      ...q,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    if (activeQuoteId === q.id) setQuoteStatus(nextStatus);
    if (viewingQuote?.id === q.id) setViewingQuote({ ...q, status: nextStatus });
    showToast(`تم تحديث حالة العرض ${q.quotationNumber} إلى «${QUOTE_STATUS_META[nextStatus].label}».`);
  };

  const handleConvertSavedToContract = (q: SavedQuotation) => {
    if (!onConvertToContract) return;
    const t = computeQuotationTotals(q.items, q.discount, q.taxMode, vatRate);
    onSaveQuotation({
      ...q,
      status: 'converted',
      updatedAt: new Date().toISOString(),
    });
    if (activeQuoteId === q.id) setQuoteStatus('converted');
    onConvertToContract({
      clientId: q.clientId || undefined,
      clientName: q.clientName || 'عميل جديد',
      clientPhone: q.clientPhone || undefined,
      clientAddress: q.clientAddress || undefined,
      projectName: q.projectName,
      totalAmountIls: t.totalAmount,
      items: q.items,
      nonce: Date.now(),
    });
  };

  const handleNewBlankQuotation = () => {
    setActiveQuoteId('');
    setQuotationNumber(`QT-2026-${String(savedQuotations.length + 101).padStart(3, '0')}`);
    setQuoteDate(new Date().toISOString().split('T')[0]);
    setValidityDays(14);
    setSelectedClientId('');
    setClientName('');
    setClientPhone('');
    setClientAddress('');
    setProjectName('');
    setQuoteStatus('draft');
    setAssignedEngineer(settings.managers[0]?.name || '');
    setTaxMode('exclusive');
    setDiscountIls(0);
    setItems([]);
    setQuoteSubView('builder');
    showToast('تم فتح عرض سعر جديد فارغ.');
  };

  const handleConfirmDeleteQuotation = () => {
    if (!pendingDeleteQuote) return;
    const deletedId = pendingDeleteQuote.id;
    onDeleteQuotation(deletedId);
    if (activeQuoteId === deletedId) setActiveQuoteId('');
    if (viewingQuote?.id === deletedId) setViewingQuote(null);
    setPendingDeleteQuote(null);
    showToast('تم حذف عرض السعر من السجل.');
  };

  const buildQuotationWaTextFor = (q: SavedQuotation) => {
    const t = computeQuotationTotals(q.items, q.discount, q.taxMode, vatRate);
    const lines = q.items
      .map((it, idx) => `${idx + 1}. ${it.name} — الكمية: ${it.qty} × ${formatMoney(it.price)}`)
      .join('\n');
    return [
      `*${settings.companyNameAr}* — عرض سعر رسمي (${q.quotationNumber})`,
      `إلى السادة: ${q.clientName}`,
      q.clientPhone ? `هاتف: ${q.clientPhone}` : '',
      q.projectName ? `المشروع: ${q.projectName}` : '',
      `---`,
      lines,
      `---`,
      q.discount > 0 ? `خصم خاص: -${formatMoney(q.discount)}` : '',
      q.taxMode !== 'none' ? `المجموع قبل الضريبة: ${formatMoney(t.subTotal)}` : '',
      q.taxMode !== 'none' ? `ضريبة القيمة المضافة (${vatRate}%): ${formatMoney(t.taxAmount)}` : '',
      `*الإجمالي النهائي: ${formatMoney(t.totalAmount)}*`,
      `صالح لمدة ${q.validityDays} يوماً من تاريخ ${q.date}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const buildMailtoUrlFor = (q: SavedQuotation) => {
    const subject = encodeURIComponent(`عرض سعر رسمي (${q.quotationNumber}) — ${settings.companyNameAr}`);
    const body = encodeURIComponent(buildQuotationWaTextFor(q).replace(/\*/g, ''));
    return `mailto:?subject=${subject}&body=${body}`;
  };

  const handleExportQuotationPdf = async (q: SavedQuotation) => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfRenderQuote(q);
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 120)));
    try {
      const safeName = (q.clientName || q.quotationNumber || 'quotation').replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_');
      await exportA4PagesToPdf(pdfExportRef.current, `عرض_سعر_${q.quotationNumber}_${safeName}.pdf`, {
        pageSelector: '.official-a4-page',
      });
      showToast(`تم تصدير ملف PDF لعرض السعر ${q.quotationNumber} بنجاح.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تصدير عرض السعر كملف PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const activePdfQuote = pdfRenderQuote || buildCurrentQuoteSnapshot();
  const activePdfTotals = computeQuotationTotals(
    activePdfQuote.items,
    activePdfQuote.discount,
    activePdfQuote.taxMode,
    vatRate
  );

  return (
    <div className="space-y-5">
      {/* Quick KPI Top Bar */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-md">
          <div className="text-[11px] text-slate-400">إجمالي عروض الأسعار</div>
          <div className="text-2xl font-black font-mono text-white mt-1">{quoteKpis.totalCount}</div>
        </div>
        <div className="bg-slate-900 border border-emerald-500/25 rounded-2xl p-4 shadow-md">
          <div className="text-[11px] text-emerald-300">عروض معتمدة / محوّلة</div>
          <div className="text-2xl font-black font-mono text-emerald-400 mt-1">{quoteKpis.approvedOrConverted}</div>
        </div>
        <div className="bg-slate-900 border border-sky-500/25 rounded-2xl p-4 shadow-md">
          <div className="text-[11px] text-sky-300">عروض قيد المتابعة</div>
          <div className="text-2xl font-black font-mono text-sky-400 mt-1">{quoteKpis.pendingCount}</div>
        </div>
        <div className="bg-slate-900 border border-amber-500/25 rounded-2xl p-4 shadow-md">
          <div className="text-[11px] text-amber-300">إجمالي قيمة العروض</div>
          <div className="text-xl sm:text-2xl font-black font-mono text-amber-400 mt-1 truncate">
            {formatMoney(quoteKpis.totalValueIls)}
          </div>
        </div>
      </div>

      {/* Action Header & Mode Switcher */}
      <div className="no-print bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-lg space-y-3">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-400" />
              إدارة وبناء عروض الأسعار
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              استعرض العروض المحفوظة كبطاقات سريعة أو ابنِ عرضاً جديداً، صدّره كـ PDF، أو حوّله لعقد بضغطة واحدة.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleNewBlankQuotation}
              className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 font-bold text-xs flex items-center gap-1.5 transition"
            >
              <FilePlus2 className="w-4 h-4 text-amber-400" /> عرض جديد
            </button>

            {quoteSubView === 'builder' && (
              <>
                <button
                  type="button"
                  onClick={handleSaveQuotation}
                  className="px-3.5 py-2 rounded-xl bg-teal-600/20 text-teal-300 border border-teal-500/30 hover:bg-teal-600/30 font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <BookmarkPlus className="w-4 h-4" /> حفظ العرض
                </button>

                {onConvertToContract && (
                  <button
                    type="button"
                    onClick={() => handleConvertSavedToContract(buildCurrentQuoteSnapshot())}
                    className="px-3.5 py-2 rounded-xl bg-sky-500 text-slate-950 font-black text-xs hover:bg-sky-400 transition flex items-center gap-1.5 shadow"
                  >
                    <FileSignature className="w-4 h-4" /> تحويل لعقد بضغطة واحدة
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setWaPanelOpen((prev) => !prev)}
                  className="px-3 py-2 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 font-bold text-xs hover:bg-emerald-600/30 transition flex items-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" /> واتساب
                </button>

                <a
                  href={buildMailtoUrlFor(buildCurrentQuoteSnapshot())}
                  className="px-3 py-2 rounded-xl bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 font-bold text-xs hover:bg-indigo-600/30 transition flex items-center gap-1.5"
                >
                  <Mail className="w-4 h-4" /> بريد إلكتروني
                </a>

                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => void handleExportQuotationPdf(buildCurrentQuoteSnapshot())}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileDown className="w-4 h-4" /> {isExportingPdf ? 'جاري التصدير...' : 'تصدير PDF'}
                </button>

                <button
                  type="button"
                  onClick={() => setTimeout(() => window.print(), 80)}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <Printer className="w-4 h-4 text-amber-400" /> طباعة
                </button>
              </>
            )}
          </div>
        </div>

        {/* Builder vs Saved Switcher + Mobile Pane Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-800">
          <div className="inline-flex bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => setQuoteSubView('saved')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                quoteSubView === 'saved'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              بطاقات عروض الأسعار ({savedQuotations.length})
            </button>
            <button
              type="button"
              onClick={() => setQuoteSubView('builder')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                quoteSubView === 'builder'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              محرر عرض السعر {activeQuoteId ? `(${quotationNumber})` : ''}
            </button>
          </div>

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

      {/* Saved Quotations Cards View */}
      {quoteSubView === 'saved' && (
        <div className="no-print bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
          {/* Search & Filters Bar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={savedSearch}
                onChange={(e) => setSavedSearch(e.target.value)}
                placeholder="بحث باسم العميل، الهاتف، أو رقم العرض..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | QuoteStatus)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              >
                <option value="all">كل الحالات</option>
                <option value="draft">مسودة</option>
                <option value="sent">مرسل للعميل</option>
                <option value="approved">معتمد</option>
                <option value="converted">محوّل لعقد</option>
                <option value="rejected">مرفوض</option>
              </select>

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
          </div>

          {filteredSavedQuotations.length === 0 ? (
            <div className="text-center py-10 space-y-3">
              <p className="text-xs text-slate-400">
                {savedQuotations.length === 0
                  ? 'لا توجد عروض أسعار محفوظة بعد. اضغط «عرض جديد» لإنشاء أول عرض سعر.'
                  : 'لا توجد عروض مطابقة لمعايير البحث أو التصفية.'}
              </p>
              <button
                type="button"
                onClick={handleNewBlankQuotation}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black hover:bg-amber-400 inline-flex items-center gap-1.5"
              >
                <FilePlus2 className="w-4 h-4" /> إنشاء عرض سعر جديد
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSavedQuotations.map((sq) => {
                const sqTotals = computeQuotationTotals(sq.items, sq.discount, sq.taxMode, vatRate);
                const statusKey: QuoteStatus = sq.status || 'draft';
                const statusMeta = QUOTE_STATUS_META[statusKey];

                return (
                  <div
                    key={sq.id}
                    className={`p-4 rounded-2xl border text-xs flex flex-col justify-between gap-3.5 transition ${
                      activeQuoteId === sq.id
                        ? 'bg-slate-950 border-amber-500 shadow-lg shadow-amber-500/10'
                        : 'bg-slate-950/75 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {/* Card Header: Client, Value, Status, Date */}
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-bold text-amber-400 block">
                            {sq.quotationNumber}
                          </span>
                          <h4 className="font-black text-white text-base mt-0.5 truncate">{sq.clientName}</h4>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {sq.projectName || 'بدون عنوان مشروع'}
                          </p>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-slate-900/90 border border-slate-800/80 rounded-xl p-2.5">
                        <div>
                          <span className="text-[10px] text-slate-400 block">القيمة الإجمالية</span>
                          <span className="font-mono font-black text-emerald-400 text-sm">
                            {formatMoney(sqTotals.totalAmount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">تاريخ الإنشاء</span>
                          <span className="font-mono font-bold text-slate-200">{sq.date}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>{sq.items.length} بنود{sq.assignedEngineer ? ` • م. ${sq.assignedEngineer}` : ''}</span>
                        <select
                          value={statusKey}
                          onChange={(e) => handleChangeQuotationStatus(sq, e.target.value as QuoteStatus)}
                          aria-label="تغيير حالة العرض"
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-slate-200"
                        >
                          <option value="draft">مسودة</option>
                          <option value="sent">مرسل للعميل</option>
                          <option value="approved">معتمد</option>
                          <option value="converted">محوّل لعقد</option>
                          <option value="rejected">مرفوض</option>
                        </select>
                      </div>
                    </div>

                    {/* Primary Card Actions: عرض · تعديل · حذف */}
                    <div className="space-y-2 pt-2.5 border-t border-slate-800">
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingQuote(sq)}
                          className="py-1.5 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold flex items-center justify-center gap-1 transition"
                        >
                          <Eye className="w-3.5 h-3.5" /> عرض
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadQuotation(sq)}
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

                      {/* Workflow Quick Actions: تكرار · تحويل لعقد · PDF · واتساب · بريد */}
                      <div className="grid grid-cols-5 gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuotation(sq)}
                          className="py-1.5 px-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-teal-500/40 text-teal-300 font-bold flex items-center justify-center gap-1 transition"
                          title="تكرار العرض"
                        >
                          <Copy className="w-3 h-3" />
                          <span className="hidden sm:inline">تكرار</span>
                        </button>
                        {onConvertToContract ? (
                          <button
                            type="button"
                            onClick={() => handleConvertSavedToContract(sq)}
                            className="py-1.5 px-1 rounded-lg bg-sky-500/15 border border-sky-500/30 hover:bg-sky-500/25 text-sky-300 font-bold flex items-center justify-center gap-1 transition"
                            title="تحويل إلى عقد بضغطة واحدة"
                          >
                            <FileSignature className="w-3 h-3" />
                            <span className="hidden sm:inline">عقد</span>
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          disabled={isExportingPdf}
                          onClick={() => void handleExportQuotationPdf(sq)}
                          className="py-1.5 px-1 rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center gap-1 transition disabled:opacity-50"
                          title="تحويل إلى PDF"
                        >
                          <FileDown className="w-3 h-3" />
                          <span className="hidden sm:inline">PDF</span>
                        </button>
                        <a
                          href={buildWhatsAppUrl(sq.clientPhone || '', buildQuotationWaTextFor(sq))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-1.5 px-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 text-emerald-300 font-bold flex items-center justify-center gap-1 transition"
                          title="إرسال إلى واتساب"
                        >
                          <Share2 className="w-3 h-3" />
                          <span className="hidden sm:inline">واتساب</span>
                        </a>
                        <a
                          href={buildMailtoUrlFor(sq)}
                          className="py-1.5 px-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 hover:bg-indigo-500/25 text-indigo-300 font-bold flex items-center justify-center gap-1 transition"
                          title="إرسال إلى البريد الإلكتروني"
                        >
                          <Mail className="w-3 h-3" />
                          <span className="hidden sm:inline">بريد</span>
                        </a>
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
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(buildQuotationWaTextFor(buildCurrentQuoteSnapshot()));
                  showToast('تم نسخ تفاصيل عرض السعر إلى الحافظة بنجاح.');
                } catch {
                  showToast('تعذر النسخ التلقائي — يمكنك استخدام زر فتح واتساب مباشرة.');
                }
              }}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> نسخ النص
            </button>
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
              <div className="text-[11px] text-slate-400">قيمة العرض</div>
              <div className="text-base sm:text-lg font-black font-mono text-amber-400 truncate">
                {formatMoney(totalAmount)}
              </div>
            </div>
          </div>

          <div className="bg-slate-900 border border-sky-500/25 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 shrink-0">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">عدد الألواح</div>
              <div className="text-base sm:text-lg font-black font-mono text-white">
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
              <div className="text-base sm:text-lg font-black font-mono text-white">
                {currentSystemSummary.batteryCount}{' '}
                <span className="text-xs font-normal text-slate-400">بطارية</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Builder Controls & Live Preview */}
      {quoteSubView === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:block">
          {/* Controls (1 col) */}
          <div
            className={`no-print bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-4 ${
              mobilePane === 'preview' ? 'hidden lg:block' : 'block'
            }`}
          >
            <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-2.5">بيانات العرض والعميل</h3>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رقم العرض</label>
                  <input
                    type="text"
                    value={quotationNumber}
                    onChange={(e) => setQuotationNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={quoteDate}
                    onChange={(e) => setQuoteDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الصلاحية (يوم)</label>
                  <input
                    type="number"
                    min={1}
                    value={validityDays}
                    onChange={(e) => setValidityDays(Math.max(1, Number(e.target.value) || 14))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono text-center"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">حالة العرض</label>
                  <select
                    value={quoteStatus}
                    onChange={(e) => setQuoteStatus(e.target.value as QuoteStatus)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                  >
                    <option value="draft">مسودة</option>
                    <option value="sent">مرسل للعميل</option>
                    <option value="approved">معتمد</option>
                    <option value="converted">محوّل لعقد</option>
                    <option value="rejected">مرفوض</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المهندس المسؤول</label>
                  <input
                    type="text"
                    list="quote-engineers-list"
                    value={assignedEngineer}
                    onChange={(e) => setAssignedEngineer(e.target.value)}
                    placeholder="اسم المهندس"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                  />
                  <datalist id="quote-engineers-list">
                    {availableEngineers.map((eng) => (
                      <option key={eng} value={eng} />
                    ))}
                  </datalist>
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
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px] focus:outline-none focus:border-amber-500"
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
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="">-- عميل جديد / مخصص ({filteredClients.length}) --</option>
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
                  <label className="block text-slate-300 font-medium mb-1">العنوان</label>
                  <input
                    type="text"
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                    placeholder="المدينة - الحي"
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

              {/* Tax & Discount Controls */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">احتساب الضريبة</label>
                  <select
                    value={taxMode}
                    onChange={(e) => setTaxMode(e.target.value as 'exclusive' | 'inclusive' | 'none')}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                  >
                    <option value="exclusive">إضافة {vatRate}% ضريبة</option>
                    <option value="inclusive">شامل الضريبة ({vatRate}%)</option>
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

              {/* Quick Import Ready Solar System */}
              {solarSystems.length > 0 && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <label className="text-emerald-400 font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    استيراد منظومة شمسية جاهزة
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedSystemId}
                      onChange={(e) => setSelectedSystemId(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-[11px]"
                    >
                      <option value="">-- اختر باقة لإدراجها بالعرض --</option>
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

              {/* Add from Inventory (with Search) */}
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
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px] focus:outline-none focus:border-amber-500"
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

              {/* Add Custom Service/Item */}
              <form onSubmit={handleAddCustomItem} className="pt-3 border-t border-slate-800 space-y-2">
                <label className="block text-sky-400 font-bold">إضافة بند مخصص أو ملحق إضافي</label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="مثال: لوحة حماية إضافية، كابلات DC، أو فحص هندسي..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={customQty}
                    onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
                    placeholder="الكمية"
                    className="w-20 bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white text-center font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={customPriceDisplay}
                    onChange={(e) => setCustomPriceDisplay(Number(e.target.value) || 0)}
                    placeholder={`السعر (${currencySymbol})`}
                    className="w-28 bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white text-center font-mono"
                  />
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/30 font-bold hover:bg-sky-500/30 transition"
                  >
                    + إضافة بند
                  </button>
                </div>
              </form>

              <div className="pt-2 border-t border-slate-800">
                <label className="block text-slate-300 font-medium mb-1">ملاحظات وشروط العرض</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>
          </div>

          {/* Live Preview & Editable Quotation Document (2 cols) */}
          <div
            className={`lg:col-span-2 bg-slate-900 rounded-2xl border border-amber-500/30 p-6 shadow-2xl space-y-5 print:!block print:!bg-white print:!text-slate-950 print:!border-slate-300 print:!shadow-none print:!rounded-none ${
              mobilePane === 'form' ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 print:border-slate-300 pb-4 gap-3">
              <div className="flex items-center gap-3">
                <div className="bg-white rounded-xl p-1.5 shadow border border-slate-200 shrink-0">
                  <RawafidLogo variant="full" width={92} height={62} customSrc={settings.logoDataUrl || undefined} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white print:text-slate-950">{settings.companyNameAr}</h3>
                  <p className="text-xs text-slate-400 print:text-slate-600">
                    عرض سعر رسمي معتمد — {settings.locationAr}
                  </p>
                </div>
              </div>
              <div className="text-left font-mono text-xs text-slate-300 print:text-slate-700 space-y-0.5">
                <p>
                  <strong className="text-white print:text-slate-950">الرقم:</strong> {quotationNumber}
                </p>
                <p>
                  <strong className="text-white print:text-slate-950">التاريخ:</strong> {quoteDate}
                </p>
                <p>
                  <strong className="text-white print:text-slate-950">الصلاحية:</strong> {validityDays} يوم
                </p>
              </div>
            </div>

            {/* Full Client Info */}
            <div className="bg-slate-950/60 print:bg-slate-50 p-4 rounded-xl border border-slate-800 print:border-slate-300 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2">
              <p>
                <strong className="text-white print:text-slate-950">إلى السادة:</strong>{' '}
                <span className="text-slate-200 print:text-slate-800">{clientName || '—'}</span>
              </p>
              <p>
                <strong className="text-white print:text-slate-950">رقم الهاتف:</strong>{' '}
                <span className="text-slate-200 print:text-slate-800 font-mono">{clientPhone || '—'}</span>
              </p>
              <p>
                <strong className="text-white print:text-slate-950">المشروع:</strong>{' '}
                <span className="text-slate-200 print:text-slate-800">{projectName || '—'}</span>
              </p>
              <p>
                <strong className="text-white print:text-slate-950">المهندس المسؤول:</strong>{' '}
                <span className="text-slate-200 print:text-slate-800">{assignedEngineer || '—'}</span>
              </p>
              {clientAddress && (
                <p className="sm:col-span-2">
                  <strong className="text-white print:text-slate-950">العنوان:</strong>{' '}
                  <span className="text-slate-200 print:text-slate-800">{clientAddress}</span>
                </p>
              )}
            </div>

            {/* Items Table (Inline Editable on Screen, Clean Static on Print) */}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs text-slate-300 print:text-slate-900">
                <thead className="bg-slate-950 print:bg-slate-100 text-slate-400 print:text-slate-700">
                  <tr>
                    <th className="p-3 w-10">#</th>
                    <th className="p-3">وصف الصنف والمواصفات</th>
                    <th className="p-3 w-20 text-center">الكمية</th>
                    <th className="p-3 w-28 text-center">سعر الوحدة</th>
                    <th className="p-3 w-28 text-left">الإجمالي</th>
                    <th className="no-print p-3 w-12 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 print:divide-slate-300">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        لا توجد بنود في عرض السعر. أضف أصنافاً من المستودع أو كبند مخصص من القائمة الجانبية.
                      </td>
                    </tr>
                  ) : (
                    items.map((item, idx) => (
                      <tr key={`${item.productId}-${idx}`} className="hover:bg-slate-800/40 print:hover:bg-transparent">
                        <td className="p-2.5 text-slate-400 print:text-slate-600 font-mono">{idx + 1}</td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => handleUpdateItem(idx, { name: e.target.value })}
                            className="no-print w-full bg-transparent border border-transparent hover:border-slate-700 focus:border-amber-500 focus:bg-slate-950 rounded-lg px-2 py-1 text-white font-medium"
                          />
                          <span className="hidden print:inline font-medium text-slate-950">{item.name}</span>
                        </td>
                        <td className="p-2.5 text-center">
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) =>
                              handleUpdateItem(idx, { qty: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="no-print w-16 bg-slate-950/70 border border-slate-700 rounded-lg px-1.5 py-1 text-white text-center font-mono"
                          />
                          <span className="hidden print:inline font-mono">{item.qty}</span>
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
                            className="no-print w-24 bg-slate-950/70 border border-slate-700 rounded-lg px-1.5 py-1 text-white text-center font-mono"
                          />
                          <span className="hidden print:inline font-mono">{formatMoney(item.price)}</span>
                        </td>
                        <td className="p-2.5 font-bold font-mono text-amber-400 print:text-slate-950 text-left">
                          {formatMoney(item.qty * item.price)}
                        </td>
                        <td className="no-print p-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="text-red-400 hover:text-red-300"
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

            {/* Totals */}
            <div className="bg-slate-950/80 print:bg-slate-50 p-4 rounded-xl border border-slate-800 print:border-slate-300 space-y-2 text-xs">
              <div className="flex justify-between text-slate-300 print:text-slate-700">
                <span>المجموع الفرعي:</span>
                <span className="font-mono">{formatMoney(rawSubTotal)}</span>
              </div>
              {discountIls > 0 && (
                <div className="flex justify-between text-emerald-400 print:text-emerald-700">
                  <span>خصم خاص معتمد:</span>
                  <span className="font-mono">- {formatMoney(discountIls)}</span>
                </div>
              )}
              {taxMode !== 'none' && (
                <>
                  <div className="flex justify-between text-slate-300 print:text-slate-700">
                    <span>الصافي الخاضع للضريبة:</span>
                    <span className="font-mono">{formatMoney(subTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300 print:text-slate-700">
                    <span>
                      ضريبة القيمة المضافة ({vatRate}%{' '}
                      {taxMode === 'inclusive' ? 'مشمولة' : 'مضافة'}):
                    </span>
                    <span className="font-mono">{formatMoney(taxAmount)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-white print:text-slate-950 font-bold text-sm pt-2 border-t border-slate-800 print:border-slate-300">
                <span>إجمالي عرض السعر النهائي:</span>
                <span className="font-mono text-amber-400 print:text-slate-950">{formatMoney(totalAmount)}</span>
              </div>
            </div>

            {notes && (
              <div className="text-[11px] text-slate-300 print:text-slate-700 bg-slate-950/40 print:bg-slate-50 border border-slate-800 print:border-slate-300 rounded-xl p-3">
                <strong className="text-white print:text-slate-950">ملاحظات وشروط العرض:</strong> {notes}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick View Modal for Saved Quotation */}
      {viewingQuote && (() => {
        const vTotals = computeQuotationTotals(viewingQuote.items, viewingQuote.discount, viewingQuote.taxMode, vatRate);
        const vSys = summarizeSystemFromItems(viewingQuote.items, products);
        const vStatus = viewingQuote.status || 'draft';
        return (
          <div className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-slate-900 border border-amber-500/35 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-amber-400">{viewingQuote.quotationNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${QUOTE_STATUS_META[vStatus].badgeClass}`}>
                      {QUOTE_STATUS_META[vStatus].label}
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-white mt-1">{viewingQuote.clientName}</h3>
                  <p className="text-xs text-slate-400">{viewingQuote.projectName || 'بدون عنوان مشروع'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingQuote(null)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Top Summary Strip inside View Modal */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] text-slate-400 block">قيمة العرض</span>
                  <span className="font-mono font-black text-amber-400">{formatMoney(vTotals.totalAmount)}</span>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] text-slate-400 block">عدد الألواح</span>
                  <span className="font-mono font-bold text-white">{vSys.panelCount} لوح</span>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] text-slate-400 block">نوع الانفيرتر</span>
                  <span className="font-bold text-white truncate block">{vSys.inverterLabel}</span>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[10px] text-slate-400 block">عدد البطاريات</span>
                  <span className="font-mono font-bold text-white">{vSys.batteryCount} بطارية</span>
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-950 text-slate-400">
                    <tr>
                      <th className="p-2.5">الصنف</th>
                      <th className="p-2.5 text-center">الكمية</th>
                      <th className="p-2.5 text-left">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-200">
                    {viewingQuote.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="p-2.5">{it.name}</td>
                        <td className="p-2.5 text-center font-mono">{it.qty}</td>
                        <td className="p-2.5 text-left font-mono text-amber-400">{formatMoney(it.qty * it.price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-800 text-xs">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadQuotation(viewingQuote)}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-black hover:bg-amber-400"
                  >
                    تعديل في المحرر
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportQuotationPdf(viewingQuote)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 text-amber-300 font-bold hover:bg-slate-700 flex items-center gap-1"
                  >
                    <FileDown className="w-3.5 h-3.5" /> PDF
                  </button>
                  {onConvertToContract && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewingQuote;
                        setViewingQuote(null);
                        handleConvertSavedToContract(target);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-sky-500 text-slate-950 font-black hover:bg-sky-400"
                    >
                      تحويل لعقد
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setViewingQuote(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Safe Delete Confirmation Modal */}
      {pendingDeleteQuote && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-white">هل أنت متأكد من حذف عرض السعر؟</h3>
                <p className="text-xs text-slate-300">
                  {pendingDeleteQuote.quotationNumber} — <strong className="text-amber-400">{pendingDeleteQuote.clientName}</strong>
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

      {/* Offscreen White A4 Quotation Sheet for Direct PDF Export */}
      <div
        ref={pdfExportRef}
        aria-hidden="true"
        style={{ position: 'fixed', left: '-20000px', top: 0, width: '210mm', pointerEvents: 'none', opacity: 1 }}
      >
        <div
          className="official-a4-page"
          dir="rtl"
          style={{
            width: '210mm',
            minHeight: '297mm',
            padding: '15mm',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontFamily: 'Cairo, sans-serif',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #f59e0b', paddingBottom: '12px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <RawafidLogo variant="full" width={92} height={62} customSrc={settings.logoDataUrl || undefined} />
              <div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>{settings.companyNameAr}</div>
                <div style={{ fontSize: '12px', color: '#475569' }}>عرض سعر رسمي معتمد — {settings.locationAr}</div>
              </div>
            </div>
            <div style={{ textAlign: 'left', fontSize: '12px', color: '#334155', lineHeight: 1.7 }}>
              <div><strong>رقم العرض:</strong> {activePdfQuote.quotationNumber}</div>
              <div><strong>التاريخ:</strong> {activePdfQuote.date}</div>
              <div><strong>الصلاحية:</strong> {activePdfQuote.validityDays} يوم</div>
            </div>
          </div>

          <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px', marginBottom: '16px', fontSize: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
            <div><strong>إلى السادة:</strong> {activePdfQuote.clientName || '—'}</div>
            <div><strong>الهاتف:</strong> {activePdfQuote.clientPhone || '—'}</div>
            <div><strong>المشروع:</strong> {activePdfQuote.projectName || '—'}</div>
            <div><strong>المهندس المسؤول:</strong> {activePdfQuote.assignedEngineer || '—'}</div>
            {activePdfQuote.clientAddress && (
              <div style={{ gridColumn: '1 / -1' }}><strong>العنوان:</strong> {activePdfQuote.clientAddress}</div>
            )}
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '16px' }}>
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                <th style={{ padding: '8px', textAlign: 'right' }}>#</th>
                <th style={{ padding: '8px', textAlign: 'right' }}>الصنف والمواصفات</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>الكمية</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>سعر الوحدة</th>
                <th style={{ padding: '8px', textAlign: 'left' }}>الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {activePdfQuote.items.map((item, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '8px' }}>{idx + 1}</td>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{item.name}</td>
                  <td style={{ padding: '8px', textAlign: 'center' }}>{item.qty}</td>
                  <td style={{ padding: '8px', textAlign: 'center' }}>{formatMoney(item.price)}</td>
                  <td style={{ padding: '8px', textAlign: 'left', fontWeight: 700 }}>{formatMoney(item.qty * item.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px', fontSize: '12px', lineHeight: 1.9 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>المجموع الفرعي:</span>
              <strong>{formatMoney(activePdfTotals.rawSubTotal)}</strong>
            </div>
            {activePdfQuote.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#047857' }}>
                <span>خصم خاص:</span>
                <strong>- {formatMoney(activePdfQuote.discount)}</strong>
              </div>
            )}
            {activePdfQuote.taxMode !== 'none' && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>ضريبة القيمة المضافة ({vatRate}%):</span>
                <strong>{formatMoney(activePdfTotals.taxAmount)}</strong>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #cbd5e1', paddingTop: '8px', marginTop: '6px', fontSize: '15px', fontWeight: 800 }}>
              <span>الإجمالي النهائي:</span>
              <span style={{ color: '#b45309' }}>{formatMoney(activePdfTotals.totalAmount)}</span>
            </div>
          </div>

          {activePdfQuote.notes && (
            <div style={{ marginTop: '14px', padding: '10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', fontSize: '11px', color: '#334155' }}>
              <strong>ملاحظات وشروط العرض:</strong> {activePdfQuote.notes}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
