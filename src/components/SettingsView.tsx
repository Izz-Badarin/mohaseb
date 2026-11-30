import React, { useMemo, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { ErpBackupSnapshot, OfficialCurrencyCode, UserRole } from '../types';
import { useAppSettings } from '../contexts/SettingsContext';
import {
  BOOTSTRAP_ADMIN_EMAILS,
  BOOTSTRAP_ADMIN_NAMES,
  isBootstrapAdminEmail,
  SHARED_WORKSPACE_ID,
  useAuth,
} from '../contexts/AuthContext';
import { CURRENCY_META } from '../utils/settings';
import { THEME_OPTIONS } from './Navbar';
import { RawafidLogo, OFFICIAL_LOGO_PATH } from './RawafidLogo';
import {
  Settings,
  Building2,
  Coins,
  Palette,
  Sliders,
  Download,
  Upload,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  PackagePlus,
  ShieldAlert,
  Sparkles,
  Cloud,
  Users,
  LogIn,
  Loader2,
  MessageCircle,
  Edit3,
  Save,
  Copy,
  RefreshCw,
} from 'lucide-react';
import {
  BUILT_IN_WHATSAPP_TEMPLATES,
  compressImageToDataUrl,
  ContractWhatsAppTemplate,
  resolveSampleWhatsAppPreview,
  WHATSAPP_DYNAMIC_VARIABLES,
} from '../utils/contractWhatsAppFormatter';

const DEFAULT_ARABIC_WA_TEMPLATE_BODY = [
  'السلام عليكم ورحمة الله وبركاته،',
  'الأخ / الأستاذ *{اسم_العميل}* المحترم،',
  '',
  'تحية طيبة من *{اسم_الشركة}*،',
  'نرفق لحضرتكم *نسخة العميل* من العقد رقم *{رقم_العقد}* بصيغة *PDF*.',
  '',
  '*ملخص مواصفات النظام المعتمدة:*',
  '• *سعة النظام:* {سعة_النظام}',
  '• *عدد الألواح:* {عدد_الألواح}',
  '• *سعة التخزين:* {سعة_التخزين}',
  '• *نوع النظام:* {نوع_النظام}',
  '',
  'يرجى التكرم بمراجعة المرفقات، ويسعدنا تواصلكم على الرقم {هاتف_الشركة}.',
].join('\n');

interface SettingsViewProps {
  currentTheme: string;
  onThemeChange: (theme: string) => void;
  onSyncCurrencyRates?: (ilsPerUsd: number, ilsPerJod: number) => void;
  onSyncPartnerFromManager?: (
    oldManager: { name: string; phone: string },
    updatedManager: { name: string; phone: string },
    index: number
  ) => void;
  onReseedMissingProducts?: () => number;
  onMigrateLocalToCloud?: () => Promise<{ uploadedCount: number }>;
  onResetOperationalData?: () => Promise<void>;
  backupSnapshot?: ErpBackupSnapshot;
  onRestoreBackupSnapshot?: (
    snapshot: Record<string, any>,
    options?: { mode?: 'merge' | 'replace' }
  ) => Promise<void>;
  pendingWritesCount?: number;
  isRetryingPendingWrites?: boolean;
  onRetryPendingWrites?: () => Promise<{ attempted: number; succeeded: number; failed: number; remaining: number }>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentTheme,
  onThemeChange,
  onSyncCurrencyRates,
  onSyncPartnerFromManager,
  onReseedMissingProducts,
  onMigrateLocalToCloud,
  onResetOperationalData,
  backupSnapshot,
  onRestoreBackupSnapshot,
  pendingWritesCount = 0,
  isRetryingPendingWrites = false,
  onRetryPendingWrites,
}) => {
  const { settings, updateSettings, resetSettings } = useAppSettings();
  const {
    user,
    profile,
    teamUsers,
    teamInvites,
    isCloudActive,
    isSigningIn,
    signInWithGoogle,
    logout,
    updateTeamMemberAccess,
    upsertWorkspaceInvite,
    deleteWorkspaceInvite,
    removeTeamMember,
    ensureWorkspaceMembership,
  } = useAuth();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [isEmergencyCheckRunning, setIsEmergencyCheckRunning] = useState(false);
  const [emergencyReport, setEmergencyReport] = useState<string[]>([]);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [editingMemberUid, setEditingMemberUid] = useState<string | null>(null);
  const [editingMemberName, setEditingMemberName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<UserRole, 'pending'>>('engineer');
  const [isSavingInvite, setIsSavingInvite] = useState(false);
  const waTemplates: ContractWhatsAppTemplate[] = useMemo(
    () => (Array.isArray(settings.customWaTemplates) ? settings.customWaTemplates : []),
    [settings.customWaTemplates]
  );
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplBody, setTplBody] = useState(DEFAULT_ARABIC_WA_TEMPLATE_BODY);
  const [showTplSamplePreview, setShowTplSamplePreview] = useState(true);
  const tplBodyRef = useRef<HTMLTextAreaElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const runEmergencyHealthCheck = async (repair: boolean) => {
    if (!user || !isBootstrapAdminEmail(user.email)) return;
    setIsEmergencyCheckRunning(true);
    const lines: string[] = [];
    let result: 'success' | 'partial' | 'failure' = 'success';
    try {
      const token = await user.getIdTokenResult(true);
      lines.push(`Auth: verified=${user.emailVerified}; uid=${user.uid}; claims=${JSON.stringify(token.claims).slice(0, 300)}`);
      const [profileSnap, workspaceSnap, memberSnap] = await Promise.all([
        getDoc(doc(db, 'users', user.uid)),
        getDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID)),
        getDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'members', user.uid)),
      ]);
      lines.push(`users/${user.uid}: ${profileSnap.exists() ? `role=${profileSnap.data().role}, workspaceId=${profileSnap.data().workspaceId}` : 'MISSING'}`);
      lines.push(`workspaces/${SHARED_WORKSPACE_ID}: ${workspaceSnap.exists() ? `status=${workspaceSnap.data().status}, ownerId=${workspaceSnap.data().ownerId}` : 'MISSING'}`);
      lines.push(`members/${user.uid}: ${memberSnap.exists() ? `role=${memberSnap.data().role}, status=${memberSnap.data().status}` : 'MISSING'}`);
      if (repair) {
        const repairResult = await ensureWorkspaceMembership();
        lines.push(...repairResult.details);
        if (!repairResult.ok) result = 'partial';
      }
    } catch (error: any) {
      result = 'failure';
      lines.push(`تعذر الفحص/الإصلاح: ${error?.code || error?.message || String(error)}`);
    }
    setEmergencyReport(lines);
    try {
      const auditId = `admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await setDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'adminAuditLog', auditId), {
        id: auditId,
        workspaceId: SHARED_WORKSPACE_ID,
        actorUid: user.uid,
        actorEmail: (user.email || '').toLowerCase(),
        action: repair ? 'emergency_membership_repair' : 'emergency_health_check',
        device: typeof navigator === 'undefined' ? 'unknown' : `${navigator.userAgent.slice(0, 260)} | ${navigator.language}`.slice(0, 300),
        result,
        details: lines.join(' | ').slice(0, 1000) || 'No diagnostic details',
        createdAt: serverTimestamp(),
      });
      lines.push('تم تسجيل العملية في سجل التدقيق.');
    } catch (error: any) {
      lines.push(`تعذر حفظ سجل التدقيق: ${error?.code || error?.message || String(error)}`);
    }
    setEmergencyReport([...lines]);
    setIsEmergencyCheckRunning(false);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 140000);
      updateSettings({ logoDataUrl: compressed.dataUrl });
      showNotice('تم ضغط وحفظ شعار الشركة سحابياً بنجاح وسينعكس في الشريط العلوي والعقود وعروض الأسعار.');
    } catch {
      showNotice('تعذر قراءة أو ضغط ملف الشعار.');
    }
  };

  const handleManagerChange = (idx: number, field: 'name' | 'phone', val: string) => {
    const prevManager = settings.managers[idx];
    const updatedManager = { ...prevManager, [field]: val };
    const updated = settings.managers.map((m, i) => (i === idx ? updatedManager : m));
    updateSettings({ managers: updated });
    if (prevManager) {
      onSyncPartnerFromManager?.(prevManager, updatedManager, idx);
    }
  };

  const handleAddManager = () => {
    updateSettings({
      managers: [...settings.managers, { name: 'شريك وإدارة جديد', phone: '0590000000' }],
    });
  };

  const handleRemoveManager = (idx: number) => {
    if (settings.managers.length <= 1) return;
    updateSettings({ managers: settings.managers.filter((_, i) => i !== idx) });
  };

  const handleCurrencyRateChange = (field: 'ilsPerUsd' | 'ilsPerJod', rawVal: number) => {
    const safeVal = Number.isFinite(rawVal) && rawVal > 0 ? rawVal : 0.01;
    const nextUsd = field === 'ilsPerUsd' ? safeVal : settings.ilsPerUsd;
    const nextJod = field === 'ilsPerJod' ? safeVal : settings.ilsPerJod;
    updateSettings({ [field]: safeVal });
    onSyncCurrencyRates?.(nextUsd, nextJod);
  };

  const handleInsertTplVar = (token: string) => {
    const el = tplBodyRef.current;
    if (!el) {
      setTplBody((prev) => `${prev}${prev.endsWith(' ') || prev === '' ? '' : ' '}${token}`);
      return;
    }
    const start = el.selectionStart ?? tplBody.length;
    const end = el.selectionEnd ?? tplBody.length;
    const next = tplBody.slice(0, start) + token + tplBody.slice(end);
    setTplBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + token.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSaveWaTemplate = () => {
    const cleanName = tplName.trim();
    const cleanBody = tplBody.trim();
    if (!cleanName || !cleanBody) {
      showNotice('يرجى إدخال اسم القالب ونص الرسالة قبل الحفظ.');
      return;
    }

    let nextList: ContractWhatsAppTemplate[];
    if (editingTplId) {
      nextList = waTemplates.map((t) =>
        t.id === editingTplId
          ? {
              ...t,
              name: cleanName,
              description: tplDesc.trim() || 'قالب رسالة مهنية مخصص (إعدادات التطبيق)',
              body: tplBody,
            }
          : t
      );
      showNotice(`تم تحديث القالب المهني "${cleanName}" بنجاح وسيظهر في عقود المشاريع.`);
    } else {
      const created: ContractWhatsAppTemplate = {
        id: `tpl-custom-${Date.now()}`,
        name: cleanName,
        description: tplDesc.trim() || 'قالب رسالة مهنية محفوظ في إعدادات التطبيق',
        mode: 'concise_pdf',
        body: tplBody,
        isCustom: true,
      };
      nextList = [created, ...waTemplates];
      showNotice(`تم حفظ القالب المهني "${cleanName}" بنجاح ويمكن استخدامه الآن في العقود.`);
    }
    updateSettings({ customWaTemplates: nextList });
    setEditingTplId(null);
    setTplName('');
    setTplDesc('');
    setTplBody(DEFAULT_ARABIC_WA_TEMPLATE_BODY);
  };

  const handleEditWaTemplate = (tpl: ContractWhatsAppTemplate) => {
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplDesc(tpl.description || '');
    setTplBody(tpl.body);
  };

  const handleDuplicateWaTemplate = (tpl: ContractWhatsAppTemplate) => {
    setEditingTplId(null);
    setTplName(`${tpl.name} (نسخة)`);
    setTplDesc(tpl.description || '');
    setTplBody(tpl.body);
    showNotice(`تم تحميل "${tpl.name}" كقالب جديد للتعديل والحفظ.`);
  };

  const handleDeleteWaTemplate = (id: string) => {
    const nextList = waTemplates.filter((t) => t.id !== id);
    updateSettings({ customWaTemplates: nextList });
    if (editingTplId === id) {
      setEditingTplId(null);
      setTplName('');
      setTplDesc('');
      setTplBody(DEFAULT_ARABIC_WA_TEMPLATE_BODY);
    }
    showNotice('تم حذف قالب الرسالة.');
  };

  const handleBackup = () => {
    const exportedPayload: ErpBackupSnapshot = backupSnapshot ?? {
      version: '3.0-cloud',
      exportedAt: new Date().toISOString(),
      companyName: settings.companyNameAr || 'الروافد لحلول الطاقة البديلة - ERP',
      settings,
      projects: [],
      clients: [],
      suppliers: [],
      ledgerEntries: [],
      products: [],
      invoices: [],
      dailySales: [],
      expenses: [],
      checks: [],
      payrolls: [],
      tickets: [],
      solarSystems: [],
      currencies: [],
      partners: [],
      partnerMovements: [],
      savedContracts: [],
      contractCatalog: [],
      contractAttachments: [],
      dailyGoals: [],
      quotations: [],
      wizardTemplates: [],
      suppliersDirectory: settings.suppliersDirectory || [],
    };

    const jsonText = JSON.stringify(exportedPayload, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `rawafid_cloud_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    showNotice(
      `تم تصدير النسخة الاحتياطية السحابية بنجاح (${exportedPayload.projects.length} مشروع، ${exportedPayload.products.length} صنف، ${exportedPayload.savedContracts.length} عقد، ${exportedPayload.clients.length} عميل، ${exportedPayload.quotations.length} عرض سعر).`
    );
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const selectedMode = restoreMode;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed || typeof parsed !== 'object') {
          showNotice('ملف النسخة الاحتياطية غير صالح.');
          return;
        }
        if (!onRestoreBackupSnapshot) {
          showNotice('معالج الاسترجاع السحابي غير متاح حالياً.');
          return;
        }
        setIsRestoringBackup(true);
        await onRestoreBackupSnapshot(parsed, { mode: selectedMode });
        showNotice(
          selectedMode === 'merge'
            ? 'تم دمج النسخة الاحتياطية مع السحابة بنجاح دون حذف أي زبائن أو عقود أو عمليات حالية.'
            : 'تمت استعادة النسخة الاحتياطية وحفظ جميع السجلات في قاعدة البيانات السحابية بنجاح.'
        );
      } catch {
        showNotice('تعذر قراءة أو استعادة ملف النسخة الاحتياطية — تأكد من أنه ملف JSON صالح.');
      } finally {
        setIsRestoringBackup(false);
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Settings className="w-6 h-6 text-amber-400" />
            إعدادات النظام وتخصيص الشركة والعملة (System Settings)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            ضبط معلومات الشركة الافتراضية، العملة الرسمية (الشيكل ₪ وخيارات الدولار والدينار)، مرونة الأرقام، وتفضيلات العرض.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetSettings();
            onThemeChange('light');
            showNotice('تمت استعادة الإعدادات الافتراضية بنجاح (العملة الرسمية: الشيكل ₪ · المظهر النهاري).');
          }}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-2 transition self-start sm:self-auto"
        >
          <RotateCcw className="w-4 h-4 text-amber-400" />
          استعادة الإعدادات الافتراضية
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {isCloudActive && isBootstrapAdminEmail(user?.email) && (
        <section className="bg-slate-900/90 rounded-2xl p-5 border border-amber-500/30 shadow-lg space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-amber-300 flex items-center gap-2"><ShieldAlert className="w-5 h-5" />الإدارة الطارئة (Emergency Administration)</h3>
              <p className="text-xs text-slate-400 mt-1">فحص Auth/claims وملف المستخدم وWorkspace والعضوية، مع إصلاح أفضل جهد لحساب Bootstrap الموثق.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={isEmergencyCheckRunning} onClick={() => void runEmergencyHealthCheck(false)} className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-bold disabled:opacity-50">فحص صحة النظام</button>
              <button type="button" disabled={isEmergencyCheckRunning} onClick={() => void runEmergencyHealthCheck(true)} className="px-3 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-black disabled:opacity-50">{isEmergencyCheckRunning ? 'جارٍ التنفيذ...' : 'إصلاح العضوية/الوصول'}</button>
            </div>
          </div>
          <p className="text-[11px] text-amber-100/80">الحساب المسموح: {user?.email}. يعتمد الإصلاح على قواعد Firestore المنشورة؛ لا يتجاوز قواعداً رافضة ولا يصلح فقدان حساب Auth أو تعطل مشروع Firebase.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {teamUsers.map((member) => <div key={member.uid} className="rounded-lg bg-slate-950/60 border border-slate-800 p-2 text-[11px] text-slate-300"><b className="text-white">{member.displayName || member.email}</b><div>{member.email} · {member.role} · {member.workspaceId}</div></div>)}
          </div>
          {emergencyReport.length > 0 && <pre dir="auto" className="whitespace-pre-wrap break-words rounded-xl bg-slate-950 p-3 border border-slate-800 text-[11px] text-emerald-200">{emergencyReport.join('\\n')}</pre>}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Company Identity */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Building2 className="w-5 h-5 text-amber-400" />
            معلومات الشركة والهوية الرسمية
          </h3>

          {/* Logo preview & upload */}
          <div className="flex flex-wrap items-center gap-4 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
            <div className="w-28 h-20 rounded-xl bg-white p-1.5 border border-amber-500/30 flex items-center justify-center overflow-hidden shrink-0">
              <RawafidLogo variant="full" width={96} height={64} customSrc={settings.logoDataUrl || undefined} />
            </div>
            <div className="flex-1 min-w-[180px] space-y-2">
              <p className="text-xs font-bold text-white">شعار الشركة المعتمد في النظام والعقود</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] hover:bg-amber-400 transition flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" /> رفع شعار مخصص
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({ logoDataUrl: OFFICIAL_LOGO_PATH });
                    showNotice('تمت استعادة شعار الروافد الرسمي وحفظه سحابياً.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 text-[11px] font-medium transition"
                >
                  استعادة الشعار الأصلي
                </button>
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">اسم الشركة (بالعربية)</label>
              <input
                type="text"
                value={settings.companyNameAr}
                onChange={(e) => updateSettings({ companyNameAr: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">اسم الشركة (بالإنجليزية)</label>
              <input
                type="text"
                value={settings.companyNameEn}
                onChange={(e) => updateSettings({ companyNameEn: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-medium mb-1">الوصف التخصصي والوكالات</label>
              <input
                type="text"
                value={settings.taglineAr}
                onChange={(e) => updateSettings({ taglineAr: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">المقر الرئيسي (العنوان)</label>
              <input
                type="text"
                value={settings.locationAr}
                onChange={(e) => updateSettings({ locationAr: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">نسبة ضريبة القيمة المضافة الافتراضية (%)</label>
              <input
                type="number"
                step="any"
                value={settings.vatRate}
                onChange={(e) => updateSettings({ vatRate: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Authorized Managers */}
          <div className="space-y-2 pt-2 border-t border-slate-800 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-400">الإدارة والمفوضون بالتوقيع والتواصل</span>
              <button
                type="button"
                onClick={handleAddManager}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700 text-[11px] font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> إضافة مسؤول
              </button>
            </div>
            <div className="space-y-2">
              {settings.managers.map((m, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={m.name}
                    onChange={(e) => handleManagerChange(idx, 'name', e.target.value)}
                    placeholder="الاسم والصفة"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    value={m.phone}
                    onChange={(e) => handleManagerChange(idx, 'phone', e.target.value)}
                    placeholder="رقم الهاتف"
                    className="w-36 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  {settings.managers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveManager(idx)}
                      className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Currency & Exchange Rates */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Coins className="w-5 h-5 text-amber-400" />
            العملة الرسمية وأسعار الصرف
          </h3>

          <div className="space-y-3 text-xs">
            <label className="block text-slate-300 font-bold">اختر العملة الرسمية المعتمدة في النظام:</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['ILS', 'USD', 'JOD'] as OfficialCurrencyCode[]).map((code) => {
                const meta = CURRENCY_META[code];
                const active = settings.officialCurrency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      updateSettings({ officialCurrency: code });
                      showNotice(`تم تعيين ${meta.nameAr} (${meta.symbol}) كعملة العرض الرسمية.`);
                    }}
                    className={`p-3.5 rounded-xl border-2 text-right transition space-y-1 ${
                      active
                        ? 'bg-amber-500/15 border-amber-500 text-white shadow-md'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-black text-base text-amber-400">{meta.symbol}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-300">
                        {meta.code}
                      </span>
                    </div>
                    <div className="font-bold text-xs">{meta.nameAr}</div>
                    {code === 'ILS' && (
                      <span className="inline-block text-[10px] text-emerald-400 font-semibold">
                        العملة الرسمية الأساسية
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-950/60 p-4 rounded-xl border border-slate-800">
            <div>
              <label className="block text-slate-300 font-medium mb-1">سعر صرف الدولار (1 USD = ؟ ₪ شيكل)</label>
              <input
                type="number"
                step="0.01"
                value={settings.ilsPerUsd}
                onChange={(e) => handleCurrencyRateChange('ilsPerUsd', Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">سعر صرف الدينار الأردني (1 JOD = ؟ ₪ شيكل)</label>
              <input
                type="number"
                step="0.01"
                value={settings.ilsPerJod}
                onChange={(e) => handleCurrencyRateChange('ilsPerJod', Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>

            <label className="sm:col-span-2 flex items-center gap-2.5 pt-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={settings.convertDisplayByRate}
                onChange={(e) => updateSettings({ convertDisplayByRate: e.target.checked })}
                className="w-4 h-4 accent-amber-500 rounded"
              />
              <span>تحويل الأرقام تلقائياً حسب سعر الصرف عند التبديل بين الشيكل والدولار والدينار</span>
            </label>
          </div>

          {/* Flexible Inputs & Engineering / Price Warnings */}
          <div className="space-y-3 pt-2 border-t border-slate-800 text-xs">
            <h4 className="font-bold text-amber-400 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              خيارات الإدخال الحر والتنبيهات (بدون قيود حد أعلى أو أدنى)
            </h4>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/60 border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowUncappedInputs}
                onChange={(e) => updateSettings({ allowUncappedInputs: e.target.checked })}
                className="w-4 h-4 mt-0.5 accent-amber-500"
              />
              <div>
                <div className="font-bold text-white">السماح بإدخال أي رقم بحرية تامة في الكابلات والأسعار</div>
                <div className="text-[11px] text-slate-400">
                  يتيح كتابة أي قيمة لأطوال ومقاطع الكابلات والقدرات والأسعار بدون فرض حد أعلى أو أدنى إجباري.
                </div>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-950/60 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showPriceWarnings}
                  onChange={(e) => updateSettings({ showPriceWarnings: e.target.checked })}
                  className="w-4 h-4 accent-amber-500"
                />
                <span className="text-slate-200 font-medium">إظهار تنبيهات الأسعار غير الاعتيادية</span>
              </label>

              <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-950/60 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showEngineeringWarnings}
                  onChange={(e) => updateSettings({ showEngineeringWarnings: e.target.checked })}
                  className="w-4 h-4 accent-amber-500"
                />
                <span className="text-slate-200 font-medium">إظهار التنبيهات الهندسية للكابلات</span>
              </label>
            </div>
          </div>
        </div>

        {/* 3. Theme & Display Preferences */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Palette className="w-5 h-5 text-amber-400" />
            تفضيلات المظهر والعرض
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            {THEME_OPTIONS.map((t) => {
              const active = currentTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onThemeChange(t.id);
                    showNotice(`تم تفعيل ثيم "${t.label}".`);
                  }}
                  className={`p-3 rounded-xl border-2 text-right transition flex items-center gap-2.5 ${
                    active
                      ? 'bg-amber-500/15 border-amber-500 text-white font-bold'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                    style={{ backgroundColor: t.dotColor }}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-300 font-medium flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-amber-400" /> كثافة عرض الجداول والبطاقات:
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => updateSettings({ displayDensity: 'comfortable' })}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  settings.displayDensity === 'comfortable'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                مريح (Comfortable)
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ displayDensity: 'compact' })}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  settings.displayDensity === 'compact'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                مكثف (Compact)
              </button>
            </div>
          </div>
        </div>

        {/* 4. Backup, Restore & Catalog Tools */}
        <div className="bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Sparkles className="w-5 h-5 text-amber-400" />
            أدوات البيانات والمستودع الذكية
          </h3>

          <p className="text-xs text-slate-400 leading-relaxed">
            جميع الزبائن والعقود والمشاريع والفواتير تُحفظ مباشرة في قاعدة البيانات السحابية (<span className="font-mono text-emerald-300">rawafid-main</span>) ولا تُحذف عند رفع تحديث جديد أو إعادة نشر الموقع. يُنصح بتنزيل نسخة أمان JSON قبل أي تحديث كبير.
          </p>

          <div
            className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              pendingWritesCount > 0
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {pendingWritesCount > 0
                  ? `يوجد ${pendingWritesCount} عملية معلقة بانتظار الرفع إلى السحابة — اضغط مزامنة قبل تحديث الموقع.`
                  : 'جميع العمليات والزبائن والعقود محفوظة ومزامنة سحابياً — إعادة النشر لن تحذف شيئاً.'}
              </span>
            </div>
            {pendingWritesCount > 0 && onRetryPendingWrites && (
              <button
                type="button"
                disabled={isRetryingPendingWrites}
                onClick={async () => {
                  const res = await onRetryPendingWrites();
                  if (res.remaining === 0) {
                    showNotice(`تمت مزامنة ${res.succeeded} عملية بنجاح إلى السحابة.`);
                  } else {
                    showNotice(`نجحت ${res.succeeded} عملية وبقيت ${res.remaining} عمليات معلقة.`);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center gap-1.5"
              >
                {isRetryingPendingWrites ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                مزامنة المعلق الآن
              </button>
            )}
          </div>

          {backupSnapshot && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <div className="text-center">
                <span className="text-slate-400 block">العملاء</span>
                <span className="font-mono font-bold text-emerald-400">{backupSnapshot.clients.length}</span>
              </div>
              <div className="text-center">
                <span className="text-slate-400 block">العقود</span>
                <span className="font-mono font-bold text-sky-400">{backupSnapshot.savedContracts.length}</span>
              </div>
              <div className="text-center">
                <span className="text-slate-400 block">المشاريع</span>
                <span className="font-mono font-bold text-white">{backupSnapshot.projects.length}</span>
              </div>
              <div className="text-center">
                <span className="text-slate-400 block">الفواتير</span>
                <span className="font-mono font-bold text-white">{backupSnapshot.invoices.length}</span>
              </div>
              <div className="text-center">
                <span className="text-slate-400 block">القيود</span>
                <span className="font-mono font-bold text-amber-400">{backupSnapshot.ledgerEntries.length}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={handleBackup}
              className="sm:col-span-2 p-3.5 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-700 text-amber-400 font-bold flex items-center justify-center gap-2 transition"
            >
              <Download className="w-4 h-4" />
              تنزيل نسخة أمان سحابية كاملة قبل التحديث (Backup JSON)
            </button>

            <button
              type="button"
              disabled={isRestoringBackup}
              onClick={() => {
                setRestoreMode('merge');
                restoreInputRef.current?.click();
              }}
              className="p-3.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              استعادة ودمج ذكي (يحفظ العمليات الحالية)
            </button>

            <button
              type="button"
              disabled={isRestoringBackup}
              onClick={() => {
                setRestoreMode('replace');
                restoreInputRef.current?.click();
              }}
              className="p-3.5 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-700 text-sky-300 font-bold flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              استعادة واستبدال كامل من ملف
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json"
              onChange={handleRestore}
              className="hidden"
            />

            {onReseedMissingProducts && (
              <button
                type="button"
                onClick={() => {
                  const added = onReseedMissingProducts();
                  if (added > 0) {
                    showNotice(`تمت إضافة ${added} صنف قياسي جديد (كابلات، قواطع، هياكل، بطاريات، وملحقات) إلى المستودع.`);
                  } else {
                    showNotice('جميع الأصناف القياسية متوفرة بالفعل في المستودع.');
                  }
                }}
                className="sm:col-span-2 p-3.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold flex items-center justify-center gap-2 transition"
              >
                <PackagePlus className="w-4 h-4" />
                إضافة/تحديث الأصناف القياسية الناقصة في المستودع (ألواح، كابلات، قواطع، هياكل، أدوات)
              </button>
            )}

            {onResetOperationalData && (
              <div className="sm:col-span-2 pt-2 border-t border-slate-800 space-y-2">
                {!confirmResetOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="w-full p-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/35 text-red-400 font-bold flex items-center justify-center gap-2 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    تصفير السجلات التشغيلية والتجريبية (بدء استخدام نظيف)
                  </button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/40 space-y-2.5 text-xs">
                    <p className="text-red-300 font-bold leading-relaxed">
                      تنبيه: سيتم مسح العملاء، المشاريع، الفواتير، المبيعات اليومية، المصاريف، الشيكات، الصيانة، العقود، والأرصدة مع الإبقاء على المخزون ودليل الموردين والأسعار. هل تريد المتابعة؟
                    </p>
                    <div className="flex flex-wrap gap-2 justify-end">
                      <button
                        type="button"
                        disabled={isResetting}
                        onClick={() => setConfirmResetOpen(false)}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 font-semibold"
                      >
                        تراجع
                      </button>
                      <button
                        type="button"
                        disabled={isResetting}
                        onClick={async () => {
                          setIsResetting(true);
                          try {
                            await onResetOperationalData();
                            setConfirmResetOpen(false);
                            showNotice('تم تصفير جميع السجلات التشغيلية والتجريبية بنجاح — النظام جاهز لاستخدام نظيف.');
                          } finally {
                            setIsResetting(false);
                          }
                        }}
                        className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {isResetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        تأكيد التصفير النظيف الآن
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4.5 Professional WhatsApp Message Templates */}
        <div className="lg:col-span-2 bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-emerald-400" />
                قوالب رسائل واتساب احترافية (WhatsApp Templates)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                أنشئ واحفظ عدة قوالب رسائل واتساب احترافية مع متغيرات ديناميكية مثل {'{اسم_العميل}'} و {'{رقم_العقد}'} و {'{سعة_النظام}'} لاستخدامها مباشرة في العقود.
              </p>
            </div>
            <div className="text-xs text-emerald-300 font-semibold tabular-nums self-start sm:self-auto">
              <span>{waTemplates.length} قالب مخصص محفوظ</span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="text-slate-400">{BUILT_IN_WHATSAPP_TEMPLATES.length} قوالب أساسية</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-5 items-start">
            {/* Create / Edit Template Form */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-amber-400">
                  {editingTplId ? 'تعديل قالب محفوظ' : 'إنشاء قالب رسالة واتساب احترافي جديد'}
                </span>
                {editingTplId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTplId(null);
                      setTplName('');
                      setTplDesc('');
                      setTplBody(DEFAULT_ARABIC_WA_TEMPLATE_BODY);
                    }}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">اسم القالب</label>
                  <input
                    type="text"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="مثال: رسالة اعتماد نظام هجين مع PDF"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">وصف مختصر (اختياري)</label>
                  <input
                    type="text"
                    value={tplDesc}
                    onChange={(e) => setTplDesc(e.target.value)}
                    placeholder="مثال: ترسل مع نسخة العميل للعقود السكنية"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Dynamic Variables Chips */}
              <div className="space-y-1.5 bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-slate-300">
                    إدراج متغير ديناميكي في موضع المؤشر:
                  </span>
                  <span className="text-[10px] text-slate-400">
                    يدعم المتغيرات العربية {'{اسم_العميل}'} والإنجليزية
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WHATSAPP_DYNAMIC_VARIABLES.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => handleInsertTplVar(v.token)}
                      className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-amber-500/20 border border-slate-700 hover:border-amber-500/50 text-[10px] font-bold text-amber-300 transition flex items-center gap-1"
                      title={`إدراج ${v.token}`}
                    >
                      <Plus className="w-2.5 h-2.5 shrink-0" />
                      <span>{v.token}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-300">
                    نص الرسالة المهنية
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowTplSamplePreview((v) => !v)}
                    className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                  >
                    {showTplSamplePreview ? 'إخفاء المعاينة التجريبية' : 'عرض المعاينة التجريبية'}
                  </button>
                </div>
                <textarea
                  ref={tplBodyRef}
                  rows={6}
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  dir="rtl"
                  placeholder="اكتب نص رسالة الواتساب مع إدراج المتغيرات مثل {اسم_العميل} و {رقم_العقد} و {سعة_النظام}..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-500"
                />
              </div>

              {showTplSamplePreview && tplBody.trim() && (
                <div className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3 space-y-1">
                  <div className="text-[10px] font-bold text-emerald-400">
                    معاينة تجريبية للنص بعد تعويض المتغيرات:
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-200 leading-relaxed max-h-36 overflow-y-auto">
                    {resolveSampleWhatsAppPreview(
                      tplBody,
                      settings.companyNameAr,
                      settings.managers?.[0]?.phone
                    )}
                  </pre>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setTplBody(DEFAULT_ARABIC_WA_TEMPLATE_BODY)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  تعبئة القالب الافتراضي
                </button>
                <button
                  type="button"
                  onClick={handleSaveWaTemplate}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 transition"
                >
                  <Save className="w-4 h-4" />
                  {editingTplId ? 'حفظ تعديلات القالب' : 'حفظ القالب للاستخدام في العقود'}
                </button>
              </div>
            </div>

            {/* Saved Templates List + Built-in Presets */}
            <div className="space-y-3 text-xs">
              <div className="text-xs font-bold text-slate-300">
                القوالب المحفوظة ({waTemplates.length})
              </div>
              {waTemplates.length === 0 ? (
                <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-xl p-6 text-center text-slate-400 space-y-1.5">
                  <p className="font-bold text-slate-300">لا توجد قوالب مخصصة محفوظة بعد</p>
                  <p className="text-[11px]">
                    أنشئ قالباً من النموذج المجاور باستخدام {'{اسم_العميل}'} و {'{رقم_العقد}'} و {'{سعة_النظام}'} ليظهر مباشرة في واجهة العقود.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                  {waTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className={`p-3.5 rounded-xl border transition space-y-2 ${
                        editingTplId === tpl.id
                          ? 'bg-emerald-500/10 border-emerald-500/50'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{tpl.name}</div>
                          {tpl.description && (
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">{tpl.description}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDuplicateWaTemplate(tpl)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300"
                            title="استنساخ كقالب جديد"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditWaTemplate(tpl)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300"
                            title="تعديل القالب"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWaTemplate(tpl.id)}
                            className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400"
                            title="حذف القالب"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-300 bg-slate-900/70 border border-slate-800/80 rounded-lg p-2 max-h-24 overflow-y-auto leading-relaxed">
                        {tpl.body}
                      </pre>
                    </div>
                  ))}
                </div>
              )}

              {/* Built-in Starter Presets for 1-click cloning */}
              <div className="pt-2 border-t border-slate-800/80 space-y-2">
                <div className="text-[11px] font-bold text-slate-400">
                  قوالب النظام الجاهزة (انقر لاستخدامها كنقطة بداية):
                </div>
                <div className="space-y-1.5">
                  {BUILT_IN_WHATSAPP_TEMPLATES.filter((t) => t.mode !== 'full_table' && t.body).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleDuplicateWaTemplate(preset)}
                      className="w-full text-right px-3 py-2 rounded-lg bg-slate-950/60 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/40 transition flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] font-semibold text-slate-200 truncate">{preset.name}</span>
                      <span className="text-[10px] text-amber-400 font-bold shrink-0">استنساخ وتخصيص</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Cloud Database Sync & Team RBAC Permissions */}
        <div className="lg:col-span-2 bg-slate-900/90 rounded-2xl p-6 border border-slate-800 shadow-lg space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Cloud className="w-5 h-5 text-sky-400" />
                المزامنة السحابية وصلاحيات الفريق (Firebase Cloud & RBAC)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                اربط بيانات الشركة بالسحابة للمشاركة الفورية بين الإدارة والمهندسين والمحاسبين مع التحكم بصلاحيات كل عضو.
              </p>
            </div>
            {!isCloudActive ? (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 transition self-start"
              >
                {isSigningIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                تسجيل الدخول بحساب Google
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {onMigrateLocalToCloud && (
                  <button
                    type="button"
                    disabled={isMigrating || profile?.role === 'pending'}
                    onClick={async () => {
                      setIsMigrating(true);
                      try {
                        const res = await onMigrateLocalToCloud();
                        showNotice(`تم ترحيل ومزامنة ${res.uploadedCount} سجل إلى قاعدة البيانات السحابية بنجاح.`);
                      } catch {
                        showNotice('تعذر إتمام الترحيل السحابي — تحقق من الصلاحيات أو الاتصال.');
                      } finally {
                        setIsMigrating(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-1.5 transition"
                  >
                    {isMigrating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                    ترحيل البيانات المحلية إلى السحابة
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700"
                >
                  تسجيل الخروج
                </button>
              </div>
            )}
          </div>

          {isCloudActive && profile ? (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                <div>
                  <span className="text-slate-400 block">الحساب المتصل:</span>
                  <span className="text-white font-bold">{profile.displayName}</span>
                  <span className="text-slate-400 block font-mono text-[11px]">{profile.email}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">الدور الوظيفي (RBAC):</span>
                  <span className="text-amber-400 font-bold text-sm">
                    {profile.role === 'admin'
                      ? 'مدير النظام (Admin)'
                      : profile.role === 'partner'
                        ? 'شريك (Partner)'
                        : profile.role === 'engineer'
                          ? 'مهندس مواقع (Engineer)'
                          : profile.role === 'accountant'
                            ? 'محاسب (Accountant)'
                            : 'قيد المراجعة (Pending)'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">مساحة العمل السحابية (Workspace):</span>
                  <span className="text-emerald-400 font-mono font-bold">{profile.workspaceId}</span>
                </div>
              </div>

              {(profile.role === 'admin' || isBootstrapAdminEmail(user?.email)) && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="font-bold text-amber-400 flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      إدارة أعضاء الفريق والصلاحيات ({teamUsers.length})
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      يمكنك تعديل اسم أي عضو مباشرة أو منح الصلاحية بالبريد الإلكتروني أو من الجدول بعد تسجيل الدخول
                    </span>
                  </div>

                  {/* Pre-authorized System Admins */}
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 space-y-2">
                    <div className="text-[11px] font-bold text-amber-300">
                      حسابات مدراء النظام المفعّلة تلقائياً (مدير النظام - Admin):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {BOOTSTRAP_ADMIN_EMAILS.map((adminEmail) => {
                        const signedInMember = teamUsers.find(
                          (m) => m.email.trim().toLowerCase() === adminEmail
                        );
                        const label =
                          signedInMember?.displayName ||
                          BOOTSTRAP_ADMIN_NAMES[adminEmail] ||
                          adminEmail;
                        return (
                          <div
                            key={adminEmail}
                            className="flex items-center gap-2 bg-slate-950/80 border border-amber-500/30 rounded-lg px-2.5 py-1.5 text-[11px]"
                          >
                            <span className="font-bold text-white">{label}</span>
                            <span className="font-mono text-slate-400" dir="ltr">{adminEmail}</span>
                            <span className="text-emerald-400 font-bold">
                              {signedInMember ? 'مدير النظام (متصل)' : 'مدير النظام (تلقائي عند الدخول)'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Pre-authorize / Grant permission by Google Email */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5 text-emerald-400" />
                      منح صلاحية لمستخدم جديد (عبر بريد Google)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="الاسم الكامل (مثال: م. مالك حريبات)"
                        className="sm:col-span-4 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                      />
                      <input
                        type="email"
                        dir="ltr"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="user@gmail.com"
                        className="sm:col-span-4 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as Exclude<UserRole, 'pending'>)}
                        className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                      >
                        <option value="admin">مدير النظام (admin)</option>
                        <option value="partner">شريك (partner)</option>
                        <option value="engineer">مهندس (engineer)</option>
                        <option value="accountant">محاسب (accountant)</option>
                      </select>
                      <button
                        type="button"
                        disabled={isSavingInvite || !inviteEmail.trim()}
                        onClick={async () => {
                          setIsSavingInvite(true);
                          try {
                            await upsertWorkspaceInvite(inviteEmail, inviteName, inviteRole);
                            showNotice(`تم تفويض البريد ${inviteEmail.trim()} بصلاحية ${inviteRole} بنجاح.`);
                            setInviteEmail('');
                            setInviteName('');
                          } catch {
                            showNotice('تعذر حفظ الدعوة في قاعدة البيانات — إذا سجّل المستخدم دخوله مسبقاً يمكنك تفعيله مباشرة من الجدول أدناه.');
                          } finally {
                            setIsSavingInvite(false);
                          }
                        }}
                        className="sm:col-span-2 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        {isSavingInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>منح الصلاحية</span>
                      </button>
                    </div>

                    {teamInvites.length > 0 && (
                      <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-400">
                          البريد الإلكتروني المفوّض مسبقاً ({teamInvites.length}):
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {teamInvites.map((inv) => (
                            <div
                              key={inv.id}
                              className="flex items-center gap-2 bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="font-bold text-white">{inv.displayName}</span>
                              <span className="text-slate-400 font-mono">{inv.email}</span>
                              <span className="text-amber-400 font-bold">({inv.role})</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteWorkspaceInvite(inv.id);
                                  showNotice(`تم إلغاء تفويض ${inv.email}.`);
                                }}
                                className="text-red-400 hover:text-red-300"
                                title="إلغاء التفويض"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="overflow-x-auto bg-slate-950/70 rounded-xl border border-slate-800">
                    <table className="w-full text-right text-xs text-slate-300">
                      <thead className="bg-slate-900 text-slate-400">
                        <tr>
                          <th className="p-3">المستخدم (قابل للتعديل)</th>
                          <th className="p-3">البريد الإلكتروني</th>
                          <th className="p-3">الصلاحية (Role)</th>
                          <th className="p-3">مساحة العمل (Workspace)</th>
                          <th className="p-3 text-center">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {teamUsers.map((member) => {
                          const isSelf = member.uid === profile.uid;
                          const isEditingName = editingMemberUid === member.uid;
                          return (
                            <tr key={member.uid} className="hover:bg-slate-800/40">
                              <td className="p-3">
                                {isEditingName ? (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      value={editingMemberName}
                                      onChange={(e) => setEditingMemberName(e.target.value)}
                                      className="bg-slate-900 border border-amber-500/60 rounded-lg px-2.5 py-1 text-xs text-white w-44 focus:outline-none"
                                      autoFocus
                                    />
                                    <button
                                      type="button"
                                      disabled={savingUid === member.uid || !editingMemberName.trim()}
                                      onClick={async () => {
                                        setSavingUid(member.uid);
                                        try {
                                          await updateTeamMemberAccess(
                                            member.uid,
                                            member.role,
                                            member.workspaceId,
                                            editingMemberName.trim()
                                          );
                                          setEditingMemberUid(null);
                                          showNotice(`تم تعديل الاسم إلى ${editingMemberName.trim()}.`);
                                        } catch {
                                          showNotice('تعذر حفظ تعديل الاسم — تحقق من الصلاحيات.');
                                        } finally {
                                          setSavingUid(null);
                                        }
                                      }}
                                      className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                                    >
                                      حفظ
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingMemberUid(null)}
                                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px]"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-white">{member.displayName}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingMemberUid(member.uid);
                                        setEditingMemberName(member.displayName || '');
                                      }}
                                      className="p-1 rounded-md bg-slate-800/80 hover:bg-slate-700 text-amber-300 transition"
                                      title="تعديل الاسم"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </td>
                              <td className="p-3 font-mono text-slate-400">{member.email}</td>
                              <td className="p-3">
                                <select
                                  disabled={savingUid === member.uid || isSelf}
                                  value={member.role}
                                  onChange={async (e) => {
                                    const nextRole = e.target.value as UserRole;
                                    const nextWs =
                                      nextRole === 'pending' ? `ws-${member.uid}` : SHARED_WORKSPACE_ID;
                                    setSavingUid(member.uid);
                                    try {
                                      await updateTeamMemberAccess(member.uid, nextRole, nextWs);
                                      showNotice(`تم تحديث صلاحية ${member.displayName} إلى ${nextRole}.`);
                                    } catch {
                                      showNotice('تعذر تحديث الصلاحية — تحقق من اتصال السحابة.');
                                    } finally {
                                      setSavingUid(null);
                                    }
                                  }}
                                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white disabled:opacity-60"
                                >
                                  <option value="admin">مدير النظام (admin)</option>
                                  <option value="partner">شريك (partner)</option>
                                  <option value="engineer">مهندس (engineer)</option>
                                  <option value="accountant">محاسب (accountant)</option>
                                  <option value="pending">غير مصرّح / معلّق (pending)</option>
                                </select>
                              </td>
                              <td className="p-3">
                                <select
                                  disabled={savingUid === member.uid || isSelf}
                                  value={member.workspaceId}
                                  onChange={async (e) => {
                                    setSavingUid(member.uid);
                                    try {
                                      await updateTeamMemberAccess(member.uid, member.role, e.target.value);
                                      showNotice(`تم تحديث مساحة عمل ${member.displayName}.`);
                                    } catch {
                                      showNotice('تعذر تحديث مساحة العمل — تحقق من اتصال السحابة.');
                                    } finally {
                                      setSavingUid(null);
                                    }
                                  }}
                                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono disabled:opacity-60"
                                >
                                  <option value={SHARED_WORKSPACE_ID}>{SHARED_WORKSPACE_ID} (مشتركة)</option>
                                  <option value={`ws-${member.uid}`}>ws-{member.uid.slice(0, 8)}... (خاصة)</option>
                                </select>
                              </td>
                              <td className="p-3 text-center">
                                {!isSelf ? (
                                  <button
                                    type="button"
                                    disabled={savingUid === member.uid}
                                    onClick={async () => {
                                      setSavingUid(member.uid);
                                      try {
                                        await removeTeamMember(member.uid);
                                        showNotice(`تم إزالة ${member.displayName} من قائمة الفريق.`);
                                      } catch {
                                        showNotice('تعذر إزالة العضو — تحقق من الصلاحيات.');
                                      } finally {
                                        setSavingUid(null);
                                      }
                                    }}
                                    className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition"
                                    title="حذف العضو وسحب الوصول"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-500">حسابك</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 text-[11px] text-sky-200 leading-relaxed">
                <strong>تنبيه النطاق المصرّح به للنشر (Production Domain):</strong>{' '}
                تأكد من إضافة النطاق <span className="font-mono text-amber-300">rawafid-nu.vercel.app</span> ضمن قائمة
                <span className="font-mono mx-1">Authentication → Settings → Authorized domains</span> في لوحة تحكم Firebase لضمان تسجيل دخول Google من أي جهاز أو متصفح.
                {isRestoringBackup && (
                  <span className="block mt-1 text-emerald-300 font-bold">جاري مزامنة النسخة الاحتياطية المسترجعة إلى السحابة...</span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              المزامنة السحابية هي الوضع المعتمد في النظام لحفظ كافة البيانات مركزياً ومشاركتها عبر الأجهزة. سجّل الدخول بحساب Google المصرّح به للوصول إلى قاعدة البيانات.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
