import React, { useRef } from 'react';
import { Sun, Bell, Shield, Download, Upload, Palette, User as UserIcon } from 'lucide-react';
import { User, UserRole } from '../types';

interface NavbarProps {
  currentUser: User;
  onRoleChange: (role: UserRole) => void;
  currentTheme: string;
  onThemeChange: (theme: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentUser, onRoleChange, currentTheme, onThemeChange }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const roles: { role: UserRole; label: string }[] = [
    { role: 'manager', label: 'المدير العام' },
    { role: 'accountant', label: 'المحاسب' },
    { role: 'sales', label: 'مسؤول المبيعات' },
    { role: 'warehouse', label: 'أمين المستودع' },
    { role: 'technician', label: 'مهندس الموقع والفني' },
  ];

  const themes = [
    { id: 'slate', label: 'رمادي داكن فخم' },
    { id: 'solar', label: 'ذهبي شمسي راقي' },
    { id: 'midnight', label: 'أزرق ملكي ليلي' },
    { id: 'emerald', label: 'أخضر واحة الطاقة' },
  ];

  const handleBackup = () => {
    const backupData: Record<string, any> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('rawafid_')) {
        backupData[key] = JSON.parse(localStorage.getItem(key) || '[]');
      }
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `rawafid_solar_backup_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], "UTF-8");
      fileReader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          Object.keys(parsed).forEach(key => {
            if (key.startsWith('rawafid_')) {
              localStorage.setItem(key, JSON.stringify(parsed[key]));
            }
          });
          alert('تم استعادة النسخة الاحتياطية بنجاح! سيتم تحديث النظام الآن.');
          window.location.reload();
        } catch (err) {
          alert('فشل قراءة الملف. تأكد من أن الملف بصيغة JSON صحيحة.');
        }
      };
    }
  };

  return (
    <header className="bg-slate-900 text-white shadow-md border-b border-amber-500/30 sticky top-0 z-35">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        
        {/* Company Branding */}
        <div className="flex items-center space-x-3 space-x-reverse">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/20">
            <Sun className="w-6 h-6 animate-spin-slow" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-wide text-white flex items-center gap-2">
              شركة الروافد للطاقة الشمسية
              <span className="text-xs px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 font-normal">
                ERP Pro
              </span>
            </h1>
            <p className="text-xs text-slate-400">نظام إدارة المشاريع، المخازن، والمحاسبة المتكامل</p>
          </div>
        </div>

        {/* Right side: Themes, Backup, Restore, Role Switcher & User Profile */}
        <div className="flex items-center space-x-3 space-x-reverse">
          
          {/* Theme Switcher */}
          <div className="hidden lg:flex items-center space-x-1.5 space-x-reverse bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-slate-700">
            <Palette className="w-4 h-4 text-amber-400" />
            <select
              value={currentTheme}
              onChange={(e) => onThemeChange(e.target.value)}
              className="bg-slate-900 text-amber-300 text-xs font-medium rounded px-2 py-1 border border-slate-700 focus:outline-none"
            >
              {themes.map(t => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>

          {/* Backup Button */}
          <button
            onClick={handleBackup}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700 text-xs font-medium transition border border-slate-700"
            title="تحميل نسخة احتياطية JSON"
          >
            <Download className="w-4 h-4" /> نسخة احتياطية
          </button>

          {/* Restore Button */}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-emerald-400 hover:bg-slate-700 text-xs font-medium transition border border-slate-700"
            title="استعادة البيانات من ملف"
          >
            <Upload className="w-4 h-4" /> استعادة
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleRestore}
            accept=".json"
            className="hidden"
          />

          {/* Role Switcher */}
          <div className="hidden md:flex items-center space-x-2 space-x-reverse bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700">
            <Shield className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-slate-300">الصلاحية:</span>
            <select
              value={currentUser.role}
              onChange={(e) => onRoleChange(e.target.value as UserRole)}
              className="bg-slate-900 text-amber-300 text-xs font-medium rounded px-2 py-1 border border-slate-700 focus:outline-none"
            >
              {roles.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {/* User Profile */}
          <div className="flex items-center space-x-3 space-x-reverse border-r border-slate-800 pr-4">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-9 h-9 rounded-full object-cover ring-2 ring-amber-500/50"
            />
            <div className="hidden lg:block text-right">
              <p className="text-sm font-medium text-white">{currentUser.name}</p>
              <p className="text-xs text-amber-400">{currentUser.roleTitle}</p>
            </div>
          </div>

        </div>

      </div>
    </header>
  );
};
