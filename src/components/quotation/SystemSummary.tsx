import React from 'react';
import { BatteryCharging, Cpu, Shield, Sun } from 'lucide-react';
import { Product, SavedQuotation } from '../../types';
import { summarizeQuotationSystem } from '../../services/quotationWorkflow';

interface SystemSummaryProps {
  quotation: SavedQuotation;
  products: Product[];
  vatRate?: number;
}

export const SystemSummary: React.FC<SystemSummaryProps> = ({
  quotation,
  products,
  vatRate = 16,
}) => {
  const sys = summarizeQuotationSystem(quotation, products, vatRate);
  const spec = quotation.systemSpec;

  return (
    <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <Sun className="w-4 h-4 text-amber-400 shrink-0" />
          <span>النظام المقترح</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span>{sys.systemType}</span>
          <span aria-hidden="true">·</span>
          <span>{sys.phaseType}</span>
          {spec?.readySystemName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300 font-semibold">{spec.readySystemName}</span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-amber-400 font-bold">
            <Sun className="w-3.5 h-3.5 shrink-0" />
            <span>الألواح الشمسية</span>
          </div>
          <div className="font-black text-white text-sm tabular-nums">
            {sys.panelCount} لوح
          </div>
          <div className="text-[11px] text-slate-300 truncate">{sys.panelLabel}</div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
            القدرة الإجمالية: {sys.totalKwp} kWp
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-sky-400 font-bold">
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span>الانفيرتر</span>
          </div>
          <div className="font-black text-white text-sm truncate" title={sys.inverterLabel}>
            {sys.inverterLabel}
          </div>
          <div className="text-[11px] text-slate-300">
            الشبكة: {sys.phaseType === '3-Phase' ? '3 فاز (3-Phase)' : 'فاز واحد (1-Phase)'}
          </div>
          {sys.inverterPowerKw > 0 && (
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              القدرة: {sys.inverterPowerKw} kW
            </div>
          )}
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-bold">
            <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
            <span>البطاريات والتخزين</span>
          </div>
          <div className="font-black text-white text-sm tabular-nums">
            {sys.batteryCount > 0 ? `${sys.batteryCount} بطارية` : 'بدون بطاريات'}
          </div>
          <div className="text-[11px] text-slate-300">
            {sys.batteryCount > 0
              ? `${sys.batteryType} · ${sys.totalBatteryKwh} kWh`
              : 'نظام مرتبط بالشبكة'}
          </div>
          {(sys.bmsCount > 0 || sys.cabinetCount > 0) && (
            <div className="text-[11px] text-slate-400 flex items-center gap-2 font-mono tabular-nums">
              <Shield className="w-3 h-3 text-teal-400 shrink-0" />
              <span>
                {sys.bmsCount} BMS · {sys.cabinetCount} Cabinet
              </span>
            </div>
          )}
        </div>
      </div>

      {quotation.items.length > 0 && (
        <div className="overflow-x-auto border border-slate-800 rounded-xl">
          <table className="w-full text-right text-[11px]">
            <thead className="bg-slate-900 text-slate-400">
              <tr>
                <th className="p-2 font-bold">البند / المكون</th>
                <th className="p-2 text-center font-bold">الكمية</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-200">
              {quotation.items.map((item, i) => (
                <tr key={`${item.productId}-${i}`}>
                  <td className="p-2 font-medium">{item.name}</td>
                  <td className="p-2 text-center font-mono tabular-nums">{item.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
