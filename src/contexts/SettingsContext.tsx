import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { AppSettings } from '../types';
import {
  APP_SETTINGS_STORAGE_KEY,
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  getCurrencySymbol,
  convertIlsToDisplay,
  convertDisplayToIls,
  formatMoney,
} from '../utils/settings';
import { useAuth } from './AuthContext';
import { saveWorkspaceSettings, subscribeWorkspaceSettings } from '../services/firestoreErp';

interface SettingsContextValue {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetSettings: () => void;
  currencySymbol: string;
  formatMoney: (amountInIls: number) => string;
  convertFromIls: (amountInIls: number) => number;
  convertToIls: (amountInDisplay: number) => number;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isCloudActive, profile } = useAuth();
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const workspaceId = isCloudActive && profile?.workspaceId ? profile.workspaceId : null;
  const workspaceIdRef = useRef<string | null>(null);

  useEffect(() => {
    workspaceIdRef.current = workspaceId;
    if (!workspaceId) return;
    const unsub = subscribeWorkspaceSettings(workspaceId, (remote) => {
      setSettings((prev) => ({ ...prev, ...remote }));
    });
    return () => unsub();
  }, [workspaceId]);

  useEffect(() => {
    try {
      localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const value = useMemo<SettingsContextValue>(() => {
    const currencySymbol = getCurrencySymbol(settings);
    return {
      settings,
      setSettings,
      updateSettings: (partial) => {
        setSettings((prev) => {
          const next = { ...prev, ...partial };
          if (workspaceIdRef.current) {
            void saveWorkspaceSettings(workspaceIdRef.current, next);
          }
          return next;
        });
      },
      resetSettings: () => {
        setSettings(DEFAULT_APP_SETTINGS);
        if (workspaceIdRef.current) {
          void saveWorkspaceSettings(workspaceIdRef.current, DEFAULT_APP_SETTINGS);
        }
      },
      currencySymbol,
      formatMoney: (amountInIls: number) => formatMoney(amountInIls, settings),
      convertFromIls: (amountInIls: number) => convertIlsToDisplay(amountInIls, settings),
      convertToIls: (amountInDisplay: number) => convertDisplayToIls(amountInDisplay, settings),
    };
  }, [settings]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export function useAppSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    return {
      settings: DEFAULT_APP_SETTINGS,
      setSettings: () => {},
      updateSettings: () => {},
      resetSettings: () => {},
      currencySymbol: '₪',
      formatMoney: (amountInIls: number) => formatMoney(amountInIls, DEFAULT_APP_SETTINGS),
      convertFromIls: (amountInIls: number) => convertIlsToDisplay(amountInIls, DEFAULT_APP_SETTINGS),
      convertToIls: (amountInDisplay: number) => convertDisplayToIls(amountInDisplay, DEFAULT_APP_SETTINGS),
    };
  }
  return ctx;
}
