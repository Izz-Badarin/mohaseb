import React, { useState, useMemo } from 'react';
import { Invoice, ExpenseRecord, DailySale, TechnicianPayroll, Partner, JournalEntry } from '../types';
import {
  TrendingUp,
  Landmark,
  ArrowUpRight,
  ArrowDownLeft,
  PieChart as PieIcon,
  UserCheck,
  Users,
  Printer,
  Download,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  BookOpen,
  Calendar,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, CartesianGrid } from 'recharts';
import { exportFinancialCsv, exportFinancialXlsx, ExportScope } from '../utils/financialExport';
import { useAppSettings } from '../contexts/SettingsContext';

interface ReportsViewProps {
  invoices: Invoice[];
  expenses: ExpenseRecord[];
  dailySales: DailySale[];
  payrolls: TechnicianPayroll[];
  partners?: Partner[];
  journalEntries?: JournalEntry[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  invoices,
  expenses,
  dailySales,
  payrolls,
  partners = [],
  journalEntries = [],
}) => {
  const { settings, formatMoney, convertFromIls, currencySymbol } = useAppSettings();
  const [exportScope, setExportScope] = useState<ExportScope>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const isWithinDateRange = (dateStr: string) => {
    if (!dateStr) return true;
    if (startDate && dateStr < startDate) return false;
    if (endDate && dateStr > endDate) return false;
    return true;
  };

  const filteredJournalEntries = useMemo(
    () => journalEntries.filter((j) => isWithinDateRange(j.date)),
    [journalEntries, startDate, endDate]
  );

  const filteredInvoices = useMemo(
    () => invoices.filter((i) => isWithinDateRange(i.issueDate)),
    [invoices, startDate, endDate]
  );

  const filteredDailySales = useMemo(
    () => dailySales.filter((s) => isWithinDateRange(s.date)),
    [dailySales, startDate, endDate]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => isWithinDateRange(e.date)),
    [expenses, startDate, endDate]
  );

  const filteredPayrolls = useMemo(
    () => payrolls.filter((p) => isWithinDateRange(p.date)),
    [payrolls, startDate, endDate]
  );

  const totalRevenue = filteredDailySales.reduce((sum, s) => sum + s.amount, 0);
  const totalExpenses = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalPayrolls = filteredPayrolls.filter(p => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
  const netProfit = totalRevenue - (totalExpenses + totalPayrolls);
  const totalJournalVolume = filteredJournalEntries.reduce((sum, j) => sum + j.amount, 0);

  // Monthly Sales Chart Data
  const monthlySalesData = [
    { month: 'أكتوبر', sales: 18500 },
    { month: 'نوفمبر', sales: 24000 },
    { month: 'ديسمبر', sales: 31200 },
    { month: 'يناير', sales: 29000 },
    { month: 'فبراير', sales: totalRevenue || 38400 },
  ];

  // Expense Distribution Chart Data by category
  const expenseCategories: Record<string, number> = {};
  filteredExpenses.forEach(e => {
    expenseCategories[e.category] = (expenseCategories[e.category] || 0) + e.amount;
  });

  const pieData = Object.keys(expenseCategories).length > 0 ? Object.keys(expenseCategories).map(cat => ({
    name: cat === 'transport' ? 'نقل وشحن' : cat === 'fuel' ? 'وقود' : cat === 'office' ? 'مكتبية' : 'أخرى',
    value: expenseCategories[cat]
  })) : [
    { name: 'نقل وشحن', value: 350 },
    { name: 'وقود وسيارات', value: 150 },
    { name: 'أدوات ومعدات', value: 800 }
  ];

  const COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];

  const handlePrintReport = () => {
    window.print();
  };

  const handleExport = (format: 'csv' | 'xlsx') => {
    const payload = {
      journalEntries: filteredJournalEntries,
      invoices: filteredInvoices,
      expenses: filteredExpenses,
      dailySales: filteredDailySales,
      payrolls: filteredPayrolls,
      partners,
    };

    const filename =
      format === 'csv'
        ? exportFinancialCsv(payload, exportScope, settings)
        : exportFinancialXlsx(payload, exportScope, settings);

    setExportFeedback(`تم تصدير الملف (${filename}) بنجاح.`);
    setTimeout(() => {
      setExportFeedback((prev) => (prev && prev.includes(filename) ? null : prev));
    }, 5000);
  };

  const hasDateFilter = Boolean(startDate || endDate);

  return (
    <div className="space-y-6">
      
      {/* Header & Export Toolbar */}
      <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Landmark className="w-6 h-6 text-amber-400" />
              التقارير المالية ونظام توزيع الأرباح والخسائر (P&L & Partner Distribution)
            </h2>
            <p className="text-xs text-slate-400 mt-1">تقرير مالي متكامل مع توزيع صافي الأرباح على الشركاء وقيود اليومية وتصدير السجلات.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <button
              onClick={() => handleExport('xlsx')}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-emerald-600/20"
            >
              <FileSpreadsheet className="w-4 h-4" />
              تصدير Excel (.xlsx)
            </button>
            <button
              onClick={() => handleExport('csv')}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-amber-500/20"
            >
              <Download className="w-4 h-4" />
              تصدير CSV (.csv)
            </button>
            <button
              onClick={handlePrintReport}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 text-xs font-bold transition flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              طباعة التقرير المالي
            </button>
          </div>
        </div>

        {/* Export Scope & Date Filter Controls */}
        <div className="pt-4 border-t border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-semibold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-amber-400" />
              نطاق التصدير:
            </span>
            <select
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value as ExportScope)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
            >
              <option value="all">كامل البيانات المالية (الملخص + قيود اليومية + الفواتير والمبيعات والمصاريف)</option>
              <option value="journal">قيود اليومية المحاسبية فقط ({filteredJournalEntries.length} قيد)</option>
              <option value="summary">التقرير الملخص وتوزيع أرباح الشركاء</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-semibold flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-amber-400" />
              الفترة:
            </span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="من تاريخ"
              className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-amber-500"
            />
            <span className="text-slate-500">إلى</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="إلى تاريخ"
              className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-amber-500"
            />
            {hasDateFilter && (
              <button
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium transition"
              >
                عرض الكل
              </button>
            )}
          </div>
        </div>

        {/* Export Feedback Banner */}
        {exportFeedback && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold no-print">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{exportFeedback}</span>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">إجمالي الإيرادات (المبيعات)</p>
          <h3 className="text-2xl font-black text-emerald-400 font-mono">{formatMoney(totalRevenue)}</h3>
          <span className="text-[11px] text-emerald-500 flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" /> تدفقات داخلة معتمدة
          </span>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">إجمالي المصاريف التشغيلية</p>
          <h3 className="text-2xl font-black text-red-400 font-mono">{formatMoney(totalExpenses)}</h3>
          <span className="text-[11px] text-red-400 flex items-center gap-1">
            <ArrowDownLeft className="w-3.5 h-3.5" /> مصاريف يومية ونقل
          </span>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">إجمالي أجور الفنيين والمقاولين</p>
          <h3 className="text-2xl font-black text-purple-400 font-mono">{formatMoney(totalPayrolls)}</h3>
          <span className="text-[11px] text-purple-400 flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5" /> أجور مشاريع مسددة
          </span>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-amber-500/35 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">صافي الربح التشغيلي الإجمالي (Net Profit)</p>
          <h3 className="text-2xl font-black text-amber-400 font-mono">{formatMoney(netProfit)}</h3>
          <span className="text-[11px] text-amber-400 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> قابل للتوزيع على الشركاء
          </span>
        </div>
      </div>

      {/* Partners Profit Distribution Section */}
      <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-400" />
              لوحة توزيع أرباح الشركاء المستقلة (Partner P&L Distribution Dashboard)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">توزيع صافي أرباح الشركة ({formatMoney(netProfit)}) على الشركاء حسب النسبة ورأس المال المستثمر.</p>
          </div>
          <span className="text-xs px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold font-mono">
            إجمالي الحصص: {partners.reduce((sum, p) => sum + p.sharePercentage, 0)}%
          </span>
        </div>

        {/* Individual Partner Profit Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {partners.map(partner => {
            const partnerProfit = Math.round((netProfit * partner.sharePercentage) / 100);
            const totalPartnerEquity = partner.investedCapital + partnerProfit;
            const roi = partner.investedCapital > 0 ? ((partnerProfit / partner.investedCapital) * 100).toFixed(1) : '0';

            return (
              <div key={partner.id} className="bg-slate-950/80 rounded-xl p-5 border border-slate-800 space-y-3 relative overflow-hidden group hover:border-amber-500/50 transition">
                <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-bl-full pointer-events-none group-hover:bg-amber-500/10 transition"></div>
                <div className="flex items-center justify-between">
                  <span className="text-xs px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                    حصة {partner.sharePercentage}%
                  </span>
                  <span className="text-[11px] text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    عائد ROI: +{roi}%
                  </span>
                </div>
                <div>
                  <h4 className="font-bold text-white text-base">{partner.name}</h4>
                  <p className="text-[11px] text-slate-400">{partner.notes || 'شريك مساهم'}</p>
                </div>
                <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-xs font-mono">
                  <div className="flex justify-between text-slate-300">
                    <span>رأس المال المستثمر:</span>
                    <span>{formatMoney(partner.investedCapital)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-400 font-bold">
                    <span>صافي حصة الربح:</span>
                    <span>+{formatMoney(partnerProfit)}</span>
                  </div>
                  <div className="flex justify-between text-amber-400 font-bold pt-1 border-t border-slate-900">
                    <span>إجمالي حقوق الملكية:</span>
                    <span>{formatMoney(totalPartnerEquity)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Detailed P&L Distribution Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase border-b border-slate-800">
              <tr>
                <th className="p-3">اسم الشريك</th>
                <th className="p-3">رقم التواصل</th>
                <th className="p-3">نسبة الحصة</th>
                <th className="p-3">رأس المال المستثمر</th>
                <th className="p-3 text-emerald-400">حصة الأرباح الصافية</th>
                <th className="p-3 text-amber-400">إجمالي الحساب (رأس المال + الأرباح)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {partners.map(partner => {
                const partnerProfit = Math.round((netProfit * partner.sharePercentage) / 100);
                const totalPartnerEquity = partner.investedCapital + partnerProfit;
                return (
                  <tr key={partner.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-bold text-white">{partner.name}</td>
                    <td className="p-3 font-mono text-slate-400">{partner.phone}</td>
                    <td className="p-3 font-mono font-bold text-amber-400">{partner.sharePercentage}%</td>
                    <td className="p-3 font-mono">{formatMoney(partner.investedCapital)}</td>
                    <td className="p-3 font-mono font-bold text-emerald-400">+{formatMoney(partnerProfit)}</td>
                    <td className="p-3 font-mono font-bold text-amber-400">{formatMoney(totalPartnerEquity)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Recharts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Monthly Sales Bar Chart */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-amber-400" /> حجم المبيعات الشهرية (Monthly Sales Volume)
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySalesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', color: '#fff' }}
                  formatter={(value: any) => [formatMoney(Number(value) || 0), 'المبيعات']}
                />
                <Bar dataKey="sales" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expense Distribution Pie Chart */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <PieIcon className="w-5 h-5 text-amber-400" /> توزيع المصاريف التشغيلية (Expense Distribution)
          </h3>
          <div className="h-72 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  dataKey="value"
                  label={({ name, percent }: { name?: string; percent?: number }) => `${name || ''} (${((percent || 0) * 100).toFixed(0)}%)`}
                  labelLine={false}
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', color: '#fff' }}
                  formatter={(value: any) => [formatMoney(Number(value) || 0), 'المبلغ']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* Journal Entries Summary Section */}
      <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-400" />
              سجل قيود اليومية المشمول بالتصدير (Journal Entries Ledger)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              إجمالي {filteredJournalEntries.length} قيد محاسبي بقيمة إجمالية {formatMoney(totalJournalVolume)} جاهزة للتصدير.
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            <button
              onClick={() => {
                const payload = {
                  journalEntries: filteredJournalEntries,
                  invoices: filteredInvoices,
                  expenses: filteredExpenses,
                  dailySales: filteredDailySales,
                  payrolls: filteredPayrolls,
                  partners,
                };
                const filename = exportFinancialXlsx(payload, 'journal', settings);
                setExportFeedback(`تم تصدير قيود اليومية (${filename}) بنجاح.`);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold transition flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              تصدير القيود Excel
            </button>
            <button
              onClick={() => {
                const payload = {
                  journalEntries: filteredJournalEntries,
                  invoices: filteredInvoices,
                  expenses: filteredExpenses,
                  dailySales: filteredDailySales,
                  payrolls: filteredPayrolls,
                  partners,
                };
                const filename = exportFinancialCsv(payload, 'journal', settings);
                setExportFeedback(`تم تصدير قيود اليومية (${filename}) بنجاح.`);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 text-[11px] font-bold transition flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              تصدير القيود CSV
            </button>
          </div>
        </div>

        {filteredJournalEntries.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            لا توجد قيود يومية مطابقة لنطاق التاريخ المحدد.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-950 text-slate-400 uppercase border-b border-slate-800">
                <tr>
                  <th className="p-3">التاريخ</th>
                  <th className="p-3">البيان (الوصف)</th>
                  <th className="p-3 text-emerald-400">الحساب المدين (Debit)</th>
                  <th className="p-3 text-purple-400">الحساب الدائن (Credit)</th>
                  <th className="p-3 text-amber-400">المبلغ ({currencySymbol})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {filteredJournalEntries.map((je) => (
                  <tr key={je.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-mono text-slate-400 whitespace-nowrap">{je.date}</td>
                    <td className="p-3 font-semibold text-white">{je.description}</td>
                    <td className="p-3 text-emerald-400">{je.debitAccount}</td>
                    <td className="p-3 text-purple-400">{je.creditAccount}</td>
                    <td className="p-3 font-mono font-bold text-amber-400">{formatMoney(je.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
};
