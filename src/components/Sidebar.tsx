import React from 'react';
import {
  LayoutDashboard,
  FolderKanban,
  Package,
  FileSignature,
  Landmark,
  Users,
  ShoppingCart,
  Sun,
  Wrench,
  PieChart,
  Settings,
  Truck,
  Cloud,
  Globe,
  UserCog,
  ShieldCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { UserRole } from '../types';

export type ActiveTab =
  | 'dashboard'
  | 'contracts'
  | 'projects'
  | 'inventory'
  | 'clients'
  | 'suppliers'
  | 'daily-sales'
  | 'expenses'
  | 'sales'
  | 'calculator'
  | 'financials'
  | 'solar-systems'
  | 'maintenance'
  | 'payroll'
  | 'reports'
  | 'quote-builder'
  | 'checks'
  | 'currencies'
  | 'partners'
  | 'public-site'
  | 'audit'
  | 'users'
  | 'settings';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  lowStockCount: number;
  userRole?: UserRole;
}

interface MenuItem {
  id: ActiveTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
  group: string;
  minRoles?: UserRole[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  lowStockCount,
  userRole = 'viewer',
}) => {
  const menuItems: MenuItem[] = [
    { id: 'dashboard', label: 'لوحة القيادة الرئيسية', icon: LayoutDashboard, group: 'العمليات والعقود' },
    { id: 'contracts', label: 'عقود المشاريع وعروض الأسعار', icon: FileSignature, group: 'العمليات والعقود' },
    { id: 'projects', label: 'إدارة المشاريع والمواقع', icon: FolderKanban, group: 'العمليات والعقود' },
    { id: 'solar-systems', label: 'الأنظمة الجاهزة والحاسبة', icon: Sun, group: 'العمليات والعقود' },
    { id: 'suppliers', label: 'الموردين والمشتريات', icon: Truck, group: 'التجارة والمخزون' },
    { id: 'inventory', label: 'المستودع والمخزون', icon: Package, badge: lowStockCount, group: 'التجارة والمخزون' },
    { id: 'clients', label: 'إدارة الزبائن والديون', icon: Users, group: 'التجارة والمخزون' },
    { id: 'sales', label: 'المبيعات والفواتير والشيكات', icon: ShoppingCart, group: 'التجارة والمخزون' },
    { id: 'financials', label: 'المحاسبة والمصاريف والرواتب', icon: Landmark, group: 'المالية والنظام' },
    {
      id: 'reports',
      label: 'التقارير المالية والشركاء',
      icon: PieChart,
      group: 'المالية والنظام',
      minRoles: ['super_admin', 'admin'],
    },
    { id: 'maintenance', label: 'الصيانة ودعم الأعطال', icon: Wrench, group: 'المالية والنظام' },
    { id: 'public-site', label: 'الموقع الخارجي والمحتوى', icon: Globe, group: 'المالية والنظام' },
    {
      id: 'audit',
      label: 'مركز التدقيق والرقابة',
      icon: ShieldCheck,
      group: 'المالية والنظام',
      minRoles: ['super_admin', 'admin'],
    },
    {
      id: 'users',
      label: 'إدارة المستخدمين والصلاحيات',
      icon: UserCog,
      group: 'المالية والنظام',
      minRoles: ['super_admin', 'admin'],
    },
    {
      id: 'settings',
      label: 'إعدادات النظام والشركة',
      icon: Settings,
      group: 'المالية والنظام',
      minRoles: ['super_admin'],
    },
  ];

  const visibleItems = menuItems.filter(
    (item) => !item.minRoles || item.minRoles.includes(userRole)
  );

  const groups = ['العمليات والعقود', 'التجارة والمخزون', 'المالية والنظام'];

  return (
    <aside className="no-print theme-sidebar w-full md:w-68 bg-slate-900 border-l border-slate-800 p-3 md:p-4 shrink-0 flex md:flex-col justify-between overflow-x-auto md:overflow-y-auto transition-colors duration-200">
      {/* Mobile horizontal strip + Desktop grouped vertical list */}
      <div className="flex md:flex-col gap-1.5 md:gap-4 w-full">
        {groups.map((groupName) => {
          const items = visibleItems.filter((m) => m.group === groupName);
          if (items.length === 0) return null;
          return (
            <div key={groupName} className="flex md:flex-col gap-1 shrink-0 md:shrink">
              <div className="hidden md:block px-3 pb-1 text-[11px] font-bold text-slate-400/90">
                {groupName}
              </div>
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    style={isActive ? { color: 'var(--t-on-accent)' } : undefined}
                    className={`relative flex items-center justify-between px-3.5 py-2.5 min-h-[42px] rounded-xl text-[13px] transition-colors duration-150 group shrink-0 ${
                      isActive
                        ? 'font-bold'
                        : 'text-slate-300 hover:bg-slate-800/75 hover:text-white font-medium'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-indicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="theme-nav-active absolute inset-0 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 shadow-md shadow-amber-500/20"
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                          isActive
                            ? 'text-current'
                            : 'text-amber-400 group-hover:scale-105'
                        }`}
                      />
                      <span className="whitespace-nowrap truncate">{item.label}</span>
                    </div>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`relative z-10 text-[11px] px-1.5 py-0.5 rounded-md font-bold tabular-nums mr-2 ${
                          isActive ? 'bg-black/20 text-current' : 'bg-red-500/90 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Footer quick info inside sidebar */}
      <div className="hidden md:block mt-5 pt-3.5 border-t border-slate-800/80 px-3 py-2.5 bg-slate-950/40 rounded-xl">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
          <span>حفظ البيانات</span>
          <span className="flex items-center gap-1 text-emerald-400 font-semibold">
            <Cloud className="w-3.5 h-3.5" />
            مزامنة سحابية لحظية
          </span>
        </div>
        <p className="text-[11px] text-slate-500">الروافد لحلول الطاقة البديلة — الخليل</p>
      </div>
    </aside>
  );
};
