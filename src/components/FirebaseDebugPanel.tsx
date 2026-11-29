import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useAppSettings } from '../contexts/SettingsContext';
import {
  DiagnosticOpResult,
  FirebaseDiagnosticReport,
  runFirebaseReadDiagnostics,
  runFirebaseWriteTests,
} from '../services/firebaseDiagnostics';
import { Product, Project, SolarSystemPackage } from '../types';

interface FirebaseDebugPanelProps {
  products: Product[];
  solarSystems: SolarSystemPackage[];
  projects: Project[];
  inquiryEmails?: string[];
}

function StatusBadge({ status }: { status?: DiagnosticOpResult['status'] }) {
  if (status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold">
        <CheckCircle2 className="w-3 h-3" />
        <span>ناجح</span>
      </span>
    );
  }
  if (status === 'missing') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[11px] font-bold">
        <Activity className="w-3 h-3" />
        <span>غير منشأ</span>
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-bold">
        <AlertTriangle className="w-3 h-3" />
        <span>تنبيه</span>
      </span>
    );
  }
  if (status === 'denied') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/40 text-red-300 text-[11px] font-bold">
        <ShieldX className="w-3 h-3" />
        <span>مرفوض (permission-denied)</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/40 text-red-300 text-[11px] font-bold">
      <AlertTriangle className="w-3 h-3" />
      <span>خطأ</span>
    </span>
  );
}

export const FirebaseDebugPanel: React.FC<FirebaseDebugPanelProps> = ({
  products,
  solarSystems,
  projects,
  inquiryEmails,
}) => {
  const { profile, ensureWorkspaceMembership } = useAuth();
  const { settings, flushSettingsSave } = useAppSettings();

  const [report, setReport] = useState<FirebaseDiagnosticReport | null>(null);
  const [loadingRead, setLoadingRead] = useState(false);
  const [loadingWrite, setLoadingWrite] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [repairLogs, setRepairLogs] = useState<string[] | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const runReadChecks = useCallback(async () => {
    setLoadingRead(true);
    try {
      const next = await runFirebaseReadDiagnostics({ profile });
      setReport((prev) => ({
        ...next,
        writeSettingsTest: prev?.writeSettingsTest,
        writePublicCatalogTest: prev?.writePublicCatalogTest,
        permissions: {
          ...next.permissions,
          canWriteAppSettings: prev?.writeSettingsTest?.status === 'ok',
          canPublishPublicCatalog: prev?.writePublicCatalogTest?.status === 'ok',
        },
        needsConsoleRulesPublish:
          next.needsConsoleRulesPublish ||
          prev?.writeSettingsTest?.status === 'denied' ||
          prev?.writePublicCatalogTest?.status === 'denied',
      }));
    } finally {
      setLoadingRead(false);
    }
  }, [profile]);

  const handleRunWriteTests = useCallback(async () => {
    setLoadingWrite(true);
    try {
      const writeRes = await runFirebaseWriteTests({
        settings,
        products,
        solarSystems,
        projects,
        inquiryEmails,
      });
      const readRes = await runFirebaseReadDiagnostics({ profile });
      setReport({
        ...readRes,
        writeSettingsTest: writeRes.writeSettingsTest,
        writePublicCatalogTest: writeRes.writePublicCatalogTest,
        permissions: {
          ...readRes.permissions,
          canWriteAppSettings: writeRes.writeSettingsTest.status === 'ok',
          canPublishPublicCatalog: writeRes.writePublicCatalogTest.status === 'ok',
        },
        needsConsoleRulesPublish:
          readRes.needsConsoleRulesPublish || writeRes.needsConsoleRulesPublish,
      });
    } finally {
      setLoadingWrite(false);
    }
  }, [settings, products, solarSystems, projects, inquiryEmails, profile]);

  const handleRepairMembership = async () => {
    setRepairing(true);
    setRepairLogs(null);
    try {
      const memRes = await ensureWorkspaceMembership();
      const saved = await flushSettingsSave();
      const nextLogs = [
        ...memRes.details,
        saved
          ? 'تمت مزامنة إعدادات appSettings/rawafid-main بنجاح.'
          : 'تعذرت مزامنة appSettings/rawafid-main (permission-denied — راجع قواعد Firestore Console أدناه).',
      ];
      setRepairLogs(nextLogs);
      await handleRunWriteTests();
    } finally {
      setRepairing(false);
    }
  };

  const handleCopyReport = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  useEffect(() => {
    void runReadChecks();
  }, [runReadChecks]);

  const rulesConsoleUrl = report
    ? `https://console.firebase.google.com/project/${report.projectId}/firestore/databases/${report.databaseId}/rules`
    : '#';

  return (
    <div className="space-y-5">
      {/* Header + Actions */}
      <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <span>شاشة تشخيص الصلاحيات وقاعدة البيانات السحابية (Debug Panel)</span>
          </h3>
          <p className="text-xs text-slate-400">
            فحص مباشر لهوية المستخدم المسجل، عضوية مساحة العمل <code className="text-amber-300">rawafid-main</code>، قواعد الأمان، واختبارات القراءة والكتابة الحية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingRead || loadingWrite}
            onClick={runReadChecks}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-xs font-bold text-white flex items-center gap-1.5 transition"
          >
            {loadingRead ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-sky-400" />}
            <span>فحص القراءة والعضوية</span>
          </button>

          <button
            type="button"
            disabled={loadingWrite || loadingRead}
            onClick={handleRunWriteTests}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-1.5 transition"
          >
            {loadingWrite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
            <span>تشغيل اختبار الكتابة الفعلي</span>
          </button>

          <button
            type="button"
            disabled={repairing}
            onClick={handleRepairMembership}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition"
          >
            {repairing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
            <span>تهيئة وإصلاح العضوية</span>
          </button>

          {report && (
            <button
              type="button"
              onClick={handleCopyReport}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Copy className="w-3.5 h-3.5 text-amber-400" />
              <span>{copiedReport ? 'تم النسخ' : 'نسخ التقرير'}</span>
            </button>
          )}
        </div>
      </section>

      {repairLogs && (
        <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-4 space-y-2 text-xs">
          <div className="font-black text-emerald-300">نتيجة محاولة التهيئة والإصلاح:</div>
          <ul className="space-y-1 text-slate-300">
            {repairLogs.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-emerald-400">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {report && (
        <>
          {/* Root-Cause Diagnosis Banner */}
          {report.diagnosisSummary.length > 0 && (
            <div
              className={`rounded-2xl p-4 border space-y-2.5 text-xs sm:text-sm ${
                report.needsConsoleRulesPublish ||
                report.readSettingsTest.status === 'denied' ||
                report.writeSettingsTest?.status === 'denied'
                  ? 'bg-red-500/15 border-red-500/40 text-red-200'
                  : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
              }`}
            >
              <div className="font-black flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>الخلاصة التشخيصية</span>
              </div>
              <ul className="space-y-1 text-xs leading-relaxed">
                {report.diagnosisSummary.map((line, idx) => (
                  <li key={idx}>• {line}</li>
                ))}
              </ul>
              {report.needsConsoleRulesPublish && (
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <a
                    href={rulesConsoleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition"
                  >
                    <span>فتح Firestore Rules في Firebase Console لنشر القواعد المحدّثة</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <span className="text-[11px] text-amber-200">
                    انسخ محتوى ملف <code>firestore.rules</code> من المستودع ثم اضغط Publish داخل Firebase Console.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Core Identity & Workspace Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>المستخدم الحالي (Firebase Auth)</span>
              </div>
              <div className="text-xs font-mono text-white break-all">{report.auth.email || 'غير مسجل'}</div>
              <div className="text-[11px] font-mono text-slate-400 break-all">
                UID: {report.auth.uid || '-'}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    report.auth.emailVerified
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-red-500/15 text-red-300'
                  }`}
                >
                  {report.auth.emailVerified ? 'Email Verified ✓' : 'غير موثق ✗'}
                </span>
                {report.auth.isBootstrapAdmin && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                    Bootstrap Admin
                  </span>
                )}
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                <span>Workspace & Role</span>
              </div>
              <div className="text-sm font-black text-white font-mono">
                {report.workspace.activeWorkspaceId}
              </div>
              <div className="text-xs text-slate-300">
                الدور الحالي (Role):{' '}
                <strong className="font-mono text-amber-300">{report.workspace.profileRole}</strong>
              </div>
              <div className="text-[11px] text-slate-400">
                المتوقع: <code className="text-slate-200">{report.workspace.expectedWorkspaceId}</code>{' '}
                ({report.workspace.matchesSharedWorkspace ? 'متطابق ✓' : 'غير متطابق ✗'})
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-emerald-400" />
                <span>حالة الاتصال بقاعدة البيانات</span>
              </div>
              <StatusBadge status={report.connectionTest.status} />
              <div className="text-xs text-slate-200 font-semibold">{report.connectionTest.label}</div>
              <div className="text-[11px] text-slate-400 font-mono break-all">
                DB: {report.databaseId}
                {typeof report.connectionTest.latencyMs === 'number' &&
                  ` · ${report.connectionTest.latencyMs}ms`}
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
                <span>ملخص الصلاحيات (Permissions)</span>
              </div>
              <ul className="space-y-1 text-[11px] text-slate-300">
                <li className="flex items-center justify-between">
                  <span>إدارة المحتوى الخارجي</span>
                  <strong className={report.permissions.canEditPublicContent ? 'text-emerald-300' : 'text-red-300'}>
                    {report.permissions.canEditPublicContent ? 'مسموح' : 'مقيد'}
                  </strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>عضوية rawafid-main</span>
                  <strong className={report.permissions.hasActiveMembership ? 'text-emerald-300' : 'text-amber-300'}>
                    {report.permissions.hasActiveMembership ? 'مفعّلة' : 'غير مكتملة'}
                  </strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>قراءة الإعدادات</span>
                  <strong className={report.permissions.canReadAppSettings ? 'text-emerald-300' : 'text-red-300'}>
                    {report.permissions.canReadAppSettings ? 'ناجحة' : 'مرفوضة'}
                  </strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>كتابة الإعدادات</span>
                  <strong
                    className={
                      report.writeSettingsTest
                        ? report.writeSettingsTest.status === 'ok'
                          ? 'text-emerald-300'
                          : 'text-red-300'
                        : 'text-slate-400'
                    }
                  >
                    {report.writeSettingsTest
                      ? report.writeSettingsTest.status === 'ok'
                        ? 'ناجحة'
                        : 'مرفوضة'
                      : 'اضغط اختبار الكتابة'}
                  </strong>
                </li>
              </ul>
            </div>
          </div>

          {/* Detailed Collection & Read/Write Checks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-black text-white border-b border-slate-800 pb-2.5">
                فحص مستندات المستخدم ومساحة العمل (Collections)
              </h4>

              {[
                { title: '1. users/{uid}', res: report.userDocCheck },
                { title: '2. workspaces/rawafid-main', res: report.workspaceDocCheck },
                { title: '3. workspaces/rawafid-main/members/{uid}', res: report.membershipDocCheck },
              ].map((row) => (
                <div
                  key={row.title}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-slate-200">{row.title}</span>
                    <StatusBadge status={row.res.status} />
                  </div>
                  <div className="text-xs font-semibold text-white">{row.res.label}</div>
                  <div className="text-[11px] text-slate-400 break-words">{row.res.detail}</div>
                  {row.res.errorCode && (
                    <div className="text-[11px] font-mono text-red-300">
                      Error code: {row.res.errorCode}
                    </div>
                  )}
                </div>
              ))}
            </section>

            <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-black text-white border-b border-slate-800 pb-2.5">
                نتائج اختبارات القراءة والكتابة الفعلية (Live Read / Write Tests)
              </h4>

              {[
                { title: 'اختبار القراءة: appSettings/rawafid-main', res: report.readSettingsTest },
                { title: 'اختبار القراءة: publicCatalog/rawafid-main', res: report.readPublicCatalogTest },
                { title: 'اختبار القراءة: publicInquiries', res: report.readInquiriesTest },
                ...(report.writeSettingsTest
                  ? [{ title: 'اختبار الكتابة: appSettings/rawafid-main', res: report.writeSettingsTest }]
                  : []),
                ...(report.writePublicCatalogTest
                  ? [{ title: 'اختبار الكتابة: publicCatalog/rawafid-main', res: report.writePublicCatalogTest }]
                  : []),
              ].map((row) => (
                <div
                  key={row.title}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-200">{row.title}</span>
                    <div className="flex items-center gap-2">
                      {typeof row.res.latencyMs === 'number' && (
                        <span className="text-[10px] font-mono text-slate-400">{row.res.latencyMs}ms</span>
                      )}
                      <StatusBadge status={row.res.status} />
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-white">{row.res.label}</div>
                  <div className="text-[11px] text-slate-400 break-words">{row.res.detail}</div>
                  {row.res.errorCode && (
                    <div className="text-[11px] font-mono text-red-300">
                      Error code: {row.res.errorCode}
                    </div>
                  )}
                </div>
              ))}

              {!report.writeSettingsTest && (
                <div className="p-3 rounded-xl bg-slate-950/50 border border-dashed border-slate-700 text-xs text-slate-400 flex items-center justify-between gap-3">
                  <span>اضغط «تشغيل اختبار الكتابة الفعلي» للتحقق من صلاحية الحفظ في Firestore.</span>
                  <button
                    type="button"
                    disabled={loadingWrite}
                    onClick={handleRunWriteTests}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-black shrink-0"
                  >
                    اختبر الآن
                  </button>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
