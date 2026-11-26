import React, { useState } from 'react';
import { Partner } from '../types';
import { Users, Plus, Edit3, DollarSign, PieChart, Phone, X } from 'lucide-react';

interface PartnersViewProps {
  partners: Partner[];
  onAddPartner: (partner: Partner) => void;
  onUpdatePartner: (partner: Partner) => void;
  totalNetProfit: number;
}

export const PartnersView: React.FC<PartnersViewProps> = ({ partners, onAddPartner, onUpdatePartner, totalNetProfit }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<Partner | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    sharePercentage: 25,
    investedCapital: 50000,
    phone: '',
    notes: ''
  });

  const totalCapital = partners.reduce((sum, p) => sum + p.investedCapital, 0);
  const totalShares = partners.reduce((sum, p) => sum + p.sharePercentage, 0);

  const handleOpenAdd = () => {
    setEditingPartner(null);
    setFormData({ name: '', sharePercentage: 25, investedCapital: 50000, phone: '', notes: '' });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (partner: Partner) => {
    setEditingPartner(partner);
    setFormData({
      name: partner.name,
      sharePercentage: partner.sharePercentage,
      investedCapital: partner.investedCapital,
      phone: partner.phone,
      notes: partner.notes
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingPartner) {
      onUpdatePartner({
        ...editingPartner,
        name: formData.name,
        sharePercentage: Number(formData.sharePercentage),
        investedCapital: Number(formData.investedCapital),
        phone: formData.phone,
        notes: formData.notes
      });
    } else {
      const newPart: Partner = {
        id: `part-${Date.now()}`,
        name: formData.name,
        sharePercentage: Number(formData.sharePercentage),
        investedCapital: Number(formData.investedCapital),
        phone: formData.phone,
        notes: formData.notes
      };
      onAddPartner(newPart);
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-amber-400" />
            إدارة الشركاء وحصص رأس المال والأرباح (Partners & Equity Management)
          </h2>
          <p className="text-xs text-slate-400 mt-1">تتبع أسماء الشركاء، حصصهم النسبية، رأس المال المستثمر، وتوزيع أرباح الشركة بناءً على الحصص.</p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة شريك جديد
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400">إجمالي رأس المال المستثمر</span>
            <h3 className="text-2xl font-black text-white font-mono mt-1">${totalCapital.toLocaleString()}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400">إجمالي الحصص الموزعة</span>
            <h3 className={`text-2xl font-black font-mono mt-1 ${totalShares === 100 ? 'text-emerald-400' : 'text-red-400'}`}>
              {totalShares}%
            </h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
            <PieChart className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400">صافي أرباح الشركة القابلة للتوزيع</span>
            <h3 className="text-2xl font-black text-amber-400 font-mono mt-1">${totalNetProfit.toLocaleString()}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Partners Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {partners.map(partner => {
          const profitShare = Math.round((totalNetProfit * partner.sharePercentage) / 100);

          return (
            <div key={partner.id} className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-lg flex flex-col justify-between hover:border-amber-500/40 transition">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                      حصة {partner.sharePercentage}%
                    </span>
                    <h3 className="font-bold text-white text-base mt-2">{partner.name}</h3>
                  </div>
                  <button
                    onClick={() => handleOpenEdit(partner)}
                    className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
                    title="تعديل بيانات الشريك"
                  >
                    <Edit3 className="w-4 h-4 text-amber-400" />
                  </button>
                </div>

                <div className="space-y-1 text-xs text-slate-300 pt-2 border-t border-slate-800">
                  <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-amber-400" /> {partner.phone}</p>
                  <p className="text-slate-400 mt-1">{partner.notes}</p>
                </div>

                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">رأس المال المستثمر:</span>
                    <span className="font-mono font-bold text-white">${partner.investedCapital.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-800/80">
                    <span className="text-slate-400">حصة الأرباح التقديرية:</span>
                    <span className="font-mono font-bold text-emerald-400">${profitShare.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Partner Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingPartner ? 'تعديل بيانات الشريك' : 'إضافة شريك جديد'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم الشريك</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="اسم الشريك"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">نسبة الحصة (%)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="100"
                    value={formData.sharePercentage}
                    onChange={(e) => setFormData({ ...formData, sharePercentage: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رأس المال المستثمر ($)</label>
                  <input
                    type="number"
                    required
                    value={formData.investedCapital}
                    onChange={(e) => setFormData({ ...formData, investedCapital: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">رقم الهاتف</label>
                <input
                  type="text"
                  required
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">ملاحظات وصفية</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="الشريك المؤسس / مستثمر"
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
                  حفظ البيانات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
