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

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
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

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const next: AppSettings = {
        ...settingsRef.current,
        ...patch,
      };
      settingsRef.current = next;
      setSettings(next);

      if (canSyncCloud && profile?.workspaceId) {
        void saveWorkspaceSettings(profile.workspaceId, next).catch((err) => {
          setSettingsSyncError(formatFirestoreErrorAr(err));
        });
      }
    },
    [canSyncCloud, profile?.workspaceId]
  );

  const resetSettings = useCallback(() => {
    settingsRef.current = DEFAULT_APP_SETTINGS;
    setSettings(DEFAULT_APP_SETTINGS);
    if (canSyncCloud && profile?.workspaceId) {
      void saveWorkspaceSettings(profile.workspaceId, DEFAULT_APP_SETTINGS).catch((err) => {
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
