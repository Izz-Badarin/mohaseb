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

export const BOOTSTRAP_ADMIN_EMAIL = 'eng.izzbadarin@gmail.com';
export const BOOTSTRAP_ADMIN_EMAILS = [
  'eng.izzbadarin@gmail.com',
  'p8440@ppu.edu.ps',
  '24040355@arab-board.education',
  'izzeldden2@gmail.com',
  'izzeldden225@gmail.com',
];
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
        if (!snap.exists()) {
          const invite = isBootstrap ? null : await findInviteForEmail();
          const resolvedRole: UserRole = isBootstrap
            ? 'admin'
            : invite?.role || 'pending';
          const resolvedWorkspace = isBootstrap
            ? SHARED_WORKSPACE_ID
            : invite?.workspaceId || `ws-${firebaseUser.uid}`;
          const resolvedName = (
            invite?.displayName ||
            firebaseUser.displayName ||
            firebaseUser.email ||
            'مستخدم'
          ).slice(0, 120);

          const initialPayload: Record<string, unknown> = {
            uid: firebaseUser.uid,
            email: (firebaseUser.email || '').slice(0, 200),
            displayName: resolvedName,
            role: resolvedRole,
            workspaceId: resolvedWorkspace,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (firebaseUser.photoURL) {
            initialPayload.photoURL = firebaseUser.photoURL.slice(0, 500);
          }
          await setDoc(userRef, initialPayload);
        } else if (isBootstrap) {
          const existingData = snap.data();
          if (
            existingData?.role !== 'admin' ||
            existingData?.workspaceId !== SHARED_WORKSPACE_ID
          ) {
            await updateDoc(userRef, {
              role: 'admin',
              workspaceId: SHARED_WORKSPACE_ID,
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          const existingData = snap.data();
          if (existingData?.role === 'pending') {
            const invite = await findInviteForEmail();
            if (invite) {
              await updateDoc(userRef, {
                role: invite.role,
                workspaceId: invite.workspaceId,
                displayName: (invite.displayName || existingData.displayName || 'مستخدم').slice(0, 120),
                updatedAt: serverTimestamp(),
              });
            }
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
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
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
      clearAuthError: () => {},
    };
  }
  return ctx;
}
