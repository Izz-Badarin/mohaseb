import React, { useState, useEffect } from 'react';
import {
  DailySale,
  ExpenseRecord,
  Invoice,
  JournalEntry,
  Partner,
  PartnerMovement,
  TechnicianPayroll,
} from '../types';
import { ReportsView } from './ReportsView';
import { PartnersView } from './PartnersView';
import { PieChart, Users } from 'lucide-react';

export type ReportsSubTab = 'reports' | 'partners';

interface ReportsPartnersHubViewProps {
  invoices: Invoice[];
  expenses: ExpenseRecord[];
  dailySales: DailySale[];
  payrolls: TechnicianPayroll[];
  partners: Partner[];
  partnerMovements?: PartnerMovement[];
  journalEntries: JournalEntry[];
  onAddPartner: (partner: Partner) => void;
  onUpdatePartner: (partner: Partner) => void;
  onDeletePartner?: (partnerId: string) => void;
  onAddPartnerMovement?: (movement: PartnerMovement) => void;
  onDeletePartnerMovement?: (movementId: string) => void;
  initialSubTab?: ReportsSubTab;
  navNonce?: number;
}

export const ReportsPartnersHubView: React.FC<ReportsPartnersHubViewProps> = ({
  invoices,
  expenses,
  dailySales,
  payrolls,
  partners,
  partnerMovements = [],
  journalEntries,
  onAddPartner,
  onUpdatePartner,
  onDeletePartner,
  onAddPartnerMovement,
  onDeletePartnerMovement,
  initialSubTab = 'reports',
  navNonce = 0,
}) => {
  const [subTab, setSubTab] = useState<ReportsSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, navNonce]);

  const totalNetProfit =
    dailySales.reduce((sum, s) => sum + s.amount, 0) -
    (expenses.reduce((sum, e) => sum + e.amount, 0) +
      payrolls.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0));

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap gap-2 bg-slate-900/90 p-2 rounded-2xl border border-slate-800 shadow-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('reports')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            subTab === 'reports'
              ? 'bg-amber-500 text-slate-950 shadow-md'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <PieChart className="w-4 h-4" />
          التقارير المالية وتصدير البيانات
        </button>
        <button
          type="button"
          onClick={() => setSubTab('partners')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            subTab === 'partners'
              ? 'bg-amber-500 text-slate-950 shadow-md'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          الشركاء وسجل السحب والدفع ({partners.length})
        </button>
      </div>

      {subTab === 'reports' ? (
        <ReportsView
          invoices={invoices}
          expenses={expenses}
          dailySales={dailySales}
          payrolls={payrolls}
          partners={partners}
          journalEntries={journalEntries}
        />
      ) : (
        <PartnersView
          partners={partners}
          partnerMovements={partnerMovements}
          expenses={expenses}
          dailySales={dailySales}
          payrolls={payrolls}
          onAddPartner={onAddPartner}
          onUpdatePartner={onUpdatePartner}
          onDeletePartner={onDeletePartner}
          onAddPartnerMovement={onAddPartnerMovement}
          onDeletePartnerMovement={onDeletePartnerMovement}
          totalNetProfit={totalNetProfit}
        />
      )}
    </div>
  );
};
