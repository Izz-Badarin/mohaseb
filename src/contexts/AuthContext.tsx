import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, UserRole } from '../types';

export const BOOTSTRAP_ADMIN_EMAIL = 'eng.izzbadarin@gmail.com';
export const BOOTSTRAP_ADMIN_EMAILS = [
  'eng.izzbadarin@gmail.com',
  'p8440@ppu.edu.ps',
  '24040355@arab-board.education',
];
export const SHARED_WORKSPACE_ID = 'rawafid-main';

export function isBootstrapAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return BOOTSTRAP_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  teamUsers: (UserProfile & { createdAt?: Timestamp })[];
  authReady: boolean;
  isCloudActive: boolean;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateTeamMemberAccess: (uid: string, role: UserRole, workspaceId: string) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [teamUsers, setTeamUsers] = useState<(UserProfile & { createdAt?: Timestamp })[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubTeam: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubTeam) {
        unsubTeam();
        unsubTeam = null;
      }

      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setTeamUsers([]);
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
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const initialPayload: Record<string, unknown> = {
            uid: firebaseUser.uid,
            email: (firebaseUser.email || '').slice(0, 200),
            displayName: (firebaseUser.displayName || firebaseUser.email || 'مستخدم').slice(0, 120),
            role: isBootstrap ? 'admin' : 'pending',
            workspaceId: isBootstrap ? SHARED_WORKSPACE_ID : `ws-${firebaseUser.uid}`,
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
                  const list = querySnap.docs.map((d) => d.data() as UserProfile & { createdAt?: Timestamp });
                  setTeamUsers(list);
                },
                (err) => {
                  console.error('Team users listener error:', err);
                  setAuthError('تعذر قراءة قائمة فريق العمل من قاعدة البيانات السحابية.');
                }
              );
            } else if (!canManageTeam && unsubTeam) {
              unsubTeam();
              unsubTeam = null;
              setTeamUsers([]);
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

  const updateTeamMemberAccess = async (uid: string, role: UserRole, workspaceId: string) => {
    const targetRef = doc(db, 'users', uid);
    try {
      await updateDoc(targetRef, {
        role,
        workspaceId: workspaceId.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const isCloudActive = Boolean(authReady && user && user.emailVerified && profile);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        teamUsers,
        authReady,
        isCloudActive,
        authError,
        isSigningIn,
        signInWithGoogle,
        logout,
        updateTeamMemberAccess,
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
      authReady: true,
      isCloudActive: false,
      authError: null,
      isSigningIn: false,
      signInWithGoogle: async () => {},
      logout: async () => {},
      updateTeamMemberAccess: async () => {},
      clearAuthError: () => {},
    };
  }
  return ctx;
}
