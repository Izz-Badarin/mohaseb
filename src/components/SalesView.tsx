import React, { useEffect, useMemo, useState } from 'react';
import { Client, Currency, Invoice, OfficialCurrencyCode } from '../types';
import { FileText, Plus, Printer, Share2, X, CheckCircle2, AlertTriangle, Copy, ExternalLink, Coins } from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';
import {
  CURRENCY_META,
  convertDisplayToIls,
  formatMoney as formatMoneyWithSettings,
  getCurrencySymbol,
  getStoredExchangeRates,
  resolveCurrencySettings,
} from '../utils/settings';
import { buildWhatsAppUrl } from '../utils/whatsapp';

interface SalesViewProps {
  invoices: Invoice[];
  clients?: Client[];
  currencies?: Currency[];
  onAddInvoice: (inv: Invoice) => void;
  onUpdateInvoiceStatus?: (id: string, status: Invoice['status']) => void;
}

export const SalesView: React.FC<SalesViewProps> = ({
  invoices,
  clients = [],
  currencies = [],
  onAddInvoice,
  onUpdateInvoiceStatus,
}) => {
  const { settings } = useAppSettings();
  const [invoiceCurrency, setInvoiceCurrency] = useState<OfficialCurrencyCode>(settings.officialCurrency);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [waPanelOpen, setWaPanelOpen] = useState(false);
  const [waPhone, setWaPhone] = useState('');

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

  // New invoice form
  const [newInv, setNewInv] = useState({
    clientId: '',
    clientName: '',
    projectName: '',
    amount: 12000,
    dueDate: new Date().toISOString().split('T')[0]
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
      `الحالة: ${inv.status === 'paid' ? 'مدفوعة بالكامل' : inv.status === 'partial' ? 'مدفوعة جزئياً' : 'غير مدفوعة'}`,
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
      invoiceNumber: `INV-2026-00${invoices.length + 1}`,
      clientId: matchedClient?.id || undefined,
      clientName: newInv.clientName,
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: newInv.dueDate,
      subTotal: Number(subTotal.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      totalAmount: totalInIls,
      status: 'unpaid',
      items: [
        { description: `عقد توريد وتركيب منظومة طاقة شمسية - ${newInv.projectName}`, qty: 1, price: Number(subTotal.toFixed(2)), total: Number(subTotal.toFixed(2)) }
      ]
    };

    onAddInvoice(invoice);
    setIsModalOpen(false);
    setNewInv({
      clientId: '',
      clientName: '',
      projectName: '',
      amount: 12000,
      dueDate: new Date().toISOString().split('T')[0]
    });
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
            <p className="text-xs text-slate-400 mt-1">إصدار الفواتير الضريبية المعتمدة، حساب القيمة المضافة {settings.vatRate}%، وتحويل العملات عند العرض والطباعة.</p>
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
                        ? 'bg-amber-500 text-current shadow-sm'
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
                <th className="px-5 py-3.5">رقم الفاتورة</th>
                <th className="px-5 py-3.5">العميل</th>
                <th className="px-5 py-3.5">تاريخ الإصدار</th>
                <th className="px-5 py-3.5">تاريخ الاستحقاق</th>
                <th className="px-5 py-3.5">المبلغ الإجمالي (شامل الضريبة)</th>
                <th className="px-5 py-3.5">الحالة</th>
                <th className="px-5 py-3.5 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {invoices.map((inv) => {
                const statusBadge = 
                  inv.status === 'paid' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                  inv.status === 'partial' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
                  'bg-red-500/20 text-red-400 border-red-500/30';

                const statusLabel = 
                  inv.status === 'paid' ? 'مدفوعة بالكامل' :
                  inv.status === 'partial' ? 'مدفوعة جزئياً' : 'غير مدفوعة';

                return (
                  <tr key={inv.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-5 py-4 font-mono font-bold text-amber-400">{inv.invoiceNumber}</td>
                    <td className="px-5 py-4 text-white font-medium">{inv.clientName}</td>
                    <td className="px-5 py-4 text-xs text-slate-300">{inv.issueDate}</td>
                    <td className="px-5 py-4 text-xs text-slate-300">{inv.dueDate}</td>
                    <td className="px-5 py-4 font-bold text-white font-mono">{formatMoney(inv.totalAmount)}</td>
                    <td className="px-5 py-4">
                      {onUpdateInvoiceStatus ? (
                        <select
                          value={inv.status}
                          onChange={(e) => onUpdateInvoiceStatus(inv.id, e.target.value as Invoice['status'])}
                          aria-label={`تغيير حالة الفاتورة ${inv.invoiceNumber}`}
                          className={`text-xs px-2.5 py-1 rounded-full border font-semibold bg-slate-950 focus:outline-none cursor-pointer ${statusBadge}`}
                        >
                          <option value="paid">مدفوعة بالكامل</option>
                          <option value="partial">مدفوعة جزئياً</option>
                          <option value="unpaid">غير مدفوعة</option>
                        </select>
                      ) : (
                        <span className={`text-xs px-2.5 py-1 rounded-full border ${statusBadge}`}>
                          {statusLabel}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <button
                        onClick={() => openInvoicePreview(inv)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700 text-xs font-medium transition inline-flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" /> معاينة الفاتورة
                      </button>
                    </td>
                  </tr>
                );
              })}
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
                        ? 'bg-amber-500 text-current'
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
              {invoiceCurrency !== 'ILS' && (
                <p className="font-mono text-[11px] text-amber-300 print:text-slate-600 tabular-nums">
                  سعر الصرف المعتمد: 1 {invoiceCurrency} = {invoiceCurrency === 'USD' ? exchangeRates.ilsPerUsd : exchangeRates.ilsPerJod} ₪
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
                      <td className="p-3 font-bold font-mono text-amber-400 print:text-slate-900 tabular-nums">{formatMoney(item.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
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
                <span>المبلغ الإجمالي المستحق ({invoiceCurrency}):</span>
                <span className="font-mono text-amber-400 print:text-slate-900 tabular-nums">{formatMoney(selectedInvoice.totalAmount)}</span>
              </div>
            </div>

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
            <div className="no-print flex flex-wrap items-center justify-end gap-3 pt-2">
              {onUpdateInvoiceStatus && selectedInvoice.status !== 'paid' && (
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
                <label className="block text-slate-300 font-medium mb-1">المبلغ الإجمالي (شامل الضريبة {settings.vatRate}%) ({currencySymbol})</label>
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

    </div>
  );
};
