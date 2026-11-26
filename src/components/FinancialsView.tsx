import React, { useState } from 'react';
import { JournalEntry, Supplier } from '../types';
import { initialSuppliers } from '../mockData';
import { Landmark, FileSpreadsheet, Plus, TrendingUp, Truck, Phone, Globe, DollarSign } from 'lucide-react';

interface FinancialsViewProps {
  journalEntries: JournalEntry[];
  onAddJournalEntry: (entry: JournalEntry) => void;
}

export const FinancialsView: React.FC<FinancialsViewProps> = ({ journalEntries, onAddJournalEntry }) => {
  const [activeSubTab, setActiveSubTab] = useState<'ledger' | 'suppliers'>('ledger');
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem('rawafid_suppliers');
    return saved ? JSON.parse(saved) : initialSuppliers;
  });

  const [showAddModal, setShowAddModal] = useState(false);
  const [newEntry, setNewEntry] = useState({
    description: '',
    debitAccount: 'الصندوق الرئيسي (1110)',
    creditAccount: 'حساب الموردين (2110)',
    amount: 1000
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: JournalEntry = {
      id: `je-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      description: newEntry.description,
      debitAccount: newEntry.debitAccount,
      creditAccount: newEntry.creditAccount,
      amount: Number(newEntry.amount)
    };
    onAddJournalEntry(entry);
    setShowAddModal(false);
    setNewEntry({
      description: '',
      debitAccount: 'الصندوق الرئيسي (1110)',
      creditAccount: 'حساب الموردين (2110)',
      amount: 1000
    });
  };

  const accounts = [
    { code: '1110', name: 'الصندوق الرئيسي', type: 'أصول متداولة', balance: '$24,500' },
    { code: '1120', name: 'البنك الأهلي التجاري', type: 'أصول متداولة', balance: '$189,200' },
    { code: '1210', name: 'حساب العملاء (الذمم المدينة)', type: 'أصول متداولة', balance: '$34,100' },
    { code: '1310', name: 'مخزون الألواح والبطاريات', type: 'أصول متداولة', balance: '$68,400' },
    { code: '2110', name: 'حساب الموردين (الذمم الدائنة)', type: 'خصوم متداولة', balance: '$28,200' },
    { code: '2210', name: 'ضريبة القيمة المضافة المستحقة (VAT)', type: 'خصوم متداولة', balance: '$7,250' },
    { code: '4110', name: 'إيرادات عقود التركيب والبيع', type: 'إيرادات', balance: '$248,500' },
    { code: '5110', name: 'تكلفة المواد البضاعة المباعة', type: 'مصروفات', balance: '$142,000' },
  ];

  const totalSupplierDues = suppliers.reduce((sum, s) => sum + s.balance, 0);

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Landmark className="w-6 h-6 text-amber-400" />
            الحسابات العامة وحسابات الموردين (General Ledger & Supplier Accounts)
          </h2>
          <p className="text-xs text-slate-400 mt-1">إدارة شجرة الحسابات، قيود اليومية، ومتابعة أرصدة ومستحقات الموردين الدوليين والمحليين.</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          تسجيل قيد يومية جديد
        </button>
      </div>

      {/* Sub tabs: Ledger vs Suppliers */}
      <div className="flex gap-3 bg-slate-900/80 p-2 rounded-2xl border border-slate-800 w-fit">
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
            activeSubTab === 'ledger' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          شجرة الحسابات ودفتر اليومية
        </button>
        <button
          onClick={() => setActiveSubTab('suppliers')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeSubTab === 'suppliers' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Truck className="w-4 h-4" /> حسابات الموردين ({suppliers.length})
        </button>
      </div>

      {activeSubTab === 'ledger' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Chart of Accounts */}
          <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-amber-400" /> شجرة الحسابات (Chart of Accounts)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400 uppercase">
                  <tr>
                    <th className="p-3">الكود</th>
                    <th className="p-3">اسم الحساب</th>
                    <th className="p-3">التصنيف</th>
                    <th className="p-3">الرصيد الجاري</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {accounts.map(acc => (
                    <tr key={acc.code} className="hover:bg-slate-800/40">
                      <td className="p-3 font-mono text-amber-400 font-bold">{acc.code}</td>
                      <td className="p-3 text-white font-medium">{acc.name}</td>
                      <td className="p-3 text-slate-400">{acc.type}</td>
                      <td className="p-3 font-mono font-bold text-white">{acc.balance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Journal Entries */}
          <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-amber-400" /> قيود اليومية الأخيرة (Double-Entry Ledger)
            </h3>
            <div className="space-y-3 max-h-[380px] overflow-y-auto">
              {journalEntries.map(je => (
                <div key={je.id} className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{je.description}</span>
                    <span className="text-slate-400 font-mono">{je.date}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80 text-[11px]">
                    <div>
                      <span className="text-slate-500 block">مدين (Debit):</span>
                      <span className="text-emerald-400 font-medium">{je.debitAccount}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">دائن (Credit):</span>
                      <span className="text-purple-400 font-medium">{je.creditAccount}</span>
                    </div>
                  </div>
                  <div className="text-left font-bold font-mono text-amber-400 text-sm">
                    ${je.amount.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      ) : (
        /* Suppliers Accounts Tab */
        <div className="space-y-6">
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">إجمالي الذمم الدائنة للموردين</h3>
              <p className="text-xs text-slate-400 mt-0.5">المستحقات المالية الواجب سدادها للموردين مقابل توريد الألواح والبطاريات والإنفرترات.</p>
            </div>
            <div className="text-left font-mono">
              <span className="text-xs text-slate-400 block">إجمالي المستحق</span>
              <span className="text-2xl font-black text-amber-400">${totalSupplierDues.toLocaleString()}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {suppliers.map(sup => (
              <div key={sup.id} className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-lg space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">{sup.country}</span>
                    <h4 className="font-bold text-white text-base mt-2">{sup.name}</h4>
                  </div>
                  <Truck className="w-6 h-6 text-amber-400 shrink-0" />
                </div>

                <div className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800">
                  <p><strong className="text-white">مسؤول المبيعات:</strong> {sup.contactPerson}</p>
                  <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-amber-400" /> {sup.phone}</p>
                  <p className="flex items-center gap-1.5"><Globe className="w-3.5 h-3.5 text-amber-400" /> {sup.email}</p>
                </div>

                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-slate-400">الرصيد المستحق (دائن):</span>
                  <span className="text-sm font-bold font-mono text-amber-400">${sup.balance.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Journal Entry Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">تسجيل قيد يومية محاسبي</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleAdd} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">وصف القيد (البيان)</label>
                <input
                  type="text"
                  required
                  value={newEntry.description}
                  onChange={(e) => setNewEntry({ ...newEntry, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  placeholder="مثلاً: سداد دفعة للمورد جينكو سولار"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">الحساب المدين (Debit)</label>
                <select
                  value={newEntry.debitAccount}
                  onChange={(e) => setNewEntry({ ...newEntry, debitAccount: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                >
                  {accounts.map(a => (
                    <option key={a.code} value={`${a.name} (${a.code})`}>{a.name} ({a.code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">الحساب الدائن (Credit)</label>
                <select
                  value={newEntry.creditAccount}
                  onChange={(e) => setNewEntry({ ...newEntry, creditAccount: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                >
                  {accounts.map(a => (
                    <option key={a.code} value={`${a.name} (${a.code})`}>{a.name} ({a.code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">المبلغ ($)</label>
                <input
                  type="number"
                  required
                  value={newEntry.amount}
                  onChange={(e) => setNewEntry({ ...newEntry, amount: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  حفظ القيد المحاسبي
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
