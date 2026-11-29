export type FirebaseErrorCategory =
  | 'permission'
  | 'save'
  | 'sync'
  | 'auth'
  | 'connectivity'
  | 'other';

export type SyncHealthState = 'idle' | 'syncing' | 'ok' | 'error';

export interface FirebaseErrorLogEntry {
  id: string;
  timestampIso: string;
  category: FirebaseErrorCategory;
  operation: string;
  path: string;
  code: string;
  message: string;
}

export interface FirebaseOperationEntry {
  timestampIso: string;
  collection: string;
  document: string;
  operation: string;
  outcome: 'success' | 'failed';
  code?: string;
  message?: string;
}

export interface FirebaseTelemetrySnapshot {
  connectivityStatus: 'unknown' | 'online' | 'offline' | 'error';
  connectivityDetail: string;
  lastSyncStatus: SyncHealthState;
  lastSyncDetail: string;
  lastSyncAtIso: string | null;
  lastReadAtIso: string | null;
  lastReadPath: string | null;
  lastWriteAtIso: string | null;
  lastWritePath: string | null;
  lastWriteOperation: string | null;
  operationLog: FirebaseOperationEntry[];
  errorLog: FirebaseErrorLogEntry[];
}

const MAX_ERROR_LOG_ITEMS = 40;

let telemetryState: FirebaseTelemetrySnapshot = {
  connectivityStatus: 'unknown',
  connectivityDetail: 'لم يتم التحقق من الاتصال السحابي بعد',
  lastSyncStatus: 'idle',
  lastSyncDetail: 'في انتظار بدء المزامنة',
  lastSyncAtIso: null,
  lastReadAtIso: null,
  lastReadPath: null,
  lastWriteAtIso: null,
  lastWritePath: null,
  lastWriteOperation: null,
  operationLog: [],
  errorLog: [],
};

const listeners = new Set<(snap: FirebaseTelemetrySnapshot) => void>();
const MAX_OPERATION_LOG_ITEMS = 120;

function describeFirestorePath(path?: string | null): { collection: string; document: string } {
  const parts = String(path || '-').split('/').filter(Boolean);
  if (parts[0] === 'workspaces' && parts[2] === 'members') {
    return { collection: 'memberships', document: parts[3] || '-' };
  }
  if (parts[0] === 'workspaces' && parts.length === 2) {
    return { collection: 'workspaces', document: parts[1] || '-' };
  }
  if (parts[0] === 'workspaces' && parts.length > 2) {
    return { collection: `workspaces/${parts[2]}`, document: parts[3] || '-' };
  }
  return { collection: parts[0] || '-', document: parts[1] || '-' };
}

function addOperationEntry(entry: FirebaseOperationEntry) {
  telemetryState = {
    ...telemetryState,
    operationLog: [entry, ...telemetryState.operationLog].slice(0, MAX_OPERATION_LOG_ITEMS),
  };
}

function notify() {
  const snapshot: FirebaseTelemetrySnapshot = {
    ...telemetryState,
    operationLog: [...telemetryState.operationLog],
    errorLog: [...telemetryState.errorLog],
  };
  listeners.forEach((cb) => cb(snapshot));
}

export function extractFirebaseCodeAndMessage(error: unknown): {
  code: string;
  message: string;
} {
  const raw = error instanceof Error ? error.message : String(error || 'unknown-error');
  let msg = raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') {
      msg = parsed.error;
    }
  } catch {
    // Plain string error
  }
  const codeMatch =
    /(permission-denied|unauthenticated|not-found|unavailable|failed-precondition|invalid-argument|resource-exhausted|auth\/[a-z0-9-]+|aborted|deadline-exceeded)/i.exec(
      `${(error as { code?: string })?.code || ''} ${msg}`
    );
  return {
    code: codeMatch
      ? codeMatch[1].toLowerCase()
      : String((error as { code?: string })?.code || 'unknown'),
    message: msg.slice(0, 320),
  };
}

export function getFirebaseTelemetry(): FirebaseTelemetrySnapshot {
  return {
    ...telemetryState,
    operationLog: [...telemetryState.operationLog],
    errorLog: [...telemetryState.errorLog],
  };
}

export function subscribeFirebaseTelemetry(
  listener: (snap: FirebaseTelemetrySnapshot) => void
): () => void {
  listeners.add(listener);
  listener(getFirebaseTelemetry());
  return () => {
    listeners.delete(listener);
  };
}

export function recordFirebaseConnectivity(
  status: FirebaseTelemetrySnapshot['connectivityStatus'],
  detail: string
) {
  telemetryState = {
    ...telemetryState,
    connectivityStatus: status,
    connectivityDetail: detail,
  };
  notify();
}

export function recordFirebaseRead(path?: string | null, operation = 'read') {
  const now = new Date().toISOString();
  const location = describeFirestorePath(path);
  addOperationEntry({ timestampIso: now, ...location, operation, outcome: 'success' });
  telemetryState = {
    ...telemetryState,
    connectivityStatus:
      telemetryState.connectivityStatus === 'unknown' ? 'online' : telemetryState.connectivityStatus,
    connectivityDetail:
      telemetryState.connectivityStatus === 'unknown'
        ? 'متصل بقاعدة البيانات السحابية'
        : telemetryState.connectivityDetail,
    lastReadAtIso: now,
    lastReadPath: path || telemetryState.lastReadPath,
    lastSyncStatus: 'ok',
    lastSyncDetail: path ? `نجحت قراءة ${path}` : 'تمت القراءة السحابية بنجاح',
    lastSyncAtIso: now,
  };
  notify();
}

export function recordFirebaseWrite(path?: string | null, operation = 'write') {
  const now = new Date().toISOString();
  const location = describeFirestorePath(path);
  addOperationEntry({ timestampIso: now, ...location, operation, outcome: 'success' });
  telemetryState = {
    ...telemetryState,
    connectivityStatus: 'online',
    connectivityDetail: 'متصل بقاعدة البيانات السحابية',
    lastWriteAtIso: now,
    lastWritePath: path || telemetryState.lastWritePath,
    lastWriteOperation: operation,
    lastSyncStatus: 'ok',
    lastSyncDetail: path ? `تم حفظ ${path} سحابياً` : 'تم الحفظ السحابي بنجاح',
    lastSyncAtIso: now,
  };
  notify();
}

export function recordFirebaseSyncStatus(status: SyncHealthState, detail: string) {
  telemetryState = {
    ...telemetryState,
    lastSyncStatus: status,
    lastSyncDetail: detail,
    lastSyncAtIso: new Date().toISOString(),
  };
  notify();
}

export function recordFirebaseError(params: {
  category?: FirebaseErrorCategory;
  operation: string;
  path?: string | null;
  error: unknown;
}) {
  const now = new Date().toISOString();
  const { code, message } = extractFirebaseCodeAndMessage(params.error);
  const resolvedCategory: FirebaseErrorCategory =
    code.includes('permission-denied') || message.toLowerCase().includes('insufficient permissions')
      ? 'permission'
      : code.startsWith('auth/') || code.includes('unauthenticated')
        ? 'auth'
        : code.includes('unavailable') || message.toLowerCase().includes('offline')
          ? 'connectivity'
          : params.category || 'other';

  const cleanPath = params.path || '-';
  const location = describeFirestorePath(cleanPath);
  addOperationEntry({
    timestampIso: now,
    ...location,
    operation: params.operation,
    outcome: 'failed',
    code,
    message,
  });
  const prevTop = telemetryState.errorLog[0];
  const isDuplicateRecent =
    prevTop &&
    prevTop.code === code &&
    prevTop.path === cleanPath &&
    prevTop.category === resolvedCategory &&
    Date.now() - new Date(prevTop.timestampIso).getTime() < 3000;

  const entry: FirebaseErrorLogEntry = {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestampIso: now,
    category: resolvedCategory,
    operation: params.operation,
    path: cleanPath,
    code,
    message,
  };

  const nextLog = isDuplicateRecent
    ? [entry, ...telemetryState.errorLog.slice(1)].slice(0, MAX_ERROR_LOG_ITEMS)
    : [entry, ...telemetryState.errorLog].slice(0, MAX_ERROR_LOG_ITEMS);

  telemetryState = {
    ...telemetryState,
    ...(resolvedCategory === 'connectivity'
      ? {
          connectivityStatus: 'offline',
          connectivityDetail: 'تعذر الوصول إلى الخادم السحابي حالياً',
        }
      : {}),
    lastSyncStatus: 'error',
    lastSyncDetail: `${params.operation}: ${code}`,
    lastSyncAtIso: now,
    errorLog: nextLog,
  };
  notify();
}

export function clearFirebaseErrorLog() {
  telemetryState = {
    ...telemetryState,
    errorLog: [],
  };
  notify();
}
