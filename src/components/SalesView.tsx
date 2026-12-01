import React, { useEffect, useMemo, useState } from 'react';
import { CheckRecord, Client, Currency, DailySale, Invoice, OfficialCurrencyCode } from '../types';
import {
  FileText,
  Plus,
  Printer,
  Share2,
  X,
  CheckCircle2,
  AlertTriangle,
  Copy,
  ExternalLink,
  Coins,
  Edit3,
  Ban,
  Trash2,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';
import {
  CURRENCY_META,
  convertDisplayToIls,
  convertIlsToDisplay,
  formatMoney as formatMoneyWithSettings,
  getCurrencySymbol,
  getStoredExchangeRates,
  resolveCurrencySettings,
} from '../utils/settings';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { getNextInvoiceNumber } from '../utils/invoiceNumber';

interface SalesViewProps {
  invoices: Invoice[];
  dailySales?: DailySale[];
  clients?: Client[];
  currencies?: Currency[];
  checks?: CheckRecord[];
  onAddInvoice: (inv: Invoice) => void;
  onUpdateInvoice?: (inv: Invoice) => void;
  onCancelInvoice?: (id: string, reason: string) => void;
  onUpdateInvoiceStatus?: (id: string, status: Invoice['status']) => void;
}

export const SalesView: React.FC<SalesViewProps> = ({
  invoices,
  dailySales = [],
  clients = [],
  currencies = [],
  checks = [],
  onAddInvoice,
  onUpdateInvoice,
  onCancelInvoice,
  onUpdateInvoiceStatus,
}) => {
  const { settings } = useAppSettings();
  const [invoiceCurrency, setInvoiceCurrency] = useState<OfficialCurrencyCode>(settings.officialCurrency);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [waPanelOpen, setWaPanelOpen] = useState(false);
  const [waPhone, setWaPhone] = useState('');

  // Edit & Cancel modal states
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editInvForm, setEditInvForm] = useState<{
    clientId: string;
    clientName: string;
    issueDate: string;
    dueDate: string;
    notes: string;
    items: { description: string; qty: number; priceDisplay: number }[];
  }>({
    clientId: '',
    clientName: '',
    issueDate: '',
    dueDate: '',
    notes: '',
    items: [],
  });
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    setInvoiceCurrency(settings.officialCurrency);
  }, [settings.officialCurrency]);

  const invoiceCurrencySettings = useMemo(
    () => resolveCurrencySettings(settings, invoiceCurrency, currencies),
    [settings, invoiceCurrency, currencies]
  );

  const exchangeRates = useMemo(
    () => getStoredExchangeRates(settings, currencies),
    [settings, currencies]
  );

  const currencySymbol = getCurrencySymbol(invoiceCurrencySettings);
  const formatMoney = (amountInIls: number) => formatMoneyWithSettings(amountInIls, invoiceCurrencySettings);

  const computeInvoicePaymentBreakdown = (inv: Invoice) => {
    const total = Math.max(0, Number(inv.totalAmount) || 0);
    if (inv.status === 'canceled') {
      return { paidAmount: 0, remainingAmount: 0 };
    }
    if (inv.status === 'paid') {
      return { paidAmount: total, remainingAmount: 0 };
    }
    const clearedLinkedChecks = checks
      .filter(
        (c) =>
          c.type === 'incoming' &&
          c.status === 'cleared' &&
          ((inv.contractId && c.contractId === inv.contractId) ||
            (inv.clientId && c.clientId === inv.clientId && (c.notes || '').includes(inv.invoiceNumber)))
      )
      .reduce((sum, c) => sum + Math.max(0, Number(c.amount) || 0), 0);

    const paidAmount = Math.min(total, clearedLinkedChecks);
    const remainingAmount = Math.max(0, total - paidAmount);
    return { paidAmount, remainingAmount };
  };

  // New invoice form
  const [newInv, setNewInv] = useState({
    clientId: '',
    clientName: '',
    projectName: '',
    amount: 12000,
    dueDate: new Date().toISOString().split('T')[0],
  });

  const openInvoicePreview = (inv: Invoice) => {
    const matchedClient =
      clients.find((c) => inv.clientId && c.id === inv.clientId) ||
      clients.find((c) => c.name.trim().toLowerCase() === inv.clientName.trim().toLowerCase());
    setSelectedInvoice(inv);
    setWaPhone(matchedClient?.phone || '');
    setWaPanelOpen(false);
    setShareToast(null);
  };

  const buildInvoiceWaText = (inv: Invoice) => {
    const itemsSummary = inv.items
      .map((it, idx) => `${idx + 1}. ${it.description} (${it.qty} × ${formatMoney(it.price)})`)
      .join('\n');
    const statusText =
      inv.status === 'paid'
        ? 'مدفوعة بالكامل'
        : inv.status === 'partial'
        ? 'مدفوعة جزئياً'
        : inv.status === 'canceled'
        ? 'ملغاة / مرتجع'
        : 'غير مدفوعة';
    return [
      `*${settings.companyNameAr}*`,
      `فاتورة ضريبية رقم: ${inv.invoiceNumber} (${invoiceCurrency})`,
      `العميل: ${inv.clientName}`,
      `تاريخ الإصدار: ${inv.issueDate} | الاستحقاق: ${inv.dueDate}`,
      `---`,
      itemsSummary,
      `---`,
      `الصافي قبل الضريبة: ${formatMoney(inv.subTotal)}`,
      `ضريبة القيمة المضافة (${settings.vatRate}%): ${formatMoney(inv.taxAmount)}`,
      `*الإجمالي المستحق: ${formatMoney(inv.totalAmount)}*`,
      `الحالة: ${statusText}`,
    ].join('\n');
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const totalInIls = convertDisplayToIls(Number(newInv.amount) || 0, invoiceCurrencySettings);
    const vatFactor = 1 + (settings.vatRate || 0) / 100;
    const subTotal = vatFactor > 0 ? totalInIls / vatFactor : totalInIls;
    const taxAmount = totalInIls - subTotal;

    const matchedClient =
      clients.find((c) => c.id === newInv.clientId) ||
      clients.find((c) => c.name.trim().toLowerCase() === newInv.clientName.trim().toLowerCase());

    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: getNextInvoiceNumber(dailySales, invoices),
      clientId: matchedClient?.id || undefined,
      clientName: newInv.clientName,
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: newInv.dueDate,
      subTotal: Number(subTotal.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      totalAmount: totalInIls,
      status: 'unpaid',
      items: [
        {
          description: `عقد توريد وتركيب منظومة طاقة شمسية - ${newInv.projectName}`,
          qty: 1,
          price: Number(subTotal.toFixed(2)),
          total: Number(subTotal.toFixed(2)),
        },
      ],
    };

    onAddInvoice(invoice);
    setIsModalOpen(false);
    setNewInv({
      clientId: '',
      clientName: '',
      projectName: '',
      amount: 12000,
      dueDate: new Date().toISOString().split('T')[0],
    });
  };

  const openEditInvoiceModal = (inv: Invoice) => {
    if (inv.status === 'canceled') return;
    setEditingInvoice(inv);
    setEditInvForm({
      clientId: inv.clientId || '',
      clientName: inv.clientName,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      notes: inv.notes || '',
      items:
        inv.items.length > 0
          ? inv.items.map((it) => ({
              description: it.description,
              qty: it.qty,
              priceDisplay: convertIlsToDisplay(it.price, invoiceCurrencySettings),
            }))
          : [
              {
                description: 'توريد وتركيب منظومة طاقة شمسية',
                qty: 1,
                priceDisplay: convertIlsToDisplay(inv.subTotal, invoiceCurrencySettings),
              },
            ],
    });
  };

  const editSummary = useMemo(() => {
    const vatRate = (settings.vatRate || 0) / 100;
    const subTotalIls = editInvForm.items.reduce((sum, it) => {
      const unitIls = convertDisplayToIls(Number(it.priceDisplay) || 0, invoiceCurrencySettings);
      return sum + (Number(it.qty) || 0) * unitIls;
    }, 0);
    const taxIls = Number((subTotalIls * vatRate).toFixed(2));
    const totalIls = Number((subTotalIls + taxIls).toFixed(2));
    return {
      subTotalIls: Number(subTotalIls.toFixed(2)),
      taxIls,
      totalIls,
    };
  }, [editInvForm.items, settings.vatRate, invoiceCurrencySettings]);

  const handleSaveEditInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice || !onUpdateInvoice) return;

    const matchedClient =
      clients.find((c) => c.id === editInvForm.clientId) ||
      clients.find((c) => c.name.trim().toLowerCase() === editInvForm.clientName.trim().toLowerCase());

    const mappedItems = editInvForm.items.map((it) => {
      const priceIls = convertDisplayToIls(Number(it.priceDisplay) || 0, invoiceCurrencySettings);
      const qty = Math.max(0, Number(it.qty) || 0);
      return {
        description: it.description.trim() || 'بند فاتورة',
        qty,
        price: Number(priceIls.toFixed(2)),
        total: Number((qty * priceIls).toFixed(2)),
      };
    });

    const updated: Invoice = {
      ...editingInvoice,
      clientId: matchedClient?.id || editInvForm.clientId || undefined,
      clientName: editInvForm.clientName.trim(),
      issueDate: editInvForm.issueDate || editingInvoice.issueDate,
      dueDate: editInvForm.dueDate || editingInvoice.dueDate,
      notes: editInvForm.notes.trim() || undefined,
      items: mappedItems,
      subTotal: editSummary.subTotalIls,
      taxAmount: editSummary.taxIls,
      totalAmount: editSummary.totalIls,
    };

    onUpdateInvoice(updated);
    if (selectedInvoice?.id === updated.id) {
      setSelectedInvoice(updated);
    }
    setEditingInvoice(null);
  };

  const handleConfirmCancelInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || !onCancelInvoice) return;
    const reason = cancelReason.trim() || 'إلغاء الفاتورة / تراجع عن البيع';
    onCancelInvoice(cancelTarget.id, reason);
    if (selectedInvoice?.id === cancelTarget.id) {
      setSelectedInvoice({
        ...selectedInvoice,
        status: 'canceled',
        cancelReason: reason,
        canceledAt: new Date().toISOString(),
      });
    }
    setCancelTarget(null);
    setCancelReason('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${selectedInvoice ? 'no-print ' : ''}bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg space-y-4`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <FileText className="w-6 h-6 text-amber-400" />
              المبيعات وعروض الأسعار والفوترة (Smart Invoicing & VAT)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              إصدار الفواتير الضريبية المعتمدة، تعديل البنود، أو إلغاء الفاتورة مع عكس الذمم والقيود تلقائياً.
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            إصدار فاتورة جديدة
          </button>
        </div>

        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 font-semibold flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-400" />
              تحويل عملة الفواتير للعرض والطباعة:
            </span>
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-xl p-1">
              {(['ILS', 'JOD', 'USD'] as OfficialCurrencyCode[]).map((code) => {
                const active = invoiceCurrency === code;
                const meta = CURRENCY_META[code];
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setInvoiceCurrency(code)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {code} ({meta.symbol})
                  </button>
                );
              })}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            سعر الصرف المخزن: 1 USD = {exchangeRates.ilsPerUsd} ₪ · 1 JOD = {exchangeRates.ilsPerJod} ₪
          </span>
        </div>
      </div>

      {/* Invoices Table */}
      <div className={`${selectedInvoice ? 'no-print ' : ''}bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm text-slate-300">
            <thead className="text-xs text-slate-400 bg-slate-950/50 uppercase border-b border-slate-800">
              <tr>
                <th className="px-4 py-3.5">رقم الفاتورة</th>
                <th className="px-4 py-3.5">العميل</th>
                <th className="px-4 py-3.5">تاريخ الإصدار</th>
                <th className="px-4 py-3.5">تاريخ الاستحقاق</th>
                <th className="px-4 py-3.5">الإجمالي</th>
                <th className="px-4 py-3.5">المدفوع</th>
                <th className="px-4 py-3.5">المتبقي</th>
                <th className="px-4 py-3.5">الحالة</th>
                <th className="px-4 py-3.5 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {invoices.map((inv) => {
                const isCanceled = inv.status === 'canceled';
                const { paidAmount, remainingAmount } = computeInvoicePaymentBreakdown(inv);
                const statusBadge =
                  inv.status === 'paid'
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                    : inv.status === 'partial'
                    ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                    : isCanceled
                    ? 'bg-slate-700/40 text-slate-400 border-slate-600/40'
                    : 'bg-red-500/20 text-red-400 border-red-500/30';

                const statusLabel =
                  inv.status === 'paid'
                    ? 'مدفوعة'
                    : inv.status === 'partial'
                    ? 'جزئي'
                    : isCanceled
                    ? 'ملغاة'
                    : 'مستحقة';

                return (
                  <tr key={inv.id} className={`hover:bg-slate-800/40 transition ${isCanceled ? 'opacity-65' : ''}`}>
                    <td className="px-4 py-4 font-mono font-bold text-amber-400 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-4 text-white font-medium">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{inv.clientName}</span>
                        {inv.editedAt && !isCanceled && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                            معدّلة
                          </span>
                        )}
                      </div>
                      {isCanceled && inv.cancelReason && (
                        <div className="text-[10px] text-rose-300 mt-0.5">سبب الإلغاء: {inv.cancelReason}</div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-300 font-mono whitespace-nowrap">{inv.issueDate}</td>
                    <td className="px-4 py-4 text-xs text-slate-300 font-mono whitespace-nowrap">{inv.dueDate}</td>
                    <td
                      className={`px-4 py-4 font-bold font-mono tabular-nums whitespace-nowrap ${
                        isCanceled ? 'line-through text-slate-400' : 'text-white'
                      }`}
                    >
                      {formatMoney(inv.totalAmount)}
                    </td>
                    <td className="px-4 py-4 font-bold font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                      {formatMoney(paidAmount)}
                    </td>
                    <td
                      className={`px-4 py-4 font-bold font-mono tabular-nums whitespace-nowrap ${
                        remainingAmount > 0 ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    >
                      {formatMoney(remainingAmount)}
                    </td>
                    <td className="px-4 py-4">
                      {onUpdateInvoiceStatus && !isCanceled ? (
                        <select
                          value={inv.status}
                          onChange={(e) => onUpdateInvoiceStatus(inv.id, e.target.value as Invoice['status'])}
                          aria-label={`تغيير حالة الفاتورة ${inv.invoiceNumber}`}
                          className={`text-xs px-2.5 py-1 rounded-full border font-semibold bg-slate-950 focus:outline-none cursor-pointer ${statusBadge}`}
                        >
                          <option value="paid">مدفوعة</option>
                          <option value="partial">جزئي</option>
                          <option value="unpaid">مستحقة</option>
                        </select>
                      ) : (
                        <span className={`text-xs px-2.5 py-1 rounded-full border whitespace-nowrap ${statusBadge}`}>
                          {statusLabel}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openInvoicePreview(inv)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700 text-xs font-medium transition inline-flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" /> معاينة
                        </button>
                        {!isCanceled && onUpdateInvoice && (
                          <button
                            type="button"
                            onClick={() => openEditInvoiceModal(inv)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-sky-300 hover:bg-slate-700 text-xs font-medium transition inline-flex items-center gap-1"
                            title="تعديل الفاتورة"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> تعديل
                          </button>
                        )}
                        {!isCanceled && onCancelInvoice && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTarget(inv);
                              setCancelReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-medium transition inline-flex items-center gap-1"
                            title="إلغاء الفاتورة / تراجع عن البيع"
                          >
                            <Ban className="w-3.5 h-3.5" /> إلغاء
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-slate-400">
                    لا توجد فواتير ضريبية مسجلة حالياً.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Preview Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-2xl w-full shadow-2xl p-6 space-y-6 print:border-slate-300 print:shadow-none print:max-w-none print:bg-white print:text-slate-900">
            {/* Invoice Header inside modal */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 print:border-slate-300">
              <div>
                <h3 className="text-xl font-bold text-white print:text-slate-900">{settings.companyNameAr}</h3>
                <p className="text-xs text-slate-400 print:text-slate-600">
                  فاتورة ضريبية معتمدة (Tax Invoice) • {settings.locationAr} · العملة: {invoiceCurrency} ({currencySymbol})
                </p>
              </div>
              <div className="text-left font-mono">
                <p className="text-sm font-bold text-amber-400 print:text-slate-900">{selectedInvoice.invoiceNumber}</p>
                <p className="text-xs text-slate-400 print:text-slate-600">التاريخ: {selectedInvoice.issueDate}</p>
              </div>
            </div>

            {selectedInvoice.status === 'canceled' && (
              <div className="bg-rose-950/40 border border-rose-500/45 rounded-xl px-4 py-2.5 text-xs text-rose-200 flex items-center gap-2 print:bg-rose-50 print:text-rose-800 print:border-rose-300">
                <Ban className="w-4 h-4 shrink-0" />
                <span>
                  هذه الفاتورة <strong>ملغاة / مرتجعة</strong>
                  {selectedInvoice.cancelReason ? ` — السبب: ${selectedInvoice.cancelReason}` : ''}
                </span>
              </div>
            )}

            {/* Direct Invoice Currency Switcher (Preview & Print) */}
            <div className="no-print bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-300 font-bold flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-400" />
                العملة المعروضة والمطبوعة:
              </span>
              <div className="flex items-center gap-1">
                {(['ILS', 'JOD', 'USD'] as OfficialCurrencyCode[]).map((code) => (
                  <button
                    key={`inv-cur-${code}`}
                    type="button"
                    onClick={() => setInvoiceCurrency(code)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition tabular-nums ${
                      invoiceCurrency === code
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    {code} ({CURRENCY_META[code].symbol})
                  </button>
                ))}
              </div>
            </div>

            {/* Client info */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-1 print:bg-slate-50 print:border-slate-300 print:text-slate-800">
              <p><strong className="text-white print:text-slate-900">إلى العميل:</strong> {selectedInvoice.clientName}</p>
              <p><strong className="text-white print:text-slate-900">تاريخ الاستحقاق:</strong> {selectedInvoice.dueDate}</p>
              {selectedInvoice.notes && (
                <p><strong className="text-white print:text-slate-900">ملاحظات:</strong> {selectedInvoice.notes}</p>
              )}
              {invoiceCurrency !== 'ILS' && (
                <p className="font-mono text-[11px] text-amber-300 print:text-slate-600 tabular-nums">
                  سعر الصرف المعتمد: 1 {invoiceCurrency} ={' '}
                  {invoiceCurrency === 'USD' ? exchangeRates.ilsPerUsd : exchangeRates.ilsPerJod} ₪
                </p>
              )}
            </div>

            {/* Items table */}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs text-slate-300 print:text-slate-900">
                <thead className="bg-slate-950 text-slate-400 print:bg-slate-100 print:text-slate-700">
                  <tr>
                    <th className="p-3">الوصف</th>
                    <th className="p-3">الكمية</th>
                    <th className="p-3">السعر</th>
                    <th className="p-3">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 print:divide-slate-300">
                  {selectedInvoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-3 text-white print:text-slate-900">{item.description}</td>
                      <td className="p-3 tabular-nums">{item.qty}</td>
                      <td className="p-3 font-mono tabular-nums">{formatMoney(item.price)}</td>
                      <td className="p-3 font-bold font-mono text-amber-400 print:text-slate-900 tabular-nums">
                        {formatMoney(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            {(() => {
              const { paidAmount, remainingAmount } = computeInvoicePaymentBreakdown(selectedInvoice);
              return (
                <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-2 text-xs print:bg-slate-50 print:border-slate-300 print:text-slate-800">
                  <div className="flex justify-between text-slate-300 print:text-slate-700">
                    <span>المبلغ غير شامل الضريبة (Subtotal):</span>
                    <span className="font-mono tabular-nums">{formatMoney(selectedInvoice.subTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-300 print:text-slate-700">
                    <span>ضريبة القيمة المضافة (VAT {settings.vatRate}%):</span>
                    <span className="font-mono tabular-nums">{formatMoney(selectedInvoice.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between text-white print:text-slate-900 font-bold text-sm pt-2 border-t border-slate-800 print:border-slate-300">
                    <span>المبلغ الإجمالي ({invoiceCurrency}):</span>
                    <span className="font-mono text-amber-400 print:text-slate-900 tabular-nums">
                      {formatMoney(selectedInvoice.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-400 print:text-emerald-700 font-bold">
                    <span>المدفوع:</span>
                    <span className="font-mono tabular-nums">{formatMoney(paidAmount)}</span>
                  </div>
                  <div className="flex justify-between text-amber-300 print:text-slate-900 font-bold">
                    <span>المتبقي للتحصيل:</span>
                    <span className="font-mono tabular-nums">{formatMoney(remainingAmount)}</span>
                  </div>
                </div>
              );
            })()}

            {shareToast && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{shareToast}</span>
              </div>
            )}

            {waPanelOpen && (
              <div className="no-print bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <Share2 className="w-4 h-4" /> إرسال تفاصيل الفاتورة عبر واتساب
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
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="رقم هاتف العميل (مثال: 0599123456)"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  <a
                    href={buildWhatsAppUrl(waPhone, buildInvoiceWaText(selectedInvoice))}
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
                        await navigator.clipboard.writeText(buildInvoiceWaText(selectedInvoice));
                        setShareToast('تم نسخ ملخص الفاتورة إلى الحافظة بنجاح.');
                      } catch {
                        setShareToast('تعذر النسخ التلقائي — يمكنك استخدام زر فتح واتساب مباشرة.');
                      }
                      setTimeout(() => setShareToast(null), 3500);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> نسخ النص
                  </button>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="no-print flex flex-wrap items-center justify-end gap-2.5 pt-2">
              {selectedInvoice.status !== 'canceled' && onUpdateInvoice && (
                <button
                  type="button"
                  onClick={() => openEditInvoiceModal(selectedInvoice)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-sky-300 hover:bg-slate-700 font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <Edit3 className="w-4 h-4" /> تعديل الفاتورة
                </button>
              )}
              {selectedInvoice.status !== 'canceled' && onCancelInvoice && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelTarget(selectedInvoice);
                    setCancelReason('');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/35 hover:bg-rose-500/25 font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <Ban className="w-4 h-4" /> إلغاء / مرتجع
                </button>
              )}
              {onUpdateInvoiceStatus && selectedInvoice.status !== 'paid' && selectedInvoice.status !== 'canceled' && (
                <button
                  onClick={() => {
                    onUpdateInvoiceStatus(selectedInvoice.id, 'paid');
                    setSelectedInvoice({ ...selectedInvoice, status: 'paid' });
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <CheckCircle2 className="w-4 h-4" /> تحصيل وتحديد كمدفوعة
                </button>
              )}
              <button
                type="button"
                onClick={() => setWaPanelOpen((prev) => !prev)}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 font-medium text-xs flex items-center gap-1.5 transition"
              >
                <Share2 className="w-4 h-4" /> إرسال عبر واتساب
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-slate-800 text-amber-400 hover:bg-slate-700 font-medium text-xs flex items-center gap-1.5 transition"
              >
                <Printer className="w-4 h-4" /> طباعة PDF
              </button>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 rounded-xl bg-slate-700 text-white font-medium text-xs"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Invoice Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">إصدار فاتورة ضريبية جديدة</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              {clients.length > 0 && (
                <div>
                  <label className="block text-slate-300 font-medium mb-1">اختيار من العملاء المسجلين (اختياري)</label>
                  <select
                    value={newInv.clientId}
                    onChange={(e) => {
                      const c = clients.find((cl) => cl.id === e.target.value);
                      if (c) {
                        setNewInv({ ...newInv, clientId: c.id, clientName: c.name });
                      } else {
                        setNewInv({ ...newInv, clientId: '' });
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="">-- عميل جديد / كتابة يدوية --</option>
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
                  required
                  value={newInv.clientName}
                  onChange={(e) => setNewInv({ ...newInv, clientName: e.target.value, clientId: '' })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  placeholder="اسم العميل"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم المشروع / الخدمة</label>
                <input
                  type="text"
                  required
                  value={newInv.projectName}
                  onChange={(e) => setNewInv({ ...newInv, projectName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  placeholder="منظومة 10 كيلوواط"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  المبلغ الإجمالي (شامل الضريبة {settings.vatRate}%) ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={newInv.amount}
                  onChange={(e) => setNewInv({ ...newInv, amount: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                />
                {settings.showPriceWarnings && newInv.amount <= 0 && (
                  <p className="text-[10px] text-amber-400 mt-1 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> تنبيه: قيمة الفاتورة صفرية أو سالبة (مسموح بالحفظ)
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">تاريخ الاستحقاق</label>
                <input
                  type="date"
                  required
                  value={newInv.dueDate}
                  onChange={(e) => setNewInv({ ...newInv, dueDate: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-medium"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition"
                >
                  إصدار الفاتورة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Invoice Modal */}
      {editingInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-sky-500/40 rounded-2xl max-w-2xl w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">تعديل الفاتورة الضريبية</h3>
                <span className="text-xs font-mono text-amber-400">{editingInvoice.invoiceNumber}</span>
              </div>
              <button type="button" onClick={() => setEditingInvoice(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditInvoice} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">اسم العميل</label>
                  <input
                    type="text"
                    required
                    value={editInvForm.clientName}
                    onChange={(e) => setEditInvForm({ ...editInvForm, clientName: e.target.value, clientId: '' })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">تاريخ الإصدار</label>
                  <input
                    type="date"
                    required
                    value={editInvForm.issueDate}
                    onChange={(e) => setEditInvForm({ ...editInvForm, issueDate: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">تاريخ الاستحقاق</label>
                  <input
                    type="date"
                    required
                    value={editInvForm.dueDate}
                    onChange={(e) => setEditInvForm({ ...editInvForm, dueDate: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200">بنود الفاتورة ({currencySymbol} قبل الضريبة)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditInvForm((prev) => ({
                        ...prev,
                        items: [...prev.items, { description: '', qty: 1, priceDisplay: 0 }],
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> إضافة بند
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {editInvForm.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-slate-950/70 p-2 rounded-xl border border-slate-800"
                    >
                      <input
                        type="text"
                        required
                        value={it.description}
                        onChange={(e) =>
                          setEditInvForm((prev) => ({
                            ...prev,
                            items: prev.items.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row)),
                          }))
                        }
                        placeholder="وصف البند"
                        className="col-span-6 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
                      />
                      <input
                        type="number"
                        step="any"
                        min={0}
                        required
                        value={it.qty}
                        onChange={(e) =>
                          setEditInvForm((prev) => ({
                            ...prev,
                            items: prev.items.map((row, i) => (i === idx ? { ...row, qty: Number(e.target.value) } : row)),
                          }))
                        }
                        placeholder="الكمية"
                        className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-mono text-center"
                      />
                      <input
                        type="number"
                        step="any"
                        min={0}
                        required
                        value={it.priceDisplay}
                        onChange={(e) =>
                          setEditInvForm((prev) => ({
                            ...prev,
                            items: prev.items.map((row, i) =>
                              i === idx ? { ...row, priceDisplay: Number(e.target.value) } : row
                            ),
                          }))
                        }
                        placeholder="السعر"
                        className="col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white font-mono text-center"
                      />
                      <button
                        type="button"
                        disabled={editInvForm.items.length <= 1}
                        onClick={() =>
                          setEditInvForm((prev) => ({
                            ...prev,
                            items: prev.items.filter((_, i) => i !== idx),
                          }))
                        }
                        className="col-span-1 p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 disabled:opacity-30 flex items-center justify-center"
                        title="حذف البند"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">ملاحظات الفاتورة</label>
                <input
                  type="text"
                  value={editInvForm.notes}
                  onChange={(e) => setEditInvForm({ ...editInvForm, notes: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="ملاحظات التعديل أو شروط السداد..."
                />
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-1 text-xs font-mono tabular-nums">
                <div className="flex justify-between text-slate-300">
                  <span>الصافي قبل الضريبة:</span>
                  <span>{formatMoney(editSummary.subTotalIls)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>الضريبة ({settings.vatRate}%):</span>
                  <span>{formatMoney(editSummary.taxIls)}</span>
                </div>
                <div className="flex justify-between text-amber-400 font-black pt-1 border-t border-slate-800">
                  <span>الإجمالي الجديد:</span>
                  <span>{formatMoney(editSummary.totalIls)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingInvoice(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  تراجع
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-500 text-slate-950 font-bold hover:bg-sky-400"
                >
                  حفظ تعديلات الفاتورة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Invoice Modal ("بطلنا بايعين") */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-rose-300 flex items-center gap-2">
                <Ban className="w-5 h-5" />
                إلغاء الفاتورة / مرتجع بيع
              </h3>
              <button type="button" onClick={() => setCancelTarget(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-rose-950/30 border border-rose-500/30 rounded-xl p-3 text-xs text-slate-200">
              سيتم إلغاء الفاتورة <strong className="font-mono text-amber-400">{cancelTarget.invoiceNumber}</strong> للعميل{' '}
              <strong>{cancelTarget.clientName}</strong> بقيمة{' '}
              <strong className="font-mono text-rose-300">{formatMoney(cancelTarget.totalAmount)}</strong> وعكس رصيد الذمم
              والقيد المحاسبي الخاص بها.
            </div>

            <form onSubmit={handleConfirmCancelInvoice} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">سبب الإلغاء / التراجع عن البيع</label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="مثال: تراجع العميل / إلغاء الاتفاق..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إبقاء الفاتورة
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                >
                  تأكيد إلغاء الفاتورة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
