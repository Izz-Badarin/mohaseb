import React, { useState } from 'react';
import { Invoice } from '../types';
import { FileText, Plus, Printer, Share2, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface SalesViewProps {
  invoices: Invoice[];
  onAddInvoice: (inv: Invoice) => void;
}

export const SalesView: React.FC<SalesViewProps> = ({ invoices, onAddInvoice }) => {
  const { settings, currencySymbol, formatMoney, convertToIls } = useAppSettings();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);

  // New invoice form
  const [newInv, setNewInv] = useState({
    clientName: '',
    projectName: '',
    amount: 12000,
    dueDate: new Date().toISOString().split('T')[0]
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const totalInIls = convertToIls(Number(newInv.amount) || 0);
    const vatFactor = 1 + (settings.vatRate || 0) / 100;
    const subTotal = vatFactor > 0 ? totalInIls / vatFactor : totalInIls;
    const taxAmount = totalInIls - subTotal;

    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: `INV-2026-00${invoices.length + 1}`,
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
      clientName: '',
      projectName: '',
      amount: 12000,
      dueDate: new Date().toISOString().split('T')[0]
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-400" />
            المبيعات وعروض الأسعار والفوترة (Smart Invoicing & VAT)
          </h2>
          <p className="text-xs text-slate-400 mt-1">إصدار الفواتير الضريبية المعتمدة، حساب القيمة المضافة {settings.vatRate}%، وإرسالها للعملاء.</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إصدار فاتورة جديدة
        </button>
      </div>

      {/* Invoices Table */}
      <div className="bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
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
                      <span className={`text-xs px-2.5 py-1 rounded-full border ${statusBadge}`}>
                        {statusLabel}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-center">
                      <button
                        onClick={() => setSelectedInvoice(inv)}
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
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-2xl w-full shadow-2xl p-6 space-y-6">
            
            {/* Invoice Header inside modal */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-xl font-bold text-white">{settings.companyNameAr}</h3>
                <p className="text-xs text-slate-400">فاتورة ضريبية معتمدة (Tax Invoice) • {settings.locationAr}</p>
              </div>
              <div className="text-left font-mono">
                <p className="text-sm font-bold text-amber-400">{selectedInvoice.invoiceNumber}</p>
                <p className="text-xs text-slate-400">التاريخ: {selectedInvoice.issueDate}</p>
              </div>
            </div>

            {/* Client info */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-1">
              <p><strong className="text-white">إلى العميل:</strong> {selectedInvoice.clientName}</p>
              <p><strong className="text-white">تاريخ الاستحقاق:</strong> {selectedInvoice.dueDate}</p>
            </div>

            {/* Items table */}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400">
                  <tr>
                    <th className="p-3">الوصف</th>
                    <th className="p-3">الكمية</th>
                    <th className="p-3">السعر</th>
                    <th className="p-3">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {selectedInvoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-3 text-white">{item.description}</td>
                      <td className="p-3">{item.qty}</td>
                      <td className="p-3 font-mono">{formatMoney(item.price)}</td>
                      <td className="p-3 font-bold font-mono text-amber-400">{formatMoney(item.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>المبلغ غير شامل الضريبة (Subtotal):</span>
                <span className="font-mono">{formatMoney(selectedInvoice.subTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>ضريبة القيمة المضافة (VAT {settings.vatRate}%):</span>
                <span className="font-mono">{formatMoney(selectedInvoice.taxAmount)}</span>
              </div>
              <div className="flex justify-between text-white font-bold text-sm pt-2 border-t border-slate-800">
                <span>المبلغ الإجمالي المستحق:</span>
                <span className="font-mono text-amber-400">{formatMoney(selectedInvoice.totalAmount)}</span>
              </div>
            </div>

            {shareToast && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{shareToast}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setShareToast(`تم تجهيز ملخص الفاتورة ${selectedInvoice.invoiceNumber} لإرساله عبر واتساب للعميل!`);
                  setTimeout(() => setShareToast(null), 4000);
                }}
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
              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم العميل</label>
                <input
                  type="text"
                  required
                  value={newInv.clientName}
                  onChange={(e) => setNewInv({ ...newInv, clientName: e.target.value })}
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
