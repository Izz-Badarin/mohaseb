import React, { useState, useEffect } from 'react';
import { Currency, ExpenseRecord, JournalEntry, Partner, TechnicianPayroll } from '../types';
import { FinancialsView } from './FinancialsView';
import { DailyExpensesView } from './DailyExpensesView';
import { PayrollView } from './PayrollView';
import { CurrenciesView } from './CurrenciesView';
import { Landmark, ReceiptText, UserCheck, Coins } from 'lucide-react';

export type AccountingSubTab = 'ledger' | 'expenses' | 'payroll' | 'currencies';

interface AccountingHubViewProps {
  journalEntries: JournalEntry[];
  expenses: ExpenseRecord[];
  payrolls: TechnicianPayroll[];
  currencies: Currency[];
  partners?: Partner[];
  onAddJournalEntry: (entry: JournalEntry) => void;
  onAddExpense: (exp: ExpenseRecord) => void;
  onAddPayroll: (pay: TechnicianPayroll) => void;
  onTogglePayrollStatus: (id: string) => void;
  onAddCurrency: (cur: Currency) => void;
  onUpdateCurrency: (cur: Currency) => void;
  initialSubTab?: AccountingSubTab;
}

export const AccountingHubView: React.FC<AccountingHubViewProps> = ({
  journalEntries,
  expenses,
  payrolls,
  currencies,
  partners = [],
  onAddJournalEntry,
  onAddExpense,
  onAddPayroll,
  onTogglePayrollStatus,
  onAddCurrency,
  onUpdateCurrency,
  initialSubTab = 'ledger',
}) => {
  const [subTab, setSubTab] = useState<AccountingSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const tabs: { id: AccountingSubTab; label: string; count?: number; icon: React.FC<{ className?: string }> }[] = [
    { id: 'ledger', label: 'قيود اليومية وشجرة الحسابات', count: journalEntries.length, icon: Landmark },
    { id: 'expenses', label: 'دفتر المصاريف اليومية', count: expenses.length, icon: ReceiptText },
    { id: 'payroll', label: 'أجور الفنيين والتركيب', count: payrolls.length, icon: UserCheck },
    { id: 'currencies', label: 'العملات وأسعار الصرف', count: currencies.length, icon: Coins },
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
              {t.count !== undefined && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                    active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-amber-400'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {subTab === 'ledger' && (
        <FinancialsView journalEntries={journalEntries} onAddJournalEntry={onAddJournalEntry} />
      )}
      {subTab === 'expenses' && (
        <DailyExpensesView expenses={expenses} partners={partners} onAddExpense={onAddExpense} />
      )}
      {subTab === 'payroll' && (
        <PayrollView payrolls={payrolls} onAddPayroll={onAddPayroll} onToggleStatus={onTogglePayrollStatus} />
      )}
      {subTab === 'currencies' && (
        <CurrenciesView currencies={currencies} onAddCurrency={onAddCurrency} onUpdateCurrency={onUpdateCurrency} />
      )}
    </div>
  );
};
