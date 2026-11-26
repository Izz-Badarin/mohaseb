import React from 'react';
import { LayoutDashboard, FolderKanban, Package, FileText, Calculator, Landmark, Truck, ReceiptText, Users, ShoppingCart, Sun, Wrench, UserCheck as PayrollIcon, PieChart, CreditCard, Coins } from 'lucide-react';

export type ActiveTab = 'dashboard' | 'projects' | 'inventory' | 'clients' | 'suppliers' | 'daily-sales' | 'expenses' | 'sales' | 'calculator' | 'financials' | 'solar-systems' | 'maintenance' | 'payroll' | 'reports' | 'quote-builder' | 'checks' | 'currencies' | 'partners';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  lowStockCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, lowStockCount }) => {
  const menuItems: { id: ActiveTab; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: 'dashboard', label: 'لوحة القيادة الرئيسية', icon: LayoutDashboard },
    { id: 'projects', label: 'إدارة المشاريع والمواقع', icon: FolderKanban },
    { id: 'inventory', label: 'المستودع والمخزون', icon: Package, badge: lowStockCount },
    { id: 'solar-systems', label: 'أنظمة الطاقة والأسعار', icon: Sun },
    { id: 'quote-builder', label: 'منشئ عروض الأسعار', icon: FileText },
    { id: 'clients', label: 'إدارة الزبائن والديون', icon: Users },
    { id: 'suppliers', label: 'إدارة الموردين والديون', icon: Truck },
    { id: 'partners', label: 'إدارة الشركاء والحصص', icon: Users },
    { id: 'daily-sales', label: 'دفتر المبيعات اليومي', icon: ShoppingCart },
    { id: 'checks', label: 'إدارة الشيكات البنكية', icon: CreditCard },
    { id: 'currencies', label: 'إدارة العملات وأسعار الصرف', icon: Coins },
    { id: 'expenses', label: 'دفتر المصاريف اليومية', icon: ReceiptText },
    { id: 'maintenance', label: 'الصيانة ودعم الأعطال', icon: Wrench },
    { id: 'payroll', label: 'أجور الفنيين والتركيب', icon: PayrollIcon },
    { id: 'reports', label: 'التقارير المالية والأرباح', icon: PieChart },
    { id: 'calculator', label: 'الحاسبة الهندسية للطاقة', icon: Calculator },
    { id: 'financials', label: 'الحسابات العامة والدفتر', icon: Landmark },
  ];

  return (
    <aside className="w-full md:w-64 bg-slate-900 border-l border-slate-800 p-4 shrink-0 flex md:flex-col justify-between overflow-x-auto md:overflow-visible">
      <div className="flex md:flex-col space-x-2 md:space-x-0 md:space-y-1.5 w-full">
        <div className="hidden md:block px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
          الأقسام الرئيسية
        </div>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition duration-200 group relative ${
                isActive
                  ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-md shadow-amber-500/20 font-bold'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <div className="flex items-center space-x-3 space-x-reverse">
                <Icon className={`w-5 h-5 ${isActive ? 'text-slate-950' : 'text-amber-400 group-hover:scale-110 transition'}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </div>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    isActive ? 'bg-slate-950 text-amber-400' : 'bg-red-500 text-white animate-bounce'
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
          <span>حالة النظام:</span>
          <span className="flex items-center gap-1 text-emerald-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            متصل بالسحابة
          </span>
        </div>
        <p className="text-[11px] text-slate-500">شركة الروافد للطاقة الشمسية © 2026</p>
      </div>
    </aside>
  );
};
