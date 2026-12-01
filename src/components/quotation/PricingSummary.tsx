import React from 'react';
import { Coins } from 'lucide-react';
import { Product, SavedQuotation } from '../../types';
import { computeQuotationTotals, summarizeQuotationSystem } from '../../services/quotationWorkflow';

interface PricingSummaryProps {
  quotation: SavedQuotation;
  products: Product[];
  formatMoney: (ils: number) => string;
  vatRate?: number;
}

export const PricingSummary: React.FC<PricingSummaryProps> = ({
  quotation,
  products,
  formatMoney,
  vatRate = 16,
}) => {
  const sys = summarizeQuotationSystem(quotation, products, vatRate);
  const totals = computeQuotationTotals(quotation.items, quotation.discount, quotation.taxMode, vatRate);
  const pr = quotation.pricing;

  return (
    <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <Coins className="w-4 h-4 text-amber-400 shrink-0" />
          <span>ملخص التسعير</span>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-emerald-400 font-bold">
          هامش الربح: {sys.marginPercent}%
        </span>
      </div>

      {pr ? (
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-300">
            <span>المواد والمعدات:</span>
            <span className="font-mono tabular-nums font-semibold">{formatMoney(pr.materials)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>الحديد والتثبيت:</span>
            <span className="font-mono tabular-nums font-semibold">{formatMoney(pr.steelAndInstallation)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>القواطع والمستلزمات:</span>
            <span className="font-mono tabular-nums font-semibold">{formatMoney(pr.breakersAndAccessories)}</span>
          </div>
          {pr.extraCosts > 0 && (
            <div className="flex justify-between text-slate-300">
              <span>تكاليف إضافية:</span>
              <span className="font-mono tabular-nums font-semibold">{formatMoney(pr.extraCosts)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-200 pt-1.5 border-t border-slate-800/70">
            <span>إجمالي التكلفة:</span>
            <span className="font-mono tabular-nums font-bold">{formatMoney(sys.totalCost)}</span>
          </div>
          <div className="flex justify-between text-emerald-400">
            <span>الربح:</span>
            <span className="font-mono tabular-nums font-bold">{formatMoney(pr.profit)}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-300">
            <span>المجموع الفرعي ({quotation.items.length} بنود):</span>
            <span className="font-mono tabular-nums font-semibold">{formatMoney(totals.rawSubTotal)}</span>
          </div>
          {quotation.discount > 0 && (
            <div className="flex justify-between text-emerald-400">
              <span>الخصم:</span>
              <span className="font-mono tabular-nums">- {formatMoney(quotation.discount)}</span>
            </div>
          )}
          {quotation.taxMode !== 'none' && (
            <div className="flex justify-between text-slate-300">
              <span>الضريبة ({vatRate}%):</span>
              <span className="font-mono tabular-nums">{formatMoney(totals.taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-200 pt-1.5 border-t border-slate-800/70">
            <span>التكلفة التقديرية:</span>
            <span className="font-mono tabular-nums font-bold">{formatMoney(sys.totalCost)}</span>
          </div>
          <div className="flex justify-between text-emerald-400">
            <span>الربح التقديري:</span>
            <span className="font-mono tabular-nums font-bold">{formatMoney(sys.profit)}</span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-2.5 border-t border-slate-800 text-sm">
        <span className="font-bold text-white">السعر النهائي للعميل</span>
        <span className="font-mono tabular-nums font-black text-amber-400 text-base">
          {formatMoney(sys.finalPrice)}
        </span>
      </div>
    </div>
  );
};
