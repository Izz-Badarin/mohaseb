import React, { useState, useEffect } from 'react';
import { CheckRecord, DailySale, Invoice } from '../types';
import { DailySalesView } from './DailySalesView';
import { SalesView } from './SalesView';
import { ChecksView } from './ChecksView';
import { ShoppingCart, FileText, CreditCard } from 'lucide-react';

export type SalesSubTab = 'daily-sales' | 'invoices' | 'checks';

interface SalesHubViewProps {
  dailySales: DailySale[];
  invoices: Invoice[];
  checks: CheckRecord[];
  onAddDailySale: (sale: DailySale) => void;
  onAddInvoice: (inv: Invoice) => void;
  onAddCheck: (chk: CheckRecord) => void;
  onUpdateCheckStatus: (id: string, status: CheckRecord['status']) => void;
  initialSubTab?: SalesSubTab;
}

export const SalesHubView: React.FC<SalesHubViewProps> = ({
  dailySales,
  invoices,
  checks,
  onAddDailySale,
  onAddInvoice,
  onAddCheck,
  onUpdateCheckStatus,
  initialSubTab = 'daily-sales',
}) => {
  const [subTab, setSubTab] = useState<SalesSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const tabs: { id: SalesSubTab; label: string; count: number; icon: React.FC<{ className?: string }> }[] = [
    { id: 'daily-sales', label: 'دفتر المبيعات اليومي', count: dailySales.length, icon: ShoppingCart },
    { id: 'invoices', label: 'الفواتير الضريبية (VAT)', count: invoices.length, icon: FileText },
    { id: 'checks', label: 'الشيكات البنكية والتحصيل', count: checks.length, icon: CreditCard },
  ];

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap gap-2 bg-slate-900/90 p-2 rounded-2xl border border-slate-800 shadow-lg w-fit">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                  active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-amber-400'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {subTab === 'daily-sales' && (
        <DailySalesView dailySales={dailySales} onAddDailySale={onAddDailySale} />
      )}
      {subTab === 'invoices' && (
        <SalesView invoices={invoices} onAddInvoice={onAddInvoice} />
      )}
      {subTab === 'checks' && (
        <ChecksView checks={checks} onAddCheck={onAddCheck} onUpdateStatus={onUpdateCheckStatus} />
      )}
    </div>
  );
};
