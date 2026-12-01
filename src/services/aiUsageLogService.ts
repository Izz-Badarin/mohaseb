import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  WORKSPACE_ID,
} from '../firebase';
import type { AiUsageLog, AiUsageStatus } from '../types';

export const AI_USAGE_LOGS_COLLECTION = 'ai_usage_logs';
const CLIENT_SESSION_STORAGE_KEY = 'rawafid_ai_client_session_v1';

export function getOrCreateAiClientSessionId(): string {
  if (typeof window === 'undefined') return 'server-session';
  const signedEmail = auth.currentUser?.email;
  if (signedEmail) {
    return `staff_${signedEmail.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60)}`;
  }
  try {
    const existing = window.localStorage.getItem(CLIENT_SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9._-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(CLIENT_SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `guest_${Date.now().toString(36)}`;
  }
}

export interface RecordAiUsageInput {
  requestCount: number;
  charCount: number;
  status: AiUsageStatus;
  provider: AiUsageLog['provider'];
  mode: 'explain' | 'chat';
  systemType?: string;
  errorReason?: string;
  userLabel?: string;
}

export async function recordAiUsageLog(input: RecordAiUsageInput): Promise<void> {
  const id = `ailog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const signedEmail = auth.currentUser?.email;
  const sessionFallback = getOrCreateAiClientSessionId();
  const safeUserLabel = (
    input.userLabel ||
    (signedEmail ? signedEmail.toLowerCase() : sessionFallback)
  )
    .replace(/\s+/g, '_')
    .slice(0, 120);

  const payload = {
    id,
    workspaceId: WORKSPACE_ID,
    timestampIso: new Date().toISOString(),
    userLabel: safeUserLabel,
    requestCount: Math.max(1, Math.min(5000, Math.round(input.requestCount || 1))),
    charCount: Math.max(0, Math.min(5000, Math.round(input.charCount || 0))),
    status: input.status,
    provider: input.provider,
    mode: input.mode,
    ...(input.systemType ? { systemType: input.systemType.slice(0, 40) } : {}),
    ...(input.errorReason ? { errorReason: input.errorReason.slice(0, 240) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, AI_USAGE_LOGS_COLLECTION, id), payload);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, `${AI_USAGE_LOGS_COLLECTION}/${id}`);
    } catch {
      // Non-blocking audit logging failure should not crash user consultation flow
    }
  }
}

export function subscribeAiUsageLogs(
  onData: (logs: AiUsageLog[]) => void,
  onError?: (err: Error) => void,
  maxRows = 80
): Unsubscribe {
  const colRef = collection(db, AI_USAGE_LOGS_COLLECTION);
  const q = query(colRef, orderBy('createdAt', 'desc'), limit(maxRows));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AiUsageLog[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, any>;
        return {
          id: String(d.id || docSnap.id),
          workspaceId: String(d.workspaceId || WORKSPACE_ID),
          timestampIso: String(d.timestampIso || new Date().toISOString()),
          userLabel: String(d.userLabel || 'guest'),
          requestCount: Number(d.requestCount) || 1,
          charCount: Number(d.charCount) || 0,
          status: (d.status || 'success') as AiUsageStatus,
          provider: (d.provider || 'gemini-free-tier') as AiUsageLog['provider'],
          mode: d.mode === 'explain' ? 'explain' : 'chat',
          systemType: typeof d.systemType === 'string' ? d.systemType : undefined,
          errorReason: typeof d.errorReason === 'string' ? d.errorReason : undefined,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, AI_USAGE_LOGS_COLLECTION);
      } catch (wrapped: any) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
