import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { AppSettings } from '../types';
import { recordFirebaseRead, recordFirebaseWrite, recordFirebaseSyncStatus } from './firebaseTelemetry';
import { listPendingFirestoreWrites, putPendingFirestoreWrite, removePendingFirestoreWrite, removePendingWritesForPath } from './pendingFirestoreWrites';
import { retryPublicCatalogFirestoreSnapshot } from './publicCatalogSync';

export type ErpCollectionName =
  | 'projects'
  | 'products'
  | 'clients'
  | 'suppliers'
  | 'invoices'
  | 'dailySales'
  | 'expenses'
  | 'checks'
  | 'payrolls'
  | 'tickets'
  | 'solarSystems'
  | 'currencies'
  | 'partners'
  | 'partnerMovements'
  | 'journalEntries'
  | 'savedContracts'
  | 'contractCatalog'
  | 'contractAttachments'
  | 'dailyGoals'
  | 'quotations'
  | 'wizardTemplates';

const ALLOWED_FIELDS: Record<ErpCollectionName, string[]> = {
  projects: [
    'id', 'clientId', 'clientName', 'clientPhone', 'clientAddress', 'gpsLocation',
    'projectName', 'status', 'totalContractValue', 'startDate', 'endDate',
    'assignedEngineer', 'materials', 'milestones', 'sitePhotos', 'notes',
    'contractId', 'stockDeducted', 'cogsJournalId',
  ],
  products: [
    'id', 'name', 'category', 'brand', 'model', 'connectionType', 'stockAvailability',
    'costPrice', 'sellingPrice', 'stockQty', 'minLimit', 'unit', 'serialNumbers',
    'supplierName', 'supplierPrice', 'imageUrl', 'thumbnailUrl', 'galleryImages', 'specs', 'sku',
  ],
  clients: ['id', 'name', 'phone', 'email', 'address', 'balance', 'clientType'],
  suppliers: [
    'id', 'name', 'companyName', 'contactPerson', 'phone', 'email', 'balance',
    'country', 'paymentTerm', 'paymentDays', 'transactions',
  ],
  invoices: [
    'id', 'invoiceNumber', 'projectId', 'clientId', 'clientName', 'issueDate',
    'dueDate', 'subTotal', 'taxAmount', 'totalAmount', 'status', 'contractId',
    'paidJournalId', 'notes', 'cancelReason', 'canceledAt', 'editedAt', 'items',
  ],
  dailySales: [
    'id', 'date', 'invoiceNumber', 'clientId', 'clientName', 'projectName',
    'amount', 'tax', 'paymentMethod', 'status', 'salesRep', 'collectedTo',
    'notes', 'cancelReason', 'canceledAt', 'editedAt',
  ],
  expenses: [
    'id', 'date', 'category', 'amount', 'description', 'paymentMethod',
    'recordedBy', 'paidSource', 'paidByPartnerId', 'paidByPartnerName',
  ],
  checks: [
    'id', 'checkNumber', 'bankName', 'amount', 'dueDate', 'drawerName',
    'clientId', 'supplierId', 'settledJournalId', 'type', 'status', 'contractId', 'notes',
  ],
  payrolls: ['id', 'technicianName', 'projectName', 'amount', 'date', 'status'],
  tickets: [
    'id', 'clientName', 'clientPhone', 'systemInfo', 'issueDescription',
    'status', 'priority', 'date', 'technician', 'projectId', 'productId',
    'serialNumber', 'warrantyEndDate',
  ],
  solarSystems: [
    'id', 'name', 'capacityKW', 'price', 'description', 'components',
    'warrantyYears', 'targetAudience', 'imageUrl',
  ],
  currencies: ['id', 'code', 'name', 'symbol', 'rateToUSD'],
  partners: ['id', 'name', 'role', 'sharePercentage', 'investedCapital', 'phone', 'notes'],
  partnerMovements: [
    'id', 'date', 'partnerId', 'partnerName', 'type', 'fundAccount',
    'amount', 'description', 'relatedExpenseId', 'recordedBy',
  ],
  journalEntries: ['id', 'date', 'description', 'debitAccount', 'creditAccount', 'amount'],
  savedContracts: ['id', 'updatedAtIso', 'state'],
  contractCatalog: ['id', 'category', 'name', 'warranty', 'power', 'powerType', 'linkedProductId', 'suppliers'],
  contractAttachments: [
    'id', 'title', 'category', 'contractNumber', 'clientName',
    'dataUrl', 'mimeType', 'uploadedAt', 'notes',
  ],
  dailyGoals: [
    'id', 'date', 'dueDate', 'deadline', 'title', 'assigneeName', 'teamRole',
    'category', 'targetValue', 'unitLabel', 'status', 'achievedAt', 'notes',
  ],
  quotations: [
    'id', 'quotationNumber', 'date', 'validityDays', 'clientId', 'clientName',
    'clientPhone', 'clientAddress', 'projectName', 'taxMode', 'discount',
    'notes', 'items', 'updatedAtIso',
  ],
  wizardTemplates: [
    'id', 'name', 'description', 'createdAtIso', 'isBuiltIn', 'contractType',
    'siteType', 'targetKw', 'phaseType', 'batteryOption', 'includeWind',
    'includeProtectionAndMounting', 'mountingSurface', 'priorityNeed', 'currency',
    'taxMode', 'downPaymentPercent', 'clientCashPercent', 'targetMarginPercent',
    'cableDistanceMeters', 'installmentsCount', 'executionDays', 'warrantyYears',
    'freeMaintMonths', 'maintenanceReason', 'paymentNotes', 'customTerms', 'selectedItems',
  ],
};

const SETTINGS_FIELDS = [
  'companyNameAr', 'companyNameEn', 'taglineAr', 'taglineEn', 'locationAr',
  'locationEn', 'agentsAr', 'agentsEn', 'managers', 'logoDataUrl', 'officialCurrency',
  'ilsPerUsd', 'ilsPerJod', 'vatRate', 'displayDensity', 'allowUncappedInputs',
  'showPriceWarnings', 'showEngineeringWarnings', 'convertDisplayByRate',
  'theme', 'suppliersDirectory', 'customWaTemplates', 'expiryAlertWindowDays',
  'waScheduleConfig', 'waReminderLogs', 'readAlertIds', 'dismissedAlertIds',
  'publicSiteConfig',
];

interface DocMeta {
  ownerId: string;
  createdAt: Timestamp;
}

const docMetaCache = new Map<string, DocMeta>();

async function clearPendingPathBestEffort(uid: string, collectionName: string, documentId: string) {
  try {
    await removePendingWritesForPath(uid, collectionName, documentId);
  } catch (error) {
    console.warn('Firestore write succeeded, but clearing its local retry copy failed:', error);
  }
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
  return cleaned || `doc-${Date.now()}`;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeEntityForRules(
  collectionName: ErpCollectionName,
  rawItem: Record<string, any>
): Record<string, any> {
  const allowed = ALLOWED_FIELDS[collectionName];
  const out: Record<string, any> = {};

  for (const key of allowed) {
    if (key in rawItem && rawItem[key] !== undefined) {
      out[key] = stripUndefinedDeep(rawItem[key]);
    }
  }

  // Handle SavedContract updatedAt -> updatedAtIso & WizardTemplate createdAt -> createdAtIso cleanly
  if ((collectionName === 'savedContracts' || collectionName === 'quotations') && rawItem.updatedAt && !out.updatedAtIso) {
    out.updatedAtIso = String(rawItem.updatedAt).slice(0, 64);
  }
  if (collectionName === 'wizardTemplates' && rawItem.createdAt && !out.createdAtIso) {
    out.createdAtIso = String(rawItem.createdAt).slice(0, 64);
  }
  if (collectionName === 'currencies' && !out.id && out.code) {
    out.id = sanitizeId(String(out.code));
  }

  const id = sanitizeId(String(out.id || rawItem.id || `doc-${Date.now()}`));
  out.id = id;

  // Enforce string/array bounds matching firebase-blueprint.json & firestore.rules
  const capStr = (field: string, max: number) => {
    if (typeof out[field] === 'string') out[field] = out[field].slice(0, max);
  };

  capStr('clientName', 160);
  capStr('name', collectionName === 'wizardTemplates' ? 160 : 200);
  capStr('projectName', 200);
  capStr('description', 400);
  capStr('notes', collectionName === 'projects' || collectionName === 'quotations' ? 2000 : 400);
  capStr('issueDescription', 1000);
  capStr('imageUrl', 190000);
  capStr('thumbnailUrl', 50000);
  capStr('dataUrl', 190000);
  capStr('title', 160);
  capStr('contractNumber', 80);
  capStr('quotationNumber', 80);
  capStr('mimeType', 60);
  capStr('uploadedAt', 64);
  capStr('specs', 500);
  capStr('connectionType', 40);
  capStr('stockAvailability', 40);
  capStr('cancelReason', 400);
  capStr('canceledAt', 64);
  capStr('editedAt', 64);
  capStr('contractId', 80);
  capStr('assigneeName', 120);
  capStr('unitLabel', 40);
  capStr('achievedAt', 64);
  capStr('deadline', 32);
  capStr('dueDate', 32);
  capStr('paymentNotes', 500);
  capStr('customTerms', 2000);

  if (Array.isArray(out.materials)) out.materials = out.materials.slice(0, 100);
  if (Array.isArray(out.milestones)) out.milestones = out.milestones.slice(0, 50);
  if (Array.isArray(out.sitePhotos)) out.sitePhotos = out.sitePhotos.slice(0, 30);
  if (Array.isArray(out.galleryImages)) {
    out.galleryImages = out.galleryImages
      .filter((img: unknown) => typeof img === 'string' && img.trim().length > 0)
      .slice(0, 6)
      .map((img: string) => img.slice(0, 140000));
  }
  if (Array.isArray(out.serialNumbers)) out.serialNumbers = out.serialNumbers.slice(0, 500);
  if (Array.isArray(out.transactions)) out.transactions = out.transactions.slice(0, 200);
  if (Array.isArray(out.items)) out.items = out.items.slice(0, 100);
  if (Array.isArray(out.components)) out.components = out.components.slice(0, 30);
  if (Array.isArray(out.suppliers)) out.suppliers = out.suppliers.slice(0, 20);
  if (Array.isArray(out.selectedItems)) out.selectedItems = out.selectedItems.slice(0, 100);

  if (collectionName === 'savedContracts') {
    const rawState = out.state && typeof out.state === 'object' ? { ...out.state } : {};
    const num =
      typeof rawState.contractNumber === 'string' && rawState.contractNumber.trim().length > 0
        ? rawState.contractNumber.trim().slice(0, 80)
        : `RW-${id.slice(-8)}`;
    rawState.contractNumber = num;
    if (Array.isArray(rawState.selectedItems)) {
      rawState.selectedItems = rawState.selectedItems.slice(0, 100);
    }
    out.state = rawState;
  }

  return out;
}

export function formatFirestoreErrorAr(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let parsedErr = raw;
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj.error === 'string') parsedErr = obj.error;
  } catch {
    // Plain error string
  }
  const lower = parsedErr.toLowerCase();
  const localCopyNotice = lower.includes('تم حفظ نسخة محلية')
    ? ' لم تُفقد التعديلات: توجد نسخة محلية مؤقتة ويمكن إعادة محاولة المزامنة.'
    : '';
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return `تعذر الحفظ أو القراءة في قاعدة البيانات السحابية لعدم كفاية الصلاحيات — يرجى التأكد من تفعيل حسابك ضمن مساحة العمل (rawafid-main).${localCopyNotice}`;
  }
  if (lower.includes('unauthenticated') || lower.includes('auth')) {
    return `انتهت جلسة تسجيل الدخول أو الحساب غير مصرح له — يرجى تسجيل الدخول عبر Google للمتابعة.${localCopyNotice}`;
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return `تم تجاوز حد الحصة السحابية أو حجم المستند في Firestore — يرجى تقليل حجم الصور أو المحاولة لاحقاً.${localCopyNotice}`;
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline') || lower.includes('failed to fetch')) {
    return `تعذر الاتصال بقاعدة البيانات السحابية حالياً — تحقق من اتصال الإنترنت وأعد المحاولة.${localCopyNotice}`;
  }
  if (lower.includes('invalid-argument') || lower.includes('exceeds the maximum allowed size')) {
    return `تعذر حفظ السجل لأن حجم البيانات أو الصيغة يتجاوز الحد المسموح في قاعدة البيانات.${localCopyNotice}`;
  }
  return `حدث خطأ في مزامنة قاعدة البيانات السحابية: ${parsedErr.slice(0, 180)}`;
}

export function subscribeWorkspaceCollection<T>(
  collectionName: ErpCollectionName,
  workspaceId: string,
  onData: (items: T[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const q = query(collection(db, collectionName), where('workspaceId', '==', workspaceId));
  return onSnapshot(
    q,
    (snapshot) => {
      recordFirebaseRead(collectionName);
      const items: T[] = [];
      snapshot.docs.forEach((d) => {
        const data = d.data() as Record<string, any>;
        const cacheKey = `${collectionName}/${d.id}`;
        if (data.ownerId && data.createdAt instanceof Timestamp) {
          docMetaCache.set(cacheKey, {
            ownerId: data.ownerId,
            createdAt: data.createdAt,
          });
        }
        const cleaned = { ...data };
        delete cleaned.workspaceId;
        delete cleaned.ownerId;
        if (collectionName === 'wizardTemplates') {
          cleaned.createdAt = cleaned.createdAtIso || new Date().toISOString();
          delete cleaned.createdAtIso;
        } else {
          delete cleaned.createdAt;
        }
        if (collectionName === 'savedContracts' || collectionName === 'quotations') {
          cleaned.updatedAt = cleaned.updatedAtIso || new Date().toISOString();
          delete cleaned.updatedAtIso;
        } else {
          delete cleaned.updatedAt;
        }
        items.push(cleaned as T);
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        console.error(`Firestore subscription error (${collectionName}):`, error);
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, collectionName);
      }
    }
  );
}

export async function upsertErpDoc(
  collectionName: ErpCollectionName,
  workspaceId: string,
  item: Record<string, any>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const sanitized = sanitizeEntityForRules(collectionName, item);
  const docId = sanitized.id;
  const cacheKey = `${collectionName}/${docId}`;
  let meta = docMetaCache.get(cacheKey);
  let docExists = Boolean(meta);
  let metadataReadFailed = false;
  const docRef = doc(db, collectionName, docId);

  if (!meta) {
    try {
      const existingSnap = await getDoc(docRef);
      docExists = existingSnap.exists();
      if (existingSnap.exists()) {
        const d = existingSnap.data() as Record<string, any>;
        if (d.ownerId && d.createdAt instanceof Timestamp) {
          meta = { ownerId: d.ownerId, createdAt: d.createdAt };
          docMetaCache.set(cacheKey, meta);
        }
      }
    } catch {
      metadataReadFailed = true;
      // Fall through to normal write path if read check fails
    }
  }

  const payload = {
    ...sanitized,
    workspaceId,
    ownerId: meta?.ownerId || uid,
    createdAt: meta?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    recordFirebaseWrite(`${collectionName}/${docId}`, metadataReadFailed ? 'write' : (docExists ? 'update' : 'create'));
    if (uid) await clearPendingPathBestEffort(uid, collectionName, docId);
  } catch (error) {
    let preservedLocally = false;
    try {
      await putPendingFirestoreWrite({
        uid,
        operation: 'upsert',
        collection: collectionName,
        documentId: docId,
        workspaceId,
        payload: sanitized,
      });
      preservedLocally = true;
      recordFirebaseSyncStatus('error', `تعذر حفظ ${collectionName}/${docId} سحابياً؛ حُفظ محلياً بانتظار إعادة المحاولة.`);
    } catch (queueError) {
      console.error('Could not persist failed Firestore write locally:', queueError);
    }
    handleFirestoreError(
      error,
      docExists ? OperationType.UPDATE : metadataReadFailed ? OperationType.WRITE : OperationType.CREATE,
      `${collectionName}/${docId}`,
      preservedLocally
    );
  }
}

export async function deleteErpDoc(collectionName: ErpCollectionName, id: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  const docId = sanitizeId(id);
  const docRef = doc(db, collectionName, docId);
  try {
    await deleteDoc(docRef);
    recordFirebaseWrite(`${collectionName}/${docId}`, 'delete');
    if (uid) await clearPendingPathBestEffort(uid, collectionName, docId);
    docMetaCache.delete(`${collectionName}/${docId}`);
  } catch (error) {
    let preservedLocally = false;
    if (uid) {
      try {
        await putPendingFirestoreWrite({ uid, operation: 'delete', collection: collectionName, documentId: docId, payload: {} });
        preservedLocally = true;
        recordFirebaseSyncStatus('error', `تعذر حذف ${collectionName}/${docId} سحابياً؛ حُفظ الطلب محلياً لإعادة المحاولة.`);
      } catch (queueError) {
        console.error('Could not persist failed Firestore delete locally:', queueError);
      }
    }
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`, preservedLocally);
  }
}

export async function retryPendingFirestoreWrites(uid = auth.currentUser?.uid): Promise<{ attempted: number; succeeded: number; failed: number; remaining: number }> {
  if (!uid) return { attempted: 0, succeeded: 0, failed: 0, remaining: 0 };
  const pending = await listPendingFirestoreWrites(uid);
  let succeeded = 0;
  let failed = 0;
  for (const entry of pending) {
    try {
      if (entry.operation === 'settings') {
        await saveWorkspaceSettings(entry.workspaceId || entry.documentId, entry.payload as unknown as AppSettings);
      } else if (entry.operation === 'upsert') {
        if (!entry.workspaceId) throw new Error('Pending upsert has no workspaceId.');
        await upsertErpDoc(entry.collection as ErpCollectionName, entry.workspaceId, entry.payload);
      } else if (entry.operation === 'publicCatalog') {
        await retryPublicCatalogFirestoreSnapshot(entry.payload as any);
      } else {
        await deleteErpDoc(entry.collection as ErpCollectionName, entry.documentId);
      }
      await removePendingFirestoreWrite(entry.id).catch(() => undefined);
      succeeded += 1;
    } catch {
      failed += 1;
    }
  }
  const remaining = (await listPendingFirestoreWrites(uid)).length;
  recordFirebaseSyncStatus(remaining === 0 ? 'ok' : 'error', remaining === 0
    ? `تمت إعادة مزامنة ${succeeded} عملية محلية بنجاح.`
    : `نجحت ${succeeded} من ${pending.length} عمليات؛ بقي ${remaining} في قائمة إعادة المحاولة.`);
  return { attempted: pending.length, succeeded, failed, remaining };
}

export function subscribeWorkspaceSettings(
  workspaceId: string,
  onData: (settings: Partial<AppSettings>) => void,
  onError?: (error: unknown) => void
): () => void {
  const ref = doc(db, 'appSettings', workspaceId);
  return onSnapshot(
    ref,
    (snap) => {
      recordFirebaseRead(`appSettings/${workspaceId}`);
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, any>;
      if (data.ownerId && data.createdAt instanceof Timestamp) {
        docMetaCache.set(`appSettings/${workspaceId}`, {
          ownerId: data.ownerId,
          createdAt: data.createdAt,
        });
      }
      const next: Partial<AppSettings> = {};
      for (const k of SETTINGS_FIELDS) {
        if (k in data && data[k] !== undefined) {
          (next as Record<string, any>)[k] = data[k];
        }
      }
      onData(next);
    },
    (error) => {
      if (onError) {
        console.error('Firestore settings subscription error:', error);
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, `appSettings/${workspaceId}`);
      }
    }
  );
}

export async function saveWorkspaceSettings(
  workspaceId: string,
  settings: AppSettings
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cacheKey = `appSettings/${workspaceId}`;
  const settingsRef = doc(db, 'appSettings', workspaceId);
  let docExists = false;
  let meta = docMetaCache.get(cacheKey);
  if (!meta) {
    try {
      let existingSnap;
      try {
        existingSnap = await getDocFromServer(settingsRef);
      } catch {
        existingSnap = await getDoc(settingsRef);
      }
      if (existingSnap.exists()) {
        docExists = true;
        const d = existingSnap.data() as Record<string, any>;
        if (d.ownerId && d.createdAt instanceof Timestamp) {
          meta = { ownerId: d.ownerId, createdAt: d.createdAt };
          docMetaCache.set(cacheKey, meta);
        }
      }
    } catch {
      // Fall through to cached meta or create path
    }
  } else {
    docExists = true;
  }

  const clean: Record<string, any> = {};
  for (const k of SETTINGS_FIELDS) {
    const val = (settings as unknown as Record<string, any>)[k];
    if (val !== undefined) clean[k] = stripUndefinedDeep(val);
  }
  clean.companyNameAr =
    typeof clean.companyNameAr === 'string' && clean.companyNameAr.trim().length > 0
      ? clean.companyNameAr.trim().slice(0, 160)
      : 'الروافد لحلول الطاقة البديلة';
  if (typeof clean.companyNameEn === 'string') clean.companyNameEn = clean.companyNameEn.slice(0, 160);
  if (typeof clean.taglineAr === 'string') clean.taglineAr = clean.taglineAr.slice(0, 250);
  if (typeof clean.taglineEn === 'string') clean.taglineEn = clean.taglineEn.slice(0, 250);
  if (typeof clean.locationAr === 'string') clean.locationAr = clean.locationAr.slice(0, 250);
  if (typeof clean.locationEn === 'string') clean.locationEn = clean.locationEn.slice(0, 250);
  if (typeof clean.agentsAr === 'string') clean.agentsAr = clean.agentsAr.slice(0, 250);
  if (typeof clean.agentsEn === 'string') clean.agentsEn = clean.agentsEn.slice(0, 250);
  clean.officialCurrency = ['ILS', 'USD', 'JOD'].includes(clean.officialCurrency)
    ? clean.officialCurrency
    : 'ILS';
  clean.ilsPerUsd = Number.isFinite(Number(clean.ilsPerUsd)) ? Number(clean.ilsPerUsd) : 3.65;
  clean.ilsPerJod = Number.isFinite(Number(clean.ilsPerJod)) ? Number(clean.ilsPerJod) : 5.15;
  clean.vatRate = Number.isFinite(Number(clean.vatRate)) ? Number(clean.vatRate) : 16;
  if ('expiryAlertWindowDays' in clean) {
    clean.expiryAlertWindowDays = Number.isFinite(Number(clean.expiryAlertWindowDays))
      ? Number(clean.expiryAlertWindowDays)
      : 30;
  }

  if (typeof clean.logoDataUrl === 'string') {
    clean.logoDataUrl = clean.logoDataUrl.slice(0, 190000);
  }
  if (typeof clean.theme === 'string') {
    clean.theme = clean.theme.slice(0, 40);
  }
  if (Array.isArray(clean.managers)) {
    clean.managers = clean.managers.slice(0, 20);
  }
  if (Array.isArray(clean.suppliersDirectory)) {
    clean.suppliersDirectory = clean.suppliersDirectory.slice(0, 100);
  }
  if (Array.isArray(clean.customWaTemplates)) {
    clean.customWaTemplates = clean.customWaTemplates.slice(0, 50);
  }
  if (clean.waScheduleConfig && typeof clean.waScheduleConfig === 'object' && !Array.isArray(clean.waScheduleConfig)) {
    const entries = Object.entries(clean.waScheduleConfig).slice(0, 10);
    clean.waScheduleConfig = Object.fromEntries(entries);
  }
  if (clean.waReminderLogs && typeof clean.waReminderLogs === 'object' && !Array.isArray(clean.waReminderLogs)) {
    const entries = Object.entries(clean.waReminderLogs).slice(-500);
    clean.waReminderLogs = Object.fromEntries(entries);
  }
  if (Array.isArray(clean.readAlertIds)) {
    clean.readAlertIds = clean.readAlertIds.slice(0, 500);
  }
  if (Array.isArray(clean.dismissedAlertIds)) {
    clean.dismissedAlertIds = clean.dismissedAlertIds.slice(0, 500);
  }
  if (clean.publicSiteConfig && typeof clean.publicSiteConfig === 'object' && !Array.isArray(clean.publicSiteConfig)) {
    const entries = Object.entries(clean.publicSiteConfig).slice(0, 80);
    clean.publicSiteConfig = Object.fromEntries(entries);
  }

  try {
    // Replace the complete allowlisted document rather than merge with legacy/unknown fields.
    // isValidAppSettings() rejects unknown keys, so updateDoc would preserve a stale bad key forever.
    await setDoc(settingsRef, {
      ...clean,
      workspaceId,
      ownerId: meta?.ownerId || uid,
      createdAt: meta?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    recordFirebaseWrite(`appSettings/${workspaceId}`, docExists || meta ? 'update' : 'create');
    await clearPendingPathBestEffort(uid, 'appSettings', workspaceId);
  } catch (error) {
    let preservedLocally = false;
    try {
      await putPendingFirestoreWrite({
        uid,
        operation: 'settings',
        collection: 'appSettings',
        documentId: workspaceId,
        workspaceId,
        payload: settings as unknown as Record<string, any>,
      });
      preservedLocally = true;
      recordFirebaseSyncStatus('error', `تعذر حفظ إعدادات ${workspaceId} سحابياً؛ حُفظت محلياً بانتظار إعادة المحاولة.`);
    } catch (queueError) {
      console.error('Could not persist failed appSettings save locally:', queueError);
    }
    handleFirestoreError(
      error,
      docExists || meta ? OperationType.UPDATE : OperationType.WRITE,
      `appSettings/${workspaceId}`,
      preservedLocally
    );
  }
}

export async function checkWorkspaceInitialized(workspaceId: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', workspaceId));
    recordFirebaseRead(`appSettings/${workspaceId}`);
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `appSettings/${workspaceId}`);
  }
}

export async function checkWorkspaceHasData(workspaceId: string): Promise<boolean> {
  const coreCollections: ErpCollectionName[] = [
    'products',
    'clients',
    'savedContracts',
    'projects',
    'invoices',
  ];
  try {
    const results = await Promise.all(
      coreCollections.map(async (colName) => {
        const q = query(collection(db, colName), where('workspaceId', '==', workspaceId), limit(1));
        const snap = await getDocs(q);
        recordFirebaseRead(colName);
        return !snap.empty;
      })
    );
    return results.some(Boolean);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function pushCollectionDataset(
  collectionName: ErpCollectionName,
  workspaceId: string,
  items: Record<string, any>[]
): Promise<number> {
  let count = 0;
  for (const item of items) {
    await upsertErpDoc(collectionName, workspaceId, item);
    count += 1;
  }
  return count;
}
