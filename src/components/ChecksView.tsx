import React, { useState } from 'react';
import { CheckRecord } from '../types';
import { CreditCard, Plus, Calendar, Building2, AlertTriangle } from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface ChecksViewProps {
  checks: CheckRecord[];
  onAddCheck: (chk: CheckRecord) => void;
  onUpdateStatus: (id: string, status: CheckRecord['status']) => void;
}

export const ChecksView: React.FC<ChecksViewProps> = ({ checks, onAddCheck, onUpdateStatus }) => {
  const { settings, currencySymbol, formatMoney, convertToIls } = useAppSettings();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'incoming' | 'outgoing'>('all');

  const [newChk, setNewChk] = useState({
    checkNumber: 'CHK-',
    bankName: 'بنك فلسطين',
    amount: 5000,
    dueDate: new Date().toISOString().split('T')[0],
    drawerName: '',
    type: 'incoming' as 'incoming' | 'outgoing',
    notes: ''
  });

  const filteredChecks = checks.filter(c => filterType === 'all' || c.type === filterType);
  const totalIncomingPending = checks.filter(c => c.type === 'incoming' && c.status === 'pending').reduce((sum, c) => sum + c.amount, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const chk: CheckRecord = {
      id: `chk-${Date.now()}`,
      checkNumber: newChk.checkNumber,
      bankName: newChk.bankName,
      amount: convertToIls(Number(newChk.amount) || 0),
      dueDate: newChk.dueDate,
      drawerName: newChk.drawerName,
      type: newChk.type,
      status: 'pending',
      notes: newChk.notes
    };
    onAddCheck(chk);
    setIsModalOpen(false);
    setNewChk({
      checkNumber: 'CHK-',
      bankName: 'بنك فلسطين',
      amount: 5000,
      dueDate: new Date().toISOString().split('T')[0],
      drawerName: '',
      type: 'incoming',
      notes: ''
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-amber-400" />
            إدارة الشيكات البنكية (Checks Management)
          </h2>
          <p className="text-xs text-slate-400 mt-1">تتبع الشيكات الواردة من العملاء والشيكات الصادرة للموردين، تواريخ الاستحقاق، وحالات التحصيل.</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة شيك جديد
        </button>
      </div>

      {/* Summary & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400">إجمالي الشيكات الواردة المعلقة</span>
            <h3 className="text-2xl font-black text-amber-400 font-mono mt-1">{formatMoney(totalIncomingPending)}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <CreditCard className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/80 rounded-2xl p-4 border border-slate-800 col-span-2 flex gap-3 items-center">
          <button
            onClick={() => setFilterType('all')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${filterType === 'all' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            جميع الشيكات ({checks.length})
          </button>
          <button
            onClick={() => setFilterType('incoming')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${filterType === 'incoming' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            الشيكات الواردة من العملاء
          </button>
          <button
            onClick={() => setFilterType('outgoing')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${filterType === 'outgoing' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            الشيكات الصادرة للموردين
          </button>
        </div>
      </div>

      {/* Checks Table */}
      <div className="bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm text-slate-300">
            <thead className="text-xs text-slate-400 bg-slate-950/50 uppercase border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">رقم الشيك</th>
                <th className="px-5 py-3.5">البنك المسحب عليه</th>
                <th className="px-5 py-3.5">اسم الساحب / المستفيد</th>
                <th className="px-5 py-3.5">تاريخ الاستحقاق</th>
                <th className="px-5 py-3.5">المبلغ ({currencySymbol})</th>
                <th className="px-5 py-3.5">النوع</th>
                <th className="px-5 py-3.5">الحالة</th>
                <th className="px-5 py-3.5 text-center">إجراءات التحصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredChecks.map(chk => {
                const statusBadge = 
                  chk.status === 'cleared' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                  chk.status === 'bounced' ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                  'bg-amber-500/20 text-amber-400 border-amber-500/30';

                const statusLabel = 
                  chk.status === 'cleared' ? 'تم التحصيل' :
                  chk.status === 'bounced' ? 'مرتد (مرفوض)' : 'معلق بانتظار الاستحقاق';

                return (
                  <tr key={chk.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-5 py-4 font-mono font-bold text-amber-400">{chk.checkNumber}</td>
                    <td className="px-5 py-4 text-xs font-medium text-white flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-amber-400" /> {chk.bankName}
                    </td>
                    <td className="px-5 py-4 text-xs text-white">{chk.drawerName}</td>
                    <td className="px-5 py-4 text-xs font-mono text-slate-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" /> {chk.dueDate}
                    </td>
                    <td className="px-5 py-4 font-bold font-mono text-white">{formatMoney(chk.amount)}</td>
                    <td className="px-5 py-4 text-xs">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-medium ${chk.type === 'incoming' ? 'bg-blue-500/20 text-blue-400' : 'bg-purple-500/20 text-purple-400'}`}>
                        {chk.type === 'incoming' ? 'شيك وارد' : 'شيك صادر'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <span className={`px-2.5 py-1 rounded-full border text-[11px] font-medium ${statusBadge}`}>
                        {statusLabel}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-center">
                      <select
                        value={chk.status}
                        onChange={(e) => onUpdateStatus(chk.id, e.target.value as any)}
                        className="bg-slate-800 text-white text-xs rounded px-2.5 py-1.5 border border-slate-700 focus:outline-none"
                      >
                        <option value="pending">معلق</option>
                        <option value="cleared">تحصيل (Cleared)</option>
                        <option value="bounced">مرتد (Bounced)</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Check Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">إضافة شيك جديد</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">نوع الشيك</label>
                  <select
                    value={newChk.type}
                    onChange={(e) => setNewChk({ ...newChk, type: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="incoming">شيك وارد من عميل</option>
                    <option value="outgoing">شيك صادر لمورد</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رقم الشيك</label>
                  <input
                    type="text"
                    required
                    value={newChk.checkNumber}
                    onChange={(e) => setNewChk({ ...newChk, checkNumber: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">اسم البنك المسحب عليه</label>
                  <input
                    type="text"
                    required
                    value={newChk.bankName}
                    onChange={(e) => setNewChk({ ...newChk, bankName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المبلغ ({currencySymbol})</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={newChk.amount}
                    onChange={(e) => setNewChk({ ...newChk, amount: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  {settings.showPriceWarnings && newChk.amount <= 0 && (
                    <p className="text-[10px] text-amber-400 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> تنبيه: قيمة الشيك غير موجبة
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم الساحب / المستفيد</label>
                <input
                  type="text"
                  required
                  value={newChk.drawerName}
                  onChange={(e) => setNewChk({ ...newChk, drawerName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="اسم الشخص أو الشركة"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">تاريخ الاستحقاق</label>
                <input
                  type="date"
                  required
                  value={newChk.dueDate}
                  onChange={(e) => setNewChk({ ...newChk, dueDate: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={newChk.notes}
                  onChange={(e) => setNewChk({ ...newChk, notes: e.target.value })}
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
                  حفظ الشيك
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
