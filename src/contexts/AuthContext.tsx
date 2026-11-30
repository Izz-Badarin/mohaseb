import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, UserRole, WorkspaceInvite } from '../types';
import { recordFirebaseError, recordFirebaseRead, recordFirebaseWrite } from '../services/firebaseTelemetry';

export const BOOTSTRAP_ADMIN_EMAIL = 'eng.izzbadarin@gmail.com';
export const BOOTSTRAP_ADMIN_EMAILS = [
  'eng.izzbadarin@gmail.com',
  'hraibat.malek@gmail.com',
  'emoalb96@gmail.com',
];
export const BOOTSTRAP_ADMIN_NAMES: Record<string, string> = {
  'eng.izzbadarin@gmail.com': 'م. عز الدين بدارين',
  'hraibat.malek@gmail.com': 'مالك حريبات',
};
export const SHARED_WORKSPACE_ID = 'rawafid-main';

export function isBootstrapAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return BOOTSTRAP_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function inviteIdForEmail(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  teamUsers: (UserProfile & { createdAt?: Timestamp })[];
  teamInvites: (WorkspaceInvite & { createdAt?: Timestamp })[];
  authReady: boolean;
  isCloudActive: boolean;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateTeamMemberAccess: (
    uid: string,
    role: UserRole,
    workspaceId: string,
    displayName?: string
  ) => Promise<void>;
  upsertWorkspaceInvite: (
    email: string,
    displayName: string,
    role: Exclude<UserRole, 'pending'>
  ) => Promise<void>;
  deleteWorkspaceInvite: (inviteId: string) => Promise<void>;
  removeTeamMember: (uid: string) => Promise<void>;
  ensureWorkspaceMembership: () => Promise<{ ok: boolean; details: string[] }>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [teamUsers, setTeamUsers] = useState<(UserProfile & { createdAt?: Timestamp })[]>([]);
  const [teamInvites, setTeamInvites] = useState<(WorkspaceInvite & { createdAt?: Timestamp })[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubTeam: (() => void) | null = null;
    let unsubInvites: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubTeam) {
        unsubTeam();
        unsubTeam = null;
      }
      if (unsubInvites) {
        unsubInvites();
        unsubInvites = null;
      }

      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setTeamUsers([]);
        setTeamInvites([]);
        setAuthReady(true);
        return;
      }

      if (!firebaseUser.emailVerified) {
        setAuthError('يرجى استخدام حساب Google ببريد إلكتروني موثّق للمزامنة السحابية.');
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const userRef = doc(db, 'users', firebaseUser.uid);
      const isBootstrap = isBootstrapAdminEmail(firebaseUser.email);
      const normalizedEmail = (firebaseUser.email || '').trim().toLowerCase();

      const findInviteForEmail = async (): Promise<WorkspaceInvite | null> => {
        if (!normalizedEmail) return null;
        try {
          const inviteSnap = await getDocs(
            query(collection(db, 'workspaceInvites'), where('email', '==', normalizedEmail))
          );
          if (inviteSnap.empty) return null;
          return inviteSnap.docs[0].data() as WorkspaceInvite;
        } catch {
          return null;
        }
      };

      try {
        const snap = await getDoc(userRef);
        const presetAdminName = BOOTSTRAP_ADMIN_NAMES[normalizedEmail];
        let effectiveRole: UserRole = isBootstrap ? 'admin' : 'pending';
        let effectiveWorkspace = isBootstrap ? SHARED_WORKSPACE_ID : `ws-${firebaseUser.uid}`;
        let effectiveDisplayName = (
          presetAdminName ||
          firebaseUser.displayName ||
          firebaseUser.email ||
          'مستخدم'
        ).slice(0, 120);

        if (!snap.exists()) {
          const invite = isBootstrap ? null : await findInviteForEmail();
          effectiveRole = isBootstrap ? 'admin' : invite?.role || 'pending';
          effectiveWorkspace = isBootstrap
            ? SHARED_WORKSPACE_ID
            : invite?.workspaceId || `ws-${firebaseUser.uid}`;
          effectiveDisplayName = (
            presetAdminName ||
            invite?.displayName ||
            firebaseUser.displayName ||
            firebaseUser.email ||
            'مستخدم'
          ).slice(0, 120);

          const initialPayload: Record<string, unknown> = {
            uid: firebaseUser.uid,
            email: normalizedEmail.slice(0, 200),
            displayName: effectiveDisplayName,
            role: effectiveRole,
            workspaceId: effectiveWorkspace,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (firebaseUser.photoURL) {
            initialPayload.photoURL = firebaseUser.photoURL.slice(0, 500);
          }
          await setDoc(userRef, initialPayload);
          recordFirebaseWrite(`users/${firebaseUser.uid}`, 'create');
        } else if (isBootstrap) {
          const existingData = snap.data();
          effectiveRole = 'admin';
          effectiveWorkspace = SHARED_WORKSPACE_ID;
          const shouldSetPresetName =
            Boolean(presetAdminName) &&
            (existingData?.role === 'pending' || !String(existingData?.displayName || '').trim());
          effectiveDisplayName = String(
            (shouldSetPresetName ? presetAdminName : existingData?.displayName) ||
              presetAdminName ||
              firebaseUser.displayName ||
              firebaseUser.email ||
              'مدير النظام'
          ).slice(0, 120);
          if (
            existingData?.role !== 'admin' ||
            existingData?.workspaceId !== SHARED_WORKSPACE_ID ||
            shouldSetPresetName
          ) {
            await updateDoc(userRef, {
              role: 'admin',
              workspaceId: SHARED_WORKSPACE_ID,
              displayName: effectiveDisplayName,
              updatedAt: serverTimestamp(),
            });
            recordFirebaseWrite(`users/${firebaseUser.uid}`, 'update');
          }
        } else {
          const existingData = snap.data();
          effectiveRole = (existingData?.role as UserRole) || 'pending';
          effectiveWorkspace = String(existingData?.workspaceId || `ws-${firebaseUser.uid}`);
          effectiveDisplayName = String(
            existingData?.displayName || firebaseUser.displayName || firebaseUser.email || 'مستخدم'
          ).slice(0, 120);

          if (existingData?.role === 'pending') {
            const invite = await findInviteForEmail();
            if (invite) {
              effectiveRole = invite.role;
              effectiveWorkspace = invite.workspaceId;
              effectiveDisplayName = (invite.displayName || effectiveDisplayName).slice(0, 120);
              await updateDoc(userRef, {
                role: invite.role,
                workspaceId: invite.workspaceId,
                displayName: effectiveDisplayName,
                updatedAt: serverTimestamp(),
              });
              recordFirebaseWrite(`users/${firebaseUser.uid}`, 'update');
            }
          }
        }

        // Best-effort sync of /workspaces/{workspaceId} and /workspaces/{workspaceId}/members/{uid}
        if (effectiveRole !== 'pending' && effectiveWorkspace === SHARED_WORKSPACE_ID) {
          try {
            const wsRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID);
            const wsSnap = await getDoc(wsRef);
            if (!wsSnap.exists()) {
              await setDoc(wsRef, {
                id: SHARED_WORKSPACE_ID,
                name: 'الروافد لحلول الطاقة البديلة',
                ownerId: firebaseUser.uid,
                status: 'active',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              recordFirebaseWrite(`workspaces/${SHARED_WORKSPACE_ID}`, 'create');
            }
          } catch {
            // Non-blocking if live Firestore rules do not yet include /workspaces
          }

          try {
            const memberRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'members', firebaseUser.uid);
            const memberSnap = await getDoc(memberRef);
            if (!memberSnap.exists()) {
              await setDoc(memberRef, {
                uid: firebaseUser.uid,
                workspaceId: SHARED_WORKSPACE_ID,
                email: normalizedEmail.slice(0, 200),
                displayName: effectiveDisplayName,
                role: effectiveRole,
                status: 'active',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              recordFirebaseWrite(`workspaces/${SHARED_WORKSPACE_ID}/members/${firebaseUser.uid}`, 'create');
            } else {
              const md = memberSnap.data();
              if (md?.role !== effectiveRole || md?.status !== 'active') {
                await updateDoc(memberRef, {
                  role: effectiveRole,
                  status: 'active',
                  displayName: effectiveDisplayName,
                  updatedAt: serverTimestamp(),
                });
                recordFirebaseWrite(`workspaces/${SHARED_WORKSPACE_ID}/members/${firebaseUser.uid}`, 'update');
              }
            }
          } catch {
            // Non-blocking if live Firestore rules do not yet include /workspaces/*/members
          }
        }
      } catch (err: any) {
        console.error('Auth profile init error:', err);
        setAuthError('تعذر تهيئة ملف المستخدم في قاعدة البيانات — تحقق من اتصال الإنترنت وصلاحيات Firebase.');
      }

      unsubProfile = onSnapshot(
        userRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data() as UserProfile;
            setProfile(data);

            const canManageTeam =
              data.role === 'admin' || isBootstrapAdminEmail(firebaseUser.email);
            if (canManageTeam && !unsubTeam) {
              unsubTeam = onSnapshot(
                collection(db, 'users'),
                (querySnap) => {
                  const list = querySnap.docs.map(
                    (d) => d.data() as UserProfile & { createdAt?: Timestamp }
                  );
                  setTeamUsers(list);
                },
                (err) => {
                  console.error('Team users listener error:', err);
                  setAuthError('تعذر قراءة قائمة فريق العمل من قاعدة البيانات السحابية.');
                }
              );
              unsubInvites = onSnapshot(
                collection(db, 'workspaceInvites'),
                (querySnap) => {
                  const list = querySnap.docs.map(
                    (d) => d.data() as WorkspaceInvite & { createdAt?: Timestamp }
                  );
                  setTeamInvites(list);
                },
                (err) => {
                  console.error('Team invites listener error:', err);
                }
              );
            } else if (!canManageTeam) {
              if (unsubTeam) {
                unsubTeam();
                unsubTeam = null;
                setTeamUsers([]);
              }
              if (unsubInvites) {
                unsubInvites();
                unsubInvites = null;
                setTeamInvites([]);
              }
            }
          }
          setAuthReady(true);
        },
        (err) => {
          setAuthReady(true);
          console.error('User profile listener error:', err);
          setAuthError('تعذر مزامنة ملف المستخدم مع السحابة.');
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubTeam) unsubTeam();
      if (unsubInvites) unsubInvites();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('تم إغلاق نافذة تسجيل الدخول قبل إتمام المصادقة.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('حظر المتصفح نافذة Google المنبثقة — يرجى السماح بالنوافذ المنبثقة ثم المحاولة.');
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        const pid = auth.app.options.projectId || '';
        setAuthError(
          `نطاق الموقع (${host}) غير مصرح به في إعدادات Firebase Authentication للمشروع (${pid}) — أضف النطاق إلى Authorized domains أو أعد تحميل الصفحة.`
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('تعذر الاتصال بخدمة المصادقة — يرجى التحقق من اتصال الإنترنت ثم إعادة المحاولة.');
      } else {
        setAuthError(err?.message || 'تعذر تسجيل الدخول عبر Google.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const updateTeamMemberAccess = async (
    uid: string,
    role: UserRole,
    workspaceId: string,
    displayName?: string
  ) => {
    const targetRef = doc(db, 'users', uid);
    const updatePayload: Record<string, unknown> = {
      role,
      workspaceId: workspaceId.slice(0, 80),
      updatedAt: serverTimestamp(),
    };
    if (typeof displayName === 'string' && displayName.trim().length > 0) {
      updatePayload.displayName = displayName.trim().slice(0, 120);
    }
    try {
      await updateDoc(targetRef, updatePayload);
      recordFirebaseWrite(`users/${uid}`, 'update');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const upsertWorkspaceInvite = async (
    email: string,
    displayName: string,
    role: Exclude<UserRole, 'pending'>
  ) => {
    const normalized = email.trim().toLowerCase().slice(0, 200);
    if (!normalized || !normalized.includes('@')) {
      throw new Error('يرجى إدخال بريد إلكتروني صحيح.');
    }
    const cleanName = (displayName.trim() || normalized.split('@')[0] || 'عضو فريق').slice(0, 120);
    const inviteId = inviteIdForEmail(normalized);
    const inviteRef = doc(db, 'workspaceInvites', inviteId);

    const matchingUser = teamUsers.find(
      (m) => m.email.trim().toLowerCase() === normalized
    );
    let updatedExistingUser = false;

    if (matchingUser) {
      try {
        await updateDoc(doc(db, 'users', matchingUser.uid), {
          role,
          workspaceId: SHARED_WORKSPACE_ID,
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
        recordFirebaseWrite(`users/${matchingUser.uid}`, 'update');
        updatedExistingUser = true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${matchingUser.uid}`);
      }
    }

    try {
      const existingSnap = await getDoc(inviteRef);
      await setDoc(inviteRef, {
        id: inviteId,
        email: normalized,
        displayName: cleanName,
        role,
        workspaceId: SHARED_WORKSPACE_ID,
        ...(user?.uid ? { invitedBy: user.uid } : {}),
        createdAt: existingSnap.exists()
          ? existingSnap.data()?.createdAt || serverTimestamp()
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (!updatedExistingUser) {
        handleFirestoreError(err, OperationType.WRITE, `workspaceInvites/${inviteId}`);
      }
    }
  };

  const deleteWorkspaceInvite = async (inviteId: string) => {
    const inviteRef = doc(db, 'workspaceInvites', inviteId);
    try {
      await deleteDoc(inviteRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaceInvites/${inviteId}`);
    }
  };

  const removeTeamMember = async (uid: string) => {
    if (uid === user?.uid) return;
    const targetRef = doc(db, 'users', uid);
    try {
      await deleteDoc(targetRef);
      recordFirebaseWrite(`users/${uid}`, 'delete');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
    try {
      await deleteDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'members', uid));
      recordFirebaseWrite(`workspaces/${SHARED_WORKSPACE_ID}/members/${uid}`, 'delete');
    } catch {
      // Non-blocking
    }
  };

  const ensureWorkspaceMembership = async (): Promise<{ ok: boolean; details: string[] }> => {
    const details: string[] = [];
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, details: ['لا يوجد مستخدم مسجّل الدخول حالياً عبر Firebase Auth.'] };
    }
    if (!current.emailVerified) {
      return { ok: false, details: ['البريد الإلكتروني للمستخدم غير موثق (emailVerified = false).'] };
    }
    const bootstrap = isBootstrapAdminEmail(current.email);
    if (!bootstrap) {
      return { ok: false, details: ['إصلاح عضوية rawafid-main محصور بحساب Bootstrap Admin موثق؛ لم يتم منح دور جديد.'] };
    }
    const normalizedCurrentEmail = (current.email || '').trim().toLowerCase();
    const targetName = (
      profile?.displayName ||
      BOOTSTRAP_ADMIN_NAMES[normalizedCurrentEmail] ||
      current.displayName ||
      current.email ||
      'مدير النظام'
    ).slice(0, 120);

    let allOk = true;
    let userOperation = 'read';
    try {
      const userRef = doc(db, 'users', current.uid);
      const uSnap = await getDoc(userRef);
      recordFirebaseRead(`users/${current.uid}`, 'read');
      if (!uSnap.exists()) {
        userOperation = 'create';
        await setDoc(userRef, {
          uid: current.uid,
          email: (current.email || '').trim().toLowerCase().slice(0, 200),
          displayName: targetName,
          role: bootstrap ? 'admin' : profile?.role || 'pending',
          workspaceId: bootstrap ? SHARED_WORKSPACE_ID : profile?.workspaceId || `ws-${current.uid}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        recordFirebaseWrite(`users/${current.uid}`, 'create');
        details.push('تم إنشاء سجل المستخدم في users/{uid}.');
      } else {
        const d = uSnap.data();
        if (bootstrap && (
          d?.uid !== current.uid ||
          d?.email !== (current.email || '').toLowerCase() ||
          d?.role !== 'admin' ||
          d?.workspaceId !== SHARED_WORKSPACE_ID ||
          typeof d?.displayName !== 'string' ||
          !(d?.createdAt instanceof Timestamp)
        )) {
          const repairedUser: Record<string, unknown> = {
            uid: current.uid,
            email: (current.email || '').toLowerCase().slice(0, 200),
            displayName: targetName,
            role: 'admin',
            workspaceId: SHARED_WORKSPACE_ID,
            createdAt: d?.createdAt instanceof Timestamp ? d.createdAt : serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (typeof d?.photoURL === 'string') repairedUser.photoURL = d.photoURL.slice(0, 500);
          userOperation = 'update';
          await setDoc(userRef, repairedUser);
          recordFirebaseWrite(`users/${current.uid}`, 'update');
          details.push('تمت إعادة بناء سجل users/{uid} بصلاحيات Bootstrap Admin.');
        } else {
          details.push(`سجل users/{uid} سليم (role=${d?.role}, workspaceId=${d?.workspaceId}).`);
        }
      }
    } catch (err: any) {
      recordFirebaseError({ operation: userOperation, path: `users/${current.uid}`, error: err });
      allOk = false;
      details.push(`تعذر تحديث users/{uid}: ${err?.code || err?.message || 'خطأ غير معروف'}`);
    }

    let workspaceOperation = 'read';
    try {
      const wsRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID);
      const wsSnap = await getDoc(wsRef);
      recordFirebaseRead(`workspaces/${SHARED_WORKSPACE_ID}`, 'read');
      if (!wsSnap.exists()) {
        workspaceOperation = 'create';
        await setDoc(wsRef, {
          id: SHARED_WORKSPACE_ID,
          name: 'الروافد لحلول الطاقة البديلة',
          ownerId: current.uid,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        recordFirebaseWrite(`workspaces/${SHARED_WORKSPACE_ID}`, 'create');
        details.push('تم إنشاء مستند workspaces/rawafid-main بنجاح.');
      } else if (bootstrap && (
        wsSnap.data()?.id !== SHARED_WORKSPACE_ID ||
        wsSnap.data()?.ownerId !== current.uid ||
        wsSnap.data()?.status !== 'active' ||
        typeof wsSnap.data()?.name !== 'string' ||
        !(wsSnap.data()?.createdAt instanceof Timestamp)
      )) {
        const existingWorkspace = wsSnap.data();
        workspaceOperation = 'update';
        await setDoc(wsRef, {
          id: SHARED_WORKSPACE_ID,
          name: 'الروافد لحلول الطاقة البديلة',
          ownerId: current.uid,
          status: 'active',
          createdAt: existingWorkspace?.createdAt instanceof Timestamp ? existingWorkspace.createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        recordFirebaseWrite(`workspaces/${SHARED_WORKSPACE_ID}`, 'update');
        details.push('تمت إعادة بناء بيانات workspaces/rawafid-main الأساسية.');
      } else {
        details.push('مستند workspaces/rawafid-main موجود وسليم.');
      }
    } catch (err: any) {
      recordFirebaseError({ operation: workspaceOperation, path: `workspaces/${SHARED_WORKSPACE_ID}`, error: err });
      allOk = false;
      details.push(`تعذر تهيئة workspaces/rawafid-main: ${err?.code || err?.message || 'permission-denied'}`);
    }

    const memberPath = `workspaces/${SHARED_WORKSPACE_ID}/members/${current.uid}`;
    const mRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'members', current.uid);
    let existingMember: Record<string, any> | null = null;
    let membershipReadSucceeded = false;
    try {
      const mSnap = await getDoc(mRef);
      membershipReadSucceeded = true;
      recordFirebaseRead(memberPath, 'read');
      if (mSnap.exists()) existingMember = mSnap.data() as Record<string, any>;
    } catch (err: any) {
      recordFirebaseError({ operation: 'get', path: memberPath, error: err });
      details.push(`تعذرت قراءة العضوية مباشرة (${err?.code || 'read-error'})؛ سأحاول إصلاحاً كاملاً بحساب Bootstrap دون الاعتماد على قيمها القديمة.`);
    }

    let memberOperation = membershipReadSucceeded ? (existingMember ? 'update' : 'create') : 'write';
    try {
      await setDoc(mRef, {
        uid: current.uid,
        workspaceId: SHARED_WORKSPACE_ID,
        email: (current.email || '').toLowerCase().slice(0, 200),
        displayName: targetName,
        role: 'admin',
        status: 'active',
        createdAt: existingMember?.createdAt instanceof Timestamp ? existingMember.createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recordFirebaseWrite(memberPath, memberOperation);
      details.push(existingMember
        ? 'أُعيد بناء العضوية بحقول القواعد المسموحة، مع status=active وrole=admin وworkspaceId=rawafid-main.'
        : membershipReadSucceeded
          ? 'أُنشئ مستند العضوية الكامل بحقول القواعد المطلوبة.'
          : 'نجحت محاولة إعادة بناء العضوية دون قراءة المستند السابق؛ راجع فحص القراءة بعد الإصلاح.');
    } catch (err: any) {
      recordFirebaseError({ operation: memberOperation, path: memberPath, error: err });
      const errorCode = String(err?.code || '').toLowerCase();
      if (errorCode.includes('permission-denied')) {
        try {
          const idToken = await current.getIdToken(true);
          const response = await fetch('/api/admin/repair-membership', {
            method: 'POST',
            headers: { Authorization: `Bearer ${idToken}` },
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || result?.ok !== true) {
            const recoveryError = Object.assign(
              new Error(String(result?.error || `Admin recovery returned HTTP ${response.status}`)),
              { code: String(result?.code || `http-${response.status}`) },
            );
            recordFirebaseError({ operation: 'admin-repair', path: memberPath, error: recoveryError });
            allOk = false;
            details.push(`رفضت Firestore كتابة العميل، ولم ينجح مسار Admin SDK: ${recoveryError.code}. ${recoveryError.message}`);
          } else {
            recordFirebaseWrite(memberPath, result.created ? 'create' : 'update');
            details.push(`تم إصلاح العضوية عبر Backend موثوق باستخدام Admin SDK، واجتاز فحص القراءة اللاحق: ${memberPath} · role=${result.role} · status=${result.status} · schemaValid=${result.schemaValid}.`);
          }
        } catch (recoveryErr: any) {
          recordFirebaseError({ operation: 'admin-repair', path: memberPath, error: recoveryErr });
          allOk = false;
          details.push(`تعذر الوصول إلى مسار Admin SDK: ${recoveryErr?.message || recoveryErr?.code || 'backend-unavailable'}. يتطلب المسار إعداد اعتماد الخادم ونشره؛ لا يملك العميل صلاحية تجاوز Rules.`);
        }
      } else {
        allOk = false;
        details.push(`تعذر إنشاء/تحديث العضوية: ${err?.code || err?.message || 'write-failed'}.`);
      }
    }

    return { ok: allOk, details };
  };

  const isCloudActive = Boolean(authReady && user && user.emailVerified && profile);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        teamUsers,
        teamInvites,
        authReady,
        isCloudActive,
        authError,
        isSigningIn,
        signInWithGoogle,
        logout,
        updateTeamMemberAccess,
        upsertWorkspaceInvite,
        deleteWorkspaceInvite,
        removeTeamMember,
        ensureWorkspaceMembership,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      user: null,
      profile: null,
      teamUsers: [],
      teamInvites: [],
      authReady: true,
      isCloudActive: false,
      authError: null,
      isSigningIn: false,
      signInWithGoogle: async () => {},
      logout: async () => {},
      updateTeamMemberAccess: async () => {},
      upsertWorkspaceInvite: async () => {},
      deleteWorkspaceInvite: async () => {},
      removeTeamMember: async () => {},
      ensureWorkspaceMembership: async () => ({ ok: false, details: [] }),
      clearAuthError: () => {},
    };
  }
  return ctx;
}
