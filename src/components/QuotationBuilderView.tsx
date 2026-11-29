import React, { useEffect, useState } from 'react';
import { Client, Product, QuotationContractDraft, QuotationItem } from '../types';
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
} from 'lucide-react';
import { RawafidLogo } from './RawafidLogo';
import { useAppSettings } from '../contexts/SettingsContext';
import { buildWhatsAppUrl } from '../utils/whatsapp';

interface SavedQuotation {
  id: string;
  quotationNumber: string;
  date: string;
  validityDays: number;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  clientAddress: string;
  projectName: string;
  taxMode: 'exclusive' | 'inclusive' | 'none';
  discount: number;
  notes: string;
  items: QuotationItem[];
  updatedAt: string;
}

interface QuotationBuilderViewProps {
  products: Product[];
  clients?: Client[];
  onConvertToContract?: (draft: QuotationContractDraft) => void;
}

const STORAGE_KEY = 'rawafid_quotations_v1';

export const QuotationBuilderView: React.FC<QuotationBuilderViewProps> = ({
  products,
  clients = [],
  onConvertToContract,
}) => {
  const { settings, currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();

  const [savedQuotations, setSavedQuotations] = useState<SavedQuotation[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedQuotations));
    } catch {}
  }, [savedQuotations]);

  const [activeQuoteId, setActiveQuoteId] = useState<string>('');
  const [quotationNumber, setQuotationNumber] = useState<string>(
    () => `QT-2026-${String(Math.floor(100 + Math.random() * 899))}`
  );
  const [quoteDate, setQuoteDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [validityDays, setValidityDays] = useState<number>(14);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('أبو محمد منير الكومي');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [projectName, setProjectName] = useState('مشروع منظومة هجينة Deye 12kW + Jinko 720W');
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive' | 'none'>('exclusive');
  const [discountIls, setDiscountIls] = useState<number>(0);
  const [notes, setNotes] = useState<string>(
    'يشمل العرض التركيب والتشغيل التجريبي وبرمجة العاكس عبر Wi-Fi • الكفالة حسب بنود العقد.'
  );

  const [items, setItems] = useState<QuotationItem[]>([
    {
      productId: products[0]?.id || 'p1',
      name: products[0]?.name || 'لوح شمسي Jinko 720W',
      qty: 14,
      price: products[0]?.sellingPrice || 460,
    },
    {
      productId: products[1]?.id || 'p2',
      name: products[1]?.name || 'عاكس هجين Deye 12kW',
      qty: 1,
      price: products[1]?.sellingPrice || 7200,
    },
  ]);

  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [addQty, setAddQty] = useState(1);

  // Manual / Custom line item
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customPriceDisplay, setCustomPriceDisplay] = useState(500);

  const [shareToast, setShareToast] = useState<string | null>(null);
  const [waPanelOpen, setWaPanelOpen] = useState(false);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);

  const showToast = (msg: string) => {
    setShareToast(msg);
    setTimeout(() => setShareToast(null), 3500);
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

  const rawSubTotal = items.reduce((sum, item) => sum + item.qty * item.price, 0);
  const netAfterDiscount = Math.max(0, rawSubTotal - Math.max(0, discountIls));
  const taxRate = (settings.vatRate ?? 16) / 100;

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

  const handleSaveQuotation = () => {
    const id = activeQuoteId || `qt-${Date.now()}`;
    const record: SavedQuotation = {
      id,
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
      updatedAt: new Date().toISOString(),
    };
    setActiveQuoteId(id);
    setSavedQuotations((prev) => {
      const exists = prev.some((q) => q.id === id);
      return exists ? prev.map((q) => (q.id === id ? record : q)) : [record, ...prev];
    });
    showToast(`تم حفظ عرض السعر رقم ${record.quotationNumber} في السجل.`);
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
    setSavedDrawerOpen(false);
    showToast(`تم فتح عرض السعر ${q.quotationNumber} (${q.clientName}).`);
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
    setTaxMode('exclusive');
    setDiscountIls(0);
    setItems([]);
    showToast('تم فتح عرض سعر جديد فارغ.');
  };

  const handleDeleteSavedQuotation = (id: string) => {
    setSavedQuotations((prev) => prev.filter((q) => q.id !== id));
    if (activeQuoteId === id) setActiveQuoteId('');
    showToast('تم حذف عرض السعر من السجل.');
  };

  const buildQuotationWaText = () => {
    const lines = items
      .map((it, idx) => `${idx + 1}. ${it.name} — الكمية: ${it.qty} × ${formatMoney(it.price)}`)
      .join('\n');
    return [
      `*${settings.companyNameAr}* — عرض سعر رسمي (${quotationNumber})`,
      `إلى السادة: ${clientName}`,
      clientPhone ? `هاتف: ${clientPhone}` : '',
      `المشروع: ${projectName}`,
      `---`,
      lines,
      `---`,
      discountIls > 0 ? `خصم خاص: -${formatMoney(discountIls)}` : '',
      taxMode !== 'none' ? `المجموع قبل الضريبة: ${formatMoney(subTotal)}` : '',
      taxMode !== 'none' ? `ضريبة القيمة المضافة (${settings.vatRate}%): ${formatMoney(taxAmount)}` : '',
      `*الإجمالي النهائي: ${formatMoney(totalAmount)}*`,
      `صالح لمدة ${validityDays} يوماً من تاريخ ${quoteDate}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="no-print flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-400" />
            منشئ عروض الأسعار التفاعلي
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            أضف الأصناف من المستودع أو كبنود مخصصة، عدّل الأسعار والخصم والضريبة، واحفظ أو حوّل مباشرة إلى عقد رسمي.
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

          <button
            type="button"
            onClick={handleSaveQuotation}
            className="px-3 py-2 rounded-xl bg-teal-600/20 text-teal-300 border border-teal-500/30 hover:bg-teal-600/30 font-bold text-xs flex items-center gap-1.5 transition"
          >
            <BookmarkPlus className="w-4 h-4" /> حفظ العرض
          </button>

          <button
            type="button"
            onClick={() => setSavedDrawerOpen((prev) => !prev)}
            className="px-3 py-2 rounded-xl bg-slate-800 text-amber-300 hover:bg-slate-700 font-bold text-xs flex items-center gap-1.5 transition"
          >
            <FolderOpen className="w-4 h-4" />
            المحفوظة ({savedQuotations.length})
          </button>

          {onConvertToContract && (
            <button
              type="button"
              onClick={() =>
                onConvertToContract({
                  clientId: selectedClientId || undefined,
                  clientName: clientName || 'عميل جديد',
                  clientPhone: clientPhone || undefined,
                  clientAddress: clientAddress || undefined,
                  projectName,
                  totalAmountIls: totalAmount,
                  items,
                  nonce: Date.now(),
                })
              }
              className="px-3.5 py-2 rounded-xl bg-sky-500 text-slate-950 font-black text-xs hover:bg-sky-400 transition flex items-center gap-1.5 shadow"
            >
              <FileSignature className="w-4 h-4" /> تحويل لعقد رسمي
            </button>
          )}

          <button
            type="button"
            onClick={() => setWaPanelOpen((prev) => !prev)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 font-bold text-xs hover:bg-emerald-600/30 transition flex items-center gap-1.5"
          >
            <Share2 className="w-4 h-4" /> واتساب
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> طباعة PDF
          </button>
        </div>
      </div>

      {/* Saved Quotations Drawer */}
      {savedDrawerOpen && (
        <div className="no-print bg-slate-900/95 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-amber-400" />
              سجل عروض الأسعار المحفوظة ({savedQuotations.length})
            </h3>
            <button type="button" onClick={() => setSavedDrawerOpen(false)} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          {savedQuotations.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">
              لا توجد عروض أسعار محفوظة بعد. اضغط «حفظ العرض» للاحتفاظ بأي عرض والرجوع إليه لاحقاً.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {savedQuotations.map((sq) => {
                const sqTotal = sq.items.reduce((s, it) => s + it.qty * it.price, 0);
                return (
                  <div
                    key={sq.id}
                    className={`p-3 rounded-xl border text-xs flex flex-col justify-between gap-2 ${
                      activeQuoteId === sq.id
                        ? 'bg-slate-950 border-amber-500'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-amber-400">{sq.quotationNumber}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{sq.date}</span>
                      </div>
                      <div className="font-bold text-white mt-1">{sq.clientName}</div>
                      <div className="text-[11px] text-slate-400 truncate">{sq.projectName || 'بدون عنوان'}</div>
                      <div className="mt-1.5 font-mono text-emerald-400 font-bold">
                        {sq.items.length} بنود • {formatMoney(sqTotal)}
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleLoadQuotation(sq)}
                        className="flex-1 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                      >
                        فتح وتعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedQuotation(sq.id)}
                        className="p-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25"
                        title="حذف العرض"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
              href={buildWhatsAppUrl(clientPhone, buildQuotationWaText())}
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
                  await navigator.clipboard.writeText(buildQuotationWaText());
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

      {shareToast && (
        <div className="no-print px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{shareToast}</span>
        </div>
      )}

      {/* Builder Controls & Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:block">
        {/* Controls (1 col) */}
        <div className="no-print bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-4">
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

            {clients.length > 0 && (
              <div>
                <label className="block text-slate-300 font-medium mb-1">استيراد عميل مسجل</label>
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
                  <option value="">-- عميل جديد / مخصص --</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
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
                  <option value="exclusive">إضافة {settings.vatRate}% ضريبة</option>
                  <option value="inclusive">شامل الضريبة ({settings.vatRate}%)</option>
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

            {/* Add from Inventory */}
            <form onSubmit={handleAddItem} className="pt-3 border-t border-slate-800 space-y-2.5">
              <label className="block text-amber-400 font-bold">إضافة صنف من المستودع</label>
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              >
                {products.map((p) => (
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
        <div className="lg:col-span-2 bg-slate-900 rounded-2xl border border-amber-500/30 p-6 shadow-2xl space-y-5 print:!bg-white print:!text-slate-950 print:!border-slate-300 print:!shadow-none print:!rounded-none">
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
            <p className="sm:col-span-2">
              <strong className="text-white print:text-slate-950">المشروع:</strong>{' '}
              <span className="text-slate-200 print:text-slate-800">{projectName || '—'}</span>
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
                    ضريبة القيمة المضافة ({settings.vatRate}%{' '}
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
    </div>
  );
};
