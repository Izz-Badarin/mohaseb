import React, { useMemo, useState } from 'react';
import { Client, DailySale } from '../types';
import { FileText, Plus, Calendar, DollarSign, UserCheck, CheckCircle2, AlertTriangle, Search } from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface DailySalesViewProps {
  dailySales: DailySale[];
  clients?: Client[];
  onAddDailySale: (sale: DailySale) => void;
}

export const DailySalesView: React.FC<DailySalesViewProps> = ({ dailySales, clients = [], onAddDailySale }) => {
  const { settings, currencySymbol, formatMoney, convertToIls } = useAppSettings();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | DailySale['paymentMethod']>('all');

  const [newSale, setNewSale] = useState({
    clientId: '',
    clientName: '',
    projectName: '',
    amount: 5000,
    paymentMethod: 'bank_transfer' as 'cash' | 'bank_transfer' | 'credit',
    salesRep: 'محمد المبيعات'
  });

  const filteredSales = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return dailySales.filter((s) => {
      const matchPay = paymentFilter === 'all' || s.paymentMethod === paymentFilter;
      const matchQuery =
        !q ||
        s.clientName.toLowerCase().includes(q) ||
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.projectName.toLowerCase().includes(q) ||
        s.salesRep.toLowerCase().includes(q);
      return matchPay && matchQuery;
    });
  }, [dailySales, searchTerm, paymentFilter]);

  const totalSalesAmount = filteredSales.reduce((sum, s) => sum + s.amount, 0);
  const totalTaxAmount = filteredSales.reduce((sum, s) => sum + s.tax, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const amountInIls = convertToIls(Number(newSale.amount) || 0);
    const vatFactor = 1 + (settings.vatRate || 0) / 100;
    const subTotal = vatFactor > 0 ? amountInIls / vatFactor : amountInIls;
    const tax = amountInIls - subTotal;

    const matchedClient =
      clients.find((c) => c.id === newSale.clientId) ||
      clients.find((c) => c.name.trim().toLowerCase() === newSale.clientName.trim().toLowerCase());

    const sale: DailySale = {
      id: `sale-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      invoiceNumber: `INV-2026-00${dailySales.length + 1}`,
      clientId: matchedClient?.id || undefined,
      clientName: newSale.clientName,
      projectName: newSale.projectName,
      amount: amountInIls,
      tax: Number(tax.toFixed(2)),
      paymentMethod: newSale.paymentMethod,
      status: newSale.paymentMethod === 'credit' ? 'unpaid' : 'paid',
      salesRep: newSale.salesRep
    };

    onAddDailySale(sale);
    setIsModalOpen(false);
    setNewSale({
      clientId: '',
      clientName: '',
      projectName: '',
      amount: 5000,
      paymentMethod: 'bank_transfer',
      salesRep: 'محمد المبيعات'
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-400" />
            دفتر المبيعات اليومي (Daily Sales Ledger)
          </h2>
          <p className="text-xs text-slate-400 mt-1">تسجيل ومتابعة جميع المبيعات اليومية للشركة، الفواتير الصادرة، وطرق التحصيل مع ضريبة القيمة المضافة.</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          تسجيل عملية بيع جديدة
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400">إجمالي مبيعات الشركة المسجلة</span>
            <h3 className="text-2xl font-black text-amber-400 font-mono mt-1">{formatMoney(totalSalesAmount)}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400">إجمالي ضريبة القيمة المضافة ({settings.vatRate}%)</span>
            <h3 className="text-2xl font-black text-emerald-400 font-mono mt-1">{formatMoney(totalTaxAmount)}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 bg-slate-900/80 p-3.5 rounded-2xl border border-slate-800">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث باسم الزبون، رقم الفاتورة، المشروع، أو البائع..."
            className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
          />
        </div>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value as any)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
        >
          <option value="all">جميع طرق التحصيل ({dailySales.length})</option>
          <option value="cash">نقداً (الصندوق)</option>
          <option value="bank_transfer">تحويل بنكي</option>
          <option value="check">شيك</option>
          <option value="credit">آجل (ذمم)</option>
        </select>
      </div>

      {/* Sales Table */}
      <div className="bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm text-slate-300">
            <thead className="text-xs text-slate-400 bg-slate-950/50 uppercase border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">التاريخ</th>
                <th className="px-5 py-3.5">رقم الفاتورة</th>
                <th className="px-5 py-3.5">الزبون والمشروع</th>
                <th className="px-5 py-3.5">طريقة التحصيل</th>
                <th className="px-5 py-3.5">مسؤول المبيعات</th>
                <th className="px-5 py-3.5 text-left">المبلغ الإجمالي ({currencySymbol})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredSales.map(sale => (
                <tr key={sale.id} className="hover:bg-slate-800/40 transition">
                  <td className="px-5 py-4 text-xs font-mono text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" /> {sale.date}
                  </td>
                  <td className="px-5 py-4 text-xs font-mono font-bold text-amber-400">{sale.invoiceNumber}</td>
                  <td className="px-5 py-4 text-xs">
                    <div className="font-bold text-white">{sale.clientName}</div>
                    <div className="text-slate-400 mt-0.5">{sale.projectName}</div>
                  </td>
                  <td className="px-5 py-4 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
                      {sale.paymentMethod === 'bank_transfer' ? 'تحويل بنكي' : sale.paymentMethod === 'cash' ? 'نقداً' : 'آجل'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-300 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-amber-400" /> {sale.salesRep}
                  </td>
                  <td className="px-5 py-4 text-left text-sm font-bold font-mono text-white">
                    {formatMoney(sale.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Sale Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">تسجيل عملية بيع جديدة</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              {clients.length > 0 && (
                <div>
                  <label className="block text-slate-300 font-medium mb-1">اختيار من العملاء المسجلين (اختياري)</label>
                  <select
                    value={newSale.clientId}
                    onChange={(e) => {
                      const c = clients.find((cl) => cl.id === e.target.value);
                      if (c) {
                        setNewSale({ ...newSale, clientId: c.id, clientName: c.name });
                      } else {
                        setNewSale({ ...newSale, clientId: '' });
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="">-- عميل جديد / إدخال يدوي --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم الزبون</label>
                <input
                  type="text"
                  required
                  value={newSale.clientName}
                  onChange={(e) => setNewSale({ ...newSale, clientName: e.target.value, clientId: '' })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="اسم الزبون أو الشركة"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم المشروع / الخدمة</label>
                <input
                  type="text"
                  required
                  value={newSale.projectName}
                  onChange={(e) => setNewSale({ ...newSale, projectName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="مثال: منظومة طاقة منزلية 10kW"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المبلغ الإجمالي ({currencySymbol})</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={newSale.amount}
                    onChange={(e) => setNewSale({ ...newSale, amount: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  {settings.showPriceWarnings && newSale.amount <= 0 && (
                    <p className="text-[10px] text-amber-400 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> تنبيه: المبلغ صفري أو سالب (مسموح بالاستمرار)
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">طريقة التحصيل</label>
                  <select
                    value={newSale.paymentMethod}
                    onChange={(e) => setNewSale({ ...newSale, paymentMethod: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="bank_transfer">تحويل بنكي</option>
                    <option value="cash">نقداً (الصندوق)</option>
                    <option value="credit">آجل (ذمم مدينة)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">مسؤول المبيعات</label>
                <input
                  type="text"
                  required
                  value={newSale.salesRep}
                  onChange={(e) => setNewSale({ ...newSale, salesRep: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  حفظ وتسجيل عملية البيع
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
