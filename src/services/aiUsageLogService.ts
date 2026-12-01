import type { Unsubscribe } from 'firebase/firestore';
import { auth, WORKSPACE_ID } from '../firebase';
import type {
  AiLogProvider,
  AiLogRecord,
  AiLogStatus,
  AiUsageLog,
  AiUsageStatus,
} from '../types';

export const AI_USAGE_LOGS_COLLECTION = 'ai_usage_logs';
export const AI_LOGS_COLLECTION = 'ai_logs';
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

function normalizeProviderForLog(
  rawProvider: AiUsageLog['provider'] | string
): { provider: AiUsageLog['provider']; tag?: string } {
  switch (rawProvider) {
    case 'gemini-free-tier':
      return { provider: 'gemini-free-tier' };
    case 'openai-compatible-free':
      return { provider: 'openai-compatible-free' };
    case 'guard':
      return { provider: 'guard' };
    case 'groq':
      return { provider: 'groq', tag: 'groq' };
    case 'cache':
      return { provider: 'cache', tag: 'cache_hit' };
    case 'local-knowledge-engine':
    default:
      return { provider: 'local-knowledge-engine' };
  }
}

export async function recordAiUsageLog(input: RecordAiUsageInput): Promise<void> {
  const signedEmail = auth.currentUser?.email;
  const sessionFallback = getOrCreateAiClientSessionId();
  const safeUserLabel = (
    input.userLabel ||
    (signedEmail ? signedEmail.toLowerCase() : sessionFallback)
  )
    .replace(/\s+/g, '_')
    .slice(0, 120);

  const normalized = normalizeProviderForLog(input.provider);
  const combinedReason = [
    normalized.tag ? `[${normalized.tag}]` : '',
    input.errorReason ? String(input.errorReason).trim() : '',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 240);

  const allowedStatuses: AiUsageStatus[] = [
    'success',
    'rate_limited',
    'cooldown',
    'domain_blocked',
    'validation_rejected',
    'fallback',
    'error',
  ];
  const safeStatus: AiUsageStatus = allowedStatuses.includes(input.status)
    ? input.status
    : 'fallback';

  try {
    await fetch('/api/ai/usage-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userLabel: safeUserLabel,
        requestCount: Math.max(1, Math.min(5000, Math.round(input.requestCount || 1))),
        charCount: Math.max(0, Math.min(5000, Math.round(input.charCount || 0))),
        status: safeStatus,
        provider: normalized.provider,
        mode: input.mode === 'explain' ? 'explain' : 'chat',
        ...(input.systemType ? { systemType: input.systemType.slice(0, 40) } : {}),
        ...(combinedReason ? { errorReason: combinedReason } : {}),
      }),
    });
  } catch {
    // Non-blocking audit logging failure should not crash user consultation flow
  }
}

export interface RecordAiLogInput {
  provider: AiLogProvider;
  status: AiLogStatus;
  error?: string;
  responseTime: number;
  userId?: string;
}

export async function recordAiLog(input: RecordAiLogInput): Promise<void> {
  const signedEmail = auth.currentUser?.email;
  const sessionFallback = getOrCreateAiClientSessionId();
  const safeUserId = (
    input.userId ||
    (signedEmail ? signedEmail.toLowerCase() : sessionFallback)
  )
    .replace(/\s+/g, '_')
    .slice(0, 120);

  try {
    await fetch('/api/ai/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: input.provider,
        status: input.status,
        error: String(input.error || '').slice(0, 400),
        responseTime: Math.max(0, Math.min(600000, Math.round(Number(input.responseTime) || 0))),
        userId: safeUserId,
      }),
    });
  } catch {
    // Non-blocking audit logging failure should not crash user consultation flow
  }
}

export async function fetchAiUsageLogs(maxRows = 80): Promise<AiUsageLog[]> {
  try {
    const resp = await fetch('/api/ai/usage-logs', { cache: 'no-store' });
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => null)) as { ok?: boolean; logs?: any[] } | null;
    if (!data || !Array.isArray(data.logs)) return [];
    return data.logs.slice(0, maxRows).map((d) => ({
      id: String(d.id || ''),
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
    }));
  } catch {
    return [];
  }
}

export async function fetchAiLogs(maxRows = 80): Promise<AiLogRecord[]> {
  try {
    const resp = await fetch('/api/ai/logs', { cache: 'no-store' });
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => null)) as { ok?: boolean; logs?: any[] } | null;
    if (!data || !Array.isArray(data.logs)) return [];
    return data.logs.slice(0, maxRows).map((d) => ({
      id: String(d.id || ''),
      workspaceId: String(d.workspaceId || WORKSPACE_ID),
      timestampIso: String(d.timestampIso || new Date().toISOString()),
      provider: (d.provider || 'local') as AiLogProvider,
      status: (d.status || 'fallback') as AiLogStatus,
      error: typeof d.error === 'string' ? d.error : '',
      responseTime: Number(d.responseTime) || 0,
      userId: String(d.userId || 'guest'),
    }));
  } catch {
    return [];
  }
}

export function subscribeAiUsageLogs(
  onData: (logs: AiUsageLog[]) => void,
  _onError?: (err: Error) => void,
  maxRows = 80
): Unsubscribe {
  let active = true;
  const pull = async () => {
    const items = await fetchAiUsageLogs(maxRows);
    if (active) onData(items);
  };
  void pull();
  const timer =
    typeof window !== 'undefined' ? window.setInterval(() => void pull(), 8000) : null;
  return () => {
    active = false;
    if (timer !== null && typeof window !== 'undefined') {
      window.clearInterval(timer);
    }
  };
}

export function subscribeAiLogs(
  onData: (logs: AiLogRecord[]) => void,
  _onError?: (err: Error) => void,
  maxRows = 80
): Unsubscribe {
  let active = true;
  const pull = async () => {
    const items = await fetchAiLogs(maxRows);
    if (active) onData(items);
  };
  void pull();
  const timer =
    typeof window !== 'undefined' ? window.setInterval(() => void pull(), 8000) : null;
  return () => {
    active = false;
    if (timer !== null && typeof window !== 'undefined') {
      window.clearInterval(timer);
    }
  };
}
