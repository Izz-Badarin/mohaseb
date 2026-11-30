import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

function isConfiguredEnvValue(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return !/xxxx|your-project|placeholder|changeme/i.test(trimmed);
}

const envSuperAdmin = import.meta.env.VITE_SUPER_ADMIN_EMAIL;
const envAdmins = import.meta.env.VITE_ADMIN_EMAILS;

export const WORKSPACE_ID = 'rawafid-main';
export const BOOTSTRAP_SUPER_ADMIN_EMAIL = isConfiguredEnvValue(envSuperAdmin)
  ? envSuperAdmin.trim().toLowerCase()
  : 'eng.izzbadarin@gmail.com';
export const BOOTSTRAP_ADMIN_EMAILS: readonly string[] = isConfiguredEnvValue(envAdmins)
  ? envAdmins
      .split(',')
      .map((s: string) => s.trim().toLowerCase())
      .filter(Boolean)
  : ['hraibat.malek@gmail.com', 'emoalb96@gmail.com'];

const hasCustomFirebaseEnv =
  isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_API_KEY) &&
  isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID) &&
  isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_APP_ID);

const resolvedFirebaseConfig = hasCustomFirebaseEnv
  ? {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY.trim(),
      authDomain: isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN)
        ? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim()
        : `${import.meta.env.VITE_FIREBASE_PROJECT_ID.trim()}.firebaseapp.com`,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID.trim(),
      storageBucket: isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET)
        ? import.meta.env.VITE_FIREBASE_STORAGE_BUCKET.trim()
        : `${import.meta.env.VITE_FIREBASE_PROJECT_ID.trim()}.appspot.com`,
      messagingSenderId: isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID)
        ? import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim()
        : '',
      appId: import.meta.env.VITE_FIREBASE_APP_ID.trim(),
      ...(isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_DATABASE_URL)
        ? { databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL.trim() }
        : {}),
    }
  : firebaseConfig;

const resolvedDatabaseId = hasCustomFirebaseEnv
  ? isConfiguredEnvValue(import.meta.env.VITE_FIREBASE_DATABASE_ID)
    ? import.meta.env.VITE_FIREBASE_DATABASE_ID.trim()
    : undefined
  : firebaseConfig.firestoreDatabaseId;

const app = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);

export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Auth persistence setup warning:', err);
});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Pass the provisioned named database ID when using AI Studio config, or custom DB ID if overridden
export const db = resolvedDatabaseId
  ? getFirestore(app, resolvedDatabaseId)
  : getFirestore(app);
export const storage = getStorage(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errMsg = error instanceof Error ? error.message : String(error);
  const currentUser = auth.currentUser;
  return {
    error: errMsg,
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo: (currentUser?.providerData || []).map((provider) => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL,
      })),
    },
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error:', serialized);
  throw new Error(serialized);
}

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Please check your Firebase configuration: Firestore client is offline.');
      return false;
    }
    return true;
  }
}
