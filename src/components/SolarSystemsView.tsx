import React, { useState } from 'react';
import { SolarSystemPackage } from '../types';
import { Sun, Plus, Edit3, Printer, Share2, ShieldCheck, CheckCircle2, AlertTriangle, Trash2 } from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface SolarSystemsViewProps {
  systems: SolarSystemPackage[];
  onUpdateSystem: (system: SolarSystemPackage) => void;
  onAddSystem: (system: SolarSystemPackage) => void;
  onDeleteSystem?: (sysId: string) => void;
}

export const SolarSystemsView: React.FC<SolarSystemsViewProps> = ({ systems, onUpdateSystem, onAddSystem, onDeleteSystem }) => {
  const { settings, currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSystem, setEditingSystem] = useState<SolarSystemPackage | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    capacityKW: 10,
    price: 8500,
    description: '',
    componentsStr: '',
    warrantyYears: 25,
    targetAudience: 'سكني' as 'سكني' | 'تجاري' | 'زراعي'
  });

  const handleOpenAdd = () => {
    setEditingSystem(null);
    setFormData({
      name: '',
      capacityKW: 10,
      price: 8500,
      description: '',
      componentsStr: 'لوح شمسي Jinko 720W\nعاكس هجين Deye 12kW\nبطارية ليثيوم Deye 16kWh',
      warrantyYears: 25,
      targetAudience: 'سكني'
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (sys: SolarSystemPackage) => {
    setEditingSystem(sys);
    setFormData({
      name: sys.name,
      capacityKW: sys.capacityKW,
      price: convertFromIls(sys.price),
      description: sys.description,
      componentsStr: sys.components.join('\n'),
      warrantyYears: sys.warrantyYears,
      targetAudience: sys.targetAudience
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const componentsList = formData.componentsStr.split('\n').filter(c => c.trim().length > 0);
    const priceInIls = convertToIls(Number(formData.price) || 0);

    if (editingSystem) {
      onUpdateSystem({
        ...editingSystem,
        name: formData.name,
        capacityKW: Number(formData.capacityKW),
        price: priceInIls,
        description: formData.description,
        components: componentsList,
        warrantyYears: Number(formData.warrantyYears),
        targetAudience: formData.targetAudience
      });
    } else {
      const newSys: SolarSystemPackage = {
        id: `sys-${Date.now()}`,
        name: formData.name,
        capacityKW: Number(formData.capacityKW),
        price: priceInIls,
        description: formData.description,
        components: componentsList,
        warrantyYears: Number(formData.warrantyYears),
        targetAudience: formData.targetAudience
      };
      onAddSystem(newSys);
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Sun className="w-6 h-6 text-amber-400" />
            أنظمة الطاقة الشمسية والأسعار المعتمدة (Solar Systems Catalog)
          </h2>
          <p className="text-xs text-slate-400 mt-1">استعراض وتعديل باقات الأنظمة الشمسية، الأسعار، المكونات، مع إمكانية الطباعة والإرسال للعملاء.</p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة باقة نظام جديد
        </button>
      </div>

      {shareToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{shareToast}</span>
        </div>
      )}

      {/* Systems Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {systems.map(sys => (
          <div key={sys.id} className="bg-slate-900/90 rounded-2xl border border-slate-800 p-6 shadow-xl flex flex-col justify-between hover:border-amber-500/40 transition relative overflow-hidden">
            <div className="absolute top-0 left-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl pointer-events-none"></div>

            <div className="space-y-4 z-10">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                    {sys.capacityKW} كيلوواط ({sys.targetAudience})
                  </span>
                  <h3 className="text-lg font-bold text-white mt-2">{sys.name}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(sys)}
                    className="p-2 rounded-xl bg-slate-800 text-amber-400 hover:bg-slate-700 transition"
                    title="تعديل النظام والسعر"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {onDeleteSystem &&
                    (confirmDeleteId === sys.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSystem(sys.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-[11px] font-bold hover:bg-red-500 transition"
                        >
                          تأكيد الحذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-[11px]"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sys.id)}
                        className="p-2 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/25 transition"
                        title="حذف المنظومة الجاهزة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ))}
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{sys.description}</p>

              {/* Components */}
              <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 space-y-2">
                <span className="text-[11px] font-bold text-amber-400 block">مكونات النظام الأساسية:</span>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-300">
                  {sys.components.map((comp, idx) => (
                    <li key={idx} className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                      {comp}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Price & Warranty */}
              <div className="flex items-center justify-between pt-2">
                <div>
                  <span className="text-[11px] text-slate-400 block">سعر الباقة المعتمد</span>
                  <span className="text-2xl font-black font-mono text-amber-400">{formatMoney(sys.price)}</span>
                </div>
                <div className="text-left">
                  <span className="text-[11px] text-slate-400 block">ضمان الأداء</span>
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4" /> {sys.warrantyYears} سنة
                  </span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between gap-3 z-10">
              <button
                onClick={() => {
                  setShareToast(`تم نسخ تفاصيل باقة "${sys.name}" (${formatMoney(sys.price)}) للإرسال عبر الواتساب!`);
                  setTimeout(() => setShareToast(null), 4000);
                }}
                className="flex-1 py-2 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30 text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" /> إرسال عبر واتساب
              </button>
              <button
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-xl bg-slate-800 text-amber-400 hover:bg-slate-700 text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> طباعة / تصدير PDF
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit System Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-lg w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingSystem ? 'تعديل باقة النظام الشمسي' : 'إضافة باقة نظام جديدة'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم النظام / الباقة</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="مثال: منظومة الروافد السكنية 10kW"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">القدرة (kW)</label>
                  <input
                    type="number"
                    required
                    value={formData.capacityKW}
                    onChange={(e) => setFormData({ ...formData, capacityKW: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">السعر ({currencySymbol})</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  {settings.showPriceWarnings && formData.price <= 0 && (
                    <p className="text-[10px] text-amber-400 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> تنبيه: السعر غير موجب
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">التصنيف</label>
                  <select
                    value={formData.targetAudience}
                    onChange={(e) => setFormData({ ...formData, targetAudience: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="سكني">سكني</option>
                    <option value="تجاري">تجاري</option>
                    <option value="زراعي">زراعي</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">وصف النظام</label>
                <textarea
                  rows={2}
                  required
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="وصف مختصر لمميزات الباقة..."
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">مكونات النظام (كل مكون في سطر)</label>
                <textarea
                  rows={3}
                  required
                  value={formData.componentsStr}
                  onChange={(e) => setFormData({ ...formData, componentsStr: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-[11px]"
                  placeholder="14 لوح Jinko 720W&#10;عاكس Deye 12kW"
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
                  حفظ الباقة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
