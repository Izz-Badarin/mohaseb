import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db } from '../firebase';
import { AppSettings, Project, Product, SolarSystemPackage, UserProfile } from '../types';
import { isBootstrapAdminEmail, SHARED_WORKSPACE_ID } from '../contexts/AuthContext';
import { saveWorkspaceSettings } from './firestoreErp';
import { getFirebaseTelemetry, recordFirebaseError, recordFirebaseRead, recordFirebaseWrite } from './firebaseTelemetry';
import { buildPublicShowcaseSnapshot, publishPublicShowcase } from './publicCatalogSync';

export type DiagnosticCheckStatus = 'ok' | 'warning' | 'denied' | 'missing' | 'error';

export interface DiagnosticOpResult {
  status: DiagnosticCheckStatus;
  label: string;
  detail: string;
  errorCode?: string;
  latencyMs?: number;
  exists?: boolean;
  data?: Record<string, unknown>;
}

export interface FirebaseDiagnosticReport {
  checkedAtIso: string;
  projectId: string;
  databaseId: string;
  auth: {
    signedIn: boolean;
    uid: string | null;
    email: string | null;
    emailVerified: boolean;
    providerIds: string[];
    tokenClaims: Record<string, unknown>;
    tokenClaimsError?: string;
    isBootstrapAdmin: boolean;
  };
  workspace: {
    expectedWorkspaceId: string;
    activeWorkspaceId: string;
    profileRole: string;
    matchesSharedWorkspace: boolean;
  };
  permissions: {
    canAccessAdminPanel: boolean;
    canEditPublicContent: boolean;
    canReadAppSettings: boolean;
    canWriteAppSettings: boolean;
    canPublishPublicCatalog: boolean;
    hasActiveMembership: boolean;
  };
  connectionTest: DiagnosticOpResult;
  userDocCheck: DiagnosticOpResult;
  workspaceDocCheck: DiagnosticOpResult;
  membershipDocCheck: DiagnosticOpResult;
  membershipRuleEvaluation: {
    directDocumentReadable: boolean | null;
    membershipPredicatePasses: boolean | null;
    workspaceAccessPasses: boolean | null;
    adminPredicatePasses: boolean | null;
    appSettingsAccessGatePasses: boolean | null;
    explanation: string;
  };
  inviteDocCheck: DiagnosticOpResult;
  readSettingsTest: DiagnosticOpResult;
  readPublicCatalogTest: DiagnosticOpResult;
  readInquiriesTest: DiagnosticOpResult;
  writeSettingsTest?: DiagnosticOpResult;
  writePublicCatalogTest?: DiagnosticOpResult;
  diagnosisSummary: string[];
  needsConsoleRulesPublish: boolean;
  rulesCheckResult: DiagnosticOpResult;
  missingCollectionCheck: DiagnosticOpResult;
  missingDocumentCheck: DiagnosticOpResult;
  lastPermissionError: { timestampIso: string; operation: string; path: string; code: string; message: string } | null;
}

function extractErrorCodeAndMsg(err: unknown): { code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'unknown-error');
  let msg = raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') {
      msg = parsed.error;
    }
  } catch {
    // Plain error text
  }
  const codeMatch = /(permission-denied|unauthenticated|not-found|unavailable|failed-precondition|invalid-argument|resource-exhausted)/i.exec(
    `${(err as any)?.code || ''} ${msg}`
  );
  return {
    code: codeMatch ? codeMatch[1].toLowerCase() : String((err as any)?.code || 'unknown'),
    message: msg,
  };
}

export async function runFirebaseReadDiagnostics(params: {
  profile: UserProfile | null;
}): Promise<FirebaseDiagnosticReport> {
  const currentUser = auth.currentUser;
  const uid = currentUser?.uid || null;
  const email = currentUser?.email || params.profile?.email || null;
  const emailVerified = Boolean(currentUser?.emailVerified);
  let tokenClaims: Record<string, unknown> = {};
  let tokenClaimsError: string | undefined;
  if (currentUser) {
    try {
      tokenClaims = (await currentUser.getIdTokenResult()).claims as Record<string, unknown>;
    } catch (error: any) {
      tokenClaimsError = String(error?.code || error?.message || 'تعذر قراءة ID token claims').slice(0, 180);
    }
  }
  const bootstrapAdmin = isBootstrapAdminEmail(email);
  const activeWorkspaceId = params.profile?.workspaceId || SHARED_WORKSPACE_ID;
  const targetWsId = SHARED_WORKSPACE_ID;

  // 1. Database Connection Check
  const connStart = Date.now();
  let connectionTest: DiagnosticOpResult;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    connectionTest = {
      status: 'ok',
      label: 'متصل بقاعدة البيانات (Server Online)',
      detail: `تم الاتصال بنجاح بقاعدة البيانات (${firebaseConfig.firestoreDatabaseId})`,
      latencyMs: Date.now() - connStart,
    };
  } catch (err) {
    const { code, message } = extractErrorCodeAndMsg(err);
    const isPerm = code.includes('permission-denied');
    connectionTest = {
      status: isPerm ? 'ok' : 'error',
      label: isPerm
        ? 'متصل بالخادم (تم الوصول لنقطة Firestore)'
        : 'تعذر الوصول إلى الخادم السحابي',
      detail: isPerm
        ? 'الخادم يستجيب، لكن قواعد فحص الاتصال مقيدة أو غير منشورة.'
        : message.slice(0, 180),
      errorCode: code,
      latencyMs: Date.now() - connStart,
    };
  }

  // 2. users/{uid} check
  let userDocCheck: DiagnosticOpResult = {
    status: 'missing',
    label: 'لم يتم فحص سجل المستخدم',
    detail: 'المستخدم غير مسجل الدخول.',
  };
  let userDocRole = params.profile?.role || 'غير معروف';
  let userDocWs = params.profile?.workspaceId || 'غير محدد';

  if (uid) {
    const t0 = Date.now();
    try {
      const uSnap = await getDoc(doc(db, 'users', uid));
      recordFirebaseRead(`users/${uid}`, 'read');
      if (uSnap.exists()) {
        const d = uSnap.data() as Record<string, any>;
        userDocRole = String(d.role || 'pending');
        userDocWs = String(d.workspaceId || '');
        const validMember =
          userDocWs === SHARED_WORKSPACE_ID &&
          ['admin', 'partner', 'engineer', 'accountant'].includes(userDocRole);
        userDocCheck = {
          status: validMember ? 'ok' : 'warning',
          label: validMember ? 'مستند المستخدم سليم ومفعّل' : 'مستند المستخدم يحتاج تفعيل الدور أو مساحة العمل',
          detail: `role=${userDocRole} | workspaceId=${userDocWs || '(فارغ)'}`,
          exists: true,
          latencyMs: Date.now() - t0,
          data: {
            uid: d.uid,
            email: d.email,
            role: userDocRole,
            workspaceId: userDocWs,
          },
        };
      } else {
        userDocCheck = {
          status: 'missing',
          label: 'مستند users/{uid} غير موجود',
          detail: `لم يُعثر على users/${uid} في Firestore.`,
          exists: false,
          latencyMs: Date.now() - t0,
        };
      }
    } catch (err) {
      recordFirebaseError({ operation: 'get', path: `users/${uid}`, error: err });
      const { code, message } = extractErrorCodeAndMsg(err);
      userDocCheck = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'فشل قراءة users/{uid}',
        detail: message.slice(0, 180),
        errorCode: code,
        latencyMs: Date.now() - t0,
      };
    }
  }

  // 3. workspaces/rawafid-main check
  let workspaceDocCheck: DiagnosticOpResult = {
    status: 'missing',
    label: 'لم يتم الفحص',
    detail: 'يتطلب تسجيل الدخول.',
  };
  if (uid) {
    const t0 = Date.now();
    try {
      const wsSnap = await getDoc(doc(db, 'workspaces', targetWsId));
      recordFirebaseRead(`workspaces/${targetWsId}`, 'read');
      if (wsSnap.exists()) {
        const d = wsSnap.data() as Record<string, any>;
        workspaceDocCheck = {
          status: 'ok',
          label: 'مستند workspaces/rawafid-main موجود',
          detail: `name=${d.name || '-'} | status=${d.status || 'active'} | ownerId=${d.ownerId || '-'}`,
          exists: true,
          latencyMs: Date.now() - t0,
          data: { id: d.id, name: d.name, status: d.status, ownerId: d.ownerId },
        };
      } else {
        workspaceDocCheck = {
          status: 'missing',
          label: 'مستند workspaces/rawafid-main غير منشأ بعد',
          detail: 'يمكن تهيئته بضغطة زر عبر أداة الإصلاح أدناه.',
          exists: false,
          latencyMs: Date.now() - t0,
        };
      }
    } catch (err) {
      recordFirebaseError({ operation: 'get', path: `workspaces/${targetWsId}`, error: err });
      const { code, message } = extractErrorCodeAndMsg(err);
      workspaceDocCheck = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'تعذر قراءة workspaces/rawafid-main',
        detail: message.slice(0, 180),
        errorCode: code,
        latencyMs: Date.now() - t0,
      };
    }
  }

  // 4. workspaces/rawafid-main/members/{uid} check
  let membershipDocCheck: DiagnosticOpResult = {
    status: 'missing',
    label: 'لم يتم الفحص',
    detail: 'يتطلب تسجيل الدخول.',
  };
  if (uid) {
    const t0 = Date.now();
    try {
      const mSnap = await getDoc(doc(db, 'workspaces', targetWsId, 'members', uid));
      recordFirebaseRead(`workspaces/${targetWsId}/members/${uid}`, 'read');
      if (mSnap.exists()) {
        const d = mSnap.data() as Record<string, any>;
        const active = d.status === 'active';
        const authorizedRole = ['admin', 'partner', 'engineer', 'accountant'].includes(String(d.role || ''));
        const requiredFields = ['uid', 'workspaceId', 'email', 'displayName', 'role', 'status', 'createdAt', 'updatedAt'];
        const allowedFields = new Set(requiredFields);
        const missingFields = requiredFields.filter((field) => !(field in d));
        const unexpectedFields = Object.keys(d).filter((field) => !allowedFields.has(field));
        const invalidFields: string[] = [];
        if (d.uid !== uid || typeof d.uid !== 'string' || d.uid.length < 1 || d.uid.length > 128) invalidFields.push('uid');
        if (d.workspaceId !== targetWsId) invalidFields.push('workspaceId');
        if (typeof d.email !== 'string' || d.email.length < 3 || d.email.length > 200) invalidFields.push('email');
        if (typeof d.displayName !== 'string' || d.displayName.length < 1 || d.displayName.length > 120) invalidFields.push('displayName');
        if (!authorizedRole) invalidFields.push('role');
        if (!['active', 'disabled'].includes(String(d.status))) invalidFields.push('status');
        if (!(d.createdAt instanceof Timestamp)) invalidFields.push('createdAt');
        if (!(d.updatedAt instanceof Timestamp)) invalidFields.push('updatedAt');
        const schemaValid = missingFields.length === 0 && unexpectedFields.length === 0 && invalidFields.length === 0;
        const membershipValid = active && authorizedRole && d.workspaceId === targetWsId;
        membershipDocCheck = {
          status: membershipValid && schemaValid ? 'ok' : 'warning',
          label: membershipValid && schemaValid ? 'العضوية تطابق شروط الوصول وبنية المستند المحلية' : 'العضوية بها حقول ناقصة/غير مطابقة أو لا تستوفي الوصول',
          detail: `المستند المقروء مباشرة: workspaces/${targetWsId}/members/${uid} · uid=${d.uid ?? '(مفقود)'} · email=${d.email ?? '(مفقود)'} · role=${d.role ?? '(مفقود)'} · workspaceId=${d.workspaceId ?? '(مفقود)'} · status=${d.status ?? '(مفقود)'} · approved=${d.approved ?? '(غير موجود)'} · active=${d.active ?? '(غير موجود)'} · missing=${missingFields.join(',') || 'none'} · invalid=${invalidFields.join(',') || 'none'} · unexpected=${unexpectedFields.join(',') || 'none'}`,
          exists: true,
          latencyMs: Date.now() - t0,
          data: {
            uid: d.uid ?? null,
            role: d.role ?? null,
            status: d.status ?? null,
            email: d.email ?? null,
            workspaceId: d.workspaceId ?? null,
            approved: d.approved ?? null,
            active: d.active ?? null,
            uidMatchesAuth: d.uid === uid,
            emailMatchesAuth: String(d.email || '').toLowerCase() === String(email || '').toLowerCase(),
            roleAuthorized: authorizedRole,
            statusActive: active,
            workspaceMatches: d.workspaceId === targetWsId,
            schemaValid,
            missingFields,
            invalidFields,
            unexpectedFields,
            requiredFields,
            allowedFields: [...allowedFields],
          },
        };
      } else {
        membershipDocCheck = {
          status: 'missing',
          label: 'سجل العضوية داخل members غير موجود',
          detail: `المسار workspaces/${targetWsId}/members/${uid} غير منشأ بعد.`,
          exists: false,
          latencyMs: Date.now() - t0,
        };
      }
    } catch (err) {
      recordFirebaseError({ operation: 'get', path: `workspaces/${targetWsId}/members/${uid}`, error: err });
      const { code, message } = extractErrorCodeAndMsg(err);
      membershipDocCheck = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'تعذر قراءة عضوية rawafid-main',
        detail: message.slice(0, 180),
        errorCode: code,
        latencyMs: Date.now() - t0,
      };
    }
  }

  // Rules dependency used only during invite-based onboarding; derive the same ID as hasMatchingInviteForRole().
  let inviteDocCheck: DiagnosticOpResult = {
    status: 'error',
    label: 'تعذر فحص workspaceInvites',
    detail: 'يتطلب حساباً مسجلاً ببريد إلكتروني.',
  };
  if (uid && email) {
    const inviteId = email.toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_');
    const t0 = Date.now();
    try {
      const inviteSnap = await getDoc(doc(db, 'workspaceInvites', inviteId));
      inviteDocCheck = {
        status: inviteSnap.exists() ? 'ok' : 'missing',
        label: inviteSnap.exists() ? 'مستند دعوة المستخدم موجود' : 'لا توجد دعوة لهذا البريد حالياً',
        detail: `workspaceInvites/${inviteId} · ${inviteSnap.exists() ? 'موجود' : 'غير موجود'} (اعتماد شرطي للتسجيل/قبول الدعوات فقط، وليس لقراءة appSettings).`,
        exists: inviteSnap.exists(),
        latencyMs: Date.now() - t0,
      };
    } catch (err) {
      const { code, message } = extractErrorCodeAndMsg(err);
      inviteDocCheck = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'تعذر قراءة مستند دعوة المستخدم',
        detail: message.slice(0, 180),
        errorCode: code,
        latencyMs: Date.now() - t0,
      };
    }
  }

  // 5. Read Test: appSettings/rawafid-main
  let readSettingsTest: DiagnosticOpResult = {
    status: 'error',
    label: 'يتطلب تسجيل الدخول',
    detail: 'لم يتم الفحص.',
  };
  if (uid) {
    const t0 = Date.now();
    try {
      const snap = await getDoc(doc(db, 'appSettings', targetWsId));
      recordFirebaseRead(`appSettings/${targetWsId}`, 'read');
      if (snap.exists()) {
        const d = snap.data() as Record<string, any>;
        readSettingsTest = {
          status: 'ok',
          label: 'نجح اختبار القراءة (appSettings/rawafid-main)',
          detail: `المستند موجود · ownerId=${d.ownerId || '-'} · يحوي publicSiteConfig=${Boolean(d.publicSiteConfig)}`,
          exists: true,
          latencyMs: Date.now() - t0,
          data: { ownerId: d.ownerId, workspaceId: d.workspaceId },
        };
      } else {
        readSettingsTest = {
          status: 'missing',
          label: 'قراءة مسموحة (المستند لم يُنشأ بعد)',
          detail: 'القاعدة سمحت بالقراءة، وسيتم إنشاء المستند عند أول حفظ.',
          exists: false,
          latencyMs: Date.now() - t0,
        };
      }
    } catch (err) {
      recordFirebaseError({ operation: 'get', path: `appSettings/${targetWsId}`, error: err });
      const { code, message } = extractErrorCodeAndMsg(err);
      readSettingsTest = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'فشل اختبار قراءة إعدادات الموقع (appSettings/rawafid-main)',
        detail: message.slice(0, 200),
        errorCode: code,
        latencyMs: Date.now() - t0,
      };
    }
  }

  // Collection-level read probes for the permission matrix; queries are scoped to the active workspace.
  if (uid) {
    for (const collectionName of ['products', 'projects'] as const) {
      try {
        const page = await getDocs(query(
          collection(db, collectionName),
          where('workspaceId', '==', targetWsId),
          limit(1)
        ));
        recordFirebaseRead(`${collectionName}/${page.docs[0]?.id || '(query)'}`, 'read');
      } catch (error) {
        recordFirebaseError({ operation: 'list', path: collectionName, error });
      }
    }
  }

  // 6. Read Test: publicCatalog/rawafid-main
  let readPublicCatalogTest: DiagnosticOpResult;
  {
    const t0 = Date.now();
    try {
      const snap = await getDoc(doc(db, 'publicCatalog', targetWsId));
      if (snap.exists()) {
        const d = snap.data() as Record<string, any>;
        readPublicCatalogTest = {
          status: 'ok',
          label: 'نجح اختبار القراءة (publicCatalog/rawafid-main)',
          detail: `منشور بتاريخ ${d.publishedAt || '-'} · المنتجات=${Array.isArray(d.products) ? d.products.length : 0}`,
          exists: true,
          latencyMs: Date.now() - t0,
          data: { ownerId: d.ownerId, publishedAt: d.publishedAt },
        };
      } else {
        readPublicCatalogTest = {
          status: 'missing',
          label: 'قراءة مسموحة (publicCatalog غير منشور بعد)',
          detail: 'يمكن نشره بالضغط على حفظ ونشر التعديلات.',
          exists: false,
          latencyMs: Date.now() - t0,
        };
      }
    } catch (err) {
      const { code, message } = extractErrorCodeAndMsg(err);
      readPublicCatalogTest = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'فشل قراءة publicCatalog/rawafid-main',
        detail: message.slice(0, 200),
        errorCode: code,
        latencyMs: Date.now() - t0,
      };
    }
  }

  // 7. Read Test: publicInquiries
  let readInquiriesTest: DiagnosticOpResult = {
    status: 'error',
    label: 'يتطلب تسجيل الدخول',
    detail: 'لم يتم الفحص.',
  };
  if (uid) {
    const t0 = Date.now();
    try {
      const snap = await getDocs(query(collection(db, 'publicInquiries'), limit(3)));
      readInquiriesTest = {
        status: 'ok',
        label: 'نجح اختبار قراءة طلبات الزبائن (publicInquiries)',
        detail: `تمت القراءة بنجاح (عدد العينة المقروءة: ${snap.size})`,
        exists: !snap.empty,
        latencyMs: Date.now() - t0,
      };
    } catch (err) {
      const { code, message } = extractErrorCodeAndMsg(err);
      readInquiriesTest = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'فشل قراءة publicInquiries',
        detail: message.slice(0, 200),
        errorCode: code,
        latencyMs: Date.now() - t0,
      };
    }
  }

  const membershipData = membershipDocCheck.data || {};
  const membershipFound = membershipDocCheck.exists;
  const memberRole = String(membershipData.role || '');
  const memberStatus = String(membershipData.status || '');
  const memberWorkspace = String(membershipData.workspaceId || '');
  const memberRoleAllowed = ['admin', 'partner', 'engineer', 'accountant'].includes(memberRole);
  const localMembershipPredicate = membershipFound === undefined || membershipDocCheck.status === 'denied' || membershipDocCheck.status === 'error'
    ? null
    : membershipFound === true && memberStatus === 'active' && memberWorkspace === targetWsId && memberRoleAllowed;
  const userRecordValidForWorkspace = userDocCheck.status === 'ok' &&
    userDocWs === targetWsId && ['admin', 'partner', 'engineer', 'accountant'].includes(userDocRole);
  const userRoleReadDenied = userDocCheck.status === 'denied' || userDocCheck.status === 'error';
  const localWorkspaceAccess = !currentUser || !emailVerified
    ? false
    : bootstrapAdmin
      ? true
      : membershipFound === true
        ? userRoleReadDenied
          ? null
          : userDocRole !== 'pending' && memberStatus === 'active' && memberWorkspace === targetWsId && memberRoleAllowed
        : membershipFound === false
          ? userRoleReadDenied ? null : userRecordValidForWorkspace
          : null;
  const localAdminPredicate = !currentUser || !emailVerified
    ? false
    : bootstrapAdmin
      ? true
      : membershipFound === true
        ? memberStatus === 'active' && memberWorkspace === targetWsId && memberRole === 'admin'
        : membershipFound === false && userDocCheck.status === 'ok' && userDocWs === targetWsId && userDocRole === 'admin';
  const membershipRuleEvaluation: FirebaseDiagnosticReport['membershipRuleEvaluation'] = {
    directDocumentReadable: membershipDocCheck.status === 'denied' || membershipDocCheck.status === 'error'
      ? null
      : membershipDocCheck.exists === true,
    membershipPredicatePasses: localMembershipPredicate,
    workspaceAccessPasses: localWorkspaceAccess,
    adminPredicatePasses: localAdminPredicate,
    appSettingsAccessGatePasses: localWorkspaceAccess,
    explanation: 'تقييم محلي مطابق لبنية firestore.rules في هذا الفرع، وليس Rules Simulator. في القواعد الحالية hasWorkspaceMembership تشترط status="active" وworkspaceId المطابق ودوراً من admin/partner/engineer/accountant؛ وhasWorkspaceAccess لغير Bootstrap يشترط أيضاً ألا يكون users/{uid}.role="pending" (isUserPending). isAdmin لغير Bootstrap يشترط role="admin". Bootstrap الموثق يتجاوز شرط العضوية لمساحة rawafid-main. appSettings update يشترط hasWorkspaceAccess ولا يشترط isAdmin، إضافةً إلى صلاحية envelope وحقول الإعدادات. الحقلان approved وactive (boolean) لا يقرؤهما شرط الوصول؛ وفي إنشاء/تحديث العضوية يرفضهما isValidWorkspaceMember لأن hasOnly تسمح فقط بالحقول المعروفة (172–183). لا يكفي هذا الإسقاط المحلي لتحديد أي تعبير في النسخة المنشورة رُفض.'
  };
  const hasActiveRole = ['admin', 'partner', 'engineer', 'accountant'].includes(userDocRole);
  const canAccessAdminPanel = Boolean(
    currentUser && emailVerified && (bootstrapAdmin || (hasActiveRole && userDocWs === SHARED_WORKSPACE_ID))
  );
  const hasActiveMembership = localMembershipPredicate === true;

  const diagnosisSummary: string[] = [];
  let needsConsoleRulesPublish = false;

  if (!currentUser) {
    diagnosisSummary.push('المستخدم غير مسجل الدخول عبر Firebase Authentication.');
  } else if (!emailVerified) {
    diagnosisSummary.push('البريد الإلكتروني غير موثق (email_verified = false)، وقواعد Firestore تشترط بريداً موثقاً.');
  }

  if (readSettingsTest.status === 'denied' || readInquiriesTest.status === 'denied') {
    if (bootstrapAdmin && emailVerified) {
      needsConsoleRulesPublish = true;
      diagnosisSummary.push(
        `الحساب (${email}) مُدرج كـ Bootstrap Admin، لكن طلب Firestore رُفض. وفق القواعد المحلية الحالية، Bootstrap الموثق يتجاوز حالة العضوية في hasWorkspaceAccess لمساحة rawafid-main؛ لذا افحص نشر القواعد أولاً، ثم تحقق من مستند appSettings وحقول envelope/schema. قد تختلف القواعد المنشورة عن الملف المحلي. Firestore SDK لا يعيد رقم سطر الرفض؛ استخدم Rules Simulator في Firebase Console.`
      );
    } else if (!hasActiveRole || userDocWs !== SHARED_WORKSPACE_ID) {
      diagnosisSummary.push(
        `ملف المستخدم في users/${uid} يحمل role=${userDocRole} و workspaceId=${userDocWs}. يجب أن يكون workspaceId = "rawafid-main" والدور ضمن الإدارة/الشركاء.`
      );
    }
  }

  if (workspaceDocCheck.status === 'denied' || membershipDocCheck.status === 'denied') {
    needsConsoleRulesPublish = true;
  }

  if (diagnosisSummary.length === 0) {
    if (readSettingsTest.status === 'ok' || readSettingsTest.status === 'missing') {
      diagnosisSummary.push('مصادقة المستخدم وقراءة الإعدادات ومساحة العمل تعمل بشكل طبيعي.');
    }
  }

  const appSettingsAllowed = readSettingsTest.status === 'ok' || readSettingsTest.status === 'missing';
  const rulesCheckResult: DiagnosticOpResult = {
    status: appSettingsAllowed ? 'ok' : readSettingsTest.status,
    label: appSettingsAllowed
      ? 'نجح فحص القراءة الحي للمسار appSettings/rawafid-main'
      : 'فشل فحص القراءة الحي للمسار appSettings/rawafid-main',
    detail: appSettingsAllowed
      ? 'النتيجة صادرة عن Firestore باستخدام جلسة المستخدم الحالية. مرجع المصدر المحلي: firestore.rules:1009 (allow get) ثم hasWorkspaceAccess في الأسطر 112–128؛ لا تكشف SDK عن رقم السطر المرفوض في النسخة المنشورة.'
      : `Firestore أعاد ${readSettingsTest.errorCode || readSettingsTest.status}: ${readSettingsTest.detail} مرجع المصدر المحلي للفحص: firestore.rules:1009 ثم hasWorkspaceAccess (112–128) وisMembershipDisabled (35–38). هذه مراجع محلية وليست إثباتاً بأن النسخة المنشورة مطابقة.`,
    errorCode: readSettingsTest.errorCode,
  };
  const dependencyResults = [
    { path: `users/${uid || '{uid}'}`, result: userDocCheck },
    { path: `workspaces/${targetWsId}`, result: workspaceDocCheck },
    { path: `workspaces/${targetWsId}/members/${uid || '{uid}'}`, result: membershipDocCheck },
  ];
  const missingDependencies = dependencyResults.filter(({ result }) => result.status === 'missing');
  const missingCollectionCheck: DiagnosticOpResult = {
    status: missingDependencies.length ? 'warning' : 'ok',
    label: missingDependencies.length
      ? 'بعض مستندات الاعتماد غير موجودة'
      : 'لم يُكتشف مستند اعتماد مفقود',
    detail: `فُحصت مستندات المستخدم/العضوية ومساحة العمل ذات الصلة بالتشخيص: ${dependencyResults
      .map(({ path, result }) => `${path}=${result.status === 'missing' ? 'مفقود' : result.status === 'denied' ? 'مرفوض فحصه' : result.status === 'error' ? 'خطأ' : 'موجود/مقروء'}`)
      .join(' · ')}. فحص workspaceInvites: ${inviteDocCheck.status} (${inviteDocCheck.detail}). هذا اعتماد شرطي للتسجيل/قبول الدعوات وليس لقراءة appSettings، وغياب الدعوة متوقع إذا لم تكن هناك دعوة معلقة. Firestore لا يحتفظ بوجود Collection مستقلة؛ المجموعات تنشأ بوجود مستندات فقط.`,
  };
  const missingDocumentCheck: DiagnosticOpResult = {
    status: missingDependencies.length ? 'warning' : 'ok',
    label: missingDependencies.length
      ? `عدد المستندات المفقودة: ${missingDependencies.length}`
      : 'المستندات الأساسية موجودة أو تعذر تحديد غيابها',
    detail: missingDependencies.length
      ? missingDependencies.map(({ path }) => path).join(', ')
      : 'لم تُرجع فحوص القراءة الناجحة مستنداً مفقوداً. الحالة denied لا تعني أن المستند مفقود؛ تعني أن Rules منعت قراءة محتواه.',
  };
  const deniedChecks = [
    { operation: 'get', path: 'appSettings/rawafid-main', result: readSettingsTest },
    { operation: 'get', path: `users/${uid || '{uid}'}`, result: userDocCheck },
    { operation: 'get', path: `workspaces/${targetWsId}`, result: workspaceDocCheck },
    { operation: 'get', path: `workspaces/${targetWsId}/members/${uid || '{uid}'}`, result: membershipDocCheck },
    { operation: 'get', path: `workspaceInvites/${email?.toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_') || '{emailId}'}`, result: inviteDocCheck },
    { operation: 'get', path: `publicCatalog/${targetWsId}`, result: readPublicCatalogTest },
    { operation: 'list', path: 'publicInquiries', result: readInquiriesTest },
  ].filter(({ result }) => result.status === 'denied');
  const lastDenied = deniedChecks.at(-1);
  const latestTelemetryPermissionError = getFirebaseTelemetry().errorLog.find(
    (entry) => entry.category === 'permission'
  );
  const lastPermissionError = lastDenied
    ? {
        timestampIso: new Date().toISOString(),
        operation: lastDenied.operation,
        path: lastDenied.path,
        code: lastDenied.result.errorCode || 'permission-denied',
        message: lastDenied.result.detail,
      }
    : latestTelemetryPermissionError
      ? {
          timestampIso: latestTelemetryPermissionError.timestampIso,
          operation: latestTelemetryPermissionError.operation,
          path: latestTelemetryPermissionError.path,
          code: latestTelemetryPermissionError.code,
          message: latestTelemetryPermissionError.message,
        }
      : null;

  return {
    checkedAtIso: new Date().toISOString(),
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    auth: {
      signedIn: Boolean(currentUser),
      uid,
      email,
      emailVerified,
      providerIds: currentUser?.providerData?.map((p) => p.providerId) || [],
      tokenClaims,
      tokenClaimsError,
      isBootstrapAdmin: bootstrapAdmin,
    },
    workspace: {
      expectedWorkspaceId: SHARED_WORKSPACE_ID,
      activeWorkspaceId,
      profileRole: userDocRole,
      matchesSharedWorkspace: activeWorkspaceId === SHARED_WORKSPACE_ID,
    },
    permissions: {
      canAccessAdminPanel,
      canEditPublicContent: canAccessAdminPanel,
      canReadAppSettings: readSettingsTest.status === 'ok' || readSettingsTest.status === 'missing',
      canWriteAppSettings: false,
      canPublishPublicCatalog: false,
      hasActiveMembership,
    },
    connectionTest,
    userDocCheck,
    workspaceDocCheck,
    membershipDocCheck,
    membershipRuleEvaluation,
    inviteDocCheck,
    readSettingsTest,
    readPublicCatalogTest,
    readInquiriesTest,
    diagnosisSummary,
    needsConsoleRulesPublish,
    rulesCheckResult,
    missingCollectionCheck,
    missingDocumentCheck,
    lastPermissionError,
  };
}

export type FirebasePermissionTestOperation = 'read' | 'write' | 'update' | 'delete' | 'full';

export interface FirebasePermissionTestReport {
  checkedAtIso: string;
  operation: FirebasePermissionTestOperation;
  workspaceId: string;
  read: DiagnosticOpResult;
  write: DiagnosticOpResult;
  update: DiagnosticOpResult;
  delete: DiagnosticOpResult;
  full: DiagnosticOpResult;
}

/** Runs read-only checks, or temporary CRUD checks against a disposable diagnostics document. */
export async function runFirebasePermissionTests(
  operation: FirebasePermissionTestOperation,
  workspaceId = SHARED_WORKSPACE_ID
): Promise<FirebasePermissionTestReport> {
  const uid = auth.currentUser?.uid;
  const pending = (title: string): DiagnosticOpResult => ({
    status: 'warning',
    label: `${title} لم يُنفذ`,
    detail: 'يُنفذ ضمن الفحص الكامل أو عند اختيار الاختبار المقابل.',
  });
  let read: DiagnosticOpResult = pending('اختبار القراءة');
  let write: DiagnosticOpResult = pending('اختبار الإنشاء/الكتابة');
  let update: DiagnosticOpResult = pending('اختبار التحديث');
  let remove: DiagnosticOpResult = pending('اختبار الحذف');

  const startedAt = Date.now();
  try {
    const settingsSnap = await getDoc(doc(db, 'appSettings', workspaceId));
    recordFirebaseRead(`appSettings/${workspaceId}`);
    read = {
      status: 'ok',
      label: 'نجح اختبار get على appSettings',
      detail: `قُرئ appSettings/${workspaceId} بنجاح${settingsSnap.exists() ? ' والمستند موجود.' : '؛ القراءة مسموحة لكن المستند غير موجود.'}`,
      exists: settingsSnap.exists(),
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    const { code, message } = extractErrorCodeAndMsg(err);
    recordFirebaseError({ operation: 'get', path: `appSettings/${workspaceId}`, error: err });
    read = {
      status: code.includes('permission-denied') ? 'denied' : 'error',
      label: 'فشل اختبار get على appSettings',
      detail: message.slice(0, 240),
      errorCode: code,
      latencyMs: Date.now() - startedAt,
    };
  }

  if (operation === 'read') {
    const full = { ...read, label: `نتيجة اختبار القراءة فقط: ${read.label}` };
    return { checkedAtIso: new Date().toISOString(), operation, workspaceId, read, write, update, delete: remove, full };
  }
  if (!uid) {
    const noAuth: DiagnosticOpResult = {
      status: 'denied', label: 'اختبارات الكتابة تتطلب تسجيل الدخول',
      detail: 'لم يوجد Firebase Auth UID للجلسة الحالية.', errorCode: 'unauthenticated',
    };
    return {
      checkedAtIso: new Date().toISOString(), operation, workspaceId, read,
      write: noAuth, update: noAuth, delete: noAuth,
      full: { ...noAuth, label: 'فشل الاختبار الكامل: الجلسة غير مصادق عليها' },
    };
  }

  const probeId = `diag-${uid.slice(-8)}-${Date.now()}`;
  const probeRef = doc(db, 'workspaces', workspaceId, 'diagnostics', probeId);
  let created = false;
  const operationSet = (name: FirebasePermissionTestOperation) => operation === 'full' || operation === name;
  const skipped = (label: string): DiagnosticOpResult => ({ status: 'warning', label: `${label} غير مطلوب لهذا الاختبار`, detail: `الاختبار المحدد: ${operation}.` });
  if (!operationSet('write') && !operationSet('update') && !operationSet('delete')) {
    write = skipped('اختبار الكتابة');
    update = skipped('اختبار التحديث');
    remove = skipped('اختبار الحذف');
  } else {
    const writeStart = Date.now();
    try {
      await setDoc(probeRef, {
        id: probeId,
        workspaceId,
        ownerId: uid,
        probeStep: 'created',
        nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recordFirebaseWrite(`workspaces/${workspaceId}/diagnostics/${probeId}`, 'create');
      created = true;
      write = { status: 'ok', label: 'نجح اختبار create/write المؤقت', detail: `أُنشئ مستند فحص مؤقت داخل workspaces/${workspaceId}/diagnostics؛ سيُحذف بعد الاختبار.`, exists: true, latencyMs: Date.now() - writeStart };
    } catch (err) {
      const { code, message } = extractErrorCodeAndMsg(err);
      recordFirebaseError({ operation: 'create', path: `workspaces/${workspaceId}/diagnostics/${probeId}`, error: err });
      write = { status: code.includes('permission-denied') ? 'denied' : 'error', label: 'فشل اختبار create/write', detail: message.slice(0, 240), errorCode: code, latencyMs: Date.now() - writeStart };
    }

    if (created && (operationSet('update') || operation === 'full')) {
      const updateStart = Date.now();
      try {
        const probeSnap = await getDoc(probeRef);
        recordFirebaseRead(`workspaces/${workspaceId}/diagnostics/${probeId}`);
        if (!probeSnap.exists()) throw new Error('probe-not-found-after-create');
        await updateDoc(probeRef, { probeStep: 'updated', updatedAt: serverTimestamp() });
        recordFirebaseWrite(`workspaces/${workspaceId}/diagnostics/${probeId}`, 'update');
        update = { status: 'ok', label: 'نجح اختبار get + update', detail: `قُرئ ثم حُدث ${probeId} داخل مجموعة diagnostics المؤقتة.`, exists: true, latencyMs: Date.now() - updateStart };
      } catch (err) {
        const { code, message } = extractErrorCodeAndMsg(err);
        recordFirebaseError({ operation: 'update', path: `workspaces/${workspaceId}/diagnostics/${probeId}`, error: err });
        update = { status: code.includes('permission-denied') ? 'denied' : 'error', label: 'فشل اختبار get/update', detail: message.slice(0, 240), errorCode: code, latencyMs: Date.now() - updateStart };
      }
    } else if (!operationSet('update') && operation !== 'full') {
      update = skipped('اختبار التحديث');
    } else {
      update = { status: 'warning', label: 'تم تجاوز التحديث', detail: 'تعذر إنشاء مستند الفحص؛ لم يُنفذ update.' };
    }

    const mustDelete = created && (operationSet('delete') || operation === 'full' || operation === 'write' || operation === 'update');
    if (mustDelete) {
      const deleteStart = Date.now();
      try {
        await deleteDoc(probeRef);
        recordFirebaseWrite(`workspaces/${workspaceId}/diagnostics/${probeId}`, 'delete');
        remove = { status: 'ok', label: 'نجح اختبار delete والتنظيف', detail: `حُذف مستند الفحص المؤقت ${probeId} بعد الاختبار.`, exists: false, latencyMs: Date.now() - deleteStart };
      } catch (err) {
        const { code, message } = extractErrorCodeAndMsg(err);
        recordFirebaseError({ operation: 'delete', path: `workspaces/${workspaceId}/diagnostics/${probeId}`, error: err });
        remove = { status: code.includes('permission-denied') ? 'denied' : 'error', label: 'فشل حذف مستند الفحص المؤقت', detail: `${message.slice(0, 200)} · معرّف المستند: ${probeId}`, errorCode: code, latencyMs: Date.now() - deleteStart };
      }
    } else {
      remove = skipped('اختبار الحذف');
    }
  }

  const requiredResults = operation === 'full'
    ? [read, write, update, remove]
    : operation === 'write'
      ? [read, write, remove]
      : operation === 'update'
        ? [read, write, update, remove]
        : [read, write, remove];
  const fullOk = requiredResults.every((result) => result.status === 'ok');
  const full: DiagnosticOpResult = {
    status: fullOk ? 'ok' : requiredResults.some((r) => r.status === 'denied') ? 'denied' : 'warning',
    label: fullOk ? 'نجحت اختبارات الصلاحيات المحددة' : 'اكتملت الاختبارات مع نتائج تحتاج مراجعة',
    detail: `نوع الاختبار=${operation} · Workspace=${workspaceId} · Write يستخدم مستنداً مؤقتاً في diagnostics ويحاول حذفه بعد الانتهاء.`,
  };
  return { checkedAtIso: new Date().toISOString(), operation, workspaceId, read, write, update, delete: remove, full };
}

export async function runFirebaseWriteTests(params: {
  settings: AppSettings;
  products: Product[];
  solarSystems: SolarSystemPackage[];
  projects: Project[];
  inquiryEmails?: string[];
}): Promise<{
  writeSettingsTest: DiagnosticOpResult;
  writePublicCatalogTest: DiagnosticOpResult;
  needsConsoleRulesPublish: boolean;
}> {
  const targetWsId = SHARED_WORKSPACE_ID;

  // 1. Safe non-destructive write test on appSettings/rawafid-main
  let writeSettingsTest: DiagnosticOpResult;
  const t0 = Date.now();
  try {
    await saveWorkspaceSettings(targetWsId, params.settings);
    writeSettingsTest = {
      status: 'ok',
      label: 'نجح اختبار الكتابة (appSettings/rawafid-main)',
      detail: 'تم حفظ وتحديث إعدادات الموقع الخارجي بنجاح في Firestore.',
      latencyMs: Date.now() - t0,
    };
  } catch (err) {
    const { code, message } = extractErrorCodeAndMsg(err);
    writeSettingsTest = {
      status: code.includes('permission-denied') ? 'denied' : 'error',
      label: 'فشل اختبار الكتابة (appSettings/rawafid-main)',
      detail: message.slice(0, 220),
      errorCode: code,
      latencyMs: Date.now() - t0,
    };
  }

  // 2. Safe non-destructive write test on publicCatalog/rawafid-main
  let writePublicCatalogTest: DiagnosticOpResult;
  const t1 = Date.now();
  try {
    const snapshot = buildPublicShowcaseSnapshot({
      workspaceId: targetWsId,
      settings: params.settings,
      products: params.products,
      solarSystems: params.solarSystems,
      projects: params.projects,
    });
    const res = await publishPublicShowcase(snapshot, params.inquiryEmails);
    if (res.firestoreSaved) {
      writePublicCatalogTest = {
        status: 'ok',
        label: 'نجح اختبار النشر في Firestore (publicCatalog/rawafid-main)',
        detail: res.apiSaved
          ? 'تم الحفظ في Firestore وفي ذاكرة الخادم (/api/public-showcase) معاً.'
          : 'تم الحفظ في Firestore بنجاح.',
        latencyMs: Date.now() - t1,
      };
    } else {
      const { code, message } = extractErrorCodeAndMsg(res.error || 'permission-denied');
      writePublicCatalogTest = {
        status: code.includes('permission-denied') ? 'denied' : 'error',
        label: 'فشل اختبار النشر في Firestore (publicCatalog/rawafid-main)',
        detail: `${message.slice(0, 200)}${res.apiSaved ? ' (تم الحفظ مؤقتاً في خادم API فقط)' : ''}`,
        errorCode: code,
        latencyMs: Date.now() - t1,
      };
    }
  } catch (err) {
    const { code, message } = extractErrorCodeAndMsg(err);
    writePublicCatalogTest = {
      status: code.includes('permission-denied') ? 'denied' : 'error',
      label: 'فشل اختبار النشر (publicCatalog/rawafid-main)',
      detail: message.slice(0, 220),
      errorCode: code,
      latencyMs: Date.now() - t1,
    };
  }

  const needsConsoleRulesPublish =
    writeSettingsTest.status === 'denied' || writePublicCatalogTest.status === 'denied';

  return {
    writeSettingsTest,
    writePublicCatalogTest,
    needsConsoleRulesPublish,
  };
}
