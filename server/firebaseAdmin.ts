import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';

const PROJECT_ID = 'gen-lang-client-0270273239';
const DATABASE_ID = 'ai-studio-mohaseb-7d552f05-c475-40a2-b0d9-c433796e88d1';
const BOOTSTRAP_ADMIN_UID = 'Q3xORNQoBXaLDECot0FXVtaqbAL2';
const BOOTSTRAP_ADMIN_EMAIL = 'eng.izzbadarin@gmail.com';
const WORKSPACE_ID = 'rawafid-main';
const APP_NAME = 'rawafid-membership-recovery';
const ALLOWED_MEMBER_FIELDS = [
  'uid',
  'workspaceId',
  'email',
  'displayName',
  'role',
  'status',
  'createdAt',
  'updatedAt',
] as const;

export class MembershipRecoveryError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'MembershipRecoveryError';
  }
}

function getAdminServices() {
  const serviceAccountJson = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON?.trim();
  const useApplicationDefault = process.env.FIREBASE_ADMIN_USE_ADC === 'true';

  if (!serviceAccountJson && !useApplicationDefault) {
    throw new MembershipRecoveryError(
      'Admin SDK credentials are not configured on the server.',
      503,
      'admin-sdk-not-configured',
    );
  }

  let credential;
  if (serviceAccountJson) {
    try {
      const serviceAccount = JSON.parse(serviceAccountJson);
      if (serviceAccount.project_id !== PROJECT_ID || !serviceAccount.client_email || !serviceAccount.private_key) {
        throw new Error('Service account project or key fields do not match.');
      }
      serviceAccount.private_key = String(serviceAccount.private_key).replace(/\\n/g, '\n');
      credential = cert(serviceAccount);
    } catch {
      throw new MembershipRecoveryError(
        'Admin SDK service account configuration is invalid for the configured Firebase project.',
        503,
        'admin-sdk-invalid-configuration',
      );
    }
  } else {
    credential = applicationDefault();
  }

  const app = getApps().find((candidate) => candidate.name === APP_NAME)
    || initializeApp({ credential, projectId: PROJECT_ID }, APP_NAME);

  return {
    auth: getAuth(app),
    db: getFirestore(app, DATABASE_ID),
  };
}

function isFirestoreTimestamp(value: unknown): value is Timestamp {
  return value instanceof Timestamp;
}

function hasExactMembershipSchema(data: Record<string, unknown>): boolean {
  const keys = Object.keys(data).sort();
  const expectedKeys = [...ALLOWED_MEMBER_FIELDS].sort();
  return keys.length === expectedKeys.length
    && keys.every((key, index) => key === expectedKeys[index])
    && data.uid === BOOTSTRAP_ADMIN_UID
    && data.workspaceId === WORKSPACE_ID
    && data.email === BOOTSTRAP_ADMIN_EMAIL
    && typeof data.displayName === 'string'
    && data.displayName.length >= 1
    && data.displayName.length <= 120
    && data.role === 'admin'
    && data.status === 'active'
    && isFirestoreTimestamp(data.createdAt)
    && isFirestoreTimestamp(data.updatedAt);
}

export async function repairBootstrapMembership(idToken: string) {
  if (!idToken || idToken.length > 10_000) {
    throw new MembershipRecoveryError('A Firebase ID token is required.', 401, 'missing-id-token');
  }

  const { auth, db } = getAdminServices();
  let decodedToken;
  try {
    decodedToken = await auth.verifyIdToken(idToken, true);
  } catch {
    throw new MembershipRecoveryError('Firebase ID token is invalid, expired, or revoked.', 401, 'invalid-id-token');
  }

  if (
    decodedToken.uid !== BOOTSTRAP_ADMIN_UID
    || decodedToken.email?.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL
    || decodedToken.email_verified !== true
  ) {
    throw new MembershipRecoveryError('This identity is not authorized for membership recovery.', 403, 'not-bootstrap-admin');
  }

  const userRef = db.doc(`users/${BOOTSTRAP_ADMIN_UID}`);
  const userSnapshot = await userRef.get();
  if (!userSnapshot.exists) {
    throw new MembershipRecoveryError('The trusted admin profile is missing; no membership was changed.', 403, 'trusted-profile-missing');
  }

  const userProfile = userSnapshot.data() || {};
  if (
    userProfile.uid !== BOOTSTRAP_ADMIN_UID
    || String(userProfile.email || '').toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL
    || userProfile.role !== 'admin'
    || userProfile.workspaceId !== WORKSPACE_ID
  ) {
    throw new MembershipRecoveryError('The trusted admin profile is not an active rawafid-main admin profile.', 403, 'trusted-profile-mismatch');
  }

  const memberRef = db.doc(`workspaces/${WORKSPACE_ID}/members/${BOOTSTRAP_ADMIN_UID}`);
  const existingSnapshot = await memberRef.get();
  const existing = existingSnapshot.exists ? existingSnapshot.data() || {} : {};
  const profileName = typeof userProfile.displayName === 'string' ? userProfile.displayName.trim() : '';
  const tokenName = typeof decodedToken.name === 'string' ? decodedToken.name.trim() : '';
  const displayName = (profileName || tokenName || 'مدير النظام').slice(0, 120);

  await memberRef.set({
    uid: BOOTSTRAP_ADMIN_UID,
    workspaceId: WORKSPACE_ID,
    email: BOOTSTRAP_ADMIN_EMAIL,
    displayName,
    role: 'admin',
    status: 'active',
    createdAt: isFirestoreTimestamp(existing.createdAt) ? existing.createdAt : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const repairedSnapshot = await memberRef.get();
  const repairedData = repairedSnapshot.data();
  if (!repairedSnapshot.exists || !repairedData || !hasExactMembershipSchema(repairedData)) {
    throw new MembershipRecoveryError('The Admin SDK write completed but read-back schema validation failed.', 500, 'readback-validation-failed');
  }

  return {
    ok: true as const,
    created: !existingSnapshot.exists,
    path: `workspaces/${WORKSPACE_ID}/members/${BOOTSTRAP_ADMIN_UID}`,
    schemaValid: true as const,
    status: 'active' as const,
    role: 'admin' as const,
  };
}
