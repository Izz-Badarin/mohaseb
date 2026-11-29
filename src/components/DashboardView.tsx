import React from 'react';
import { Project, Product, Invoice, Partner, PartnerMovement, ExpenseRecord, DailySale } from '../types';
import {
  TrendingUp,
  FolderKanban,
  PackageOpen,
  Wallet,
  ArrowUpRight,
  Clock,
  AlertTriangle,
  Users,
  ShoppingCart,
  Wrench,
  PieChart,
  Sun,
  FileSignature,
  Landmark,
  Settings,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface DashboardViewProps {
  projects: Project[];
  products: Product[];
  invoices: Invoice[];
  partners?: Partner[];
  partnerMovements?: PartnerMovement[];
  expenses?: ExpenseRecord[];
  dailySales?: DailySale[];
  onNavigateTab: (tab: any) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  products,
  invoices,
  partners = [],
  partnerMovements = [],
  expenses = [],
  dailySales = [],
  onNavigateTab,
}) => {
  const { settings, formatMoney } = useAppSettings();

  const totalRevenue = invoices.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.totalAmount, 0);
  const activeProjectsCount = projects.filter((p) => p.status === 'active' || p.status === 'survey').length;
  const lowStockItems = products.filter((p) => p.stockQty <= p.minLimit);
  const unpaidInvoicesTotal = invoices.filter((i) => i.status !== 'paid').reduce((sum, i) => sum + i.totalAmount, 0);

  const totalCapital = partners.reduce((s, p) => s + p.investedCapital, 0);
  const totalSalesCash = dailySales.filter((s) => s.status !== 'unpaid').reduce((s, x) => s + x.amount, 0);
  const totalOutExpenses = expenses.filter((e) => e.paidSource !== 'partner').reduce((s, e) => s + e.amount, 0);
  const totalWithdrawals = partnerMovements
    .filter((m) => m.type === 'withdrawal' || m.type === 'profit_payout' || m.type === 'reimbursement')
    .reduce((s, m) => s + m.amount, 0);
  const safeCashEstimate = totalCapital + totalSalesCash - totalOutExpenses - totalWithdrawals;

  const sections = [
    {
      id: 'contracts',
      label: 'العقود وعروض الأسعار والموردين',
      desc: 'بطاقات أسئلة بناء النظام، حفظ العقود تلقائياً، عروض الأسعار، والموردين وبضائعهم (شيك/كاش)',
      icon: FileSignature,
      color: 'from-orange-500/25 to-amber-600/10 text-orange-400 border-orange-500/40',
    },
    {
      id: 'projects',
      label: 'إدارة المشاريع والمواقع',
      desc: 'تتبع حالة التركيب والمواد والدفعات والأرباح',
      icon: FolderKanban,
      color: 'from-blue-500/20 to-blue-600/10 text-blue-400 border-blue-500/30',
    },
    {
      id: 'inventory',
      label: 'المستودع والمخزون والصور الذكية',
      desc: `كتالوج شامل (${products.length} صنف) بالصور والأسعار وأرقام الضمان`,
      icon: PackageOpen,
      color: 'from-amber-500/20 to-amber-600/10 text-amber-400 border-amber-500/30',
    },
    {
      id: 'clients',
      label: 'إدارة الزبائن والديون (AR)',
      desc: 'تتبّع أرصدة وحسابات العملاء والفواتير',
      icon: Users,
      color: 'from-purple-500/20 to-purple-600/10 text-purple-400 border-purple-500/30',
    },
    {
      id: 'sales',
      label: 'المبيعات والفواتير والشيكات',
      desc: 'دفتر المبيعات اليومي، الفواتير الضريبية VAT، والشيكات البنكية',
      icon: ShoppingCart,
      color: 'from-rose-500/20 to-rose-600/10 text-rose-400 border-rose-500/30',
    },
    {
      id: 'financials',
      label: 'المحاسبة والمصاريف والرواتب',
      desc: 'شجرة الحسابات، المصاريف اليومية (مين دفع)، أجور الفنيين، والعملات',
      icon: Landmark,
      color: 'from-cyan-500/20 to-cyan-600/10 text-cyan-400 border-cyan-500/30',
    },
    {
      id: 'solar-systems',
      label: 'الأنظمة الجاهزة وحاسبة الكابلات',
      desc: 'باقات الأنظمة وحاسبة الطاقة والكابلات بدون قيود حد أعلى',
      icon: Sun,
      color: 'from-yellow-500/20 to-yellow-600/10 text-yellow-400 border-yellow-500/30',
    },
    {
      id: 'partners',
      label: 'الشركاء وسجل السحب والدفع',
      desc: 'مين دفع ومين سحب، سلامة رأس المال، وحصص الأرباح',
      icon: PieChart,
      color: 'from-emerald-500/20 to-emerald-600/10 text-emerald-400 border-emerald-500/30',
    },
    {
      id: 'maintenance',
      label: 'الصيانة ودعم الأعطال',
      desc: 'تذاكر الصيانة وزيارات الضمان ومتابعة الأعطال',
      icon: Wrench,
      color: 'from-orange-500/20 to-orange-600/10 text-orange-400 border-orange-500/30',
    },
    {
      id: 'settings',
      label: 'إعدادات النظام والشركة والعملة',
      desc: `معلومات الشركة، العملة الرسمية (${settings.officialCurrency})، والثيم`,
      icon: Settings,
      color: 'from-slate-600/30 to-slate-800/40 text-amber-300 border-slate-600/50',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Modern Hero Banner */}
      <div className="relative bg-gradient-to-tr from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-8 border border-amber-500/30 shadow-2xl overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none animate-pulse"></div>
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 space-y-4 max-w-2xl text-right">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 text-amber-400 text-xs font-bold border border-amber-500/30 shadow-inner">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
            {settings.companyNameAr} — {settings.locationAr} ({settings.agentsAr})
          </div>
          <h2 className="text-3xl md:text-4xl font-black text-white leading-tight">
            لوحة القيادة المركزية ونظام العقود والمحاسبة
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            منظومة متكاملة لإدارة عقود الطاقة الشمسية وطاقة الرياح، المستودع المصوّر، رقابة مسحوبات ومصروفات الشركاء، وحاسبة الكابلات بدون قيود.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => onNavigateTab('contracts')}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#f37021] to-amber-500 text-white font-bold text-sm shadow-lg shadow-orange-500/25 hover:opacity-95 transition flex items-center gap-2"
            >
              <FileSignature className="w-4 h-4" />
              إصدار عقد رسمي A4
            </button>
            <button
              onClick={() => onNavigateTab('partners')}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/25 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
            >
              <ArrowUpRight className="w-4 h-4" />
              حسابات الشركاء والصندوق
            </button>
            <button
              onClick={() => onNavigateTab('settings')}
              className="px-5 py-3 rounded-xl bg-slate-800/90 text-amber-400 border border-slate-700 font-semibold text-sm hover:bg-slate-700 transition flex items-center gap-2"
            >
              <Settings className="w-4 h-4" />
              إعدادات العملة والشركة
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">إجمالي الإيرادات المحصلة</p>
            <h3 className="text-xl font-black text-white font-mono">{formatMoney(totalRevenue)}</h3>
            <span className="text-xs text-emerald-400 font-medium flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> العملة: {settings.officialCurrency}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-lg">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">سلامة الصندوق ورأس المال</p>
            <h3 className="text-xl font-black text-sky-400 font-mono">{formatMoney(safeCashEstimate)}</h3>
            <span className="text-xs text-amber-400 font-medium flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {activeProjectsCount} مشاريع نشطة
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shadow-lg">
            <Landmark className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">مستحقات غير محصلة (الذمم)</p>
            <h3 className="text-xl font-black text-white font-mono">{formatMoney(unpaidInvoicesTotal)}</h3>
            <span className="text-xs text-purple-400 font-medium flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" /> قيد التحصيل
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shadow-lg">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">تنبيهات نقص المخزون</p>
            <h3 className="text-2xl font-black text-white font-mono">{lowStockItems.length} أصناف</h3>
            <span className="text-xs text-red-400 font-medium flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> من أصل {products.length} صنف
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shadow-lg">
            <PackageOpen className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* All Sections Modern Grid Hub */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <span className="w-2.5 h-6 rounded-full bg-amber-500"></span>
            أقسام النظام والخدمات المتاحة
          </h3>
          <span className="text-xs text-slate-400">انقر على أي قسم للانتقال الفوري</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {sections.map((sec) => {
            const Icon = sec.icon;
            return (
              <div
                key={sec.id}
                onClick={() => onNavigateTab(sec.id)}
                className={`bg-gradient-to-b ${sec.color} rounded-2xl p-5 border shadow-xl hover:scale-[1.02] hover:border-amber-400 transition-all cursor-pointer flex flex-col justify-between group relative overflow-hidden`}
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full blur-xl group-hover:scale-150 transition"></div>
                <div className="space-y-3 z-10">
                  <div className="w-11 h-11 rounded-xl bg-slate-900/80 border border-slate-700/50 flex items-center justify-center shadow-md group-hover:bg-amber-500 group-hover:text-slate-950 transition">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-white text-base group-hover:text-amber-300 transition">{sec.label}</h4>
                    <p className="text-xs text-slate-300/80 mt-1 leading-relaxed">{sec.desc}</p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-semibold text-amber-400 group-hover:translate-x-1 transition-transform">
                  <span>فتح القسم</span>
                  <span>←</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
