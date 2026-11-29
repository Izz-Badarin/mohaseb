export type PendingFirestoreWrite = {
  id: string;
  uid: string;
  operation: 'settings' | 'upsert' | 'delete' | 'publicCatalog';
  collection: string;
  documentId: string;
  workspaceId?: string;
  payload: Record<string, any>;
  createdAtIso: string;
};

const DB_NAME = 'mohaseb-pending-firestore-writes';
const STORE_NAME = 'pending';
const PENDING_EVENT = 'mohaseb-pending-firestore-writes-updated';

function notifyPendingWritesChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PENDING_EVENT));
}

export const PENDING_FIRESTORE_WRITES_EVENT = PENDING_EVENT;

function openStore(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local pending-write store.'));
  });
}

export async function putPendingFirestoreWrite(
  entry: Omit<PendingFirestoreWrite, 'id' | 'createdAtIso'>
): Promise<void> {
  const value: PendingFirestoreWrite = {
    ...entry,
    id: `${entry.uid}:${entry.operation}:${entry.collection}/${entry.documentId}`,
    createdAtIso: new Date().toISOString(),
  };
  const database = await openStore();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(value);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not persist the pending write.'));
    transaction.onabort = () => reject(transaction.error || new Error('Pending write transaction was aborted.'));
  });
  database.close();
  notifyPendingWritesChanged();
}

export async function listPendingFirestoreWrites(uid: string): Promise<PendingFirestoreWrite[]> {
  const database = await openStore();
  const rows = await new Promise<PendingFirestoreWrite[]>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve((request.result as PendingFirestoreWrite[]).filter((row) => row.uid === uid));
    request.onerror = () => reject(request.error || new Error('Could not read pending writes.'));
  });
  database.close();
  return rows.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
}

export async function removePendingFirestoreWrite(id: string): Promise<void> {
  const database = await openStore();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not clear pending write.'));
  });
  database.close();
  notifyPendingWritesChanged();
}

export async function removePendingWritesForPath(uid: string, collection: string, documentId: string): Promise<void> {
  const existing = await listPendingFirestoreWrites(uid);
  await Promise.all(existing
    .filter((entry) => entry.collection === collection && entry.documentId === documentId)
    .map((entry) => removePendingFirestoreWrite(entry.id)));
}
