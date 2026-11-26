import React from 'react';
import { Invoice, ExpenseRecord, DailySale, TechnicianPayroll, Partner } from '../types';
import { TrendingUp, Landmark, DollarSign, ArrowUpRight, ArrowDownLeft, PieChart as PieIcon, ShieldCheck, UserCheck, Users, Printer } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, CartesianGrid } from 'recharts';

interface ReportsViewProps {
  invoices: Invoice[];
  expenses: ExpenseRecord[];
  dailySales: DailySale[];
  payrolls: TechnicianPayroll[];
  partners?: Partner[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({ invoices, expenses, dailySales, payrolls, partners = [] }) => {
  const totalRevenue = dailySales.reduce((sum, s) => sum + s.amount, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalPayrolls = payrolls.filter(p => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
  const netProfit = totalRevenue - (totalExpenses + totalPayrolls);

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
  expenses.forEach(e => {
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

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Landmark className="w-6 h-6 text-amber-400" />
            التقارير المالية ونظام توزيع الأرباح والخسائر (P&L & Partner Distribution)
          </h2>
          <p className="text-xs text-slate-400 mt-1">تقرير مالي متكامل مع توزيع صافي الأرباح على الشركاء بناءً على الحصص النسبية ورسوم بيانية تفاعلية.</p>
        </div>
        <button
          onClick={handlePrintReport}
          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 text-xs font-bold transition flex items-center gap-2"
        >
          <Printer className="w-4 h-4" />
          طباعة التقرير المالي
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">إجمالي الإيرادات (المبيعات)</p>
          <h3 className="text-2xl font-black text-emerald-400 font-mono">${totalRevenue.toLocaleString()}</h3>
          <span className="text-[11px] text-emerald-500 flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" /> تدفقات داخلة معتمدة
          </span>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">إجمالي المصاريف التشغيلية</p>
          <h3 className="text-2xl font-black text-red-400 font-mono">${totalExpenses.toLocaleString()}</h3>
          <span className="text-[11px] text-red-400 flex items-center gap-1">
            <ArrowDownLeft className="w-3.5 h-3.5" /> مصاريف يومية ونقل
          </span>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">إجمالي أجور الفنيين والمقاولين</p>
          <h3 className="text-2xl font-black text-purple-400 font-mono">${totalPayrolls.toLocaleString()}</h3>
          <span className="text-[11px] text-purple-400 flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5" /> أجور مشاريع مسددة
          </span>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-amber-500/35 shadow-lg space-y-1">
          <p className="text-xs text-slate-400">صافي الربح التشغيلي الإجمالي (Net Profit)</p>
          <h3 className="text-2xl font-black text-amber-400 font-mono">${netProfit.toLocaleString()}</h3>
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
            <p className="text-xs text-slate-400 mt-0.5">توزيع صافي أرباح الشركة (${netProfit.toLocaleString()}) على الشركاء حسب النسبة ورأس المال المستثمر.</p>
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
                    <span>${partner.investedCapital.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-emerald-400 font-bold">
                    <span>صافي حصة الربح:</span>
                    <span>+${partnerProfit.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-amber-400 font-bold pt-1 border-t border-slate-900">
                    <span>إجمالي حقوق الملكية:</span>
                    <span>${totalPartnerEquity.toLocaleString()}</span>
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
                    <td className="p-3 font-mono">${partner.investedCapital.toLocaleString()}</td>
                    <td className="p-3 font-mono font-bold text-emerald-400">+${partnerProfit.toLocaleString()}</td>
                    <td className="p-3 font-mono font-bold text-amber-400">${totalPartnerEquity.toLocaleString()}</td>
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
                  formatter={(value: any) => [`$${value}`, 'المبيعات']}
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
                  formatter={(value: any) => [`$${value}`, 'المبلغ']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

    </div>
  );
};
