import React from 'react';
import { LayoutDashboard, FolderKanban, Package, FileSignature, Landmark, Users, ShoppingCart, Sun, Wrench, PieChart, Settings, Cloud, Truck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export type ActiveTab = 'dashboard' | 'contracts' | 'projects' | 'inventory' | 'clients' | 'suppliers' | 'daily-sales' | 'expenses' | 'sales' | 'calculator' | 'financials' | 'solar-systems' | 'maintenance' | 'payroll' | 'reports' | 'quote-builder' | 'checks' | 'currencies' | 'partners' | 'settings';

interface SidebarProps {
  activeTab: ActiveTab;
  contractsSubTab?: string;
  setActiveTab: (tab: ActiveTab) => void;
  lowStockCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, contractsSubTab, setActiveTab, lowStockCount }) => {
  const { isCloudActive, profile } = useAuth();
  const effectiveActiveTab: ActiveTab =
    activeTab === 'contracts' && contractsSubTab === 'suppliers' ? 'suppliers' : activeTab;

  const menuItems: { id: ActiveTab; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: 'dashboard', label: 'لوحة القيادة الرئيسية', icon: LayoutDashboard },
    { id: 'contracts', label: 'العقود وعروض الأسعار', icon: FileSignature },
    { id: 'suppliers', label: 'الموردين والمشتريات', icon: Truck },
    { id: 'projects', label: 'إدارة المشاريع والمواقع', icon: FolderKanban },
    { id: 'inventory', label: 'المستودع والمخزون', icon: Package, badge: lowStockCount },
    { id: 'clients', label: 'إدارة الزبائن والديون', icon: Users },
    { id: 'sales', label: 'المبيعات والفواتير والشيكات', icon: ShoppingCart },
    { id: 'financials', label: 'المحاسبة والمصاريف والرواتب', icon: Landmark },
    { id: 'solar-systems', label: 'الأنظمة الجاهزة والحاسبة الهندسية', icon: Sun },
    { id: 'maintenance', label: 'الصيانة ودعم الأعطال', icon: Wrench },
    { id: 'reports', label: 'التقارير المالية والشركاء', icon: PieChart },
    { id: 'settings', label: 'إعدادات النظام والشركة', icon: Settings },
  ];

  return (
    <aside className="no-print theme-sidebar w-full md:w-64 bg-slate-900 border-l border-slate-800 p-4 shrink-0 flex md:flex-col justify-between overflow-x-auto md:overflow-visible transition-colors duration-200">
      <div className="flex md:flex-col space-x-2 md:space-x-0 md:space-y-1.5 w-full">
        <div className="hidden md:block px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
          الأقسام الرئيسية
        </div>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = effectiveActiveTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition duration-200 group relative ${
                isActive
                  ? 'theme-nav-active bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-md shadow-amber-500/20 font-bold'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <div className="flex items-center space-x-3 space-x-reverse">
                <Icon className={`w-5 h-5 ${isActive ? 'theme-nav-active-icon text-slate-950' : 'text-amber-400 group-hover:scale-110 transition'}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </div>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold tabular-nums ${
                    isActive ? 'bg-slate-950 text-amber-400' : 'bg-red-500 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer quick info inside sidebar */}
      <div className="hidden md:block mt-auto pt-4 border-t border-slate-800 p-3 bg-slate-950/50 rounded-xl">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
          <span>حفظ البيانات:</span>
          {isCloudActive && profile ? (
            <span
              className={`flex items-center gap-1 font-medium ${
                profile.role === 'pending' ? 'text-amber-400' : 'text-sky-400'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              {profile.role === 'pending' ? 'سحابي (قيد الاعتماد)' : `سحابي (${profile.workspaceId})`}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-emerald-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              حفظ محلي نشط
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500">الروافد لحلول الطاقة البديلة — الخليل © 2026</p>
      </div>
    </aside>
  );
};
