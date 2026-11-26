import React from 'react';
import { Project, Product, Invoice } from '../types';
import { TrendingUp, FolderKanban, PackageOpen, Wallet, ArrowUpRight, Clock, MapPin, AlertTriangle, Users, Truck, ShoppingCart, ReceiptText, Wrench, UserCheck, PieChart, CreditCard, Coins, Sun, FileText, Calculator } from 'lucide-react';

interface DashboardViewProps {
  projects: Project[];
  products: Product[];
  invoices: Invoice[];
  onNavigateTab: (tab: any) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ projects, products, invoices, onNavigateTab }) => {
  const totalRevenue = invoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + i.totalAmount, 0);
  const activeProjectsCount = projects.filter(p => p.status === 'active' || p.status === 'survey').length;
  const lowStockItems = products.filter(p => p.stockQty <= p.minLimit);
  const unpaidInvoicesTotal = invoices.filter(i => i.status !== 'paid').reduce((sum, i) => sum + i.totalAmount, 0);

  const sections = [
    { id: 'projects', label: 'إدارة المشاريع والمواقع', desc: 'تتبع حالة التركيب والمواد والأرباح', icon: FolderKanban, color: 'from-blue-500/20 to-blue-600/10 text-blue-400 border-blue-500/30' },
    { id: 'inventory', label: 'المستودع والمخزون والسيريال', desc: 'الألواح، الإنفرترات، وتتبع الضمان', icon: PackageOpen, color: 'from-amber-500/20 to-amber-600/10 text-amber-400 border-amber-500/30' },
    { id: 'solar-systems', label: 'أنظمة الطاقة والأسعار', desc: 'باقات الأنظمة مع الطباعة والـ PDF', icon: Sun, color: 'from-yellow-500/20 to-yellow-600/10 text-yellow-400 border-yellow-500/30' },
    { id: 'quote-builder', label: 'منشئ عروض الأسعار التفاعلي', desc: 'إصدار عروض أسعار رسمية للعملاء', icon: FileText, color: 'from-emerald-500/20 to-emerald-600/10 text-emerald-400 border-emerald-500/30' },
    { id: 'clients', label: 'إدارة الزبائن والديون (AR)', desc: 'تتبّع أرصدة وحسابات العملاء', icon: Users, color: 'from-purple-500/20 to-purple-600/10 text-purple-400 border-purple-500/30' },
    { id: 'suppliers', label: 'إدارة الموردين والديون (AP)', desc: 'ذمم الموردين والمعاملات الدولية', icon: Truck, color: 'from-cyan-500/20 to-cyan-600/10 text-cyan-400 border-cyan-500/30' },
    { id: 'daily-sales', label: 'دفتر المبيعات اليومي', desc: 'سجل مبيعات الشركة والضرائب', icon: ShoppingCart, color: 'from-rose-500/20 to-rose-600/10 text-rose-400 border-rose-500/30' },
    { id: 'checks', label: 'إدارة الشيكات البنكية', desc: 'الشيكات الواردة والصادرة والتحصيل', icon: CreditCard, color: 'from-indigo-500/20 to-indigo-600/10 text-indigo-400 border-indigo-500/30' },
    { id: 'currencies', label: 'إدارة العملات وأسعار الصرف', desc: 'تحديد أسعار الصرف المتعددة', icon: Coins, color: 'from-teal-500/20 to-teal-600/10 text-teal-400 border-teal-500/30' },
    { id: 'expenses', label: 'دفتر المصاريف اليومية', desc: 'نقل، وقود، ومصاريف تشغيلية', icon: ReceiptText, color: 'from-pink-500/20 to-pink-600/10 text-pink-400 border-pink-500/30' },
    { id: 'maintenance', label: 'الصيانة ودعم الأعطال', desc: 'تذاكر الصيانة وزيارات الضمان', icon: Wrench, color: 'from-orange-500/20 to-orange-600/10 text-orange-400 border-orange-500/30' },
    { id: 'payroll', label: 'أجور الفنيين والتركيب', desc: 'أتعاب التركيب ومقاولين الباطن', icon: UserCheck, color: 'from-violet-500/20 to-violet-600/10 text-violet-400 border-violet-500/30' },
    { id: 'reports', label: 'التقارير المالية والأرباح', desc: 'رسوم بيانية P&L وتدفقات نقدية', icon: PieChart, color: 'from-emerald-500/20 to-emerald-600/10 text-emerald-400 border-emerald-500/30' },
    { id: 'calculator', label: 'الحاسبة الهندسية للطاقة', desc: 'حساب القدرة وعدد الألواح', icon: Calculator, color: 'from-amber-500/20 to-amber-600/10 text-amber-400 border-amber-500/30' },
  ];

  return (
    <div className="space-y-8">
      
      {/* Modern Hero Banner with glowing visual effects */}
      <div className="relative bg-gradient-to-tr from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-8 border border-amber-500/30 shadow-2xl overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none animate-pulse"></div>
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 space-y-4 max-w-2xl text-right">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 text-amber-400 text-xs font-bold border border-amber-500/30 shadow-inner">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
            نظام إدارة شركة الروافد للطاقة الشمسية (ERP Pro)
          </div>
          <h2 className="text-3xl md:text-4xl font-black text-white leading-tight">
            لوحة القيادة المركزية والمحور الإداري الذكي
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            منظومة متكاملة لإدارة المشاريع الشمسية، المستودعات، الأرقام التسلسلية، الحسابات المالية، والمبيعات بمرونة وكفاءة عالية.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => onNavigateTab('quote-builder')}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/25 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
            >
              <ArrowUpRight className="w-4 h-4" />
              إنشاء عرض سعر جديد
            </button>
            <button
              onClick={() => onNavigateTab('reports')}
              className="px-5 py-3 rounded-xl bg-slate-800/90 text-amber-400 border border-slate-700 font-semibold text-sm hover:bg-slate-700 transition flex items-center gap-2"
            >
              <PieChart className="w-4 h-4" />
              عرض التقارير والرسوم البيانية
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">إجمالي الإيرادات المحصلة</p>
            <h3 className="text-2xl font-black text-white font-mono">${totalRevenue.toLocaleString()}</h3>
            <span className="text-xs text-emerald-400 font-medium flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> +18% نمو المبيعات
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-lg">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">المشاريع القائمة والنشطة</p>
            <h3 className="text-2xl font-black text-white font-mono">{activeProjectsCount} مشاريع</h3>
            <span className="text-xs text-amber-400 font-medium flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> قيد التنفيذ والتركيب
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shadow-lg">
            <FolderKanban className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">مستحقات غير محصلة (الذمم)</p>
            <h3 className="text-2xl font-black text-white font-mono">${unpaidInvoicesTotal.toLocaleString()}</h3>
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
              <AlertTriangle className="w-3.5 h-3.5" /> تتطلب إعادة طلب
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
