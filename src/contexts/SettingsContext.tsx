import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppSettings } from '../types';
import {
  DEFAULT_APP_SETTINGS,
  convertDisplayToIls,
  convertIlsToDisplay,
  formatMoney as formatMoneyUtil,
  getCurrencySymbol,
} from '../utils/settings';
import {
  formatFirestoreErrorAr,
  saveWorkspaceSettings,
  subscribeWorkspaceSettings,
} from '../services/firestoreErp';
import { isBootstrapAdminEmail, SHARED_WORKSPACE_ID, useAuth } from './AuthContext';
import { listPendingFirestoreWrites } from '../services/pendingFirestoreWrites';

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  flushSettingsSave: () => Promise<boolean>;
  resetSettings: () => void;
  currencySymbol: string;
  formatMoney: (amountInIls: number) => string;
  convertFromIls: (amountInIls: number) => number;
  convertToIls: (amountInDisplay: number) => number;
  settingsSyncError: string | null;
  clearSettingsSyncError: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, isCloudActive, authReady } = useAuth();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [settingsSyncError, setSettingsSyncError] = useState<string | null>(null);
  const settingsRef = useRef<AppSettings>(DEFAULT_APP_SETTINGS);
  const saveTimerRef = useRef<number | null>(null);
  const lastLocalEditAtRef = useRef<number>(0);
  const hasPendingLocalSettingsRef = useRef(false);

  const canSyncCloud = Boolean(
    isCloudActive &&
      profile?.workspaceId &&
      (isBootstrapAdminEmail(profile.email) ||
        (profile.role !== 'pending' && profile.workspaceId === SHARED_WORKSPACE_ID))
  );

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (!canSyncCloud || !profile?.uid || !profile.workspaceId) return;
    let cancelled = false;
    void listPendingFirestoreWrites(profile.uid).then((pending) => {
      if (cancelled) return;
      const localSettings = pending.find((entry) => entry.operation === 'settings' && entry.documentId === profile.workspaceId);
      if (!localSettings) return;
      const recovered = { ...DEFAULT_APP_SETTINGS, ...(localSettings.payload as Partial<AppSettings>) };
      settingsRef.current = recovered;
      setSettings(recovered);
      hasPendingLocalSettingsRef.current = true;
      lastLocalEditAtRef.current = Date.now();
      setSettingsSyncError('تم استعادة تعديلات غير متزامنة من IndexedDB المحلي لهذا المتصفح. أعد المحاولة لمزامنتها مع Firestore.');
    }).catch((error) => {
      console.warn('Could not restore locally queued settings:', error);
    });
    return () => { cancelled = true; };
  }, [canSyncCloud, profile?.uid, profile?.workspaceId]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!canSyncCloud || !profile?.workspaceId) {
      if (authReady && !isCloudActive) {
        settingsRef.current = DEFAULT_APP_SETTINGS;
        setSettings(DEFAULT_APP_SETTINGS);
      }
      return;
    }

    const unsub = subscribeWorkspaceSettings(
      profile.workspaceId,
      (remote) => {
        // Ignore stale snapshot echoes while user has an active or very recent local edit
        if (
          hasPendingLocalSettingsRef.current ||
          saveTimerRef.current !== null ||
          Date.now() - lastLocalEditAtRef.current < 1600
        ) {
          return;
        }
        const merged: AppSettings = {
          ...DEFAULT_APP_SETTINGS,
          ...remote,
          managers:
            Array.isArray(remote.managers) && remote.managers.length > 0
              ? remote.managers
              : DEFAULT_APP_SETTINGS.managers,
        };
        settingsRef.current = merged;
        setSettings(merged);
      },
      (err) => {
        setSettingsSyncError(formatFirestoreErrorAr(err));
      }
    );

    return () => unsub();
  }, [canSyncCloud, profile?.workspaceId, authReady, isCloudActive]);

  const flushSettingsSave = useCallback(async (): Promise<boolean> => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!canSyncCloud || !profile?.workspaceId) {
      return true;
    }
    try {
      await saveWorkspaceSettings(profile.workspaceId, settingsRef.current);
      hasPendingLocalSettingsRef.current = false;
      setSettingsSyncError(null);
      return true;
    } catch (err) {
      hasPendingLocalSettingsRef.current = true;
      setSettingsSyncError(formatFirestoreErrorAr(err));
      return false;
    }
  }, [canSyncCloud, profile?.workspaceId]);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const next: AppSettings = {
        ...settingsRef.current,
        ...patch,
      };
      settingsRef.current = next;
      lastLocalEditAtRef.current = Date.now();
      hasPendingLocalSettingsRef.current = Boolean(canSyncCloud && profile?.workspaceId);
      setSettings(next);

      if (canSyncCloud && profile?.workspaceId) {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
        }
        const targetWsId = profile.workspaceId;
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = null;
          void saveWorkspaceSettings(targetWsId, settingsRef.current)
            .then(() => {
              hasPendingLocalSettingsRef.current = false;
              setSettingsSyncError(null);
            })
            .catch((err) => {
              hasPendingLocalSettingsRef.current = true;
              setSettingsSyncError(formatFirestoreErrorAr(err));
            });
        }, 450);
      }
    },
    [canSyncCloud, profile?.workspaceId]
  );

  const resetSettings = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    lastLocalEditAtRef.current = Date.now();
    hasPendingLocalSettingsRef.current = Boolean(canSyncCloud && profile?.workspaceId);
    settingsRef.current = DEFAULT_APP_SETTINGS;
    setSettings(DEFAULT_APP_SETTINGS);
    if (canSyncCloud && profile?.workspaceId) {
      void saveWorkspaceSettings(profile.workspaceId, DEFAULT_APP_SETTINGS)
        .then(() => {
          hasPendingLocalSettingsRef.current = false;
          setSettingsSyncError(null);
        })
        .catch((err) => {
          hasPendingLocalSettingsRef.current = true;
          setSettingsSyncError(formatFirestoreErrorAr(err));
        });
    }
  }, [canSyncCloud, profile?.workspaceId]);

  const currencySymbol = useMemo(() => getCurrencySymbol(settings), [settings]);

  const formatMoney = useCallback(
    (amountInIls: number) => formatMoneyUtil(amountInIls, settings),
    [settings]
  );

  const convertFromIls = useCallback(
    (amountInIls: number) => convertIlsToDisplay(amountInIls, settings),
    [settings]
  );

  const convertToIls = useCallback(
    (amountInDisplay: number) => convertDisplayToIls(amountInDisplay, settings),
    [settings]
  );

  const clearSettingsSyncError = useCallback(() => setSettingsSyncError(null), []);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        updateSettings,
        flushSettingsSave,
        resetSettings,
        currencySymbol,
        formatMoney,
        convertFromIls,
        convertToIls,
        settingsSyncError,
        clearSettingsSyncError,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export function useAppSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    return {
      settings: DEFAULT_APP_SETTINGS,
      updateSettings: () => {},
      flushSettingsSave: async () => true,
      resetSettings: () => {},
      currencySymbol: getCurrencySymbol(DEFAULT_APP_SETTINGS),
      formatMoney: (amountInIls: number) => formatMoneyUtil(amountInIls, DEFAULT_APP_SETTINGS),
      convertFromIls: (amountInIls: number) => convertIlsToDisplay(amountInIls, DEFAULT_APP_SETTINGS),
      convertToIls: (amountInDisplay: number) => convertDisplayToIls(amountInDisplay, DEFAULT_APP_SETTINGS),
      settingsSyncError: null,
      clearSettingsSyncError: () => {},
    };
  }
  return ctx;
}
