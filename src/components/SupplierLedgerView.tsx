import React, { useState } from 'react';
import { Supplier, SupplierTransaction, Product } from '../types';
import { Truck, Phone, Globe, Plus, FileText, X, Edit3 } from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface SupplierLedgerViewProps {
  suppliers: Supplier[];
  products: Product[];
  onAddTransaction: (supplierId: string, tx: SupplierTransaction) => void;
  onAddSupplier: (supplier: Supplier) => void;
  onUpdateSupplier: (supplier: Supplier) => void;
}

export const SupplierLedgerView: React.FC<SupplierLedgerViewProps> = ({
  suppliers,
  products,
  onAddTransaction,
  onAddSupplier,
  onUpdateSupplier
}) => {
  const { currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [isAddTxModalOpen, setIsAddTxModalOpen] = useState(false);
  const [isSupModalOpen, setIsSupModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

  // New Transaction form
  const [newTx, setNewTx] = useState({
    type: 'payment' as 'purchase' | 'payment' | 'return',
    amount: 1000,
    description: '',
    referenceNumber: `TR-${Math.floor(Math.random() * 8999 + 1000)}`
  });

  // Supplier form (Add / Edit)
  const [supForm, setSupForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    country: 'فلسطين - الخليل',
    balance: 0,
    paymentTerm: 'cheque' as 'cash' | 'cheque' | 'credit',
    paymentDays: 60
  });

  const handleOpenAddSup = () => {
    setEditingSupplier(null);
    setSupForm({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      country: 'فلسطين - الخليل',
      balance: 0,
      paymentTerm: 'cheque',
      paymentDays: 60
    });
    setIsSupModalOpen(true);
  };

  const handleOpenEditSup = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupForm({
      name: sup.name,
      contactPerson: sup.contactPerson,
      phone: sup.phone,
      email: sup.email,
      country: sup.country,
      balance: convertFromIls(sup.balance),
      paymentTerm: sup.paymentTerm || 'cheque',
      paymentDays: sup.paymentDays ?? 60
    });
    setIsSupModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const balanceIls = convertToIls(Number(supForm.balance) || 0);
    if (editingSupplier) {
      onUpdateSupplier({
        ...editingSupplier,
        name: supForm.name,
        contactPerson: supForm.contactPerson,
        phone: supForm.phone,
        email: supForm.email,
        country: supForm.country,
        balance: balanceIls,
        paymentTerm: supForm.paymentTerm,
        paymentDays: supForm.paymentTerm === 'cash' ? 0 : Number(supForm.paymentDays)
      });
    } else {
      const newSup: Supplier = {
        id: `sup-${Date.now()}`,
        name: supForm.name,
        contactPerson: supForm.contactPerson,
        phone: supForm.phone,
        email: supForm.email,
        country: supForm.country,
        balance: balanceIls,
        paymentTerm: supForm.paymentTerm,
        paymentDays: supForm.paymentTerm === 'cash' ? 0 : Number(supForm.paymentDays),
        transactions: []
      };
      onAddSupplier(newSup);
    }
    setIsSupModalOpen(false);
  };

  const handleCreateTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;

    const amountIls = convertToIls(Number(newTx.amount) || 0);
    const tx: SupplierTransaction = {
      id: `st-${Date.now()}`,
      supplierId: selectedSupplier.id,
      date: new Date().toISOString().split('T')[0],
      type: newTx.type,
      description: newTx.description || (newTx.type === 'payment' ? 'سداد مالي للمورد' : 'أمر شراء بضاعة'),
      amount: amountIls,
      referenceNumber: newTx.referenceNumber
    };

    onAddTransaction(selectedSupplier.id, tx);
    setIsAddTxModalOpen(false);
    setNewTx({
      type: 'payment',
      amount: 1000,
      description: '',
      referenceNumber: `TR-${Math.floor(Math.random() * 8999 + 1000)}`
    });

    const updatedBalance = newTx.type === 'payment' ? selectedSupplier.balance - amountIls : selectedSupplier.balance + amountIls;
    const updatedTransactions = [...(selectedSupplier.transactions || []), tx];
    setSelectedSupplier({ ...selectedSupplier, balance: updatedBalance, transactions: updatedTransactions });
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Truck className="w-6 h-6 text-amber-400" />
            إدارة الموردين والديون والأرصدة (Supplier Ledger & AP)
          </h2>
          <p className="text-xs text-slate-400 mt-1">إضافة وتعديل الموردين، تتبع الذمم الدائنة (ما لهم وما عليهم)، وتاريخ المعاملات.</p>
        </div>
        <button
          onClick={handleOpenAddSup}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة مورد جديد
        </button>
      </div>

      {/* Suppliers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {suppliers.map(sup => {
          const supProducts = products.filter(p => p.supplierName === sup.name);
          const isDebt = sup.balance > 0;
          const isCredit = sup.balance < 0;

          return (
            <div key={sup.id} className="bg-slate-900/95 rounded-2xl border border-slate-800 p-5 shadow-lg flex flex-col justify-between hover:border-amber-500/40 transition">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-medium">
                      {sup.country}
                    </span>
                    {sup.paymentTerm && (
                      <span className={`text-[11px] px-2 py-0.5 rounded font-bold ${
                        sup.paymentTerm === 'cash'
                          ? 'bg-red-500/15 text-red-400 border border-red-500/25'
                          : sup.paymentTerm === 'cheque'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                          : 'bg-blue-500/15 text-blue-400 border border-blue-500/25'
                      }`}>
                        {sup.paymentTerm === 'cash'
                          ? 'نقدي فقط'
                          : sup.paymentTerm === 'cheque'
                          ? `شيكات ${sup.paymentDays || 60} يوم`
                          : `آجل ${sup.paymentDays || 30} يوم`}
                      </span>
                    )}
                    <h3 className="font-bold text-white text-base mt-1 w-full">{sup.name}</h3>
                  </div>
                  <button
                    onClick={() => handleOpenEditSup(sup)}
                    className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
                    title="تعديل بيانات المورد"
                  >
                    <Edit3 className="w-4 h-4 text-amber-400" />
                  </button>
                </div>

                <div className="space-y-1.5 text-xs text-slate-300 pt-2 border-t border-slate-800">
                  <p><strong className="text-white">مسؤول التواصل:</strong> {sup.contactPerson}</p>
                  <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-amber-400" /> {sup.phone}</p>
                  <p className="flex items-center gap-1.5"><Globe className="w-3.5 h-3.5 text-amber-400" /> {sup.email}</p>
                </div>

                {/* Supplied products count */}
                <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 text-xs flex items-center justify-between">
                  <span className="text-slate-400">الأصناف الموردة:</span>
                  <span className="font-bold text-amber-400">{supProducts.length} أصناف</span>
                </div>

                {/* Balance AP */}
                <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                  isDebt ? 'bg-amber-950/30 border-amber-500/30 text-amber-400' :
                  isCredit ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400' :
                  'bg-slate-950/50 border-slate-800 text-slate-400'
                }`}>
                  <span>حساب المورد:</span>
                  <span className="font-bold font-mono text-sm">
                    {isDebt ? `له مستحق (ذمم): ${formatMoney(sup.balance)}` :
                     isCredit ? `عليه رصيد للشركة: ${formatMoney(Math.abs(sup.balance))}` :
                     'الحساب خالص (صفر)'}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => setSelectedSupplier(sup)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700 text-xs font-medium transition flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" /> عرض دفتر المعاملات المالية
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Supplier Ledger Details Modal */}
      {selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-6">
            
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">دفتر حسابات المورد (Supplier Ledger)</span>
                <h3 className="text-xl font-bold text-white">{selectedSupplier.name}</h3>
              </div>
              <button onClick={() => setSelectedSupplier(null)} className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Supplier Info & Current Balance */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-1">
                <span className="text-slate-400">الدولة / التواصل:</span>
                <p className="font-bold text-white">{selectedSupplier.country} - {selectedSupplier.phone}</p>
              </div>
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-1">
                <span className="text-slate-400">مسؤول الحساب:</span>
                <p className="font-bold text-white">{selectedSupplier.contactPerson}</p>
              </div>
              <div className="bg-amber-500/10 p-4 rounded-xl border border-amber-500/30 text-xs space-y-1 text-center">
                <span className="text-amber-400">رصيد المورد (ذمم دائنة):</span>
                <p className="text-lg font-black text-amber-400 font-mono">{formatMoney(selectedSupplier.balance)}</p>
              </div>
            </div>

            {/* Transactions Header & Add Button */}
            <div className="flex items-center justify-between pt-2">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-400" /> سجل المعاملات المالية (شراء وسداد)
              </h4>
              <button
                onClick={() => setIsAddTxModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> تسجيل معاملة جديدة
              </button>
            </div>

            {/* Transactions Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400">
                  <tr>
                    <th className="p-3">التاريخ</th>
                    <th className="p-3">رقم المرجع</th>
                    <th className="p-3">نوع الحركة</th>
                    <th className="p-3">البيان</th>
                    <th className="p-3">المبلغ ({currencySymbol})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {selectedSupplier.transactions && selectedSupplier.transactions.length > 0 ? (
                    selectedSupplier.transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-800/40">
                        <td className="p-3 text-slate-400 font-mono">{tx.date}</td>
                        <td className="p-3 font-mono text-amber-400">{tx.referenceNumber}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            tx.type === 'purchase' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                            tx.type === 'payment' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                            'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                          }`}>
                            {tx.type === 'purchase' ? 'أمر شراء بضاعة' : tx.type === 'payment' ? 'سداد مالي' : 'مرتجع'}
                          </span>
                        </td>
                        <td className="p-3 text-white font-medium">{tx.description}</td>
                        <td className="p-3 font-bold font-mono text-white">{formatMoney(tx.amount)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="text-center py-6 text-slate-400">لا توجد معاملات مالية مسجلة لهذا المورد.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedSupplier(null)}
                className="px-5 py-2 rounded-xl bg-slate-800 text-white text-xs font-medium"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Add / Edit Supplier Modal */}
      {isSupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingSupplier ? 'تعديل بيانات المورد والرصيد' : 'إضافة مورد جديد'}
              </h3>
              <button onClick={() => setIsSupModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم الشركة أو المورد</label>
                <input
                  type="text"
                  required
                  value={supForm.name}
                  onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="اسم المورد"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">مسؤول التواصل</label>
                  <input
                    type="text"
                    required
                    value={supForm.contactPerson}
                    onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الدولة</label>
                  <input
                    type="text"
                    required
                    value={supForm.country}
                    onChange={(e) => setSupForm({ ...supForm, country: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    required
                    value={supForm.phone}
                    onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رصيد الذمم الدائنة ({currencySymbol})</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={supForm.balance}
                    onChange={(e) => setSupForm({ ...supForm, balance: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">البريد الإلكتروني</label>
                <input
                  type="email"
                  required
                  value={supForm.email}
                  onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">شروط الدفع للمورد</label>
                  <select
                    value={supForm.paymentTerm}
                    onChange={(e) => setSupForm({ ...supForm, paymentTerm: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="cheque">يقبل شيكات (آجل)</option>
                    <option value="cash">نقدي فقط (Cash Only)</option>
                    <option value="credit">ذمم / آجل</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">مدة الأجل (أيام)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={supForm.paymentTerm === 'cash'}
                    value={supForm.paymentTerm === 'cash' ? 0 : supForm.paymentDays}
                    onChange={(e) => setSupForm({ ...supForm, paymentDays: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSupModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  حفظ البيانات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {isAddTxModalOpen && selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">تسجيل معاملة مالية مع {selectedSupplier.name}</h3>
              <button onClick={() => setIsAddTxModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleCreateTx} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">نوع المعاملة</label>
                <select
                  value={newTx.type}
                  onChange={(e) => setNewTx({ ...newTx, type: e.target.value as any })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                >
                  <option value="payment">سداد مالي للمورد (Payment)</option>
                  <option value="purchase">أمر شراء بضاعة (Purchase Invoice)</option>
                  <option value="return">مرتجع بضاعة (Return)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">المبلغ ({currencySymbol})</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={newTx.amount}
                  onChange={(e) => setNewTx({ ...newTx, amount: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">رقم المرجع / الفاتورة</label>
                <input
                  type="text"
                  required
                  value={newTx.referenceNumber}
                  onChange={(e) => setNewTx({ ...newTx, referenceNumber: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">البيان / الوصف</label>
                <input
                  type="text"
                  required
                  value={newTx.description}
                  onChange={(e) => setNewTx({ ...newTx, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  placeholder="وصف المعاملة..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddTxModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  حفظ المعاملة وتحديث الرصيد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
