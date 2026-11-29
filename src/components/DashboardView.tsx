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
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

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
  const urgentTicketsCount = openTickets.filter((t) => t.priority === 'urgent').length;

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
      label: 'العقود وعروض الأسعار',
      desc: 'معالج بناء الأنظمة A4، عروض الأسعار الاحترافية، وأرشيف العقود المحفوظة',
      icon: FileSignature,
      color: 'from-orange-500/20 to-amber-600/10 text-orange-400 border-orange-500/35',
    },
    {
      id: 'suppliers',
      label: 'الموردين والمشتريات',
      desc: `${suppliers.length} مورد — فواتير الشراء، تغذية المخزون، المدفوعات وكشوف الحساب`,
      icon: Truck,
      color: 'from-teal-500/20 to-emerald-600/10 text-teal-400 border-teal-500/35',
    },
    {
      id: 'projects',
      label: 'المشاريع ومواقع التركيب',
      desc: `${projects.length} مشروع — تتبع المواد والدفعات والهوامش وملف 360°`,
      icon: FolderKanban,
      color: 'from-blue-500/20 to-blue-600/10 text-blue-400 border-blue-500/30',
    },
    {
      id: 'inventory',
      label: 'المستودع والمخزون',
      desc: `${products.length} صنف — رصيد حالي بقيمة ${formatMoney(inventoryTotalCost)} وتنبيهات النقص`,
      icon: PackageOpen,
      color: 'from-amber-500/20 to-amber-600/10 text-amber-400 border-amber-500/30',
    },
    {
      id: 'clients',
      label: 'الزبائن والذمم (AR)',
      desc: `${clients.length} عميل — تتبع المديونية وكشوفات الحساب التفصيلية`,
      icon: Users,
      color: 'from-purple-500/20 to-purple-600/10 text-purple-400 border-purple-500/30',
    },
    {
      id: 'sales',
      label: 'المبيعات والفواتير والشيكات',
      desc: 'دفتر المبيعات اليومي، الفواتير الضريبية VAT، وحافظة الشيكات البنكية',
      icon: ShoppingCart,
      color: 'from-rose-500/20 to-rose-600/10 text-rose-400 border-rose-500/30',
    },
    {
      id: 'financials',
      label: 'المحاسبة والمصاريف والرواتب',
      desc: 'شجرة الحسابات الحية، القيود المزدوجة، المصاريف اليومية، وأجور الفنيين',
      icon: Landmark,
      color: 'from-cyan-500/20 to-cyan-600/10 text-cyan-400 border-cyan-500/30',
    },
    {
      id: 'solar-systems',
      label: 'الأنظمة الجاهزة والحاسبة',
      desc: 'باقات الطاقة الجاهزة وحاسبة الألواح والبطاريات والكابلات الهندسية',
      icon: Sun,
      color: 'from-yellow-500/20 to-yellow-600/10 text-yellow-400 border-yellow-500/30',
    },
    {
      id: 'maintenance',
      label: 'الصيانة ودعم الأعطال',
      desc: `${openTickets.length} تذكرة مفتوحة — زيارات الضمان ومتابعة الأعطال الميدانية`,
      icon: Wrench,
      color: 'from-orange-500/20 to-orange-600/10 text-orange-400 border-orange-500/30',
    },
    {
      id: 'reports',
      label: 'التقارير المالية والأرباح',
      desc: 'قائمة الدخل، التدفقات، تحليلات الأرباح، والتصدير المحاسبي',
      icon: BarChart3,
      color: 'from-indigo-500/20 to-indigo-600/10 text-indigo-400 border-indigo-500/30',
    },
    {
      id: 'partners',
      label: 'الشركاء ورأس المال',
      desc: `رأس المال المسجل: ${formatMoney(totalCapital)} — رقابة السحب والدفع`,
      icon: PieChart,
      color: 'from-emerald-500/20 to-emerald-600/10 text-emerald-400 border-emerald-500/30',
    },
    {
      id: 'settings',
      label: 'إعدادات النظام والشركة',
      desc: `العملة الرسمية (${settings.officialCurrency})، الضريبة، والشعار والنسخ`,
      icon: Settings,
      color: 'from-slate-600/30 to-slate-800/40 text-amber-300 border-slate-600/50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header & Quick Actions */}
      <div className="relative bg-gradient-to-tr from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 md:p-7 border border-amber-500/30 shadow-2xl overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl text-right">
            <div className="text-xs font-bold text-amber-400">
              {settings.companyNameAr} — {settings.locationAr} ({settings.agentsAr})
            </div>
            <h2 className="text-2xl md:text-3xl font-black text-white leading-tight">
              لوحة القيادة المالية والتشغيلية
            </h2>
            <p className="text-slate-300 text-xs md:text-sm leading-relaxed">
              ملخص فوري لحركة المبيعات والسيولة، ذمم العملاء والموردين، شيكات الاستحقاق، وحالة المشاريع والمخزون.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('contracts')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#f37021] to-amber-500 text-white font-bold text-xs shadow-lg shadow-orange-500/20 hover:opacity-95 transition flex items-center gap-2"
            >
              <FileSignature className="w-4 h-4" />
              عقد جديد A4
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('suppliers')}
              className="px-4 py-2.5 rounded-xl bg-teal-500/15 text-teal-300 border border-teal-500/40 font-bold text-xs hover:bg-teal-500/25 transition flex items-center gap-2"
            >
              <Truck className="w-4 h-4" />
              مشتريات الموردين
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('partners')}
              className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 hover:bg-amber-400 transition flex items-center gap-2"
            >
              <ArrowUpRight className="w-4 h-4" />
              الشركاء والصندوق
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800/90 text-slate-200 border border-slate-700 font-semibold text-xs hover:bg-slate-700 transition flex items-center gap-1.5"
            >
              <Settings className="w-4 h-4 text-amber-400" />
              الإعدادات
            </button>
          </div>
        </div>
      </div>

      {/* Primary Financial KPI Row (4 Interactive Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('sales')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-emerald-500/40 transition shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">الإيرادات المحصّلة</p>
            <h3 className="text-xl font-black text-emerald-400 font-mono tabular-nums">
              {formatMoney(totalCollectedRevenue)}
            </h3>
            <span className="text-[11px] text-slate-400 block tabular-nums">
              من أصل مبيعات {formatMoney(totalSalesVolume)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition">
            <TrendingUp className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('partners')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-sky-500/40 transition shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">السيولة التقديرية بالصندوق</p>
            <h3 className="text-xl font-black text-sky-400 font-mono tabular-nums">
              {formatMoney(safeCashEstimate)}
            </h3>
            <span className="text-[11px] text-slate-400 block tabular-nums">
              رأس المال المسجل: {formatMoney(totalCapital)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/25 flex items-center justify-center text-sky-400 group-hover:scale-105 transition">
            <Landmark className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('clients')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-purple-500/40 transition shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">ذمم العملاء (لنا)</p>
            <h3 className="text-xl font-black text-white font-mono tabular-nums">
              {formatMoney(clientReceivables)}
            </h3>
            <span className="text-[11px] text-purple-400 block tabular-nums">
              {debtorsCount} عملاء عليهم أرصدة مفتوحة
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center text-purple-400 group-hover:scale-105 transition">
            <Wallet className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('suppliers')}
          className="text-right bg-slate-900/90 rounded-2xl p-5 border border-slate-800 hover:border-amber-500/40 transition shadow-lg flex items-center justify-between group"
        >
          <div className="space-y-1">
            <p className="text-xs text-slate-400 font-medium">مستحقات الموردين (علينا)</p>
            <h3 className="text-xl font-black text-amber-400 font-mono tabular-nums">
              {formatMoney(supplierPayables)}
            </h3>
            <span className="text-[11px] text-slate-400 block tabular-nums">
              لصالح {activeSuppliersOwedCount} من أصل {suppliers.length} موردين
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 group-hover:scale-105 transition">
            <Truck className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Operational Strip: Pending Checks, Projects, Low Stock, Maintenance */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('checks')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between transition"
        >
          <div>
            <span className="text-[11px] text-slate-400 block">شيكات برسم التحصيل / الدفع</span>
            <span className="text-xs font-bold text-white font-mono tabular-nums">
              واردة {formatMoney(pendingIncomingTotal)} • صادرة {formatMoney(pendingOutgoingTotal)}
            </span>
          </div>
          <CreditCard className="w-4 h-4 text-amber-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('projects')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between transition"
        >
          <div>
            <span className="text-[11px] text-slate-400 block">المشاريع قيد العمل</span>
            <span className="text-sm font-black text-sky-400 tabular-nums">
              {activeProjectsCount} مشاريع نشطة ({projects.length} إجمالي)
            </span>
          </div>
          <FolderKanban className="w-4 h-4 text-sky-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('inventory')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between transition"
        >
          <div>
            <span className="text-[11px] text-slate-400 block">تنبيهات نقص المخزون</span>
            <span
              className={`text-sm font-black tabular-nums ${
                lowStockItems.length > 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {lowStockItems.length > 0 ? `${lowStockItems.length} أصناف دون الحد الأدنى` : 'المخزون مكتمل'}
            </span>
          </div>
          <PackageOpen
            className={`w-4 h-4 shrink-0 ${lowStockItems.length > 0 ? 'text-red-400' : 'text-emerald-400'}`}
          />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('maintenance')}
          className="text-right bg-slate-900/75 hover:bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between transition"
        >
          <div>
            <span className="text-[11px] text-slate-400 block">تذاكر الصيانة المفتوحة</span>
            <span className="text-sm font-black text-orange-400 tabular-nums">
              {openTickets.length} مفتوحة {urgentTicketsCount > 0 ? `(${urgentTicketsCount} طارئة)` : ''}
            </span>
          </div>
          <Wrench className="w-4 h-4 text-orange-400 shrink-0" />
        </button>
      </div>

      {/* Live Alerts & Operations Split Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Panel 1: Low Stock & Pending Checks */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              تنبيهات المخزون والشيكات المستحقة
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs text-amber-400 hover:underline font-semibold"
            >
              إدارة المستودع ←
            </button>
          </div>

          <div className="space-y-2.5 max-h-60 overflow-y-auto">
            {lowStockItems.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between bg-slate-950/60 border border-red-500/20 rounded-xl px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-white block">{item.name}</span>
                  <span className="text-[11px] text-slate-400">
                    المورد: {item.supplierName} • الحد الأدنى: {item.minLimit} {item.unit}
                  </span>
                </div>
                <span className="font-mono font-black text-red-400 tabular-nums">
                  متوفر {item.stockQty}
                </span>
              </div>
            ))}

            {[...pendingIncomingChecks, ...pendingOutgoingChecks].slice(0, 4).map((chk) => (
              <div
                key={chk.id}
                onClick={() => onNavigateTab('checks')}
                className="flex items-center justify-between bg-slate-950/60 border border-amber-500/20 rounded-xl px-3.5 py-2.5 text-xs cursor-pointer hover:border-amber-400/50 transition"
              >
                <div>
                  <span className="font-bold text-white block">
                    {chk.type === 'incoming' ? 'شيك وارد' : 'شيك صادر'} ({chk.checkNumber}) — {chk.drawerName}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    الاستحقاق: {chk.dueDate} • {chk.bankName}
                  </span>
                </div>
                <span className="font-mono font-bold text-amber-400 tabular-nums">
                  {formatMoney(chk.amount)}
                </span>
              </div>
            ))}

            {lowStockItems.length === 0 && pendingIncomingChecks.length === 0 && pendingOutgoingChecks.length === 0 && (
              <div className="py-8 text-center text-xs text-emerald-400 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                لا توجد تنبيهات مخزون أو شيكات معلقة حالياً
              </div>
            )}
          </div>
        </div>

        {/* Panel 2: Active Projects & Partners Capital */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              المشاريع النشطة ورأس مال الشركاء
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('partners')}
              className="text-xs text-amber-400 hover:underline font-semibold"
            >
              حسابات الشركاء ←
            </button>
          </div>

          <div className="space-y-2.5">
            {activeProjects.slice(0, 3).map((proj) => (
              <div
                key={proj.id}
                onClick={() => onNavigateTab('projects')}
                className="flex items-center justify-between bg-slate-950/60 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs cursor-pointer hover:border-sky-500/40 transition"
              >
                <div>
                  <span className="font-bold text-white block">{proj.projectName}</span>
                  <span className="text-[11px] text-slate-400">
                    {proj.clientName} • {proj.assignedEngineer}
                  </span>
                </div>
                <span className="font-mono font-bold text-sky-400 tabular-nums">
                  {formatMoney(proj.totalContractValue)}
                </span>
              </div>
            ))}

            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-medium">إجمالي رأس مال الشركاء الحالي</span>
                <span className="font-mono font-black text-emerald-400 tabular-nums">
                  {formatMoney(totalCapital)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {partners.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between bg-slate-900 rounded-lg px-2.5 py-1.5 text-[11px] border border-slate-800"
                  >
                    <span className="text-slate-200 font-medium truncate">
                      {p.name} ({p.sharePercentage}%)
                    </span>
                    <span className="font-mono text-amber-400 font-bold tabular-nums">
                      {formatMoney(p.investedCapital)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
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
              <button
                key={sec.id}
                type="button"
                onClick={() => onNavigateTab(sec.id)}
                className={`text-right bg-gradient-to-b ${sec.color} rounded-2xl p-5 border shadow-xl hover:scale-[1.01] hover:border-amber-400 transition-all cursor-pointer flex flex-col justify-between group relative overflow-hidden`}
              >
                <div className="space-y-3 z-10 w-full">
                  <div className="w-10 h-10 rounded-xl bg-slate-900/80 border border-slate-700/50 flex items-center justify-center shadow-md group-hover:bg-amber-500 group-hover:text-slate-950 transition">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-white text-sm md:text-base group-hover:text-amber-300 transition">
                      {sec.label}
                    </h4>
                    <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">{sec.desc}</p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 w-full flex items-center justify-between text-xs font-semibold text-amber-400">
                  <span>فتح القسم</span>
                  <span>←</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
