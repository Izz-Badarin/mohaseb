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
  runFirebasePermissionTests,
  FirebasePermissionTestOperation,
  FirebasePermissionTestReport,
} from '../services/firebaseDiagnostics';
import { getFirebaseTelemetry, subscribeFirebaseTelemetry, FirebaseTelemetrySnapshot } from '../services/firebaseTelemetry';
import { Product, Project, SolarSystemPackage } from '../types';
import { retryPendingFirestoreWrites } from '../services/firestoreErp';
import { listPendingFirestoreWrites, PendingFirestoreWrite, PENDING_FIRESTORE_WRITES_EVENT } from '../services/pendingFirestoreWrites';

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

const PERMISSION_MATRIX_COLLECTIONS = [
  { id: 'appSettings', label: 'appSettings' },
  { id: 'products', label: 'products' },
  { id: 'projects', label: 'projects' },
  { id: 'users', label: 'users' },
  { id: 'workspaces', label: 'workspaces' },
  { id: 'memberships', label: 'memberships (workspaces/{wsId}/members)' },
] as const;

const PERMISSION_MATRIX_OPERATIONS = ['read', 'create', 'update', 'delete'] as const;
type MatrixOperation = (typeof PERMISSION_MATRIX_OPERATIONS)[number];

function normalizeMatrixOperation(operation: string): MatrixOperation | null {
  const normalized = operation.toLowerCase();
  if (['get', 'list', 'read'].includes(normalized)) return 'read';
  if (['create', 'update', 'delete'].includes(normalized)) return normalized as MatrixOperation;
  return null;
}

function getLocalRuleReference(collectionId: string, operation: MatrixOperation): string {
  const references: Record<string, Record<MatrixOperation, string>> = {
    appSettings: { read: 'match /appSettings/{wsId} allow get · firestore.rules:1059–1060', create: 'match /appSettings/{wsId} allow create · firestore.rules:1061–1066', update: 'match /appSettings/{wsId} allow update · firestore.rules:1067–1072', delete: 'match /appSettings/{wsId} allow delete=false · firestore.rules:1073' },
    products: { read: 'match /products/{productId} allow read · firestore.rules:919', create: 'match /products/{productId} allow create · firestore.rules:920', update: 'match /products/{productId} allow update · firestore.rules:921', delete: 'match /products/{productId} allow delete · firestore.rules:922' },
    projects: { read: 'match /projects/{projectId} allow read · firestore.rules:912', create: 'match /projects/{projectId} allow create · firestore.rules:913', update: 'match /projects/{projectId} allow update · firestore.rules:914', delete: 'match /projects/{projectId} allow delete · firestore.rules:915' },
    users: { read: 'match /users/{userId} allow get/list · firestore.rules:713–714', create: 'match /users/{userId} allow create · firestore.rules:715–731', update: 'match /users/{userId} allow update · firestore.rules:732–763', delete: 'match /users/{userId} allow delete · firestore.rules:764' },
    workspaces: { read: 'match /workspaces/{wsId} allow get/list · firestore.rules:788–789', create: 'match /workspaces/{wsId} allow create · firestore.rules:790–797', update: 'match /workspaces/{wsId} allow update · firestore.rules:798–810', delete: 'match /workspaces/{wsId} allow delete=false · firestore.rules:811' },
    memberships: { read: 'match /workspaces/{wsId}/members/{memberId} allow get/list · firestore.rules:814–818', create: 'match /workspaces/{wsId}/members/{memberId} allow create · firestore.rules:819–838', update: 'match /workspaces/{wsId}/members/{memberId} allow update · firestore.rules:839–861', delete: 'match /workspaces/{wsId}/members/{memberId} allow delete · firestore.rules:862' },
  };
  return references[collectionId]?.[operation] || 'لا يوجد مرجع محلي معروف';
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
  const [permissionTests, setPermissionTests] = useState<FirebasePermissionTestReport | null>(null);
  const [testingOperation, setTestingOperation] = useState<FirebasePermissionTestOperation | null>(null);
  const [telemetry, setTelemetry] = useState<FirebaseTelemetrySnapshot>(() => getFirebaseTelemetry());
  const [pendingWrites, setPendingWrites] = useState<PendingFirestoreWrite[]>([]);
  const [retryingPendingWrites, setRetryingPendingWrites] = useState(false);
  const [pendingRetryMessage, setPendingRetryMessage] = useState<string | null>(null);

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
      const before = await runFirebaseReadDiagnostics({ profile });
      setReport((previous) => ({
        ...before,
        writeSettingsTest: previous?.writeSettingsTest,
        writePublicCatalogTest: previous?.writePublicCatalogTest,
      }));
      const member = before.membershipDocCheck.data || {};
      const preflight = [
        `Auth: ${before.auth.signedIn ? `signed-in ${before.auth.uid}` : 'signed out'} · emailVerified=${before.auth.emailVerified} · bootstrap=${before.auth.isBootstrapAdmin}`,
        `Workspace ${before.workspace.expectedWorkspaceId}: ${before.workspaceDocCheck.status}`,
        `users/${before.auth.uid}: role=${before.userDocCheck.data?.role ?? '(missing/unreadable)'} · workspaceId=${before.userDocCheck.data?.workspaceId ?? '(missing/unreadable)'}`,
        `Membership: status=${member.status ?? '(missing/unreadable)'} · role=${member.role ?? '(missing)'} · uid=${member.uid ?? '(missing)'} · email=${member.email ?? '(missing)'}`,
        `Local hasWorkspaceAccess projection: ${before.membershipRuleEvaluation.workspaceAccessPasses === null ? 'unknown' : before.membershipRuleEvaluation.workspaceAccessPasses ? 'pass' : 'fail'}`,
        `Local appSettings access gate: ${before.membershipRuleEvaluation.appSettingsAccessGatePasses === null ? 'unknown' : before.membershipRuleEvaluation.appSettingsAccessGatePasses ? 'pass' : 'fail'}; schema/envelope still require a separate write test.`,
      ];
      if (!before.auth.isBootstrapAdmin || !before.auth.emailVerified) {
        setRepairLogs([...preflight, 'لم يُنفذ إصلاح العضوية: يلزم حساب Bootstrap Admin موثق. لم تُجرَ أي تغييرات تلقائية.']);
        return;
      }
      const memRes = await ensureWorkspaceMembership();
      const pendingResult = await retryPendingFirestoreWrites(profile?.uid);
      const saved = await flushSettingsSave();
      const nextLogs = [
        ...preflight,
        ...memRes.details,
        `إعادة محاولات الطابور المحلي: نجح ${pendingResult.succeeded}، فشل ${pendingResult.failed}، المتبقي ${pendingResult.remaining}.`,
        saved
          ? 'تمت مزامنة إعدادات appSettings/rawafid-main بنجاح.'
          : 'تعذرت مزامنة appSettings/rawafid-main؛ احتُفظت التعديلات محلياً لإعادة المحاولة.',
      ];
      setRepairLogs(nextLogs);
      await refreshPendingWrites();
      await handleRunWriteTests();
    } finally {
      setRepairing(false);
    }
  };

  const refreshPendingWrites = useCallback(async () => {
    if (!profile?.uid) {
      setPendingWrites([]);
      return;
    }
    try {
      setPendingWrites(await listPendingFirestoreWrites(profile.uid));
    } catch (error) {
      console.warn('Could not list local pending Firestore writes:', error);
    }
  }, [profile?.uid]);

  const handleRetryPendingWrites = async () => {
    setRetryingPendingWrites(true);
    setPendingRetryMessage(null);
    try {
      const hadSettingsPending = pendingWrites.some((entry) => entry.operation === 'settings');
      const result = await retryPendingFirestoreWrites(profile?.uid);
      if (hadSettingsPending && result.failed === 0) await flushSettingsSave();
      setPendingRetryMessage(`إعادة المحاولة: نجح ${result.succeeded}، فشل ${result.failed}، المتبقي ${result.remaining}.`);
      await refreshPendingWrites();
      await handleRunWriteTests();
    } catch (error: any) {
      setPendingRetryMessage(`تعذرت إعادة المحاولة: ${error?.message || String(error)}`);
    } finally {
      setRetryingPendingWrites(false);
    }
  };

  const handlePermissionTest = async (operation: FirebasePermissionTestOperation) => {
    setTestingOperation(operation);
    try {
      const result = await runFirebasePermissionTests(
        operation,
        profile?.workspaceId || report?.workspace.expectedWorkspaceId
      );
      setPermissionTests(result);
    } catch (error) {
      console.error('Firebase permission test failed unexpectedly:', error);
    } finally {
      setTestingOperation(null);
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

  useEffect(() => subscribeFirebaseTelemetry(setTelemetry), []);
  useEffect(() => {
    void refreshPendingWrites();
    window.addEventListener(PENDING_FIRESTORE_WRITES_EVENT, refreshPendingWrites);
    return () => window.removeEventListener(PENDING_FIRESTORE_WRITES_EVENT, refreshPendingWrites);
  }, [refreshPendingWrites]);

  useEffect(() => {
    void runReadChecks();
  }, [runReadChecks]);

  const rulesConsoleUrl = report
    ? `https://console.firebase.google.com/project/${report.projectId}/firestore/databases/${report.databaseId}/rules`
    : '#';
  const telemetryPermissionError = telemetry.errorLog.find((entry) => entry.category === 'permission');
  const lastPermissionError = [
    report?.lastPermissionError,
    telemetryPermissionError
      ? {
          timestampIso: telemetryPermissionError.timestampIso,
          operation: telemetryPermissionError.operation,
          path: telemetryPermissionError.path,
          code: telemetryPermissionError.code,
          message: telemetryPermissionError.message,
        }
      : null,
  ]
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .sort((a, b) => b.timestampIso.localeCompare(a.timestampIso))[0] || null;

  const getMatrixEvent = (collectionId: string, operation: MatrixOperation) =>
    telemetry.operationLog.find((entry) =>
      entry.collection === collectionId && normalizeMatrixOperation(entry.operation) === operation
    ) || null;
  const getUnclassifiedWrite = (collectionId: string) =>
    telemetry.operationLog.find((entry) => entry.collection === collectionId && entry.operation.toLowerCase() === 'write') || null;
  const unreadable = (result: DiagnosticOpResult) => result.status === 'denied' || result.status === 'error';
  const presenceFlag = (result: DiagnosticOpResult): boolean | null => unreadable(result) ? null : result.exists === true;
  const memberFieldFlag = (result: DiagnosticOpResult, field: string): boolean | null => {
    if (unreadable(result)) return null;
    if (result.exists !== true) return false;
    return result.data?.[field] === true;
  };
  const displayMembershipValue = (result: DiagnosticOpResult, field: string): string => {
    if (unreadable(result)) return '(unreadable)';
    if (result.exists !== true) return '(membership document missing)';
    const value = result.data?.[field];
    return value === null || value === undefined ? '(field missing)' : String(value);
  };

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
            disabled={repairing || !report?.auth.isBootstrapAdmin || !report.auth.emailVerified}
            onClick={handleRepairMembership}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition"
          >
            {repairing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
            <span>Membership Repair Tool · تحليل وإصلاح العضوية</span>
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

          {/* Requested rule and missing-data diagnostics */}
          <section className="bg-slate-900/80 border border-amber-500/25 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-black text-white">تفاصيل تشخيص Firestore Rules</h4>
                <p className="mt-1 text-[11px] text-slate-400">
                  Project ID: <code className="text-amber-300">{report.projectId}</code>
                  {' · '}المسار المستهدف: <code className="text-slate-200">appSettings/rawafid-main</code>
                </p>
              </div>
              <a
                href={rulesConsoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black"
              >
                <span>Rules Simulator / Console</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { title: 'Rule Check Result', result: report.rulesCheckResult },
                { title: 'Missing Collection Check', result: report.missingCollectionCheck },
                { title: 'Missing Document Check', result: report.missingDocumentCheck },
              ].map(({ title, result }) => (
                <div key={title} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-200">{title}</span>
                    <StatusBadge status={result.status} />
                  </div>
                  <div className="text-xs text-white">{result.label}</div>
                  <div className="text-[11px] leading-relaxed text-slate-400 break-words">{result.detail}</div>
                </div>
              ))}
            </div>
            <div className={`rounded-xl border p-3 ${report.lastPermissionError ? 'border-red-500/35 bg-red-500/10' : 'border-slate-700 bg-slate-950/60'}`}>
              <div className="text-xs font-bold text-slate-200">Last Permission Error</div>
              {lastPermissionError ? (
                <div className="mt-1 space-y-1 text-[11px] text-red-200">
                  <div>
                    <code>{lastPermissionError.operation} · {lastPermissionError.path}</code>
                    {' · '}<code>{lastPermissionError.code}</code>
                    {' · '}{new Date(lastPermissionError.timestampIso).toLocaleString()}
                  </div>
                  <div className="break-words text-red-100">{lastPermissionError.message}</div>
                </div>
              ) : (
                <div className="mt-1 text-[11px] text-slate-400">لا يوجد permission-denied مسجل في الفحص الحالي أو سجل أخطاء التطبيق.</div>
              )}
            </div>
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-[11px] leading-relaxed text-sky-100">
              <strong>التحقق من النشر:</strong> لا تستطيع واجهة التطبيق معرفة إصدار القواعد المنشور أو تأكيد الضغط على Publish. افتح Console لنفس المشروع وقاعدة البيانات، ثم Rules Simulator واختر عملية <code>get</code> على <code>appSettings/rawafid-main</code> مع هوية المستخدم الحالية؛ سجّل نتيجة المحاكاة واسم/سطر التعبير المرفوض. بعد مراجعة محتوى <code>firestore.rules</code> اضغط Publish يدوياً، ثم أعد هذا الفحص. قراءة SDK تعرض النتيجة الفعلية فقط ولا تكشف رقم السطر.
            </div>
          </section>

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
              <div className="text-[10px] text-slate-400 break-words" dir="auto">
                ID token claims: <code className="text-slate-300">{report.auth.tokenClaimsError || JSON.stringify(report.auth.tokenClaims)}</code>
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

          <section className="bg-slate-900/80 border border-sky-500/25 rounded-2xl p-5 space-y-3">
            <h4 className="text-sm font-black text-white">حالة Firebase المباشرة</h4>
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-2 text-[10px]">
              {[
                ['Firebase Project ID', report.projectId],
                ['Current Workspace', report.workspace.activeWorkspaceId],
                ['Membership Status', report.membershipDocCheck.data?.status ?? 'unknown'],
                ['Membership Role', report.membershipDocCheck.data?.role ?? 'unknown'],
                ['Email Verified', report.auth.emailVerified ? 'yes' : 'no'],
                ['Active Session', report.auth.signedIn ? `yes · ${report.auth.uid}` : 'no'],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 break-all">
                  <div className="text-slate-500">{String(label)}</div>
                  <div className="mt-1 font-bold text-slate-100">{String(value)}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
              <span>Last Successful Write (this session): {telemetry.lastWritePath ? `${telemetry.lastWriteOperation || 'write'} · ${telemetry.lastWritePath} · ${telemetry.lastWriteAtIso ? new Date(telemetry.lastWriteAtIso).toLocaleString() : '-'}` : 'لم تسجل كتابة ناجحة في هذه الجلسة.'}</span>
              {pendingWrites.length > 0 && <button type="button" disabled={retryingPendingWrites} onClick={() => void handleRetryPendingWrites()} className="rounded-lg bg-amber-400 px-3 py-2 font-black text-slate-950 disabled:opacity-50">{retryingPendingWrites ? 'جارٍ إعادة المزامنة…' : `إعادة محاولة ${pendingWrites.length} عملية محفوظة محلياً`}</button>}
            </div>
            {pendingRetryMessage && <div className="text-[10px] text-amber-200">{pendingRetryMessage}</div>}
            {pendingWrites.length > 0 && <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2 text-[10px] text-amber-100"><b>نسخ محلية غير متزامنة — تبقى في IndexedDB لهذا المتصفح حتى نجاح المزامنة، والبيانات المحلية غير مشفّرة بواسطة التطبيق:</b>{pendingWrites.map((entry) => <div key={entry.id} className="mt-1 break-all">{entry.operation} · {entry.collection}/{entry.documentId} · {new Date(entry.createdAtIso).toLocaleString()}</div>)}</div>}
          </section>

          <section className="bg-slate-900/80 border border-amber-500/25 rounded-2xl p-5 space-y-3">
            <div>
              <h4 className="text-sm font-black text-white">Firestore Permission Matrix</h4>
              <p className="mt-1 text-[10px] leading-relaxed text-slate-400">تعرض آخر نتيجة SDK مرصودة في هذه الجلسة لكل عملية؛ «لم تُختبر» ليست سماحاً ولا رفضاً. اختبارات القراءة تجري على الوثائق/استعلام workspace الحالي. لا ننفذ Create/Delete على بيانات الإنتاج لمجرد التشخيص.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-[10px] text-right">
                <thead><tr className="border-b border-slate-700 text-slate-400"><th className="p-2">Collection</th>{PERMISSION_MATRIX_OPERATIONS.map((op) => <th key={op} className="p-2">{op.toUpperCase()} Status</th>)}</tr></thead>
                <tbody>
                  {PERMISSION_MATRIX_COLLECTIONS.map((collectionInfo) => (
                    <tr key={collectionInfo.id} className="border-b border-slate-800 align-top">
                      <th className="p-2 text-slate-200 font-mono">{collectionInfo.label}</th>
                      {PERMISSION_MATRIX_OPERATIONS.map((operation) => {
                        const matchedEvent = getMatrixEvent(collectionInfo.id, operation);
                        const unclassifiedWrite = !matchedEvent && (operation === 'create' || operation === 'update')
                          ? getUnclassifiedWrite(collectionInfo.id)
                          : null;
                        const event = matchedEvent || unclassifiedWrite;
                        const showSettingsGate = collectionInfo.id === 'appSettings' && (operation === 'create' || operation === 'update');
                        const localExplicitDeny = operation === 'delete' && ['appSettings', 'workspaces'].includes(collectionInfo.id);
                        const color = !event ? localExplicitDeny ? 'text-red-300' : 'text-slate-500' : unclassifiedWrite ? 'text-amber-200' : event.outcome === 'success' ? 'text-emerald-300' : 'text-red-300';
                        return <td key={operation} className="p-2 min-w-[180px]">
                          <div className={`font-bold ${color}`}>{!event ? localExplicitDeny ? '⛔ محظور محلياً صراحة (لم يُختبر على الخادم)' : 'لم تُختبر في هذه الجلسة' : unclassifiedWrite ? `⚠️ Write ${event.outcome}; cannot distinguish create/update` : event.outcome === 'success' ? '✅ Success' : event.code?.includes('permission-denied') ? `❌ Denied (${event.code})` : `❌ Failed (${event.code || 'error'})`}</div>
                          {event && <>
                            <div className="mt-1 text-slate-300">Document: <code>{event.document}</code> · {new Date(event.timestampIso).toLocaleTimeString()}</div>
                            {event.outcome === 'failed' && <div className="mt-1 text-red-200 break-words">SDK error: {event.message || event.code}. Firestore لا يعيد اسم الشرط/التعبير الذي فشل.</div>}
                            {event.outcome === 'failed' && showSettingsGate && <div className="mt-1 text-amber-100 break-words">Local hasWorkspaceAccess projection: {report.membershipRuleEvaluation.appSettingsAccessGatePasses === null ? 'unknown' : report.membershipRuleEvaluation.appSettingsAccessGatePasses ? 'PASS' : 'FAIL'}. A pass does not prove the update: envelope immutability and isValidAppSettings must also pass.</div>}
                          </>}
                          <div className="mt-1 text-slate-500 break-words">Local path-rule reference: {getLocalRuleReference(collectionInfo.id, operation)}</div>
                        </td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-2 text-[10px] leading-relaxed text-sky-100">
              عند permission-denied يعرض SDK رمز الخطأ والمسار والعملية فقط؛ لا توجد «Rule name» أو condition داخل استجابة العميل. ملكية مشروع Firebase في IAM لا تتجاوز Firestore Rules لطلبات SDK من العميل. المراجع أعلاه هي قواعد المسار المحلية، وليست إثباتاً للقواعد المنشورة. استخدم Rules Simulator في Firebase Console لتحديد الشرط المرفوض للنسخة المنشورة.
            </div>
          </section>

          <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h4 className="text-sm font-black text-white">مراقبة المزامنة والاتصال (Firebase Telemetry)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                <div className="text-slate-400">Firestore Connectivity</div>
                <div className="font-bold text-white">{telemetry.connectivityStatus} · {telemetry.connectivityDetail}</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                <div className="text-slate-400">Last Sync Status</div>
                <div className="font-bold text-white">{telemetry.lastSyncStatus} · {telemetry.lastSyncDetail}</div>
                <div className="text-slate-500">{telemetry.lastSyncAtIso ? new Date(telemetry.lastSyncAtIso).toLocaleString() : 'لم تسجل مزامنة بعد'}</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                <div className="text-slate-400">آخر قراءة / كتابة</div>
                <div className="text-slate-200">Read: {telemetry.lastReadPath || '-'} · {telemetry.lastReadAtIso ? new Date(telemetry.lastReadAtIso).toLocaleString() : '-'}</div>
                <div className="text-slate-200">Write: {telemetry.lastWritePath || '-'} · {telemetry.lastWriteAtIso ? new Date(telemetry.lastWriteAtIso).toLocaleString() : '-'}</div>
              </div>
            </div>
          </section>

          <section className="bg-slate-900/80 border border-emerald-500/25 rounded-2xl p-5 space-y-4">
            <div>
              <h4 className="text-sm font-black text-white">اختبارات الصلاحيات الحية</h4>
              <p className="mt-1 text-[11px] text-slate-400">اختبارات الكتابة تنشئ مستنداً مؤقتاً داخل workspaces/{report.workspace.expectedWorkspaceId}/diagnostics ثم تحاول حذفه؛ لا تعدّل إعدادات الموقع أو بيانات العملاء.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                { id: 'read', label: 'Test Read' },
                { id: 'write', label: 'Test Write' },
                { id: 'update', label: 'Test Update' },
                { id: 'delete', label: 'Test Delete' },
                { id: 'full', label: 'Full Permissions Test' },
              ] as const).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  disabled={testingOperation !== null || loadingRead || loadingWrite}
                  onClick={() => void handlePermissionTest(id)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-black transition"
                >
                  {testingOperation === id ? 'جارٍ الفحص…' : label}
                </button>
              ))}
            </div>
            {permissionTests && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {([
                  ['Read', permissionTests.read],
                  ['Write', permissionTests.write],
                  ['Update', permissionTests.update],
                  ['Delete', permissionTests.delete],
                  ['Full test', permissionTests.full],
                ] as const).map(([title, result]) => (
                  <div key={title} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                      <span>{title}</span><StatusBadge status={result.status} />
                    </div>
                    <div className="text-[11px] text-slate-300">{result.label}</div>
                    <div className="text-[10px] leading-relaxed text-slate-400 break-words">{result.detail}</div>
                    {result.errorCode && <code className="text-[10px] text-red-300">{result.errorCode}</code>}
                  </div>
                ))}
              </div>
            )}
          </section>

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
                { title: '4. workspaceInvites/{inviteId} (شرطي)', res: report.inviteDocCheck },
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

              <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 space-y-3">
                <div>
                  <h5 className="text-xs font-black text-sky-100">تحقق العضوية مقابل شروط القواعد المحلية</h5>
                  <p className="mt-1 text-[10px] text-slate-400 break-all">المسار المقروء مباشرة: workspaces/{report.workspace.expectedWorkspaceId}/members/{report.auth.uid || '{uid}'}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  {[
                    ['User Found', presenceFlag(report.userDocCheck)],
                    ['Workspace Found', presenceFlag(report.workspaceDocCheck)],
                    ['Membership Found', presenceFlag(report.membershipDocCheck)],
                    ['Email Verified', report.auth.emailVerified],
                    ['Member UID matches Auth (integrity)', memberFieldFlag(report.membershipDocCheck, 'uidMatchesAuth')],
                    ['Member email matches Auth (informational)', memberFieldFlag(report.membershipDocCheck, 'emailMatchesAuth')],
                    ['Status Active', memberFieldFlag(report.membershipDocCheck, 'statusActive')],
                    ['Role Authorized', memberFieldFlag(report.membershipDocCheck, 'roleAuthorized')],
                    ['Workspace Matches', memberFieldFlag(report.membershipDocCheck, 'workspaceMatches')],
                  ].map(([label, pass]) => (
                    <div key={String(label)} className={`rounded-md px-2 py-1.5 border ${pass === null ? 'border-amber-500/20 bg-amber-500/10 text-amber-200' : pass ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200' : 'border-red-500/20 bg-red-500/10 text-red-200'}`}>
                      {pass === null ? '⚠️ غير معلوم' : pass ? '✅' : '❌'} {String(label)}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] text-slate-200">
                  {[
                    ['Current Membership Status', displayMembershipValue(report.membershipDocCheck, 'status')],
                    ['Current Role', displayMembershipValue(report.membershipDocCheck, 'role')],
                    ['Current Workspace', displayMembershipValue(report.membershipDocCheck, 'workspaceId')],
                    ['Current Member Email', displayMembershipValue(report.membershipDocCheck, 'email')],
                    ['Current Member UID', displayMembershipValue(report.membershipDocCheck, 'uid')],
                    ['approved (not used by current access predicates)', displayMembershipValue(report.membershipDocCheck, 'approved')],
                    ['active (not used; rules check status)', displayMembershipValue(report.membershipDocCheck, 'active')],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-md bg-slate-950/60 px-2 py-1.5 break-all">
                      <span className="text-slate-400">{String(label)}:</span> {value === null || value === undefined ? '(field missing)' : String(value)}
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-purple-500/20 bg-purple-500/5 p-2 text-[10px] leading-relaxed text-slate-200 space-y-1">
                  <div className="font-bold text-purple-200">Membership Repair Tool · Schema check against isValidWorkspaceMember()</div>
                  <div>نتيجة البنية: {report.membershipDocCheck.status === 'denied' || report.membershipDocCheck.status === 'error' ? 'غير محسومة؛ لا يمكن قراءة المستند' : report.membershipDocCheck.exists !== true ? 'لا يوجد مستند ليتحقق من بنيته' : report.membershipDocCheck.data?.schemaValid === true ? '✅ الحقول سليمة' : '❌ البنية ناقصة أو تحتوي حقولاً غير مسموحة'}.</div>
                  <div>Missing fields: {Array.isArray(report.membershipDocCheck.data?.missingFields) && report.membershipDocCheck.data!.missingFields!.length ? (report.membershipDocCheck.data!.missingFields as string[]).join(', ') : report.membershipDocCheck.exists === true ? 'none' : 'unknown'}.</div>
                  <div>Invalid values: {Array.isArray(report.membershipDocCheck.data?.invalidFields) && report.membershipDocCheck.data!.invalidFields!.length ? (report.membershipDocCheck.data!.invalidFields as string[]).join(', ') : report.membershipDocCheck.exists === true ? 'none' : 'unknown'}.</div>
                  <div>Unexpected fields (not allowed on membership writes): {Array.isArray(report.membershipDocCheck.data?.unexpectedFields) && report.membershipDocCheck.data!.unexpectedFields!.length ? (report.membershipDocCheck.data!.unexpectedFields as string[]).join(', ') : report.membershipDocCheck.exists === true ? 'none' : 'unknown'}.</div>
                  <div>Rules require field names <code>uid</code> and <code>email</code>, not aliases <code>memberUid</code>/<code>memberEmail</code>. Exact required keys are uid, workspaceId, email, displayName, role, status, createdAt, updatedAt. Optional keys are not permitted by the current member validator; in particular <code>approved</code> and boolean <code>active</code> are not rule inputs and cause validator rejection if present during a member write.</div>
                </div>
                <div className="rounded-lg bg-slate-950/60 p-2 text-[10px] leading-relaxed text-slate-300 space-y-1">
                  <div>Membership predicate <code>hasWorkspaceMembership</code>: {report.membershipRuleEvaluation.membershipPredicatePasses === null ? 'غير محسوم (تعذر قراءة المستند)' : report.membershipRuleEvaluation.membershipPredicatePasses ? '✅ Pass' : '❌ Fail'}.</div>
                  <div>Workspace access <code>hasWorkspaceAccess</code>: {report.membershipRuleEvaluation.workspaceAccessPasses === null ? 'غير محسوم' : report.membershipRuleEvaluation.workspaceAccessPasses ? '✅ Pass' : '❌ Fail'}.</div>
                  <div>Admin predicate <code>isAdmin</code>: {report.membershipRuleEvaluation.adminPredicatePasses === null ? 'غير محسوم' : report.membershipRuleEvaluation.adminPredicatePasses ? '✅ Pass' : '❌ Fail'}.</div>
                  <div>appSettings access gate (not full payload validation): {report.membershipRuleEvaluation.appSettingsAccessGatePasses === null ? 'غير محسوم' : report.membershipRuleEvaluation.appSettingsAccessGatePasses ? '✅ Pass' : '❌ Fail'}.</div>
                  <div className="text-slate-400">{report.membershipRuleEvaluation.explanation}</div>
                  <div className="text-amber-200">المراجع المحلية: firestore.rules:35–38, 45–62, 104–136, 172–183, 1058–1073. لا يعيد Firestore SDK تعبير أو رقم السطر المرفوض من النسخة المنشورة؛ زر Rules Simulator أدناه هو مصدر نتيجة المحاكاة المنشورة.</div>
                </div>
                <div className="text-[10px] text-slate-300">Write Permission Result: {report.writeSettingsTest ? `${report.writeSettingsTest.label} · ${report.writeSettingsTest.status} · ${report.writeSettingsTest.detail}` : 'لم يُنفّذ اختبار الكتابة بعد؛ شغّل اختبار الكتابة الفعلي.'}</div>
              </div>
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
