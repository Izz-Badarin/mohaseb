import React from 'react';
import {
  Project,
  Product,
  Invoice,
  Partner,
  PartnerMovement,
  ExpenseRecord,
  DailySale,
  Client,
  Supplier,
  CheckRecord,
  MaintenanceTicket,
  TechnicianPayroll,
  SavedContract,
  DailyGoal,
} from '../types';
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
  Truck,
  CreditCard,
  BarChart3,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAppSettings } from '../contexts/SettingsContext';
import { RawafidLogo } from './RawafidLogo';
import { DashboardCalendar } from './DashboardCalendar';
import { DailyGoalsTracker } from './DailyGoalsTracker';

interface DashboardViewProps {
  projects: Project[];
  products: Product[];
  invoices: Invoice[];
  clients?: Client[];
  suppliers?: Supplier[];
  checks?: CheckRecord[];
  tickets?: MaintenanceTicket[];
  payrolls?: TechnicianPayroll[];
  partners?: Partner[];
  partnerMovements?: PartnerMovement[];
  expenses?: ExpenseRecord[];
  dailySales?: DailySale[];
  savedContracts?: SavedContract[];
  dailyGoals?: DailyGoal[];
  onAddDailyGoal?: (goal: Omit<DailyGoal, 'id'>) => void;
  onToggleDailyGoalStatus?: (id: string) => void;
  onDeleteDailyGoal?: (id: string) => void;
  onNavigateTab: (tab: any) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  products,
  invoices,
  clients = [],
  suppliers = [],
  checks = [],
  tickets = [],
  payrolls = [],
  partners = [],
  partnerMovements = [],
  expenses = [],
  dailySales = [],
  savedContracts = [],
  dailyGoals = [],
  onAddDailyGoal,
  onToggleDailyGoalStatus,
  onDeleteDailyGoal,
  onNavigateTab,
}) => {
  const { settings, formatMoney } = useAppSettings();

  // Deduplicate invoices that already share an invoiceNumber with dailySales
  const saleInvoiceNumbers = new Set(
    dailySales.map((s) => s.invoiceNumber.trim().toLowerCase()).filter(Boolean)
  );
  const nonDupInvoices = invoices.filter(
    (inv) => !saleInvoiceNumbers.has(inv.invoiceNumber.trim().toLowerCase())
  );

  const totalSalesVolume =
    dailySales.reduce((sum, s) => sum + s.amount, 0) +
    nonDupInvoices.reduce((sum, i) => sum + i.totalAmount, 0);

  const collectedFromDailySales = dailySales
    .filter((s) => s.status !== 'unpaid')
    .reduce((sum, s) => sum + s.amount, 0);
  const collectedFromInvoices = nonDupInvoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.totalAmount, 0);
  const totalCollectedRevenue = collectedFromDailySales + collectedFromInvoices;

  const activeProjects = projects.filter((p) => p.status === 'active' || p.status === 'survey');
  const activeProjectsCount = activeProjects.length;
  const lowStockItems = products.filter((p) => p.stockQty <= p.minLimit);
  const inventoryTotalCost = products.reduce((sum, p) => sum + p.costPrice * p.stockQty, 0);
  const inventoryTotalSellingValue = products.reduce((sum, p) => sum + p.sellingPrice * p.stockQty, 0);
  const totalInventoryUnits = products.reduce((sum, p) => sum + p.stockQty, 0);

  // Current Month Total Revenue (deduplicated across dailySales & invoices)
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthLabel = new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' }).format(now);
  const monthDailySales = dailySales.filter((s) => (s.date || '').startsWith(currentMonthKey));
  const monthNonDupInvoices = nonDupInvoices.filter((inv) => (inv.issueDate || '').startsWith(currentMonthKey));
  const currentMonthRevenue =
    monthDailySales.reduce((sum, s) => sum + s.amount, 0) +
    monthNonDupInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
  const currentMonthCollected =
    monthDailySales.filter((s) => s.status !== 'unpaid').reduce((sum, s) => sum + s.amount, 0) +
    monthNonDupInvoices.filter((inv) => inv.status === 'paid').reduce((sum, inv) => sum + inv.totalAmount, 0);
  const currentMonthEntriesCount = monthDailySales.length + monthNonDupInvoices.length;

  // Client Receivables (AR) & Supplier Payables (AP)
  const clientReceivables =
    clients.length > 0
      ? clients.reduce((sum, c) => sum + Math.max(0, c.balance), 0)
      : invoices.filter((i) => i.status !== 'paid').reduce((sum, i) => sum + i.totalAmount, 0);
  const debtorsCount = clients.filter((c) => c.balance > 0).length;

  const supplierPayables = suppliers.reduce((sum, s) => sum + Math.max(0, s.balance), 0);
  const activeSuppliersOwedCount = suppliers.filter((s) => s.balance > 0).length;

  // Pending Checks
  const pendingIncomingChecks = checks.filter((c) => c.type === 'incoming' && c.status === 'pending');
  const pendingOutgoingChecks = checks.filter((c) => c.type === 'outgoing' && c.status === 'pending');
  const pendingIncomingTotal = pendingIncomingChecks.reduce((s, c) => s + c.amount, 0);
  const pendingOutgoingTotal = pendingOutgoingChecks.reduce((s, c) => s + c.amount, 0);

  // Maintenance & Payrolls
  const openTickets = tickets.filter((t) => t.status !== 'resolved');
  const openOnlyTicketsCount = openTickets.filter((t) => t.status === 'open').length;
  const inProgressTicketsCount = openTickets.filter((t) => t.status === 'in_progress').length;
  const urgentTicketsCount = openTickets.filter((t) => t.priority === 'urgent').length;

  const suggestedAssignees = Array.from(
    new Set(
      [
        ...settings.managers.map((m) => m.name),
        ...tickets.map((t) => t.technician),
        ...payrolls.map((p) => p.technicianName),
        ...dailySales.map((s) => s.salesRep),
        ...projects.map((p) => p.assignedEngineer),
        'فريق التركيب الميداني',
        'فريق المبيعات',
      ]
        .map((n) => (n || '').trim())
        .filter(Boolean)
    )
  );

  // Partners & Treasury (aligned with PartnersView)
  const totalCapital = partners.reduce((s, p) => s + p.investedCapital, 0);
  const partnerCapitalDeposits = partnerMovements
    .filter((m) => m.type === 'capital_deposit')
    .reduce((s, m) => s + m.amount, 0);
  const companyPaidExpenses = expenses
    .filter((e) => e.paidSource !== 'partner')
    .reduce((s, e) => s + e.amount, 0);
  const paidPayrolls = payrolls
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + p.amount, 0);
  const cashboxOrBankWithdrawals = partnerMovements
    .filter((m) => m.type === 'withdrawal' || m.type === 'profit_payout' || m.type === 'reimbursement')
    .reduce((s, m) => s + m.amount, 0);

  const safeCashEstimate =
    totalCapital +
    totalCollectedRevenue +
    partnerCapitalDeposits -
    companyPaidExpenses -
    paidPayrolls -
    cashboxOrBankWithdrawals;

  const sections = [
    {
      id: 'contracts',
      label: 'عقود المشاريع وعروض الأسعار',
      desc: 'معالج بناء الأنظمة A4، عروض الأسعار الاحترافية، وأرشيف العقود المحفوظة',
      icon: FileSignature,
      accent: 'text-orange-400',
      iconBg: 'bg-orange-500/10 border-orange-500/25',
    },
    {
      id: 'suppliers',
      label: 'الموردين والمشتريات',
      desc: `${suppliers.length} مورد · فواتير الشراء، تغذية المخزون، المدفوعات وكشوف الحساب`,
      icon: Truck,
      accent: 'text-teal-400',
      iconBg: 'bg-teal-500/10 border-teal-500/25',
    },
    {
      id: 'projects',
      label: 'المشاريع ومواقع التركيب',
      desc: `${projects.length} مشروع · تتبع المواد والدفعات والهوامش وملف 360°`,
      icon: FolderKanban,
      accent: 'text-sky-400',
      iconBg: 'bg-sky-500/10 border-sky-500/25',
    },
    {
      id: 'inventory',
      label: 'المستودع والمخزون',
      desc: `${products.length} صنف · رصيد حالي بقيمة ${formatMoney(inventoryTotalCost)} وتنبيهات النقص`,
      icon: PackageOpen,
      accent: 'text-amber-400',
      iconBg: 'bg-amber-500/10 border-amber-500/25',
    },
    {
      id: 'clients',
      label: 'الزبائن والذمم (AR)',
      desc: `${clients.length} عميل · تتبع المديونية وكشوفات الحساب التفصيلية`,
      icon: Users,
      accent: 'text-purple-400',
      iconBg: 'bg-purple-500/10 border-purple-500/25',
    },
    {
      id: 'sales',
      label: 'المبيعات والفواتير والشيكات',
      desc: 'دفتر المبيعات اليومي، الفواتير الضريبية VAT، وحافظة الشيكات البنكية',
      icon: ShoppingCart,
      accent: 'text-rose-400',
      iconBg: 'bg-rose-500/10 border-rose-500/25',
    },
    {
      id: 'financials',
      label: 'المحاسبة والمصاريف والرواتب',
      desc: 'شجرة الحسابات الحية، القيود المزدوجة، المصاريف اليومية، وأجور الفنيين',
      icon: Landmark,
      accent: 'text-cyan-400',
      iconBg: 'bg-cyan-500/10 border-cyan-500/25',
    },
    {
      id: 'solar-systems',
      label: 'الأنظمة الجاهزة والحاسبة',
      desc: 'باقات الطاقة الجاهزة وحاسبة الألواح والبطاريات والكابلات الهندسية',
      icon: Sun,
      accent: 'text-yellow-400',
      iconBg: 'bg-yellow-500/10 border-yellow-500/25',
    },
    {
      id: 'maintenance',
      label: 'الصيانة ودعم الأعطال',
      desc: `${openTickets.length} تذكرة مفتوحة · زيارات الضمان ومتابعة الأعطال الميدانية`,
      icon: Wrench,
      accent: 'text-orange-400',
      iconBg: 'bg-orange-500/10 border-orange-500/25',
    },
    {
      id: 'reports',
      label: 'التقارير المالية والأرباح',
      desc: 'قائمة الدخل، التدفقات، تحليلات الأرباح، والتصدير المحاسبي',
      icon: BarChart3,
      accent: 'text-indigo-400',
      iconBg: 'bg-indigo-500/10 border-indigo-500/25',
    },
    {
      id: 'partners',
      label: 'الشركاء ورأس المال',
      desc: `رأس المال المسجل ${formatMoney(totalCapital)} · رقابة السحب والدفع`,
      icon: PieChart,
      accent: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10 border-emerald-500/25',
    },
    {
      id: 'settings',
      label: 'إعدادات النظام والشركة',
      desc: `العملة الرسمية (${settings.officialCurrency})، الضريبة، والشعار والنسخ`,
      icon: Settings,
      accent: 'text-slate-300',
      iconBg: 'bg-slate-800/80 border-slate-700',
    },
  ];

  const collectionProgress =
    totalSalesVolume > 0 ? Math.min(100, Math.round((totalCollectedRevenue / totalSalesVolume) * 100)) : 100;

  return (
    <div className="space-y-6">
      {/* Top Financial Health Summary KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('sales')}
          className="text-right bg-slate-900/95 rounded-2xl p-5 border border-slate-800 hover:border-emerald-500/45 hover:-translate-y-0.5 transition-all duration-200 shadow-lg flex items-center justify-between gap-4 group"
        >
          <div className="space-y-1.5 min-w-0">
            <span className="text-xs text-slate-400 font-semibold block">
              إيرادات الشهر الحالي ({currentMonthLabel})
            </span>
            <h3 className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
              {formatMoney(currentMonthRevenue)}
            </h3>
            <p className="text-[11px] text-slate-400 tabular-nums truncate">
              {currentMonthEntriesCount} عملية وفاتورة · محصّل {formatMoney(currentMonthCollected)}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('maintenance')}
          className="text-right bg-slate-900/95 rounded-2xl p-5 border border-slate-800 hover:border-orange-500/45 hover:-translate-y-0.5 transition-all duration-200 shadow-lg flex items-center justify-between gap-4 group"
        >
          <div className="space-y-1.5 min-w-0">
            <span className="text-xs text-slate-400 font-semibold block">تذاكر الصيانة النشطة</span>
            <h3 className="text-2xl font-black text-orange-400 font-mono tabular-nums">
              {openTickets.length} تذاكر
            </h3>
            <p className="text-[11px] text-slate-400 tabular-nums truncate">
              {openOnlyTicketsCount} مفتوحة · {inProgressTicketsCount} قيد التنفيذ
              {urgentTicketsCount > 0 ? ` · ${urgentTicketsCount} طارئة` : ''}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-orange-500/10 border border-orange-500/25 flex items-center justify-center text-orange-400 group-hover:scale-105 transition-transform shrink-0">
            <Wrench className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('inventory')}
          className="text-right bg-slate-900/95 rounded-2xl p-5 border border-slate-800 hover:border-amber-500/45 hover:-translate-y-0.5 transition-all duration-200 shadow-lg flex items-center justify-between gap-4 group"
        >
          <div className="space-y-1.5 min-w-0">
            <span className="text-xs text-slate-400 font-semibold block">إجمالي قيمة المخزون</span>
            <h3 className="text-2xl font-black text-amber-400 font-mono tabular-nums">
              {formatMoney(inventoryTotalCost)}
            </h3>
            <p className="text-[11px] text-slate-400 tabular-nums truncate">
              {products.length} صنف · {totalInventoryUnits.toLocaleString()} وحدة · قيمة البيع{' '}
              {formatMoney(inventoryTotalSellingValue)}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 group-hover:scale-105 transition-transform shrink-0">
            <PackageOpen className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* Executive Header with Prominent Brand Logo Showcase */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="relative bg-slate-900/95 rounded-2xl p-5 sm:p-7 border border-slate-800 shadow-xl overflow-hidden"
      >
        <div className="absolute -top-24 -left-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
            <RawafidLogo
              variant="hero"
              customSrc={settings.logoDataUrl || undefined}
              className="w-36 h-24 sm:w-44 sm:h-28 transition-transform duration-200 hover:scale-[1.03]"
            />
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-400 font-semibold">
                <span>{settings.companyNameAr}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400 font-normal">{settings.locationAr}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400 font-normal">{settings.agentsAr}</span>
              </div>
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white leading-tight">
                لوحة القيادة المالية والتشغيلية
              </h2>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed max-w-2xl">
                ملخص فوري لحركة المبيعات والسيولة، ذمم العملاء والموردين، شيكات الاستحقاق، وحالة المشاريع والمخزون.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('contracts')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#f37021] to-amber-500 text-white font-bold text-xs shadow-lg shadow-orange-500/20 hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <FileSignature className="w-4 h-4" />
              عقد مشروع A4
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('suppliers')}
              className="px-4 py-2.5 rounded-xl bg-teal-500/15 text-teal-300 border border-teal-500/35 font-bold text-xs hover:bg-teal-500/25 active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Truck className="w-4 h-4" />
              مشتريات الموردين
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('partners')}
              className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 hover:bg-amber-400 active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <ArrowUpRight className="w-4 h-4" />
              الشركاء والصندوق
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800/90 text-slate-200 border border-slate-700 font-semibold text-xs hover:bg-slate-700 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Settings className="w-4 h-4 text-amber-400" />
              الإعدادات
            </button>
          </div>
        </div>
      </motion.section>

      {/* Primary Financial KPI Row (4 Interactive Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('sales')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-emerald-500/40 hover:-translate-y-0.5 transition-all duration-200 shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs text-slate-400 font-medium">الإيرادات المحصّلة</p>
            <h3 className="text-xl font-black text-emerald-400 font-mono tabular-nums">
              {formatMoney(totalCollectedRevenue)}
            </h3>
            <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
              <span>من أصل {formatMoney(totalSalesVolume)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-semibold">{collectionProgress}% تحصيل</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('partners')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-sky-500/40 hover:-translate-y-0.5 transition-all duration-200 shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs text-slate-400 font-medium">السيولة التقديرية بالصندوق</p>
            <h3 className="text-xl font-black text-sky-400 font-mono tabular-nums">
              {formatMoney(safeCashEstimate)}
            </h3>
            <span className="text-[11px] text-slate-400 block tabular-nums">
              رأس المال المسجل: {formatMoney(totalCapital)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/25 flex items-center justify-center text-sky-400 group-hover:scale-105 transition-transform shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('clients')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-purple-500/40 hover:-translate-y-0.5 transition-all duration-200 shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs text-slate-400 font-medium">ذمم العملاء (لنا)</p>
            <h3 className="text-xl font-black text-white font-mono tabular-nums">
              {formatMoney(clientReceivables)}
            </h3>
            <span className="text-[11px] text-purple-400 block tabular-nums">
              {debtorsCount} عملاء عليهم أرصدة مفتوحة
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('suppliers')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-amber-500/40 hover:-translate-y-0.5 transition-all duration-200 shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs text-slate-400 font-medium">مستحقات الموردين (علينا)</p>
            <h3 className="text-xl font-black text-amber-400 font-mono tabular-nums">
              {formatMoney(supplierPayables)}
            </h3>
            <span className="text-[11px] text-slate-400 block tabular-nums">
              لصالح {activeSuppliersOwedCount} من أصل {suppliers.length} موردين
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 group-hover:scale-105 transition-transform shrink-0">
            <Truck className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Operational Strip: Pending Checks, Projects, Low Stock, Maintenance */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('checks')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/35 rounded-xl px-4 py-3.5 flex items-center justify-between transition-all duration-150"
        >
          <div className="min-w-0">
            <span className="text-[11px] text-slate-400 block">شيكات برسم التحصيل / الدفع</span>
            <span className="text-xs font-bold text-white font-mono tabular-nums truncate block mt-0.5">
              واردة {formatMoney(pendingIncomingTotal)} · صادرة {formatMoney(pendingOutgoingTotal)}
            </span>
          </div>
          <CreditCard className="w-4 h-4 text-amber-400 shrink-0 mr-2" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('projects')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/35 rounded-xl px-4 py-3.5 flex items-center justify-between transition-all duration-150"
        >
          <div className="min-w-0">
            <span className="text-[11px] text-slate-400 block">المشاريع قيد العمل</span>
            <span className="text-sm font-black text-sky-400 tabular-nums mt-0.5 block">
              {activeProjectsCount} مشاريع نشطة ({projects.length} إجمالي)
            </span>
          </div>
          <FolderKanban className="w-4 h-4 text-sky-400 shrink-0 mr-2" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('inventory')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 hover:border-red-500/35 rounded-xl px-4 py-3.5 flex items-center justify-between transition-all duration-150"
        >
          <div className="min-w-0">
            <span className="text-[11px] text-slate-400 block">تنبيهات نقص المخزون</span>
            <span
              className={`text-sm font-black tabular-nums mt-0.5 block ${
                lowStockItems.length > 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {lowStockItems.length > 0 ? `${lowStockItems.length} أصناف دون الحد الأدنى` : 'المخزون مكتمل'}
            </span>
          </div>
          <PackageOpen
            className={`w-4 h-4 shrink-0 mr-2 ${lowStockItems.length > 0 ? 'text-red-400' : 'text-emerald-400'}`}
          />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('maintenance')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 hover:border-orange-500/35 rounded-xl px-4 py-3.5 flex items-center justify-between transition-all duration-150"
        >
          <div className="min-w-0">
            <span className="text-[11px] text-slate-400 block">تذاكر الصيانة المفتوحة</span>
            <span className="text-sm font-black text-orange-400 tabular-nums mt-0.5 block">
              {openTickets.length} مفتوحة {urgentTicketsCount > 0 ? `(${urgentTicketsCount} طارئة)` : ''}
            </span>
          </div>
          <Wrench className="w-4 h-4 text-orange-400 shrink-0 mr-2" />
        </button>
      </div>

      {/* Daily Team Goals & Sales Target Tracker */}
      {onAddDailyGoal && onToggleDailyGoalStatus && onDeleteDailyGoal && (
        <DailyGoalsTracker
          goals={dailyGoals}
          suggestedAssignees={suggestedAssignees}
          onAddGoal={onAddDailyGoal}
          onToggleGoalStatus={onToggleDailyGoalStatus}
          onDeleteGoal={onDeleteDailyGoal}
        />
      )}

      {/* Interactive Contract Expiry & Solar Maintenance Calendar */}
      <DashboardCalendar
        savedContracts={savedContracts}
        tickets={tickets}
        onNavigateTab={onNavigateTab}
      />

      {/* Live Alerts & Operations Split Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Panel 1: Low Stock & Pending Checks */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              تنبيهات المخزون والشيكات المستحقة
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs text-amber-400 hover:underline font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>إدارة المستودع</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-800/70 max-h-64 overflow-y-auto flex-1">
            {lowStockItems.slice(0, 4).map((item) => (
              <div
                key={item.id}
                onClick={() => onNavigateTab('inventory')}
                className="flex items-center justify-between py-2.5 px-2 rounded-lg hover:bg-slate-800/40 cursor-pointer text-xs transition-colors"
              >
                <div className="min-w-0">
                  <span className="font-bold text-white block truncate">{item.name}</span>
                  <span className="text-[11px] text-slate-400">
                    {item.supplierName} · الحد الأدنى: {item.minLimit} {item.unit}
                  </span>
                </div>
                <span className="font-mono font-black text-red-400 tabular-nums shrink-0 mr-3">
                  متوفر {item.stockQty}
                </span>
              </div>
            ))}

            {[...pendingIncomingChecks, ...pendingOutgoingChecks].slice(0, 4).map((chk) => (
              <div
                key={chk.id}
                onClick={() => onNavigateTab('checks')}
                className="flex items-center justify-between py-2.5 px-2 rounded-lg hover:bg-slate-800/40 cursor-pointer text-xs transition-colors"
              >
                <div className="min-w-0">
                  <span className="font-bold text-white block truncate">
                    {chk.type === 'incoming' ? 'شيك وارد' : 'شيك صادر'} ({chk.checkNumber}) — {chk.drawerName}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {chk.dueDate} · {chk.bankName}
                  </span>
                </div>
                <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0 mr-3">
                  {formatMoney(chk.amount)}
                </span>
              </div>
            ))}

            {lowStockItems.length === 0 && pendingIncomingChecks.length === 0 && pendingOutgoingChecks.length === 0 && (
              <div className="py-10 text-center text-xs text-emerald-400 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                لا توجد تنبيهات مخزون أو شيكات معلقة حالياً
              </div>
            )}
          </div>
        </div>

        {/* Panel 2: Active Projects & Partners Capital */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              المشاريع النشطة ورأس مال الشركاء
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('partners')}
              className="text-xs text-amber-400 hover:underline font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>حسابات الشركاء</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-800/70 flex-1">
            {activeProjects.slice(0, 3).map((proj) => (
              <div
                key={proj.id}
                onClick={() => onNavigateTab('projects')}
                className="flex items-center justify-between py-2.5 px-2 rounded-lg hover:bg-slate-800/40 cursor-pointer text-xs transition-colors"
              >
                <div className="min-w-0">
                  <span className="font-bold text-white block truncate">{proj.projectName}</span>
                  <span className="text-[11px] text-slate-400">
                    {proj.clientName} · {proj.assignedEngineer}
                  </span>
                </div>
                <span className="font-mono font-bold text-sky-400 tabular-nums shrink-0 mr-3">
                  {formatMoney(proj.totalContractValue)}
                </span>
              </div>
            ))}
          </div>

          <div className="bg-slate-950/60 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-medium">إجمالي رأس مال الشركاء الحالي</span>
              <span className="font-mono font-black text-emerald-400 tabular-nums">
                {formatMoney(totalCapital)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {partners.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between bg-slate-900/90 rounded-lg px-2.5 py-1.5 text-[11px]"
                >
                  <span className="text-slate-200 font-medium truncate">
                    {p.name} ({p.sharePercentage}%)
                  </span>
                  <span className="font-mono text-amber-400 font-bold tabular-nums shrink-0 mr-2">
                    {formatMoney(p.investedCapital)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* All Sections Modern Grid Hub */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
          <h3 className="text-lg font-bold text-white">أقسام النظام والخدمات المتاحة</h3>
          <span className="text-xs text-slate-400">انقر على أي قسم للانتقال الفوري</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {sections.map((sec) => {
            const Icon = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onNavigateTab(sec.id)}
                className="text-right bg-slate-900/90 hover:bg-slate-900 rounded-2xl p-5 border border-slate-800 hover:border-amber-500/50 hover:-translate-y-0.5 shadow-lg transition-all duration-200 cursor-pointer flex flex-col justify-between group"
              >
                <div className="space-y-3 w-full">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center ${sec.iconBg} ${sec.accent} group-hover:bg-amber-500 group-hover:text-slate-950 group-hover:border-amber-500 transition-colors duration-200`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-white text-sm md:text-[15px] group-hover:text-amber-300 transition-colors">
                      {sec.label}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{sec.desc}</p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-800/80 w-full flex items-center justify-between text-xs font-semibold text-amber-400">
                  <span>فتح القسم</span>
                  <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform duration-200" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
