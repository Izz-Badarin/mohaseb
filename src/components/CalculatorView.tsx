import React, { useState } from 'react';
import { Calculator, Sun, Zap, BatteryCharging, ShieldCheck, ArrowRight, Check } from 'lucide-react';
import { Project, Product } from '../types';

interface CalculatorViewProps {
  products: Product[];
  onAddProject: (proj: Project) => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({ products, onAddProject }) => {
  const [dailyKWh, setDailyKWh] = useState<number>(30);
  const [sunHours, setSunHours] = useState<number>(5.5);
  const [autonomyDays, setAutonomyDays] = useState<number>(1);
  const [clientName, setClientName] = useState<string>('عميل جديد - حاسبة الطاقة');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Calculations
  const peakPowerKW = Number((dailyKWh / sunHours).toFixed(2));
  const panelWattage = 550; // W
  const panelsCount = Math.ceil((peakPowerKW * 1000) / panelWattage);
  const inverterSizeKW = Math.ceil(peakPowerKW * 1.2); // 20% safety margin
  const batteryCapacityKWh = Math.ceil(dailyKWh * autonomyDays * 1.2); // DoD 80%

  const estimatedCost = Math.round(panelsCount * 185 + inverterSizeKW * 165 + (batteryCapacityKWh / 4.8) * 1450 + 1500);

  const handleConvertToProject = () => {
    const newProj: Project = {
      id: `proj-${Date.now()}`,
      clientId: `cli-${Date.now()}`,
      clientName: clientName,
      clientPhone: '+966 50 000 0000',
      clientAddress: 'المملكة العربية السعودية',
      projectName: `منظومة طاقة شمسية محسوبة (${inverterSizeKW} كيلوواط)`,
      status: 'quotation',
      totalContractValue: estimatedCost,
      startDate: new Date().toISOString().split('T')[0],
      assignedEngineer: 'م. خالد الدوسري',
      materials: [
        { productId: products[0]?.id || 'p1', productName: `لوح شمسي 550 واط (${panelsCount} لوح)`, quantity: panelsCount, unitCost: 130 },
        { productId: products[1]?.id || 'p2', productName: `إنفرتر هجين ${inverterSizeKW} كيلوواط`, quantity: 1, unitCost: 1200 },
      ],
      milestones: [
        { id: `m-${Date.now()}`, title: 'دفعة مقدمة', amount: estimatedCost * 0.5, dueDate: new Date().toISOString().split('T')[0], status: 'pending' }
      ],
      sitePhotos: [],
      notes: 'تم توليد هذا العرض تلقائياً عبر الحاسبة الهندسية لشركة الروافد.'
    };

    onAddProject(newProj);
    setSuccessMsg('تم تحويل المقترح الهندسي إلى عرض سعر / مشروع بنجاح!');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Calculator className="w-6 h-6 text-amber-400" />
          الحاسبة الهندسية الذكية للطاقة الشمسية (Solar Sizing Calculator)
        </h2>
        <p className="text-xs text-slate-400 mt-1">حساب القدرة المطلوبة، عدد الألواح، حجم الإنفرتر، وسعة البطاريات بناءً على الاستهلاك اليومي.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Input Form */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-400" /> مدخلات الأحمال واستهلاك الموقع
          </h3>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">اسم العميل أو المشروع المقترح</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-slate-300 font-medium">متوسط الاستهلاك اليومي (كيلوواط ساعة / يوم)</label>
                <span className="font-bold text-amber-400">{dailyKWh} kWh</span>
              </div>
              <input
                type="range"
                min="5"
                max="200"
                step="5"
                value={dailyKWh}
                onChange={(e) => setDailyKWh(Number(e.target.value))}
                className="w-full accent-amber-500 bg-slate-950"
              />
              <span className="text-[11px] text-slate-500">مثال: منزل متوسط يستهلك 30 kWh يومياً، مصنع متوسط يستهلك 150 kWh.</span>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-slate-300 font-medium">ساعات ذروة الشمس اليومية (Peak Sun Hours)</label>
                <span className="font-bold text-amber-400">{sunHours} ساعات</span>
              </div>
              <input
                type="range"
                min="3"
                max="8"
                step="0.5"
                value={sunHours}
                onChange={(e) => setSunHours(Number(e.target.value))}
                className="w-full accent-amber-500 bg-slate-950"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-slate-300 font-medium">أيام الاستقلالية بدون شمس (Autonomy Days)</label>
                <span className="font-bold text-amber-400">{autonomyDays} أيام</span>
              </div>
              <input
                type="range"
                min="1"
                max="3"
                step="1"
                value={autonomyDays}
                onChange={(e) => setAutonomyDays(Number(e.target.value))}
                className="w-full accent-amber-500 bg-slate-950"
              />
            </div>
          </div>
        </div>

        {/* Results Output */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-amber-500/30 shadow-lg flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h3 className="text-base font-bold text-amber-400 flex items-center gap-2 border-b border-slate-800 pb-3">
              <Sun className="w-5 h-5 text-amber-400" /> المقترح الهندسي الموصى به من شركة الروافد
            </h3>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-center">
                <span className="text-xs text-slate-400">عدد الألواح المطلوبة (550W)</span>
                <p className="text-2xl font-black text-white mt-1">{panelsCount} <span className="text-xs font-normal text-amber-400">لوح</span></p>
              </div>

              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-center">
                <span className="text-xs text-slate-400">قدرة الإنفرتر الهجين</span>
                <p className="text-2xl font-black text-white mt-1">{inverterSizeKW} <span className="text-xs font-normal text-amber-400">كيلوواط</span></p>
              </div>

              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-center">
                <span className="text-xs text-slate-400">سعة بطاريات التخزين</span>
                <p className="text-2xl font-black text-white mt-1">{batteryCapacityKWh} <span className="text-xs font-normal text-amber-400">كيلوواط ساعة</span></p>
              </div>

              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-center">
                <span className="text-xs text-slate-400">التكلفة الإجمالية التقديرية</span>
                <p className="text-2xl font-black text-emerald-400 mt-1">${estimatedCost.toLocaleString()}</p>
              </div>
            </div>

            {successMsg && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs text-center flex items-center justify-center gap-2">
                <Check className="w-4 h-4" /> {successMsg}
              </div>
            )}
          </div>

          <button
            onClick={handleConvertToProject}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center justify-center gap-2"
          >
            تحويل المقترح إلى عرض سعر / مشروع رسمي
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>

    </div>
  );
};
