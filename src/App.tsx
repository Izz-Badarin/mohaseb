import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  initialProducts,
  initialProjects,
  initialInvoices,
  initialJournalEntries,
  initialSuppliers,
  initialExpenses,
  initialClients,
  initialDailySales,
  initialSolarSystems,
  initialTickets,
  initialPayrolls,
  initialChecks,
  initialCurrencies,
  initialPartners,
  initialPartnerMovements,
  DEFAULT_CONTRACT_CATALOG,
  DEFAULT_CONTRACT_SUPPLIERS,
  initialDailyGoals,
} from './mockData';
import {
  Project,
  Product,
  Invoice,
  JournalEntry,
  ProjectStatus,
  ProjectMaterial,
  Supplier,
  SupplierOperationPayload,
  SupplierTransaction,
  ExpenseRecord,
  Client,
  DailySale,
  SolarSystemPackage,
  MaintenanceTicket,
  TechnicianPayroll,
  CheckRecord,
  Currency,
  Partner,
  PartnerMovement,
  ContractEquipmentItem,
  ContractSupplierDirectoryItem,
  PaymentTermType,
  PowerType,
  SavedContract,
  ContractAttachment,
  DailyGoal,
  ExpiringContractAlert,
  SavedQuotation,
  ContractWizardTemplate,
  ErpBackupSnapshot,
} from './types';
import {
  AlertTriangle,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { RawafidLogo } from './components/RawafidLogo';
import { Navbar } from './components/Navbar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ProjectsView } from './components/ProjectsView';
import { InventoryView } from './components/InventoryView';
import { ClientsView } from './components/ClientsView';
import { UnifiedSuppliersView } from './components/UnifiedSuppliersView';
import { MaintenanceView } from './components/MaintenanceView';
import { ContractsView, ContractsSubTab, ContractPipelinePayload } from './components/ContractsView';
import { SalesHubView, SalesSubTab } from './components/SalesHubView';
import { AccountingHubView, AccountingSubTab } from './components/AccountingHubView';
import { SolarHubView, SolarSubTab } from './components/SolarHubView';
import { ReportsPartnersHubView, ReportsSubTab } from './components/ReportsPartnersHubView';
import { SettingsView } from './components/SettingsView';
import { QuickActionsMenu } from './components/QuickActionsMenu';
import { PublicShowcaseLanding } from './components/PublicShowcaseLanding';
import { PublicSiteAdminView } from './components/PublicSiteAdminView';
import { SettingsProvider, useAppSettings } from './contexts/SettingsContext';
import { isBootstrapAdminEmail, SHARED_WORKSPACE_ID, useAuth } from './contexts/AuthContext';
import {
  BatteryWarrantyAlert,
  computeBatteryWarrantyInfo,
} from './utils/batteryWarrantyMonitor';
import {
  ErpCollectionName,
  checkWorkspaceHasData,
  checkWorkspaceInitialized,
  deleteErpDoc,
  formatFirestoreErrorAr,
  pushCollectionDataset,
  retryPendingFirestoreWrites,
  saveWorkspaceSettings,
  subscribeWorkspaceCollection,
  upsertErpDoc,
} from './services/firestoreErp';
import {
  listPendingFirestoreWrites,
  PENDING_FIRESTORE_WRITES_EVENT,
} from './services/pendingFirestoreWrites';
import {
  buildPublicShowcaseSnapshot,
  publishPublicShowcase,
} from './services/publicCatalogSync';
import { getCategoryFallbackImage } from './utils/productThumbnails';
import { isSvgFallbackImage } from './utils/imageCompress';
import { DEFAULT_APP_SETTINGS } from './utils/settings';

function findMatchingClient(list: Client[], clientId?: string, clientName?: string): Client | undefined {
  if (clientId) {
    const byId = list.find((c) => c.id === clientId);
    if (byId) return byId;
  }
  const normalized = (clientName || '').trim().toLowerCase();
  if (!normalized) return undefined;
  return list.find((c) => c.name.trim().toLowerCase() === normalized);
}

function findMatchingSupplier(list: Supplier[], supplierId?: string, supplierName?: string): Supplier | undefined {
  if (supplierId) {
    const byId = list.find((s) => s.id === supplierId);
    if (byId) return byId;
  }
  const normalized = (supplierName || '').trim().toLowerCase();
  if (!normalized) return undefined;
  return list.find(
    (s) =>
      s.name.trim().toLowerCase() === normalized ||
      (s.companyName || '').trim().toLowerCase() === normalized
  );
}

function migrateInitialProducts(savedProducts: Product[]): Product[] {
  const byId = new Map(initialProducts.map((p) => [p.id, p]));
  const updatedExisting = savedProducts.map((p) => {
    const seed = byId.get(p.id);
    const needsRealPhoto = !p.imageUrl || isSvgFallbackImage(p.imageUrl);
    return {
      ...p,
      imageUrl: needsRealPhoto
        ? seed?.imageUrl || getCategoryFallbackImage(p.category, p.brand || p.name)
        : p.imageUrl,
      specs: p.specs || seed?.specs,
      sku: p.sku || seed?.sku,
    };
  });
  const existingIds = new Set(updatedExisting.map((p) => p.id));
  const missingSeeds = initialProducts.filter((p) => !existingIds.has(p.id));
  return [...updatedExisting, ...missingSeeds];
}

export function checkActiveContractsBatteryWarranties(
  contracts: SavedContract[],
  catalog: ContractEquipmentItem[],
  withinDays = 30
): BatteryWarrantyAlert[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiringAlerts: BatteryWarrantyAlert[] = [];

  for (const sc of contracts) {
    if ((sc.state.contractStatus || 'active') !== 'active') continue;

    const info = computeBatteryWarrantyInfo(sc.state, catalog);
    if (!info) continue;

    const endMs = new Date(`${info.warrantyEndDate}T00:00:00`).getTime();
    if (Number.isNaN(endMs)) continue;

    const daysRemaining = Math.ceil((endMs - today.getTime()) / (1000 * 60 * 60 * 24));
    if (daysRemaining >= 0 && daysRemaining <= withinDays) {
      expiringAlerts.push({
        contractId: sc.id,
        contractNumber: sc.state.contractNumber,
        clientName: sc.state.clientName || 'عميل غير محدد',
        clientPhone: sc.state.clientPhone,
        batteryNames: info.batteryNames,
        batteryCount: info.batteryCount,
        batteryKwh: info.batteryKwh,
        warrantyYears: info.warrantyYears,
        warrantyLabel: info.warrantyLabel,
        warrantyStartDate: info.warrantyStartDate,
        warrantyEndDate: info.warrantyEndDate,
        daysRemaining,
        status: 'critical',
      });
    }
  }

  return expiringAlerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function checkActiveContractsExpiringSoon(
  contracts: SavedContract[],
  withinDays = 30
): ExpiringContractAlert[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const alerts: ExpiringContractAlert[] = [];

  for (const sc of contracts) {
    if ((sc.state.contractStatus || 'active') !== 'active') continue;

    const rawEndDate = (sc.state.expiryDate || sc.state.maintEnd || '').trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawEndDate);
    if (!match) continue;

    const endDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    endDate.setHours(0, 0, 0, 0);
    if (Number.isNaN(endDate.getTime())) continue;

    const daysRemaining = Math.round((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (daysRemaining >= 0 && daysRemaining <= withinDays) {
      alerts.push({
        contractId: sc.id,
        contractNumber: sc.state.contractNumber,
        contractType: sc.state.contractType,
        clientName: sc.state.clientName || 'عميل غير محدد',
        clientPhone: sc.state.clientPhone,
        expiryDate: rawEndDate,
        daysRemaining,
        contractTotal: sc.state.contractTotal || sc.state.annualMaintFee || 0,
        currency: sc.state.currency,
      });
    }
  }

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

function AppContent() {
  const { settings, updateSettings, settingsSyncError, clearSettingsSyncError } = useAppSettings();
  const {
    user,
    profile,
    isCloudActive,
    authReady,
  } = useAuth();
  const isAuthorizedMember = Boolean(
    isCloudActive &&
      profile &&
      (isBootstrapAdminEmail(profile.email) ||
        (profile.role !== 'pending' && profile.workspaceId === SHARED_WORKSPACE_ID))
  );
  const canSyncCloud = isAuthorizedMember;
  const seededWorkspaceRef = useRef<string | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [isCloudHydrating, setIsCloudHydrating] = useState(false);
  const [pendingWritesCount, setPendingWritesCount] = useState(0);
  const [isRetryingPendingWrites, setIsRetryingPendingWrites] = useState(false);
  const uidSuffix = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [contractsSubTab, setContractsSubTab] = useState<ContractsSubTab>('editor');
  const [salesSubTab, setSalesSubTab] = useState<SalesSubTab>('daily-sales');
  const [accountingSubTab, setAccountingSubTab] = useState<AccountingSubTab>('ledger');
  const [solarSubTab, setSolarSubTab] = useState<SolarSubTab>('systems');
  const [reportsSubTab, setReportsSubTab] = useState<ReportsSubTab>('reports');
  const [inventoryOnlyLowStock, setInventoryOnlyLowStock] = useState(false);
  const [navNonce, setNavNonce] = useState(0);

  const navigateToTab = (tab: ActiveTab | 'inventory-low-stock') => {
    setNavNonce((n) => n + 1);
    if (tab === 'inventory-low-stock') {
      setInventoryOnlyLowStock(true);
      setActiveTab('inventory');
    } else if (tab === 'inventory') {
      setInventoryOnlyLowStock(false);
      setActiveTab('inventory');
    } else if (tab === 'quote-builder') {
      setContractsSubTab('quotations');
      setActiveTab('contracts');
    } else if (tab === 'suppliers') {
      setActiveTab('suppliers');
    } else if (tab === 'contracts') {
      setContractsSubTab('editor');
      setActiveTab('contracts');
    } else if (tab === 'daily-sales') {
      setSalesSubTab('daily-sales');
      setActiveTab('sales');
    } else if (tab === 'checks') {
      setSalesSubTab('checks');
      setActiveTab('sales');
    } else if (tab === 'sales') {
      setSalesSubTab('invoices');
      setActiveTab('sales');
    } else if (tab === 'expenses') {
      setAccountingSubTab('expenses');
      setActiveTab('financials');
    } else if (tab === 'payroll') {
      setAccountingSubTab('payroll');
      setActiveTab('financials');
    } else if (tab === 'currencies') {
      setAccountingSubTab('currencies');
      setActiveTab('financials');
    } else if (tab === 'financials') {
      setAccountingSubTab('ledger');
      setActiveTab('financials');
    } else if (tab === 'calculator') {
      setSolarSubTab('calculator');
      setActiveTab('solar-systems');
    } else if (tab === 'solar-systems') {
      setSolarSubTab('systems');
      setActiveTab('solar-systems');
    } else if (tab === 'partners') {
      setReportsSubTab('partners');
      setActiveTab('reports');
    } else if (tab === 'reports') {
      setReportsSubTab('reports');
      setActiveTab('reports');
    } else {
      setActiveTab(tab);
    }
  };

  const currentTheme = settings.theme || 'light';
  const handleThemeChange = (theme: string) => {
    updateSettings({ theme });
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
  }, [currentTheme]);

  // Centralized Firestore-synced ERP states (zero browser LocalStorage/SessionStorage persistence)
  const [projects, setProjects] = useState<Project[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [solarSystems, setSolarSystems] = useState<SolarSystemPackage[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>(initialCurrencies);

  const normalizePartnerConsistency = (list: Partner[]): Partner[] => {
    const legacyAsymRoles = new Set([
      'شريك وإدارة هندسية',
      'شريك وإدارة مالية وتنفيذية',
      'شريك ومستثمر',
      'شريك',
      '',
    ]);
    const equalBase = list.length > 0 ? Math.floor((100 / list.length) * 100) / 100 : 50;
    const commonRole =
      list.find((p) => p.role && !legacyAsymRoles.has(p.role.trim()))?.role?.trim() || 'شريك وإدارة';

    return list.map((p, idx) => {
      const hasLegacyRole = !p.role || legacyAsymRoles.has(p.role.trim());
      const equalShare =
        idx === list.length - 1
          ? Number((100 - equalBase * (list.length - 1)).toFixed(2))
          : equalBase;
      return {
        ...p,
        role: hasLegacyRole ? commonRole : p.role,
        sharePercentage:
          list.length === 2 && (p.sharePercentage === 50 || hasLegacyRole)
            ? 50
            : hasLegacyRole
            ? equalShare
            : p.sharePercentage,
      };
    });
  };

  const [partners, setPartners] = useState<Partner[]>([]);
  const [partnerMovements, setPartnerMovements] = useState<PartnerMovement[]>([]);
  const [checks, setChecks] = useState<CheckRecord[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [payrolls, setPayrolls] = useState<TechnicianPayroll[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [dailySales, setDailySales] = useState<DailySale[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [contractCatalog, setContractCatalog] = useState<ContractEquipmentItem[]>([]);
  const [savedContracts, setSavedContracts] = useState<SavedContract[]>([]);
  const [dailyGoals, setDailyGoals] = useState<DailyGoal[]>([]);
  const [contractAttachments, setContractAttachments] = useState<ContractAttachment[]>([]);
  const [quotations, setQuotations] = useState<SavedQuotation[]>([]);
  const [wizardTemplates, setWizardTemplates] = useState<ContractWizardTemplate[]>([]);

  const suppliersDirectory = useMemo<ContractSupplierDirectoryItem[]>(() => {
    const base =
      Array.isArray(settings.suppliersDirectory) && settings.suppliersDirectory.length > 0
        ? settings.suppliersDirectory
        : DEFAULT_CONTRACT_SUPPLIERS;
    const byId = new Map(base.map((d) => [d.id, d]));
    suppliers.forEach((sup) => {
      byId.set(sup.id, {
        id: sup.id,
        name: sup.name,
        companyName: sup.companyName || sup.name,
        contactPerson: sup.contactPerson,
        phone: sup.phone,
        term: sup.paymentTerm || 'credit',
        days: sup.paymentDays ?? 30,
      });
    });
    return Array.from(byId.values());
  }, [settings.suppliersDirectory, suppliers]);

  const setSuppliersDirectory = (
    updater:
      | ContractSupplierDirectoryItem[]
      | ((prev: ContractSupplierDirectoryItem[]) => ContractSupplierDirectoryItem[])
  ) => {
    const nextDir = typeof updater === 'function' ? updater(suppliersDirectory) : updater;
    updateSettings({ suppliersDirectory: nextDir });
  };

  const syncUpsert = (col: ErpCollectionName, item: Record<string, any>) => {
    if (canSyncCloud && profile?.workspaceId) {
      void upsertErpDoc(col, profile.workspaceId, item).catch((err) => {
        setCloudSyncError(formatFirestoreErrorAr(err));
      });
    }
  };

  const syncDelete = (col: ErpCollectionName, id: string) => {
    if (canSyncCloud && profile?.workspaceId) {
      void deleteErpDoc(col, id).catch((err) => {
        setCloudSyncError(formatFirestoreErrorAr(err));
      });
    }
  };

  const clearLegacyBrowserStorage = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('rawafid_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      const ssKeys: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith('rawafid_')) {
          ssKeys.push(key);
        }
      }
      ssKeys.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // Ignore storage access restrictions
    }
  };

  const readLegacyJson = <T,>(key: string): T | null => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  };

  const migrateLegacyLocalStorageToCloud = async (
    seedMissingDefaults = false
  ): Promise<{ uploadedCount: number }> => {
    if (!canSyncCloud || !profile?.workspaceId) {
      return { uploadedCount: 0 };
    }
    const wsId = profile.workspaceId;
    let uploadedCount = 0;

    const legacyProjects = readLegacyJson<Project[]>('rawafid_projects');
    const legacyProducts = readLegacyJson<Product[]>('rawafid_products');
    const legacyClients = readLegacyJson<Client[]>('rawafid_clients');
    const legacySuppliers = readLegacyJson<Supplier[]>('rawafid_suppliers');
    const legacyInvoices = readLegacyJson<Invoice[]>('rawafid_invoices');
    const legacyDailySales = readLegacyJson<DailySale[]>('rawafid_daily_sales');
    const legacyExpenses = readLegacyJson<ExpenseRecord[]>('rawafid_expenses');
    const legacyChecks = readLegacyJson<CheckRecord[]>('rawafid_checks');
    const legacyPayrolls = readLegacyJson<TechnicianPayroll[]>('rawafid_payrolls');
    const legacyTickets = readLegacyJson<MaintenanceTicket[]>('rawafid_tickets');
    const legacySolar = readLegacyJson<SolarSystemPackage[]>('rawafid_solar_systems');
    const legacyCurrencies = readLegacyJson<Currency[]>('rawafid_currencies');
    const legacyPartners = readLegacyJson<Partner[]>('rawafid_partners');
    const legacyMovements = readLegacyJson<PartnerMovement[]>('rawafid_partner_movements_v1');
    const legacyJournals = readLegacyJson<JournalEntry[]>('rawafid_journal');
    const legacyContracts = readLegacyJson<SavedContract[]>('rawafid_saved_contracts_v1');
    const legacyCatalog = readLegacyJson<ContractEquipmentItem[]>('rawafid_catalog_v3');
    const legacyAttachments = readLegacyJson<ContractAttachment[]>('rawafid_contract_attachments_v1');
    const legacyGoals = readLegacyJson<DailyGoal[]>('rawafid_daily_goals_v1');
    const legacyQuotations = readLegacyJson<SavedQuotation[]>('rawafid_quotations_v1');
    const legacyTemplates = readLegacyJson<ContractWizardTemplate[]>('rawafid_wizard_templates_v1');
    const legacySettings = readLegacyJson<Partial<typeof settings>>('rawafid_app_settings_v1');
    const legacyTheme = (() => {
      try {
        return window.localStorage.getItem('rawafid_theme');
      } catch {
        return null;
      }
    })();
    const legacyLogo = (() => {
      try {
        return window.localStorage.getItem('rawafid_logo_v1');
      } catch {
        return null;
      }
    })();
    const legacyDir = readLegacyJson<ContractSupplierDirectoryItem[]>('rawafid_suppliers_v1');
    const legacyWaTemplates = readLegacyJson<any[]>('rawafid_wa_custom_templates_v1');
    const legacyAlertDays = readLegacyJson<number>('rawafid_contract_alert_window_v1');
    const legacyWaSchedule = readLegacyJson<any>('rawafid_wa_schedule_config_v1');
    const legacyWaLogs = readLegacyJson<any>('rawafid_wa_reminder_logs_v1');
    const legacyReadAlerts = readLegacyJson<string[]>('rawafid_read_notifications');
    const legacyDismissedAlerts = readLegacyJson<string[]>('rawafid_dismissed_notifications');

    const pushIfAny = async (col: ErpCollectionName, list: Record<string, any>[] | null) => {
      if (Array.isArray(list) && list.length > 0) {
        uploadedCount += await pushCollectionDataset(col, wsId, list);
      }
    };

    const seedProductIds = new Set(initialProducts.map((p) => p.id));
    const seedSupplierIds = new Set(initialSuppliers.map((s) => s.id));
    const seedSolarIds = new Set(initialSolarSystems.map((s) => s.id));
    const seedCurrencyCodes = new Set(initialCurrencies.map((c) => c.code));
    const seedPartnerIds = new Set(initialPartners.map((p) => p.id));
    const seedCatalogIds = new Set(DEFAULT_CONTRACT_CATALOG.map((c) => c.id));

    await pushIfAny('projects', legacyProjects);
    if (Array.isArray(legacyProducts) && legacyProducts.length > 0) {
      const itemsToPush = seedMissingDefaults
        ? migrateInitialProducts(legacyProducts)
        : legacyProducts.filter((p) => !seedProductIds.has(p.id));
      await pushIfAny('products', itemsToPush);
    } else if (seedMissingDefaults) {
      await pushIfAny('products', initialProducts);
    }

    await pushIfAny('clients', legacyClients);

    if (Array.isArray(legacySuppliers) && legacySuppliers.length > 0) {
      const itemsToPush = seedMissingDefaults
        ? legacySuppliers
        : legacySuppliers.filter((s) => !seedSupplierIds.has(s.id));
      await pushIfAny('suppliers', itemsToPush);
    } else if (seedMissingDefaults) {
      await pushIfAny('suppliers', initialSuppliers);
    }

    await pushIfAny('invoices', legacyInvoices);
    await pushIfAny('dailySales', legacyDailySales);
    await pushIfAny('expenses', legacyExpenses);
    await pushIfAny('checks', legacyChecks);
    await pushIfAny('payrolls', legacyPayrolls);
    await pushIfAny('tickets', legacyTickets);

    if (Array.isArray(legacySolar) && legacySolar.length > 0) {
      await pushIfAny('solarSystems', seedMissingDefaults ? legacySolar : legacySolar.filter((s) => !seedSolarIds.has(s.id)));
    } else if (seedMissingDefaults) {
      await pushIfAny('solarSystems', initialSolarSystems);
    }

    if (Array.isArray(legacyCurrencies) && legacyCurrencies.length > 0) {
      const mapped = (seedMissingDefaults ? legacyCurrencies : legacyCurrencies.filter((c) => !seedCurrencyCodes.has(c.code))).map(
        (c) => ({ ...c, id: c.code })
      );
      await pushIfAny('currencies', mapped);
    } else if (seedMissingDefaults) {
      await pushIfAny('currencies', initialCurrencies.map((c) => ({ ...c, id: c.code })));
    }

    if (Array.isArray(legacyPartners) && legacyPartners.length > 0) {
      await pushIfAny('partners', seedMissingDefaults ? legacyPartners : legacyPartners.filter((p) => !seedPartnerIds.has(p.id)));
    } else if (seedMissingDefaults) {
      await pushIfAny('partners', initialPartners);
    }

    await pushIfAny('partnerMovements', legacyMovements);
    await pushIfAny('journalEntries', legacyJournals);
    await pushIfAny('savedContracts', legacyContracts);

    if (Array.isArray(legacyCatalog) && legacyCatalog.length > 0) {
      await pushIfAny('contractCatalog', seedMissingDefaults ? legacyCatalog : legacyCatalog.filter((c) => !seedCatalogIds.has(c.id)));
    } else if (seedMissingDefaults) {
      await pushIfAny('contractCatalog', DEFAULT_CONTRACT_CATALOG);
    }

    await pushIfAny('contractAttachments', legacyAttachments);
    await pushIfAny('dailyGoals', legacyGoals);
    await pushIfAny('quotations', legacyQuotations);
    await pushIfAny('wizardTemplates', legacyTemplates);

    const hasLegacySettingsPatch = Boolean(
      legacySettings ||
        legacyTheme ||
        legacyLogo ||
        legacyDir ||
        legacyWaTemplates ||
        legacyAlertDays ||
        legacyWaSchedule ||
        legacyWaLogs ||
        legacyReadAlerts ||
        legacyDismissedAlerts
    );

    if (seedMissingDefaults || hasLegacySettingsPatch) {
      const mergedSettings = {
        ...DEFAULT_APP_SETTINGS,
        ...settings,
        ...(legacySettings || {}),
        ...(legacyTheme ? { theme: legacyTheme } : {}),
        ...(legacyLogo && legacyLogo.length <= 190000 ? { logoDataUrl: legacyLogo } : {}),
        ...(Array.isArray(legacyDir) && legacyDir.length > 0 ? { suppliersDirectory: legacyDir } : {}),
        ...(Array.isArray(legacyWaTemplates) && legacyWaTemplates.length > 0 ? { customWaTemplates: legacyWaTemplates } : {}),
        ...(typeof legacyAlertDays === 'number' && legacyAlertDays > 0 ? { expiryAlertWindowDays: legacyAlertDays } : {}),
        ...(legacyWaSchedule ? { waScheduleConfig: legacyWaSchedule } : {}),
        ...(legacyWaLogs ? { waReminderLogs: legacyWaLogs } : {}),
        ...(Array.isArray(legacyReadAlerts) ? { readAlertIds: legacyReadAlerts.slice(-500) } : {}),
        ...(Array.isArray(legacyDismissedAlerts) ? { dismissedAlertIds: legacyDismissedAlerts.slice(-500) } : {}),
      };
      await saveWorkspaceSettings(wsId, mergedSettings);
      uploadedCount += 1;
    }

    clearLegacyBrowserStorage();
    return { uploadedCount };
  };

  const refreshPendingWritesCount = async (targetUid?: string) => {
    const uid = targetUid || profile?.uid;
    if (!uid) {
      setPendingWritesCount(0);
      return;
    }
    try {
      const pending = await listPendingFirestoreWrites(uid);
      setPendingWritesCount(pending.length);
    } catch {
      // Ignore IndexedDB unavailability
    }
  };

  const handleRetryPendingWrites = async () => {
    if (!canSyncCloud || !profile?.uid) {
      return { attempted: 0, succeeded: 0, failed: 0, remaining: 0 };
    }
    setIsRetryingPendingWrites(true);
    try {
      const result = await retryPendingFirestoreWrites(profile.uid);
      setPendingWritesCount(result.remaining);
      if (result.remaining === 0) {
        setCloudSyncError(null);
      }
      return result;
    } finally {
      setIsRetryingPendingWrites(false);
    }
  };

  const handleRestoreBackupSnapshot = async (
    snapshot: Record<string, any>,
    options?: { mode?: 'merge' | 'replace' }
  ): Promise<void> => {
    const mode = options?.mode ?? 'merge';

    const parseSnapField = <T,>(directKey: string, legacyKey: string): T | null => {
      if (Array.isArray(snapshot[directKey])) return snapshot[directKey] as T;
      const legacyContainer =
        snapshot.localStorageSnapshot && typeof snapshot.localStorageSnapshot === 'object'
          ? snapshot.localStorageSnapshot
          : snapshot;
      if (legacyContainer && Array.isArray(legacyContainer[legacyKey])) {
        return legacyContainer[legacyKey] as T;
      }
      return null;
    };

    const mergeCollections = <T extends Record<string, any>>(
      currentList: T[],
      incomingList: T[] | null,
      keySelector: (item: T) => string = (item) => String(item.id || '')
    ): { merged: T[] | null; toPush: T[] } => {
      if (!incomingList) return { merged: null, toPush: [] };
      if (mode === 'replace') return { merged: incomingList, toPush: incomingList };

      const byKey = new Map<string, T>();
      currentList.forEach((item) => {
        const key = keySelector(item);
        if (key) byKey.set(key, item);
      });

      const addedOrNewer: T[] = [];
      const extraWithoutKey: T[] = [];

      incomingList.forEach((item) => {
        const key = keySelector(item);
        if (!key) {
          extraWithoutKey.push(item);
          addedOrNewer.push(item);
          return;
        }
        const existing = byKey.get(key);
        if (!existing) {
          byKey.set(key, item);
          addedOrNewer.push(item);
        } else {
          const existingTs = String(existing.updatedAt || existing.uploadedAt || '');
          const incomingTs = String(item.updatedAt || item.uploadedAt || '');
          if (incomingTs && (!existingTs || incomingTs > existingTs)) {
            byKey.set(key, item);
            addedOrNewer.push(item);
          }
        }
      });

      return {
        merged: [...Array.from(byKey.values()), ...extraWithoutKey],
        toPush: addedOrNewer,
      };
    };

    const mProjects = mergeCollections(projects, parseSnapField<Project[]>('projects', 'rawafid_projects'));
    const mClients = mergeCollections(clients, parseSnapField<Client[]>('clients', 'rawafid_clients'));
    const mSuppliers = mergeCollections(suppliers, parseSnapField<Supplier[]>('suppliers', 'rawafid_suppliers'));
    const mJournals = mergeCollections(journalEntries, parseSnapField<JournalEntry[]>('ledgerEntries', 'rawafid_journal'));
    const mProducts = mergeCollections(products, parseSnapField<Product[]>('products', 'rawafid_products'));
    const mInvoices = mergeCollections(invoices, parseSnapField<Invoice[]>('invoices', 'rawafid_invoices'));
    const mDailySales = mergeCollections(dailySales, parseSnapField<DailySale[]>('dailySales', 'rawafid_daily_sales'));
    const mExpenses = mergeCollections(expenses, parseSnapField<ExpenseRecord[]>('expenses', 'rawafid_expenses'));
    const mChecks = mergeCollections(checks, parseSnapField<CheckRecord[]>('checks', 'rawafid_checks'));
    const mPayrolls = mergeCollections(payrolls, parseSnapField<TechnicianPayroll[]>('payrolls', 'rawafid_payrolls'));
    const mTickets = mergeCollections(tickets, parseSnapField<MaintenanceTicket[]>('tickets', 'rawafid_tickets'));
    const mSolar = mergeCollections(solarSystems, parseSnapField<SolarSystemPackage[]>('solarSystems', 'rawafid_solar_systems'));
    const mCurrencies = mergeCollections(
      currencies,
      parseSnapField<Currency[]>('currencies', 'rawafid_currencies'),
      (c) => String(c.code || (c as any).id || '')
    );
    const mPartners = mergeCollections(partners, parseSnapField<Partner[]>('partners', 'rawafid_partners'));
    const mMovements = mergeCollections(partnerMovements, parseSnapField<PartnerMovement[]>('partnerMovements', 'rawafid_partner_movements_v1'));
    const mContracts = mergeCollections(savedContracts, parseSnapField<SavedContract[]>('savedContracts', 'rawafid_saved_contracts_v1'));
    const mCatalog = mergeCollections(contractCatalog, parseSnapField<ContractEquipmentItem[]>('contractCatalog', 'rawafid_catalog_v3'));
    const mAttachments = mergeCollections(contractAttachments, parseSnapField<ContractAttachment[]>('contractAttachments', 'rawafid_contract_attachments_v1'));
    const mGoals = mergeCollections(dailyGoals, parseSnapField<DailyGoal[]>('dailyGoals', 'rawafid_daily_goals_v1'));
    const mQuotations = mergeCollections(quotations, parseSnapField<SavedQuotation[]>('quotations', 'rawafid_quotations_v1'));
    const mTemplates = mergeCollections(wizardTemplates, parseSnapField<ContractWizardTemplate[]>('wizardTemplates', 'rawafid_wizard_templates_v1'));
    const nextDir = parseSnapField<ContractSupplierDirectoryItem[]>('suppliersDirectory', 'rawafid_suppliers_v1');

    if (mProjects.merged) setProjects(mProjects.merged);
    if (mClients.merged) setClients(mClients.merged);
    if (mSuppliers.merged) setSuppliers(mSuppliers.merged);
    if (mJournals.merged) setJournalEntries(mJournals.merged);
    if (mProducts.merged) setProducts(mProducts.merged);
    if (mInvoices.merged) setInvoices(mInvoices.merged);
    if (mDailySales.merged) setDailySales(mDailySales.merged);
    if (mExpenses.merged) setExpenses(mExpenses.merged);
    if (mChecks.merged) setChecks(mChecks.merged);
    if (mPayrolls.merged) setPayrolls(mPayrolls.merged);
    if (mTickets.merged) setTickets(mTickets.merged);
    if (mSolar.merged) setSolarSystems(mSolar.merged);
    if (mCurrencies.merged) setCurrencies(mCurrencies.merged);
    if (mPartners.merged) setPartners(mPartners.merged);
    if (mMovements.merged) setPartnerMovements(mMovements.merged);
    if (mContracts.merged) setSavedContracts(mContracts.merged);
    if (mCatalog.merged) setContractCatalog(mCatalog.merged);
    if (mAttachments.merged) setContractAttachments(mAttachments.merged);
    if (mGoals.merged) setDailyGoals(mGoals.merged);
    if (mQuotations.merged) setQuotations(mQuotations.merged);
    if (mTemplates.merged) setWizardTemplates(mTemplates.merged);

    const incomingSettingsPatch: Partial<typeof settings> = {
      ...(snapshot.settings && typeof snapshot.settings === 'object' ? snapshot.settings : {}),
      ...(nextDir ? { suppliersDirectory: nextDir } : {}),
    };
    const settingsPatch: Partial<typeof settings> =
      mode === 'replace'
        ? incomingSettingsPatch
        : {
            ...incomingSettingsPatch,
            // In merge mode keep current company branding/settings intact unless missing
            companyNameAr: settings.companyNameAr || incomingSettingsPatch.companyNameAr,
            logoDataUrl: settings.logoDataUrl || incomingSettingsPatch.logoDataUrl,
            suppliersDirectory:
              settings.suppliersDirectory && settings.suppliersDirectory.length > 0
                ? settings.suppliersDirectory
                : incomingSettingsPatch.suppliersDirectory,
          };
    if (Object.keys(settingsPatch).length > 0) {
      updateSettings(settingsPatch);
    }

    if (canSyncCloud && profile?.workspaceId) {
      const wsId = profile.workspaceId;
      try {
        if (mProjects.toPush.length > 0) await pushCollectionDataset('projects', wsId, mProjects.toPush);
        if (mClients.toPush.length > 0) await pushCollectionDataset('clients', wsId, mClients.toPush);
        if (mSuppliers.toPush.length > 0) await pushCollectionDataset('suppliers', wsId, mSuppliers.toPush);
        if (mJournals.toPush.length > 0) await pushCollectionDataset('journalEntries', wsId, mJournals.toPush);
        if (mProducts.toPush.length > 0) await pushCollectionDataset('products', wsId, mProducts.toPush);
        if (mInvoices.toPush.length > 0) await pushCollectionDataset('invoices', wsId, mInvoices.toPush);
        if (mDailySales.toPush.length > 0) await pushCollectionDataset('dailySales', wsId, mDailySales.toPush);
        if (mExpenses.toPush.length > 0) await pushCollectionDataset('expenses', wsId, mExpenses.toPush);
        if (mChecks.toPush.length > 0) await pushCollectionDataset('checks', wsId, mChecks.toPush);
        if (mPayrolls.toPush.length > 0) await pushCollectionDataset('payrolls', wsId, mPayrolls.toPush);
        if (mTickets.toPush.length > 0) await pushCollectionDataset('tickets', wsId, mTickets.toPush);
        if (mSolar.toPush.length > 0) await pushCollectionDataset('solarSystems', wsId, mSolar.toPush);
        if (mCurrencies.toPush.length > 0) {
          await pushCollectionDataset(
            'currencies',
            wsId,
            mCurrencies.toPush.map((c) => ({ ...c, id: c.code }))
          );
        }
        if (mPartners.toPush.length > 0) await pushCollectionDataset('partners', wsId, mPartners.toPush);
        if (mMovements.toPush.length > 0) await pushCollectionDataset('partnerMovements', wsId, mMovements.toPush);
        if (mContracts.toPush.length > 0) await pushCollectionDataset('savedContracts', wsId, mContracts.toPush);
        if (mCatalog.toPush.length > 0) await pushCollectionDataset('contractCatalog', wsId, mCatalog.toPush);
        if (mAttachments.toPush.length > 0) await pushCollectionDataset('contractAttachments', wsId, mAttachments.toPush);
        if (mGoals.toPush.length > 0) await pushCollectionDataset('dailyGoals', wsId, mGoals.toPush);
        if (mQuotations.toPush.length > 0) await pushCollectionDataset('quotations', wsId, mQuotations.toPush);
        if (mTemplates.toPush.length > 0) await pushCollectionDataset('wizardTemplates', wsId, mTemplates.toPush);
        if (Object.keys(settingsPatch).length > 0) {
          await saveWorkspaceSettings(wsId, { ...settings, ...settingsPatch });
        }
      } catch (err) {
        setCloudSyncError(formatFirestoreErrorAr(err));
        throw err;
      }
    }
  };

  const handleSaveContract = (saved: SavedContract) => {
    setSavedContracts((prev) => {
      const next = [saved, ...prev.filter((x) => x.id !== saved.id)];
      return next.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    });
    syncUpsert('savedContracts', saved);
  };

  const handleDeleteSavedContract = (id: string) => {
    setSavedContracts((prev) => prev.filter((x) => x.id !== id));
    syncDelete('savedContracts', id);
  };

  const handleAddContractAttachment = (att: ContractAttachment) => {
    setContractAttachments((prev) => [att, ...prev.filter((x) => x.id !== att.id)]);
    syncUpsert('contractAttachments', att);
  };

  const handleDeleteContractAttachment = (id: string) => {
    setContractAttachments((prev) => prev.filter((x) => x.id !== id));
    syncDelete('contractAttachments', id);
  };

  const handleSaveQuotation = (q: SavedQuotation) => {
    setQuotations((prev) => {
      const idx = prev.findIndex((x) => x.id === q.id);
      const next = idx >= 0 ? prev.map((x) => (x.id === q.id ? q : x)) : [q, ...prev];
      return [...next].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    });
    syncUpsert('quotations', q);
  };

  const handleDeleteQuotation = (id: string) => {
    setQuotations((prev) => prev.filter((x) => x.id !== id));
    syncDelete('quotations', id);
  };

  const handleSaveWizardTemplate = (tpl: ContractWizardTemplate) => {
    setWizardTemplates((prev) => [tpl, ...prev.filter((x) => x.id !== tpl.id)]);
    syncUpsert('wizardTemplates', tpl);
  };

  const handleDeleteWizardTemplate = (id: string) => {
    setWizardTemplates((prev) => prev.filter((x) => x.id !== id));
    syncDelete('wizardTemplates', id);
  };

  // Real-Time Firestore Workspace Subscriptions + One-Time Legacy Migration & Safe First-Time Seeding
  useEffect(() => {
    if (!canSyncCloud || !profile?.workspaceId) return;
    const wsId = profile.workspaceId;
    let active = true;
    setIsCloudHydrating(true);
    setCloudSyncError(null);

    const onSubError = (err: unknown) => {
      if (!active) return;
      setCloudSyncError(formatFirestoreErrorAr(err));
    };

    const bootstrapWorkspace = async () => {
      try {
        const [isInitialized, hasProducts] = await Promise.all([
          checkWorkspaceInitialized(wsId),
          checkWorkspaceHasData(wsId),
        ]);
        if (!active) return;
        const seedKey = `${profile.uid}:${wsId}`;
        if (seededWorkspaceRef.current !== seedKey) {
          seededWorkspaceRef.current = seedKey;
          const shouldSeedDefaults = !isInitialized && !hasProducts;
          await migrateLegacyLocalStorageToCloud(shouldSeedDefaults);
        } else {
          clearLegacyBrowserStorage();
        }
      } catch (err) {
        if (active) {
          setCloudSyncError(formatFirestoreErrorAr(err));
        }
      } finally {
        if (active) {
          setIsCloudHydrating(false);
        }
      }
    };
    void bootstrapWorkspace();

    const upgradedSeedIds = new Set<string>();

    const unsubscribers = [
      subscribeWorkspaceCollection<Project>('projects', wsId, (items) => active && setProjects(items), onSubError),
      subscribeWorkspaceCollection<Product>(
        'products',
        wsId,
        (items) => {
          if (!active) return;
          const seedById = new Map(initialProducts.map((sp) => [sp.id, sp]));
          const pendingSeedUpgrades: Product[] = [];
          const normalized = items.map((p) => {
            const seed = seedById.get(p.id);
            const hasSvgOrEmpty = !p.imageUrl || isSvgFallbackImage(p.imageUrl);
            const upgradedUrl = hasSvgOrEmpty
              ? seed?.imageUrl || getCategoryFallbackImage(p.category, p.brand || p.name)
              : p.imageUrl;
            const nextProd = {
              ...p,
              imageUrl: upgradedUrl,
            };
            if (
              hasSvgOrEmpty &&
              seed?.imageUrl &&
              !isSvgFallbackImage(seed.imageUrl) &&
              !upgradedSeedIds.has(p.id)
            ) {
              upgradedSeedIds.add(p.id);
              pendingSeedUpgrades.push(nextProd);
            }
            return nextProd;
          });
          setProducts(normalized);
          if (pendingSeedUpgrades.length > 0) {
            pendingSeedUpgrades.forEach((prod) => {
              void upsertErpDoc('products', wsId, prod).catch(() => {});
            });
          }
        },
        onSubError
      ),
      subscribeWorkspaceCollection<Client>('clients', wsId, (items) => active && setClients(items), onSubError),
      subscribeWorkspaceCollection<Supplier>('suppliers', wsId, (items) => active && setSuppliers(items), onSubError),
      subscribeWorkspaceCollection<Invoice>('invoices', wsId, (items) => active && setInvoices(items), onSubError),
      subscribeWorkspaceCollection<DailySale>('dailySales', wsId, (items) => active && setDailySales(items), onSubError),
      subscribeWorkspaceCollection<ExpenseRecord>('expenses', wsId, (items) => active && setExpenses(items), onSubError),
      subscribeWorkspaceCollection<CheckRecord>('checks', wsId, (items) => active && setChecks(items), onSubError),
      subscribeWorkspaceCollection<TechnicianPayroll>('payrolls', wsId, (items) => active && setPayrolls(items), onSubError),
      subscribeWorkspaceCollection<MaintenanceTicket>('tickets', wsId, (items) => active && setTickets(items), onSubError),
      subscribeWorkspaceCollection<SolarSystemPackage>('solarSystems', wsId, (items) => active && setSolarSystems(items), onSubError),
      subscribeWorkspaceCollection<Currency>('currencies', wsId, (items) => {
        if (!active) return;
        setCurrencies(items.length > 0 ? items : initialCurrencies);
      }, onSubError),
      subscribeWorkspaceCollection<Partner>('partners', wsId, (items) => {
        if (!active) return;
        setPartners(normalizePartnerConsistency(items));
      }, onSubError),
      subscribeWorkspaceCollection<PartnerMovement>('partnerMovements', wsId, (items) => active && setPartnerMovements(items), onSubError),
      subscribeWorkspaceCollection<JournalEntry>('journalEntries', wsId, (items) => active && setJournalEntries(items), onSubError),
      subscribeWorkspaceCollection<ContractEquipmentItem>('contractCatalog', wsId, (items) => active && setContractCatalog(items), onSubError),
      subscribeWorkspaceCollection<SavedContract>(
        'savedContracts',
        wsId,
        (items) => {
          if (!active) return;
          setSavedContracts([...items].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')));
        },
        onSubError
      ),
      subscribeWorkspaceCollection<ContractAttachment>(
        'contractAttachments',
        wsId,
        (items) => {
          if (!active) return;
          setContractAttachments([...items].sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || '')));
        },
        onSubError
      ),
      subscribeWorkspaceCollection<DailyGoal>('dailyGoals', wsId, (items) => active && setDailyGoals(items), onSubError),
      subscribeWorkspaceCollection<SavedQuotation>(
        'quotations',
        wsId,
        (items) => {
          if (!active) return;
          setQuotations([...items].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')));
        },
        onSubError
      ),
      subscribeWorkspaceCollection<ContractWizardTemplate>('wizardTemplates', wsId, (items) => active && setWizardTemplates(items), onSubError),
    ];

    return () => {
      active = false;
      unsubscribers.forEach((unsub) => unsub());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSyncCloud, profile?.workspaceId, profile?.uid]);

  // Auto-flush any locally queued Firestore writes on sign-in, queue update, or reconnect
  useEffect(() => {
    if (!canSyncCloud || !profile?.uid) {
      setPendingWritesCount(0);
      return;
    }
    const uid = profile.uid;
    void refreshPendingWritesCount(uid);
    void retryPendingFirestoreWrites(uid)
      .then((res) => {
        setPendingWritesCount(res.remaining);
      })
      .catch(() => {});

    const onPendingChanged = () => {
      void refreshPendingWritesCount(uid);
    };
    const onOnline = () => {
      void retryPendingFirestoreWrites(uid)
        .then((res) => {
          setPendingWritesCount(res.remaining);
          if (res.remaining === 0) setCloudSyncError(null);
        })
        .catch(() => {});
    };

    window.addEventListener(PENDING_FIRESTORE_WRITES_EVENT, onPendingChanged);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener(PENDING_FIRESTORE_WRITES_EVENT, onPendingChanged);
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSyncCloud, profile?.uid]);

  // Silent Zero-PII Public Website Projection Sync (any admin dashboard edit auto-updates public site)
  useEffect(() => {
    if (!isAuthorizedMember || !canSyncCloud || isCloudHydrating) return;
    if (profile?.workspaceId !== SHARED_WORKSPACE_ID) return;
    if (products.length === 0 && solarSystems.length === 0 && projects.length === 0) return;

    const timer = window.setTimeout(() => {
      const snapshot = buildPublicShowcaseSnapshot({
        workspaceId: SHARED_WORKSPACE_ID,
        settings,
        products,
        solarSystems,
        projects,
      });
      void publishPublicShowcase(snapshot, settings.publicSiteConfig?.inquiryEmails);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [
    isAuthorizedMember,
    canSyncCloud,
    isCloudHydrating,
    profile?.workspaceId,
    settings,
    products,
    solarSystems,
    projects,
  ]);

  // Helper: Deduct project BOM materials from warehouse stock & post COGS journal entry
  const applyProjectStockDeduction = (
    currentProducts: Product[],
    materials: ProjectMaterial[],
    projectName: string,
    date: string
  ): {
    nextProducts: Product[];
    changedProducts: Product[];
    cogsJournal: JournalEntry | null;
  } => {
    if (!materials || materials.length === 0) {
      return { nextProducts: currentProducts, changedProducts: [], cogsJournal: null };
    }
    const qtyByProductId = new Map<string, number>();
    let totalCost = 0;

    for (const mat of materials) {
      const prod = currentProducts.find((p) => p.id === mat.productId);
      const unitCost = prod?.costPrice ?? mat.unitCost ?? 0;
      totalCost += unitCost * mat.quantity;
      if (prod) {
        qtyByProductId.set(prod.id, (qtyByProductId.get(prod.id) || 0) + mat.quantity);
      }
    }

    const changedProducts: Product[] = [];
    const nextProducts = currentProducts.map((p) => {
      const deductQty = qtyByProductId.get(p.id);
      if (!deductQty) return p;
      const updated = { ...p, stockQty: Math.max(0, p.stockQty - deductQty) };
      changedProducts.push(updated);
      return updated;
    });

    const roundedCost = Number(totalCost.toFixed(2));
    const cogsJournal: JournalEntry | null =
      roundedCost > 0
        ? {
            id: `je-cogs-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            date,
            description: `صرف مواد من المستودع وتكلفة مشروع: ${projectName}`,
            debitAccount: 'تكلفة المشاريع والبضاعة المباعة (5200)',
            creditAccount: 'مخزون المستودع (1310)',
            amount: roundedCost,
          }
        : null;

    return { nextProducts, changedProducts, cogsJournal };
  };

  // Handlers
  const handleAddProject = (newProj: Project) => {
    let finalProj = newProj;
    if ((newProj.status === 'active' || newProj.status === 'installed') && !newProj.stockDeducted && newProj.materials.length > 0) {
      const { nextProducts, changedProducts, cogsJournal } = applyProjectStockDeduction(
        products,
        newProj.materials,
        newProj.projectName,
        newProj.startDate
      );
      if (changedProducts.length > 0) {
        setProducts(nextProducts);
        changedProducts.forEach((p) => syncUpsert('products', p));
      }
      if (cogsJournal) {
        setJournalEntries((prev) => [cogsJournal, ...prev]);
        syncUpsert('journalEntries', cogsJournal);
      }
      finalProj = {
        ...newProj,
        stockDeducted: true,
        ...(cogsJournal ? { cogsJournalId: cogsJournal.id } : {}),
      };
    }

    setProjects((prev) => [finalProj, ...prev]);
    syncUpsert('projects', finalProj);
  };

  const handleUpdateProjectStatus = (projId: string, status: ProjectStatus) => {
    const proj = projects.find((p) => p.id === projId);
    if (!proj) return;

    let updatedProj: Project = { ...proj, status };
    if ((status === 'active' || status === 'installed') && !proj.stockDeducted && proj.materials.length > 0) {
      const todayIso = new Date().toISOString().split('T')[0];
      const { nextProducts, changedProducts, cogsJournal } = applyProjectStockDeduction(
        products,
        proj.materials,
        proj.projectName,
        todayIso
      );
      if (changedProducts.length > 0) {
        setProducts(nextProducts);
        changedProducts.forEach((p) => syncUpsert('products', p));
      }
      if (cogsJournal) {
        setJournalEntries((prev) => [cogsJournal, ...prev]);
        syncUpsert('journalEntries', cogsJournal);
      }
      updatedProj = {
        ...updatedProj,
        stockDeducted: true,
        ...(cogsJournal ? { cogsJournalId: cogsJournal.id } : {}),
      };
    }

    setProjects((prev) => prev.map((p) => (p.id === projId ? updatedProj : p)));
    syncUpsert('projects', updatedProj);
  };

  const handleUpdateProject = (updatedProj: Project) => {
    setProjects((prev) => prev.map((p) => (p.id === updatedProj.id ? updatedProj : p)));
    syncUpsert('projects', updatedProj);
  };

  const handleDeleteProject = (projId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projId));
    syncDelete('projects', projId);
  };

  const handleToggleMilestoneStatus = (projId: string, milestoneId: string) => {
    const proj = projects.find((p) => p.id === projId);
    const ms = proj?.milestones.find((m) => m.id === milestoneId);
    if (!proj || !ms) return;

    const nextStatus: 'paid' | 'pending' = ms.status === 'paid' ? 'pending' : 'paid';
    const updatedProj: Project = {
      ...proj,
      milestones: proj.milestones.map((m) => (m.id === milestoneId ? { ...m, status: nextStatus } : m)),
    };
    setProjects((prev) => prev.map((p) => (p.id === projId ? updatedProj : p)));
    syncUpsert('projects', updatedProj);

    const matchedClient = findMatchingClient(clients, proj.clientId, proj.clientName);
    if (matchedClient) {
      const delta = nextStatus === 'paid' ? -ms.amount : ms.amount;
      const updatedClient = {
        ...matchedClient,
        balance: Number((matchedClient.balance + delta).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    const accountLabel =
      ms.paymentMethod === 'bank_transfer'
        ? 'الحساب البنكي (1120)'
        : ms.paymentMethod === 'check'
          ? 'أوراق القبض - شيكات واردة (1130)'
          : 'الصندوق الرئيسي (1110)';
    const todayIso = new Date().toISOString().split('T')[0];

    const je: JournalEntry = {
      id: `je-ms-${Date.now()}`,
      date: todayIso,
      description:
        nextStatus === 'paid'
          ? `تحصيل دفعة مشروع "${proj.projectName}" (${ms.title}) من ${proj.clientName}`
          : `عكس تحصيل دفعة مشروع "${proj.projectName}" (${ms.title}) للعميل ${proj.clientName}`,
      debitAccount: nextStatus === 'paid' ? accountLabel : 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: nextStatus === 'paid' ? 'حساب العملاء - ذمم مدينة (1210)' : accountLabel,
      amount: ms.amount,
    };
    setJournalEntries((prev) => [je, ...prev]);
    syncUpsert('journalEntries', je);
  };

  const handleAddProduct = (newProd: Product) => {
    const withImage: Product = {
      ...newProd,
      imageUrl: newProd.imageUrl || getCategoryFallbackImage(newProd.category, newProd.brand || newProd.name),
    };
    setProducts((prev) => [withImage, ...prev]);
    syncUpsert('products', withImage);
  };

  const handleUpdateProduct = (updatedProd: Product) => {
    setProducts((prev) => prev.map((p) => (p.id === updatedProd.id ? updatedProd : p)));
    syncUpsert('products', updatedProd);
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    syncDelete('products', productId);
  };

  const handleUpdateStock = (productId: string, newQty: number) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const updated = { ...target, stockQty: newQty };
    setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
    syncUpsert('products', updated);
  };

  const handleUpdateSerials = (productId: string, serialNumbers: string[]) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const updated = { ...target, serialNumbers };
    setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
    syncUpsert('products', updated);
  };

  const handleReseedMissingProducts = (): number => {
    const existingIds = new Set(products.map((p) => p.id));
    const missing = initialProducts.filter((p) => !existingIds.has(p.id));
    const migrated = migrateInitialProducts(products);
    setProducts(migrated);
    const prevImgById = new Map(products.map((p) => [p.id, p.imageUrl]));
    migrated.forEach((p) => {
      if (!existingIds.has(p.id) || prevImgById.get(p.id) !== p.imageUrl) {
        syncUpsert('products', p);
      }
    });
    return missing.length;
  };

  const handleAddSolarSystem = (sys: SolarSystemPackage) => {
    setSolarSystems((prev) => [...prev, sys]);
    syncUpsert('solarSystems', sys);
  };

  const handleUpdateSolarSystem = (sys: SolarSystemPackage) => {
    setSolarSystems((prev) => prev.map((s) => (s.id === sys.id ? sys : s)));
    syncUpsert('solarSystems', sys);
  };

  const handleDeleteSolarSystem = (sysId: string) => {
    setSolarSystems((prev) => prev.filter((s) => s.id !== sysId));
    syncDelete('solarSystems', sysId);
  };

  const handleAddCurrency = (cur: Currency) => {
    setCurrencies((prev) => [...prev, cur]);
    syncUpsert('currencies', { ...cur, id: cur.code });
  };

  const handleUpdateCurrency = (cur: Currency) => {
    setCurrencies((prev) => prev.map((c) => (c.code === cur.code ? cur : c)));
    syncUpsert('currencies', { ...cur, id: cur.code });
  };

  const handleSyncCurrencyRates = (ilsPerUsd: number, ilsPerJod: number) => {
    const jodPerUsd = ilsPerJod > 0 ? Number((ilsPerUsd / ilsPerJod).toFixed(4)) : 0.71;
    const next = currencies.map((c) => {
      if (c.code === 'ILS') return { ...c, rateToUSD: ilsPerUsd };
      if (c.code === 'JOD') return { ...c, rateToUSD: jodPerUsd };
      return c;
    });
    setCurrencies(next);
    next.forEach((c) => {
      if (c.code === 'ILS' || c.code === 'JOD') {
        syncUpsert('currencies', { ...c, id: c.code });
      }
    });
  };

  const handleAddPartner = (partner: Partner) => {
    setPartners((prev) => [...prev, partner]);
    syncUpsert('partners', partner);
  };

  const handleUpdatePartner = (partner: Partner) => {
    const prevMatch = partners.find((p) => p.id === partner.id);
    const partnerIndex = partners.findIndex((p) => p.id === partner.id);
    setPartners((prev) => prev.map((p) => (p.id === partner.id ? partner : p)));
    syncUpsert('partners', partner);

    if (prevMatch && settings.managers.length > 0) {
      const mIdx = settings.managers.findIndex(
        (m, idx) =>
          m.name === prevMatch.name ||
          (prevMatch.phone && m.phone === prevMatch.phone) ||
          idx === partnerIndex
      );
      if (mIdx >= 0) {
        const nextManagers = settings.managers.map((m, idx) =>
          idx === mIdx ? { name: partner.name, phone: partner.phone } : m
        );
        updateSettings({ managers: nextManagers });
      }
    }
  };

  const handleSyncPartnerFromManager = (
    oldManager: { name: string; phone: string },
    updatedManager: { name: string; phone: string },
    index: number
  ) => {
    const pIdx = partners.findIndex(
      (p, idx) =>
        p.name === oldManager.name ||
        (oldManager.phone && p.phone === oldManager.phone) ||
        idx === index
    );
    if (pIdx < 0) return;
    const target = partners[pIdx];
    const updatedPartner: Partner = {
      ...target,
      name: updatedManager.name,
      phone: updatedManager.phone,
    };
    setPartners((prev) => prev.map((p, idx) => (idx === pIdx ? updatedPartner : p)));
    syncUpsert('partners', updatedPartner);
  };

  const handleDeletePartner = (partnerId: string) => {
    setPartners((prev) => prev.filter((p) => p.id !== partnerId));
    syncDelete('partners', partnerId);
  };

  const handleAddPartnerMovement = (mov: PartnerMovement) => {
    setPartnerMovements((prev) => [mov, ...prev]);
    syncUpsert('partnerMovements', mov);

    const accountLabel =
      mov.fundAccount === 'cashbox'
        ? 'الصندوق الرئيسي (1110)'
        : mov.fundAccount === 'bank'
          ? 'الحساب البنكي (1120)'
          : `جاري الشريك (${mov.partnerName})`;

    let debitAccount = `جاري الشريك / مسحوبات (${mov.partnerName})`;
    let creditAccount = accountLabel;

    if (mov.type === 'capital_deposit') {
      debitAccount = accountLabel;
      creditAccount = `رأس مال الشركاء (${mov.partnerName})`;
    } else if (mov.type === 'expense_paid_by_partner') {
      debitAccount = 'مصاريف تشغيلية (5100)';
      creditAccount = `جاري الشريك - دائن (${mov.partnerName})`;
    } else if (mov.type === 'reimbursement') {
      debitAccount = `جاري الشريك - تسوية (${mov.partnerName})`;
      creditAccount = mov.fundAccount === 'bank' ? 'الحساب البنكي (1120)' : 'الصندوق الرئيسي (1110)';
    }

    const je: JournalEntry = {
      id: `je-pm-${Date.now()}`,
      date: mov.date,
      description: `حركة شريك (${mov.partnerName}): ${mov.description}`,
      debitAccount,
      creditAccount,
      amount: mov.amount,
    };
    setJournalEntries((prev) => [je, ...prev]);
    syncUpsert('journalEntries', je);
  };

  const handleDeletePartnerMovement = (movId: string) => {
    setPartnerMovements((prev) => prev.filter((m) => m.id !== movId));
    syncDelete('partnerMovements', movId);
  };

  const handleAddCheck = (chk: CheckRecord) => {
    const matchedClient =
      chk.type === 'incoming' ? findMatchingClient(clients, chk.clientId, chk.drawerName) : undefined;
    const matchedSupplier =
      chk.type === 'outgoing' ? findMatchingSupplier(suppliers, chk.supplierId, chk.drawerName) : undefined;

    const enrichedChk: CheckRecord = {
      ...chk,
      ...(matchedClient ? { clientId: matchedClient.id } : {}),
      ...(matchedSupplier ? { supplierId: matchedSupplier.id } : {}),
    };

    setChecks((prev) => [enrichedChk, ...prev]);
    syncUpsert('checks', enrichedChk);
  };

  const handleUpdateCheckStatus = (id: string, status: CheckRecord['status']) => {
    const chk = checks.find((c) => c.id === id);
    if (!chk || chk.status === status) return;

    const matchedClient =
      chk.type === 'incoming' ? findMatchingClient(clients, chk.clientId, chk.drawerName) : undefined;
    const matchedSupplier =
      chk.type === 'outgoing' ? findMatchingSupplier(suppliers, chk.supplierId, chk.drawerName) : undefined;
    const todayIso = new Date().toISOString().split('T')[0];

    let updatedChk: CheckRecord = { ...chk, status };

    if (status === 'cleared' && !chk.settledJournalId) {
      const jeId = `je-chk-${Date.now()}`;
      const je: JournalEntry =
        chk.type === 'incoming'
          ? {
              id: jeId,
              date: todayIso,
              description: `تحصيل شيك وارد رقم ${chk.checkNumber} (${chk.drawerName} - ${chk.bankName})`,
              debitAccount: 'الحساب البنكي - بنك فلسطين (1120)',
              creditAccount: 'أوراق القبض - شيكات واردة (1130)',
              amount: chk.amount,
            }
          : {
              id: jeId,
              date: todayIso,
              description: `صرف شيك صادر رقم ${chk.checkNumber} (${chk.drawerName} - ${chk.bankName})`,
              debitAccount: 'أوراق الدفع - الموردين (2110)',
              creditAccount: 'الحساب البنكي - بنك فلسطين (1120)',
              amount: chk.amount,
            };

      setJournalEntries((prev) => [je, ...prev]);
      syncUpsert('journalEntries', je);

      if (chk.type === 'incoming' && matchedClient) {
        const updatedClient: Client = {
          ...matchedClient,
          balance: Number((matchedClient.balance - chk.amount).toFixed(2)),
        };
        setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
        syncUpsert('clients', updatedClient);
      }

      if (chk.type === 'outgoing' && matchedSupplier) {
        const tx: SupplierTransaction = {
          id: `stx-chk-${Date.now()}`,
          supplierId: matchedSupplier.id,
          date: todayIso,
          type: 'payment',
          description: `صرف شيك بنكي رقم ${chk.checkNumber}`,
          amount: chk.amount,
          referenceNumber: chk.checkNumber,
        };
        const updatedSupplier: Supplier = {
          ...matchedSupplier,
          balance: Number((matchedSupplier.balance - chk.amount).toFixed(2)),
          transactions: [...(matchedSupplier.transactions || []), tx],
        };
        setSuppliers((prev) => prev.map((s) => (s.id === updatedSupplier.id ? updatedSupplier : s)));
        syncUpsert('suppliers', updatedSupplier);
      }

      updatedChk = { ...updatedChk, settledJournalId: jeId };
    } else if (status === 'bounced') {
      if (chk.settledJournalId) {
        const revJe: JournalEntry = {
          id: `je-chk-rev-${Date.now()}`,
          date: todayIso,
          description: `ارتجاع/إلغاء شيك رقم ${chk.checkNumber} (${chk.drawerName})`,
          debitAccount:
            chk.type === 'incoming'
              ? 'أوراق القبض - شيكات واردة (1130)'
              : 'الحساب البنكي - بنك فلسطين (1120)',
          creditAccount:
            chk.type === 'incoming'
              ? 'الحساب البنكي - بنك فلسطين (1120)'
              : 'أوراق الدفع - الموردين (2110)',
          amount: chk.amount,
        };
        setJournalEntries((prev) => [revJe, ...prev]);
        syncUpsert('journalEntries', revJe);

        if (chk.type === 'incoming' && matchedClient) {
          const updatedClient: Client = {
            ...matchedClient,
            balance: Number((matchedClient.balance + chk.amount).toFixed(2)),
          };
          setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
          syncUpsert('clients', updatedClient);
        }

        if (chk.type === 'outgoing' && matchedSupplier) {
          const updatedSupplier: Supplier = {
            ...matchedSupplier,
            balance: Number((matchedSupplier.balance + chk.amount).toFixed(2)),
          };
          setSuppliers((prev) => prev.map((s) => (s.id === updatedSupplier.id ? updatedSupplier : s)));
          syncUpsert('suppliers', updatedSupplier);
        }
      } else {
        const bounceJe: JournalEntry = {
          id: `je-chk-bnc-${Date.now()}`,
          date: todayIso,
          description: `شيك مرتجع رقم ${chk.checkNumber} (${chk.drawerName})`,
          debitAccount:
            chk.type === 'incoming'
              ? 'حساب العملاء - ذمم مدينة (1210)'
              : 'أوراق الدفع - الموردين (2110)',
          creditAccount:
            chk.type === 'incoming'
              ? 'أوراق القبض - شيكات واردة (1130)'
              : 'ذمم الموردين - شيكات مرتجعة (2120)',
          amount: chk.amount,
        };
        setJournalEntries((prev) => [bounceJe, ...prev]);
        syncUpsert('journalEntries', bounceJe);
      }

      updatedChk = { ...updatedChk, settledJournalId: undefined };
    } else if (status === 'pending' && chk.settledJournalId) {
      const revJe: JournalEntry = {
        id: `je-chk-pnd-${Date.now()}`,
        date: todayIso,
        description: `إعادة شيك رقم ${chk.checkNumber} إلى قيد التحصيل (${chk.drawerName})`,
        debitAccount:
          chk.type === 'incoming'
            ? 'أوراق القبض - شيكات واردة (1130)'
            : 'الحساب البنكي - بنك فلسطين (1120)',
        creditAccount:
          chk.type === 'incoming'
            ? 'الحساب البنكي - بنك فلسطين (1120)'
            : 'أوراق الدفع - الموردين (2110)',
        amount: chk.amount,
      };
      setJournalEntries((prev) => [revJe, ...prev]);
      syncUpsert('journalEntries', revJe);

      if (chk.type === 'incoming' && matchedClient) {
        const updatedClient: Client = {
          ...matchedClient,
          balance: Number((matchedClient.balance + chk.amount).toFixed(2)),
        };
        setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
        syncUpsert('clients', updatedClient);
      }
      if (chk.type === 'outgoing' && matchedSupplier) {
        const updatedSupplier: Supplier = {
          ...matchedSupplier,
          balance: Number((matchedSupplier.balance + chk.amount).toFixed(2)),
        };
        setSuppliers((prev) => prev.map((s) => (s.id === updatedSupplier.id ? updatedSupplier : s)));
        syncUpsert('suppliers', updatedSupplier);
      }
      updatedChk = { ...updatedChk, settledJournalId: undefined };
    }

    setChecks((prev) => prev.map((c) => (c.id === id ? updatedChk : c)));
    syncUpsert('checks', updatedChk);
  };

  const handleAddTicket = (tkt: MaintenanceTicket) => {
    setTickets((prev) => [tkt, ...prev]);
    syncUpsert('tickets', tkt);
  };

  const handleUpdateTicketStatus = (ticketId: string, status: MaintenanceTicket['status']) => {
    const target = tickets.find((t) => t.id === ticketId);
    if (!target) return;
    const updated = { ...target, status };
    setTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
    syncUpsert('tickets', updated);
  };

  const handleAddPayroll = (pay: TechnicianPayroll) => {
    setPayrolls((prev) => [pay, ...prev]);
    syncUpsert('payrolls', pay);
  };

  const handleTogglePayrollStatus = (id: string) => {
    const target = payrolls.find((p) => p.id === id);
    if (!target) return;
    const updated: TechnicianPayroll = {
      ...target,
      status: target.status === 'paid' ? 'pending' : 'paid',
    };
    setPayrolls((prev) => prev.map((p) => (p.id === id ? updated : p)));
    syncUpsert('payrolls', updated);
  };

  const handleAddSupplier = (newSup: Supplier) => {
    setSuppliers((prev) => [...prev, newSup]);
    syncUpsert('suppliers', newSup);
  };

  const handleUpdateSupplier = (updatedSup: Supplier) => {
    setSuppliers((prev) => prev.map((s) => (s.id === updatedSup.id ? updatedSup : s)));
    syncUpsert('suppliers', updatedSup);
  };

  const handleDeleteSupplier = (supplierId: string) => {
    setSuppliers((prev) => prev.filter((s) => s.id !== supplierId));
    syncDelete('suppliers', supplierId);
    setSuppliersDirectory((prev) => prev.filter((d) => d.id !== supplierId));
    setContractCatalog((prev) => {
      const next = prev.map((eq) => ({
        ...eq,
        suppliers: eq.suppliers.filter((sp) => sp.supplierId !== supplierId),
      }));
      next.forEach((eq, idx) => {
        if (eq.suppliers.length !== prev[idx]?.suppliers.length) {
          syncUpsert('contractCatalog', eq);
        }
      });
      return next;
    });
  };

  const handleAddSupplierWithDirectory = (newSup: Supplier, dirItem: ContractSupplierDirectoryItem) => {
    handleAddSupplier(newSup);
    setSuppliersDirectory((prev) => [dirItem, ...prev.filter((d) => d.id !== dirItem.id)]);
  };

  const handleUpdateSupplierWithDirectory = (updatedSup: Supplier, dirItem: ContractSupplierDirectoryItem) => {
    handleUpdateSupplier(updatedSup);
    setSuppliersDirectory((prev) => {
      const exists = prev.some((d) => d.id === dirItem.id);
      return exists ? prev.map((d) => (d.id === dirItem.id ? dirItem : d)) : [dirItem, ...prev];
    });
  };

  const handleAddOrLinkGoodToSupplier = (params: {
    existingEqId?: string;
    category: string;
    name: string;
    warranty: string;
    powerType: PowerType;
    power: number;
    supplierId: string;
    cost: number;
    term: PaymentTermType;
    days: number;
  }) => {
    const dirSup = suppliersDirectory.find((s) => s.id === params.supplierId);
    const erpSup = suppliers.find((s) => s.id === params.supplierId);
    const supName = dirSup?.companyName || dirSup?.name || erpSup?.companyName || erpSup?.name || 'مورد';

    if (params.existingEqId) {
      setContractCatalog((prev) =>
        prev.map((eq) => {
          if (eq.id !== params.existingEqId) return eq;
          const exists = eq.suppliers.some((sp) => sp.supplierId === params.supplierId);
          const updatedEq = exists
            ? {
                ...eq,
                suppliers: eq.suppliers.map((sp) =>
                  sp.supplierId === params.supplierId
                    ? { ...sp, cost: params.cost, term: params.term, days: params.days }
                    : sp
                ),
              }
            : {
                ...eq,
                suppliers: [
                  ...eq.suppliers,
                  {
                    supplierId: params.supplierId,
                    name: supName,
                    cost: params.cost,
                    term: params.term,
                    days: params.days,
                  },
                ],
              };
          syncUpsert('contractCatalog', updatedEq);
          return updatedEq;
        })
      );
      return;
    }

    const newItem: ContractEquipmentItem = {
      id: `eq-${Date.now()}`,
      category: params.category,
      name: params.name,
      warranty: params.warranty,
      power: params.power,
      powerType: params.powerType,
      suppliers: [
        {
          supplierId: params.supplierId,
          name: supName,
          cost: params.cost,
          term: params.term,
          days: params.days,
        },
      ],
    };
    setContractCatalog((prev) => [newItem, ...prev]);
    syncUpsert('contractCatalog', newItem);
  };

  const handleUpdateGoodSupplierTerms = (
    eqId: string,
    supplierId: string,
    cost: number,
    term: PaymentTermType,
    days: number
  ) => {
    setContractCatalog((prev) =>
      prev.map((eq) => {
        if (eq.id !== eqId) return eq;
        const updated = {
          ...eq,
          suppliers: eq.suppliers.map((sp) =>
            sp.supplierId === supplierId ? { ...sp, cost, term, days } : sp
          ),
        };
        syncUpsert('contractCatalog', updated);
        return updated;
      })
    );
  };

  const handleRemoveGoodFromSupplier = (eqId: string, supplierId: string) => {
    setContractCatalog((prev) =>
      prev.map((eq) => {
        if (eq.id !== eqId) return eq;
        const updated = {
          ...eq,
          suppliers: eq.suppliers.filter((sp) => sp.supplierId !== supplierId),
        };
        syncUpsert('contractCatalog', updated);
        return updated;
      })
    );
  };

  const handleAddSupplierTransaction = (supplierId: string, tx: SupplierTransaction) => {
    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) return;
    const newBalance = tx.type === 'payment' || tx.type === 'return' ? sup.balance - tx.amount : sup.balance + tx.amount;
    const updatedSup: Supplier = {
      ...sup,
      balance: Number(newBalance.toFixed(2)),
      transactions: [...(sup.transactions || []), tx],
    };
    setSuppliers((prev) => prev.map((s) => (s.id === supplierId ? updatedSup : s)));
    syncUpsert('suppliers', updatedSup);
  };

  const handleSupplierOperation = (op: SupplierOperationPayload) => {
    const sup = suppliers.find((s) => s.id === op.supplierId);
    if (!sup) return;

    const txId = `stx-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const supplierDisplayName = sup.companyName || sup.name;
    const tx: SupplierTransaction = {
      id: txId,
      supplierId: sup.id,
      date: op.date,
      type: op.type,
      description: op.description,
      amount: op.amountIls,
      referenceNumber: op.referenceNumber,
      paymentMethod: op.paymentMethod,
      ...(op.checkNumber ? { checkNumber: op.checkNumber } : {}),
      ...(op.dueDate ? { dueDate: op.dueDate } : {}),
      ...(op.bankName ? { bankName: op.bankName } : {}),
      ...(op.items && op.items.length > 0 ? { items: op.items } : {}),
      stockUpdated: Boolean(op.updateWarehouseStock && op.items && op.items.length > 0),
    };

    // Balance effect:
    // - purchase (cash/bank_transfer): settled immediately -> balance delta = 0
    // - purchase (credit/cheque): creates payable on supplier -> balance + amount (cheque deducts when cleared)
    // - payment (cash/bank_transfer/credit): reduces payable -> balance - amount
    // - payment (cheque): pending check issued -> balance deducts when check clears
    // - return: reduces payable -> balance - amount
    let balanceDelta = 0;
    if (op.type === 'purchase') {
      if (op.paymentMethod === 'credit' || op.paymentMethod === 'cheque') {
        balanceDelta = op.amountIls;
      }
    } else if (op.type === 'return') {
      balanceDelta = -op.amountIls;
    } else if (op.type === 'payment') {
      if (op.paymentMethod !== 'cheque') {
        balanceDelta = -op.amountIls;
      }
    }

    const updatedSup: Supplier = {
      ...sup,
      balance: Number((sup.balance + balanceDelta).toFixed(2)),
      transactions: [...(sup.transactions || []), tx],
    };
    setSuppliers((prev) => prev.map((s) => (s.id === sup.id ? updatedSup : s)));
    syncUpsert('suppliers', updatedSup);

    // Update warehouse stock if requested and items exist
    if (op.updateWarehouseStock && op.items && op.items.length > 0 && (op.type === 'purchase' || op.type === 'return')) {
      const changedProducts: Product[] = [];
      const nextProducts = products.map((prod) => {
        const matchedItems = op.items!.filter(
          (it) =>
            (it.productId && it.productId === prod.id) ||
            it.name.trim().toLowerCase() === prod.name.trim().toLowerCase()
        );
        if (matchedItems.length === 0) return prod;
        const totalDeltaQty = matchedItems.reduce((sum, it) => sum + Math.max(0, it.qty), 0);
        const latestUnitCost = matchedItems[matchedItems.length - 1]?.unitCost;
        const nextStock =
          op.type === 'purchase'
            ? prod.stockQty + totalDeltaQty
            : Math.max(0, prod.stockQty - totalDeltaQty);
        const updatedProd: Product = {
          ...prod,
          stockQty: nextStock,
          ...(op.type === 'purchase' && latestUnitCost > 0 ? { supplierPrice: latestUnitCost } : {}),
        };
        changedProducts.push(updatedProd);
        return updatedProd;
      });
      if (changedProducts.length > 0) {
        setProducts(nextProducts);
        changedProducts.forEach((p) => syncUpsert('products', p));
      }
    }

    // Create outgoing pending CheckRecord if paymentMethod is cheque
    if (op.paymentMethod === 'cheque' && (op.type === 'purchase' || op.type === 'payment')) {
      const chk: CheckRecord = {
        id: `chk-sup-${Date.now()}`,
        checkNumber: op.checkNumber || op.referenceNumber || `CHK-${Date.now().toString().slice(-4)}`,
        bankName: op.bankName || 'بنك فلسطين',
        amount: op.amountIls,
        dueDate: op.dueDate || op.date,
        drawerName: supplierDisplayName,
        supplierId: sup.id,
        type: 'outgoing',
        status: 'pending',
        notes: `${op.type === 'purchase' ? 'شيك مشتريات' : 'دفعة شيك'} للمورد (${op.referenceNumber})`,
      };
      setChecks((prev) => [chk, ...prev]);
      syncUpsert('checks', chk);
    }

    // Double-entry Journal Entry
    const cashOrBankCredit =
      op.paymentMethod === 'bank_transfer'
        ? 'الحساب البنكي - بنك فلسطين (1120)'
        : op.paymentMethod === 'cash'
          ? 'الصندوق الرئيسي (1110)'
          : `حساب المورد - ${supplierDisplayName} (2110)`;

    let debitAccount = 'مخزون المستودع والمشتريات (1310)';
    let creditAccount = cashOrBankCredit;
    if (op.type === 'payment') {
      debitAccount = `حساب المورد - ${supplierDisplayName} (2110)`;
      creditAccount =
        op.paymentMethod === 'cheque'
          ? 'أوراق الدفع - شيكات صادرة (2120)'
          : op.paymentMethod === 'bank_transfer'
            ? 'الحساب البنكي - بنك فلسطين (1120)'
            : 'الصندوق الرئيسي (1110)';
    } else if (op.type === 'return') {
      debitAccount = `حساب المورد - ${supplierDisplayName} (2110)`;
      creditAccount = 'مخزون المستودع والمشتريات (1310)';
    }

    const je: JournalEntry = {
      id: `je-sup-${Date.now()}`,
      date: op.date,
      description: `${
        op.type === 'purchase' ? 'فاتورة شراء من المورد' : op.type === 'return' ? 'مرتجع مشتريات للمورد' : 'سداد دفعة للمورد'
      } ${supplierDisplayName} (${op.referenceNumber}): ${op.description}`,
      debitAccount,
      creditAccount,
      amount: op.amountIls,
    };
    setJournalEntries((prev) => [je, ...prev]);
    syncUpsert('journalEntries', je);
  };

  const handleAddClient = (newCli: Client) => {
    setClients((prev) => [...prev, newCli]);
    syncUpsert('clients', newCli);
  };

  const handleUpdateClient = (updatedCli: Client) => {
    setClients((prev) => prev.map((c) => (c.id === updatedCli.id ? updatedCli : c)));
    syncUpsert('clients', updatedCli);
  };

  const handleAddDailySale = (newSale: DailySale) => {
    const matchedClient = findMatchingClient(clients, newSale.clientId, newSale.clientName);
    const enrichedSale: DailySale = {
      ...newSale,
      ...(matchedClient ? { clientId: matchedClient.id } : {}),
    };
    setDailySales((prev) => [enrichedSale, ...prev]);
    syncUpsert('dailySales', enrichedSale);

    if (
      enrichedSale.status !== 'canceled' &&
      (enrichedSale.paymentMethod === 'credit' || enrichedSale.status === 'unpaid') &&
      matchedClient
    ) {
      const updatedClient: Client = {
        ...matchedClient,
        balance: Number((matchedClient.balance + enrichedSale.amount).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    const je: JournalEntry = {
      id: `je-ds-${uidSuffix()}`,
      date: enrichedSale.date,
      description: `مبيعات يومية - فاتورة ${enrichedSale.invoiceNumber} للعميل ${enrichedSale.clientName}`,
      debitAccount:
        enrichedSale.paymentMethod === 'cash'
          ? 'الصندوق الرئيسي (1110)'
          : enrichedSale.paymentMethod === 'bank_transfer'
            ? 'الحساب البنكي - بنك فلسطين (1120)'
            : 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: 'إيرادات عقود التركيب والبيع (4110)',
      amount: enrichedSale.amount,
    };
    setJournalEntries((prev) => [je, ...prev]);
    syncUpsert('journalEntries', je);
  };

  const handleUpdateDailySale = (updatedSale: DailySale) => {
    const oldSale = dailySales.find((s) => s.id === updatedSale.id);
    if (!oldSale || oldSale.status === 'canceled') return;

    const finalSale: DailySale = {
      ...updatedSale,
      editedAt: new Date().toISOString(),
    };
    setDailySales((prev) => prev.map((s) => (s.id === finalSale.id ? finalSale : s)));
    syncUpsert('dailySales', finalSale);

    const oldReceivable =
      oldSale.paymentMethod === 'credit' || oldSale.status === 'unpaid'
        ? oldSale.amount
        : 0;
    const newReceivable =
      finalSale.status !== 'canceled' && (finalSale.paymentMethod === 'credit' || finalSale.status === 'unpaid')
        ? finalSale.amount
        : 0;
    const delta = Number((newReceivable - oldReceivable).toFixed(2));
    const matchedClient = findMatchingClient(clients, finalSale.clientId || oldSale.clientId, finalSale.clientName);

    if (delta !== 0 && matchedClient) {
      const updatedClient: Client = {
        ...matchedClient,
        balance: Number((matchedClient.balance + delta).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    if (oldSale.amount !== finalSale.amount) {
      const diff = Number((finalSale.amount - oldSale.amount).toFixed(2));
      const todayIso = new Date().toISOString().split('T')[0];
      const je: JournalEntry = {
        id: `je-ds-edit-${uidSuffix()}`,
        date: todayIso,
        description: `تعديل عملية بيع يومي ${finalSale.invoiceNumber || finalSale.id} (${finalSale.clientName})`,
        debitAccount: diff >= 0 ? 'حساب العملاء / التسويات (1210)' : 'مبيعات معدلة / مردودات (4120)',
        creditAccount: diff >= 0 ? 'إيرادات عقود التركيب والبيع (4110)' : 'حساب العملاء / التسويات (1210)',
        amount: Math.abs(diff),
      };
      setJournalEntries((prev) => [je, ...prev]);
      syncUpsert('journalEntries', je);
    }
  };

  const handleCancelDailySale = (saleId: string, reason: string) => {
    const oldSale = dailySales.find((s) => s.id === saleId);
    if (!oldSale || oldSale.status === 'canceled') return;

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const canceledSale: DailySale = {
      ...oldSale,
      status: 'canceled',
      cancelReason: reason.trim() || 'تم إلغاء عملية البيع / مرتجع بيع',
      canceledAt: nowIso,
    };
    setDailySales((prev) => prev.map((s) => (s.id === saleId ? canceledSale : s)));
    syncUpsert('dailySales', canceledSale);

    const matchedClient = findMatchingClient(clients, oldSale.clientId, oldSale.clientName);
    const wasCredit = oldSale.paymentMethod === 'credit' || oldSale.status === 'unpaid';
    if (wasCredit && matchedClient) {
      const updatedClient: Client = {
        ...matchedClient,
        balance: Number((matchedClient.balance - oldSale.amount).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    const revJe: JournalEntry = {
      id: `je-ds-cancel-${uidSuffix()}`,
      date: todayIso,
      description: `إلغاء ومرتجع بيع يومي ${oldSale.invoiceNumber || ''} (${oldSale.clientName}) — السبب: ${canceledSale.cancelReason}`,
      debitAccount: 'مبيعات ملغاة ومردودة (4120)',
      creditAccount: wasCredit
        ? 'حساب العملاء - ذمم مدينة (1210)'
        : oldSale.paymentMethod === 'bank_transfer'
          ? 'الحساب البنكي - بنك فلسطين (1120)'
          : oldSale.paymentMethod === 'check'
            ? 'أوراق القبض - شيكات واردة (1130)'
            : 'الصندوق الرئيسي (1110)',
      amount: oldSale.amount,
    };
    setJournalEntries((prev) => [revJe, ...prev]);
    syncUpsert('journalEntries', revJe);
  };

  const handleAddExpense = (newExp: ExpenseRecord) => {
    setExpenses((prev) => [newExp, ...prev]);
    syncUpsert('expenses', newExp);

    const paidByPartner =
      newExp.paidSource === 'partner' && newExp.paidByPartnerId
        ? partners.find((p) => p.id === newExp.paidByPartnerId)
        : undefined;
    const partnerDisplayName = newExp.paidByPartnerName || paidByPartner?.name || 'شريك';

    const creditAccount =
      newExp.paidSource === 'partner'
        ? `جاري الشريك (${partnerDisplayName})`
        : newExp.paidSource === 'bank' || newExp.paymentMethod === 'bank_transfer'
          ? 'الحساب البنكي (1120)'
          : 'الصندوق الرئيسي (1110)';

    const newJe: JournalEntry = {
      id: `je-exp-${uidSuffix()}`,
      date: newExp.date,
      description: `مصروف يومي: ${newExp.description}${newExp.paidSource === 'partner' ? ` (دفعها ${partnerDisplayName})` : ''}`,
      debitAccount: 'مصاريف تشغيلية (5100)',
      creditAccount,
      amount: newExp.amount,
    };
    setJournalEntries((prev) => [newJe, ...prev]);
    syncUpsert('journalEntries', newJe);

    if (newExp.paidSource === 'partner' && newExp.paidByPartnerId) {
      const mov: PartnerMovement = {
        id: `pm-exp-${uidSuffix()}`,
        date: newExp.date,
        partnerId: newExp.paidByPartnerId,
        partnerName: partnerDisplayName,
        type: 'expense_paid_by_partner',
        fundAccount: 'partner_pocket',
        amount: newExp.amount,
        description: `دفع مصروف شركة: ${newExp.description}`,
        relatedExpenseId: newExp.id,
        recordedBy: newExp.recordedBy,
      };
      setPartnerMovements((prev) => [mov, ...prev]);
      syncUpsert('partnerMovements', mov);
    }
  };

  const handleAddInvoice = (newInv: Invoice) => {
    const matchedClient = findMatchingClient(clients, newInv.clientId, newInv.clientName);
    const enrichedInv: Invoice = {
      ...newInv,
      ...(matchedClient ? { clientId: matchedClient.id } : {}),
    };

    const jeId = `je-inv-${uidSuffix()}`;
    const isImmediatePaid = enrichedInv.status === 'paid';
    const storedInv: Invoice = isImmediatePaid
      ? { ...enrichedInv, paidJournalId: enrichedInv.paidJournalId || jeId }
      : enrichedInv;

    setInvoices((prev) => [storedInv, ...prev]);
    syncUpsert('invoices', storedInv);

    if (!isImmediatePaid && storedInv.status !== 'canceled' && matchedClient) {
      const updatedClient: Client = {
        ...matchedClient,
        balance: Number((matchedClient.balance + storedInv.totalAmount).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    const je: JournalEntry = {
      id: jeId,
      date: storedInv.issueDate,
      description: `إصدار فاتورة مبيعات ${storedInv.invoiceNumber} للعميل ${storedInv.clientName}`,
      debitAccount: isImmediatePaid ? 'الحساب البنكي (1120)' : 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: 'إيرادات عقود التركيب والبيع (4110)',
      amount: storedInv.totalAmount,
    };
    setJournalEntries((prev) => [je, ...prev]);
    syncUpsert('journalEntries', je);
  };

  const handleUpdateInvoiceStatus = (invoiceId: string, status: Invoice['status']) => {
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === status || inv.status === 'canceled') return;
    if (status === 'canceled') {
      handleCancelInvoice(invoiceId, 'تم إلغاء الفاتورة / مرتجع بيع');
      return;
    }

    const matchedClient = findMatchingClient(clients, inv.clientId, inv.clientName);
    const todayIso = new Date().toISOString().split('T')[0];

    let updatedInv: Invoice = { ...inv, status };

    if (status === 'paid' && !inv.paidJournalId) {
      const payJeId = `je-inv-pay-${uidSuffix()}`;
      const je: JournalEntry = {
        id: payJeId,
        date: todayIso,
        description: `تحصيل فاتورة مبيعات ${inv.invoiceNumber} من العميل ${inv.clientName}`,
        debitAccount: 'الحساب البنكي (1120)',
        creditAccount: 'حساب العملاء - ذمم مدينة (1210)',
        amount: inv.totalAmount,
      };
      setJournalEntries((prev) => [je, ...prev]);
      syncUpsert('journalEntries', je);

      if (matchedClient) {
        const updatedClient: Client = {
          ...matchedClient,
          balance: Number((matchedClient.balance - inv.totalAmount).toFixed(2)),
        };
        setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
        syncUpsert('clients', updatedClient);
      }

      updatedInv = { ...updatedInv, paidJournalId: payJeId };
    } else if (inv.status === 'paid' && status !== 'paid' && inv.paidJournalId) {
      const revJe: JournalEntry = {
        id: `je-inv-rev-${uidSuffix()}`,
        date: todayIso,
        description: `عكس تحصيل فاتورة مبيعات ${inv.invoiceNumber} (${inv.clientName})`,
        debitAccount: 'حساب العملاء - ذمم مدينة (1210)',
        creditAccount: 'الحساب البنكي (1120)',
        amount: inv.totalAmount,
      };
      setJournalEntries((prev) => [revJe, ...prev]);
      syncUpsert('journalEntries', revJe);

      if (matchedClient) {
        const updatedClient: Client = {
          ...matchedClient,
          balance: Number((matchedClient.balance + inv.totalAmount).toFixed(2)),
        };
        setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
        syncUpsert('clients', updatedClient);
      }

      updatedInv = { ...updatedInv, paidJournalId: undefined };
    }

    setInvoices((prev) => prev.map((item) => (item.id === invoiceId ? updatedInv : item)));
    syncUpsert('invoices', updatedInv);
  };

  const handleUpdateInvoice = (updatedInv: Invoice) => {
    const oldInv = invoices.find((i) => i.id === updatedInv.id);
    if (!oldInv || oldInv.status === 'canceled') return;

    const finalInv: Invoice = {
      ...updatedInv,
      editedAt: new Date().toISOString(),
    };
    setInvoices((prev) => prev.map((i) => (i.id === finalInv.id ? finalInv : i)));
    syncUpsert('invoices', finalInv);

    const oldOutstanding = oldInv.status === 'paid' ? 0 : oldInv.totalAmount;
    const newOutstanding = finalInv.status === 'paid' || finalInv.status === 'canceled' ? 0 : finalInv.totalAmount;
    const balanceDelta = Number((newOutstanding - oldOutstanding).toFixed(2));
    const matchedClient = findMatchingClient(clients, finalInv.clientId || oldInv.clientId, finalInv.clientName);

    if (balanceDelta !== 0 && matchedClient) {
      const updatedClient: Client = {
        ...matchedClient,
        balance: Number((matchedClient.balance + balanceDelta).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    if (oldInv.totalAmount !== finalInv.totalAmount) {
      const diff = Number((finalInv.totalAmount - oldInv.totalAmount).toFixed(2));
      const todayIso = new Date().toISOString().split('T')[0];
      const je: JournalEntry = {
        id: `je-inv-edit-${uidSuffix()}`,
        date: todayIso,
        description: `تعديل فاتورة مبيعات ${finalInv.invoiceNumber} (${finalInv.clientName})`,
        debitAccount: diff >= 0 ? 'حساب العملاء - ذمم مدينة (1210)' : 'مبيعات معدلة / مردودات (4120)',
        creditAccount: diff >= 0 ? 'إيرادات عقود التركيب والبيع (4110)' : 'حساب العملاء - ذمم مدينة (1210)',
        amount: Math.abs(diff),
      };
      setJournalEntries((prev) => [je, ...prev]);
      syncUpsert('journalEntries', je);
    }
  };

  const handleCancelInvoice = (invoiceId: string, reason: string) => {
    const oldInv = invoices.find((i) => i.id === invoiceId);
    if (!oldInv || oldInv.status === 'canceled') return;

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const canceledInv: Invoice = {
      ...oldInv,
      status: 'canceled',
      cancelReason: reason.trim() || 'تم إلغاء الفاتورة / تراجع عن البيع',
      canceledAt: nowIso,
    };

    setInvoices((prev) => prev.map((i) => (i.id === invoiceId ? canceledInv : i)));
    syncUpsert('invoices', canceledInv);

    const matchedClient = findMatchingClient(clients, oldInv.clientId, oldInv.clientName);
    const wasPaid = oldInv.status === 'paid';

    if (!wasPaid && matchedClient) {
      const updatedClient: Client = {
        ...matchedClient,
        balance: Number((matchedClient.balance - oldInv.totalAmount).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    const revJe: JournalEntry = {
      id: `je-inv-cancel-${uidSuffix()}`,
      date: todayIso,
      description: `إلغاء فاتورة مبيعات ${oldInv.invoiceNumber} (${oldInv.clientName}) — السبب: ${canceledInv.cancelReason}`,
      debitAccount: 'مبيعات ملغاة ومردودة (4120)',
      creditAccount: wasPaid ? 'الحساب البنكي (1120)' : 'حساب العملاء - ذمم مدينة (1210)',
      amount: oldInv.totalAmount,
    };
    setJournalEntries((prev) => [revJe, ...prev]);
    syncUpsert('journalEntries', revJe);

    if (oldInv.contractId) {
      const pendingLinkedChecks = checks.filter(
        (c) => c.contractId === oldInv.contractId && c.type === 'incoming' && c.status === 'pending'
      );
      if (pendingLinkedChecks.length > 0) {
        const canceledSet = new Set(pendingLinkedChecks.map((c) => c.id));
        const nextChecks = checks.map((c) =>
          canceledSet.has(c.id) ? { ...c, status: 'canceled' as const } : c
        );
        setChecks(nextChecks);
        nextChecks.filter((c) => canceledSet.has(c.id)).forEach((c) => syncUpsert('checks', c));
      }
    }
  };

  const handleAddJournalEntry = (entry: JournalEntry) => {
    setJournalEntries((prev) => [entry, ...prev]);
    syncUpsert('journalEntries', entry);
  };

  // Phase 3: End-to-End Contract Conversion Pipeline (Client + Project + Stock/COGS + VAT Invoice + Installment Checks)
  const handleConvertContractToPipeline = (payload: ContractPipelinePayload) => {
    const existingClient = findMatchingClient(
      clients,
      payload.clientPayload.existingClientId,
      payload.clientPayload.name
    );

    const targetClient: Client = existingClient
      ? {
          ...existingClient,
          phone: payload.clientPayload.phone || existingClient.phone,
          address: payload.clientPayload.address || existingClient.address,
          balance: Number((existingClient.balance + payload.invoice.totalAmount).toFixed(2)),
        }
      : {
          id: payload.project.clientId || `cli-${Date.now()}`,
          name: payload.clientPayload.name,
          phone: payload.clientPayload.phone || '',
          email: '',
          address: payload.clientPayload.address || '',
          balance: Number(payload.invoice.totalAmount.toFixed(2)),
          clientType: 'commercial',
        };

    if (existingClient) {
      setClients((prev) => prev.map((c) => (c.id === targetClient.id ? targetClient : c)));
    } else {
      setClients((prev) => [...prev, targetClient]);
    }
    syncUpsert('clients', targetClient);

    let finalProj: Project = {
      ...payload.project,
      clientId: targetClient.id,
      ...(payload.contractId ? { contractId: payload.contractId } : {}),
    };
    const createdJournals: JournalEntry[] = [];

    if ((finalProj.status === 'active' || finalProj.status === 'installed') && finalProj.materials.length > 0) {
      const { nextProducts, changedProducts, cogsJournal } = applyProjectStockDeduction(
        products,
        finalProj.materials,
        finalProj.projectName,
        finalProj.startDate
      );
      if (changedProducts.length > 0) {
        setProducts(nextProducts);
        changedProducts.forEach((p) => syncUpsert('products', p));
      }
      if (cogsJournal) {
        createdJournals.push(cogsJournal);
        finalProj = {
          ...finalProj,
          stockDeducted: true,
          cogsJournalId: cogsJournal.id,
        };
      } else {
        finalProj = { ...finalProj, stockDeducted: true };
      }
    }

    setProjects((prev) => [finalProj, ...prev]);
    syncUpsert('projects', finalProj);

    const finalInvoice: Invoice = {
      ...payload.invoice,
      clientId: targetClient.id,
      ...(payload.contractId ? { contractId: payload.contractId } : {}),
    };
    setInvoices((prev) => [finalInvoice, ...prev]);
    syncUpsert('invoices', finalInvoice);

    const arJe: JournalEntry = {
      id: `je-ct-ar-${uidSuffix()}`,
      date: finalInvoice.issueDate,
      description: `عقد وفاتورة ${finalInvoice.invoiceNumber} للعميل ${finalInvoice.clientName}`,
      debitAccount: 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: 'إيرادات عقود التركيب والبيع (4110)',
      amount: finalInvoice.totalAmount,
    };
    createdJournals.unshift(arJe);

    setJournalEntries((prev) => [...createdJournals, ...prev]);
    createdJournals.forEach((je) => syncUpsert('journalEntries', je));

    if (payload.checks.length > 0) {
      const finalChecks = payload.checks.map((chk) => ({
        ...chk,
        clientId: targetClient.id,
        ...(payload.contractId ? { contractId: payload.contractId } : {}),
      }));
      setChecks((prev) => [...finalChecks, ...prev]);
      finalChecks.forEach((chk) => syncUpsert('checks', chk));
    }
  };

  const handleCancelContractWithReversal = (contractId: string, reason: string) => {
    const target = savedContracts.find((c) => c.id === contractId);
    if (!target) return;

    const cleanReason = reason.trim() || 'إلغاء العقد والتراجع عن البيع';
    const contractNum = target.state.contractNumber;
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];

    const updatedContract: SavedContract = {
      ...target,
      updatedAt: nowIso,
      state: {
        ...target.state,
        contractStatus: 'canceled',
      },
    };
    setSavedContracts((prev) => prev.map((c) => (c.id === contractId ? updatedContract : c)));
    syncUpsert('savedContracts', updatedContract);

    const newJournals: JournalEntry[] = [];

    // 1. Reverse linked project & return deducted stock
    const linkedProject = projects.find(
      (p) =>
        p.status !== 'canceled' &&
        (p.contractId === contractId || (contractNum && p.projectName.includes(contractNum)))
    );
    if (linkedProject) {
      let returnedCost = 0;
      if (linkedProject.stockDeducted && linkedProject.materials.length > 0) {
        const qtyByProd = new Map<string, number>();
        for (const m of linkedProject.materials) {
          qtyByProd.set(m.productId, (qtyByProd.get(m.productId) || 0) + m.quantity);
          returnedCost += (m.unitCost || 0) * m.quantity;
        }
        const changedProducts: Product[] = [];
        const nextProducts = products.map((p) => {
          const addQty = qtyByProd.get(p.id);
          if (!addQty) return p;
          const up = { ...p, stockQty: p.stockQty + addQty };
          changedProducts.push(up);
          return up;
        });
        if (changedProducts.length > 0) {
          setProducts(nextProducts);
          changedProducts.forEach((p) => syncUpsert('products', p));
        }
        if (returnedCost > 0) {
          newJournals.push({
            id: `je-ct-retstock-${uidSuffix()}`,
            date: todayIso,
            description: `إرجاع مواد مشروع ملغى للعقد ${contractNum} (${cleanReason})`,
            debitAccount: 'مخزون المستودع (1310)',
            creditAccount: 'تكلفة المشاريع والبضاعة المباعة (5200)',
            amount: Number(returnedCost.toFixed(2)),
          });
        }
      }
      const canceledProj: Project = {
        ...linkedProject,
        status: 'canceled',
        stockDeducted: false,
        notes: `${linkedProject.notes ? `${linkedProject.notes}\n` : ''}[ملغى]: ${cleanReason}`,
      };
      setProjects((prev) => prev.map((p) => (p.id === canceledProj.id ? canceledProj : p)));
      syncUpsert('projects', canceledProj);
    }

    // 2. Cancel linked invoice & adjust client balance
    const linkedInv = invoices.find(
      (inv) =>
        inv.status !== 'canceled' &&
        (inv.contractId === contractId || (contractNum && inv.invoiceNumber === contractNum))
    );
    if (linkedInv) {
      const canceledInv: Invoice = {
        ...linkedInv,
        status: 'canceled',
        cancelReason: cleanReason,
        canceledAt: nowIso,
      };
      setInvoices((prev) => prev.map((i) => (i.id === canceledInv.id ? canceledInv : i)));
      syncUpsert('invoices', canceledInv);

      const matchedClient = findMatchingClient(clients, linkedInv.clientId, linkedInv.clientName);
      const wasPaid = linkedInv.status === 'paid';
      if (!wasPaid && matchedClient) {
        const updatedClient: Client = {
          ...matchedClient,
          balance: Number((matchedClient.balance - linkedInv.totalAmount).toFixed(2)),
        };
        setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
        syncUpsert('clients', updatedClient);
      }

      newJournals.push({
        id: `je-ct-cancel-${uidSuffix()}`,
        date: todayIso,
        description: `إلغاء عقد وفاتورة ${linkedInv.invoiceNumber} (${linkedInv.clientName}) — السبب: ${cleanReason}`,
        debitAccount: 'مبيعات ملغاة ومردودة (4120)',
        creditAccount: wasPaid ? 'الحساب البنكي (1120)' : 'حساب العملاء - ذمم مدينة (1210)',
        amount: linkedInv.totalAmount,
      });
    }

    if (newJournals.length > 0) {
      setJournalEntries((prev) => [...newJournals, ...prev]);
      newJournals.forEach((je) => syncUpsert('journalEntries', je));
    }

    // 3. Cancel pending incoming checks linked to this contract
    const linkedPendingChecks = checks.filter(
      (chk) =>
        chk.type === 'incoming' &&
        chk.status === 'pending' &&
        (chk.contractId === contractId || (contractNum && (chk.notes || '').includes(contractNum)))
    );
    if (linkedPendingChecks.length > 0) {
      const idsToCancel = new Set(linkedPendingChecks.map((c) => c.id));
      const updatedChecks = checks.map((c) =>
        idsToCancel.has(c.id) ? { ...c, status: 'canceled' as const } : c
      );
      setChecks(updatedChecks);
      updatedChecks.filter((c) => idsToCancel.has(c.id)).forEach((c) => syncUpsert('checks', c));
    }
  };

  const handleResetOperationalData = async (): Promise<void> => {
    const oldProjects = [...projects];
    const oldClients = [...clients];
    const oldInvoices = [...invoices];
    const oldDailySales = [...dailySales];
    const oldExpenses = [...expenses];
    const oldChecks = [...checks];
    const oldPayrolls = [...payrolls];
    const oldTickets = [...tickets];
    const oldPartnerMovements = [...partnerMovements];
    const oldJournals = [...journalEntries];
    const oldContracts = [...savedContracts];
    const oldAttachments = [...contractAttachments];
    const oldGoals = [...dailyGoals];
    const oldQuotations = [...quotations];
    const oldTemplates = [...wizardTemplates];

    const zeroSuppliers = suppliers.map((s) => ({ ...s, balance: 0, transactions: [] }));
    const zeroPartners = partners.map((p) => ({ ...p, investedCapital: 0 }));

    setProjects([]);
    setClients([]);
    setInvoices([]);
    setDailySales([]);
    setExpenses([]);
    setChecks([]);
    setPayrolls([]);
    setTickets([]);
    setPartnerMovements([]);
    setJournalEntries([]);
    setSavedContracts([]);
    setContractAttachments([]);
    setDailyGoals([]);
    setQuotations([]);
    setWizardTemplates([]);
    setSuppliers(zeroSuppliers);
    setPartners(zeroPartners);

    clearLegacyBrowserStorage();

    if (canSyncCloud && profile?.workspaceId) {
      const wsId = profile.workspaceId;
      const deleteAll = async (col: ErpCollectionName, list: Array<{ id: string }>) => {
        for (const item of list) {
          await deleteErpDoc(col, item.id);
        }
      };
      await deleteAll('projects', oldProjects);
      await deleteAll('clients', oldClients);
      await deleteAll('invoices', oldInvoices);
      await deleteAll('dailySales', oldDailySales);
      await deleteAll('expenses', oldExpenses);
      await deleteAll('checks', oldChecks);
      await deleteAll('payrolls', oldPayrolls);
      await deleteAll('tickets', oldTickets);
      await deleteAll('partnerMovements', oldPartnerMovements);
      await deleteAll('journalEntries', oldJournals);
      await deleteAll('savedContracts', oldContracts);
      await deleteAll('contractAttachments', oldAttachments);
      await deleteAll('dailyGoals', oldGoals);
      await deleteAll('quotations', oldQuotations);
      await deleteAll('wizardTemplates', oldTemplates);
      await pushCollectionDataset('suppliers', wsId, zeroSuppliers);
      await pushCollectionDataset('partners', wsId, zeroPartners);
    }
  };

  const handleAddDailyGoal = (goal: Omit<DailyGoal, 'id'>) => {
    const created: DailyGoal = {
      ...goal,
      id: `goal-${Date.now()}`,
    };
    setDailyGoals((prev) => [created, ...prev]);
    syncUpsert('dailyGoals', created);
  };

  const handleToggleDailyGoalStatus = (goalId: string) => {
    const nowIso = new Date().toISOString();
    const target = dailyGoals.find((g) => g.id === goalId);
    if (!target) return;
    const nextStatus: DailyGoal['status'] = target.status === 'achieved' ? 'pending' : 'achieved';
    const updated: DailyGoal = {
      ...target,
      status: nextStatus,
      ...(nextStatus === 'achieved' ? { achievedAt: nowIso } : {}),
    };
    if (nextStatus !== 'achieved') {
      delete updated.achievedAt;
    }
    setDailyGoals((prev) => prev.map((g) => (g.id === goalId ? updated : g)));
    syncUpsert('dailyGoals', updated);
  };

  const handleDeleteDailyGoal = (goalId: string) => {
    setDailyGoals((prev) => prev.filter((g) => g.id !== goalId));
    syncDelete('dailyGoals', goalId);
  };

  const lowStockCount = products.filter((p) => p.stockQty <= p.minLimit).length;
  const expiringBatteryWarranties = useMemo(
    () => checkActiveContractsBatteryWarranties(savedContracts, contractCatalog, 30),
    [savedContracts, contractCatalog]
  );
  const expiringContractsWithin30Days = useMemo(
    () => checkActiveContractsExpiringSoon(savedContracts, 30),
    [savedContracts]
  );

  const cloudBackupSnapshot: ErpBackupSnapshot = {
    version: '3.0-cloud',
    exportedAt: new Date().toISOString(),
    companyName: settings.companyNameAr,
    settings,
    projects,
    clients,
    suppliers,
    ledgerEntries: journalEntries,
    products,
    invoices,
    dailySales,
    expenses,
    checks,
    payrolls,
    tickets,
    solarSystems,
    currencies,
    partners,
    partnerMovements,
    savedContracts,
    contractCatalog,
    contractAttachments,
    dailyGoals,
    quotations,
    wizardTemplates,
    suppliersDirectory,
  };

  if (!authReady) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 gap-4"
      >
        <RawafidLogo variant="full" width={128} height={88} customSrc={settings.logoDataUrl || undefined} />
        <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
        <p className="text-sm font-bold text-slate-200">
          جاري الاتصال بقاعدة البيانات السحابية ومزامنة الجلسة...
        </p>
      </div>
    );
  }

  if (!isAuthorizedMember) {
    return (
      <PublicShowcaseLanding
        unauthorizedUserEmail={
          isCloudActive && profile ? profile.email || user?.email || null : null
        }
      />
    );
  }

  const activeSyncError = cloudSyncError || settingsSyncError;

  return (
    <div
      data-theme={currentTheme}
      className={`theme-shell min-h-screen flex flex-col font-sans ${
        settings.displayDensity === 'compact' ? 'text-[13px]' : ''
      }`}
      dir="rtl"
    >
      {/* Top Navbar */}
      <Navbar
        currentTheme={currentTheme}
        onThemeChange={handleThemeChange}
        products={products}
        clients={clients}
        suppliers={suppliers}
        projects={projects}
        invoices={invoices}
        tickets={tickets}
        checks={checks}
        onNavigateTab={navigateToTab}
        backupSnapshot={cloudBackupSnapshot}
        onRestoreBackupSnapshot={handleRestoreBackupSnapshot}
      />

      {/* Main Body Layout */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={navigateToTab}
          lowStockCount={lowStockCount}
        />

        {/* Content Area */}
        <main
          className={`theme-main flex-1 pb-24 md:pb-16 ${
            settings.displayDensity === 'compact' ? 'p-3 md:p-5 pb-24 md:pb-16' : 'p-4 md:p-7 pb-24 md:pb-16'
          } overflow-y-auto print:p-0 print:bg-none print:bg-white print:overflow-visible`}
        >
          {activeSyncError && (
            <div className="no-print max-w-[1440px] mx-auto mb-4 p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <strong>خطأ في المزامنة السحابية: </strong>
                  {activeSyncError}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCloudSyncError(null);
                  clearSettingsSyncError();
                }}
                className="text-red-300 hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {pendingWritesCount > 0 && (
            <div className="no-print max-w-[1440px] mx-auto mb-4 p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  توجد <strong className="font-mono">{pendingWritesCount}</strong> عملية محفوظة محلياً بانتظار المزامنة السحابية الآمنة (لن تُفقد عند تحديث التطبيق).
                </span>
              </div>
              <button
                type="button"
                disabled={isRetryingPendingWrites}
                onClick={() => void handleRetryPendingWrites()}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold flex items-center gap-1.5 transition shrink-0"
              >
                {isRetryingPendingWrites ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                مزامنة العمليات المعلقة الآن
              </button>
            </div>
          )}

          {isCloudHydrating && (
            <div className="no-print max-w-[1440px] mx-auto mb-4 px-3.5 py-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>جاري مزامنة بيانات مساحة العمل السحابية...</span>
            </div>
          )}

          <MotionConfig reducedMotion="user">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-[1440px] mx-auto print:max-w-none print:m-0 print:!transform-none print:!opacity-100"
              >
            {activeTab === 'dashboard' && (
              <DashboardView
                projects={projects}
                products={products}
                invoices={invoices}
                clients={clients}
                suppliers={suppliers}
                checks={checks}
                tickets={tickets}
                payrolls={payrolls}
                partners={partners}
                partnerMovements={partnerMovements}
                expenses={expenses}
                dailySales={dailySales}
                savedContracts={savedContracts}
                catalog={contractCatalog}
                expiringBatteryWarranties={expiringBatteryWarranties}
                expiringContracts={expiringContractsWithin30Days}
                dailyGoals={dailyGoals}
                onAddDailyGoal={handleAddDailyGoal}
                onToggleDailyGoalStatus={handleToggleDailyGoalStatus}
                onDeleteDailyGoal={handleDeleteDailyGoal}
                onNavigateTab={navigateToTab}
              />
            )}
            {activeTab === 'contracts' && (
              <ContractsView
                clients={clients}
                products={products}
                catalog={contractCatalog}
                onCatalogChange={setContractCatalog}
                suppliersDirectory={suppliersDirectory}
                initialSubTab={contractsSubTab}
                navNonce={navNonce}
                savedContracts={savedContracts}
                onSaveContract={handleSaveContract}
                onDeleteSavedContract={handleDeleteSavedContract}
                onCancelContractWithReversal={handleCancelContractWithReversal}
                contractAttachments={contractAttachments}
                projects={projects}
                onAddContractAttachment={handleAddContractAttachment}
                onDeleteContractAttachment={handleDeleteContractAttachment}
                savedQuotations={quotations}
                onSaveQuotation={handleSaveQuotation}
                onDeleteQuotation={handleDeleteQuotation}
                wizardTemplates={wizardTemplates}
                onSaveWizardTemplate={handleSaveWizardTemplate}
                onDeleteWizardTemplate={handleDeleteWizardTemplate}
                onRegisterProjectFromContract={(newProj) => {
                  handleAddProject(newProj);
                }}
                onConvertContractToPipeline={handleConvertContractToPipeline}
                onAddSupplierWithDirectory={handleAddSupplierWithDirectory}
              />
            )}
            {activeTab === 'suppliers' && (
              <UnifiedSuppliersView
                suppliers={suppliers}
                products={products}
                catalog={contractCatalog}
                suppliersDirectory={suppliersDirectory}
                currency={settings.officialCurrency}
                onAddSupplier={handleAddSupplierWithDirectory}
                onUpdateSupplier={handleUpdateSupplierWithDirectory}
                onDeleteSupplier={handleDeleteSupplier}
                onAddTransaction={handleAddSupplierTransaction}
                onSupplierOperation={handleSupplierOperation}
                onAddOrLinkGoodToSupplier={handleAddOrLinkGoodToSupplier}
                onUpdateGoodSupplierTerms={handleUpdateGoodSupplierTerms}
                onRemoveGoodFromSupplier={handleRemoveGoodFromSupplier}
              />
            )}
            {activeTab === 'projects' && (
              <ProjectsView
                projects={projects}
                products={products}
                clients={clients}
                onAddProject={handleAddProject}
                onUpdateProjectStatus={handleUpdateProjectStatus}
                onToggleMilestoneStatus={handleToggleMilestoneStatus}
              />
            )}
            {activeTab === 'inventory' && (
              <InventoryView
                products={products}
                suppliers={suppliers}
                projects={projects}
                tickets={tickets}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onUpdateStock={handleUpdateStock}
                onUpdateSerials={handleUpdateSerials}
                initialOnlyLowStock={inventoryOnlyLowStock}
                navNonce={navNonce}
              />
            )}
            {activeTab === 'clients' && (
              <ClientsView
                clients={clients}
                invoices={invoices}
                dailySales={dailySales}
                onAddClient={handleAddClient}
                onUpdateClient={handleUpdateClient}
              />
            )}
            {activeTab === 'sales' && (
              <SalesHubView
                dailySales={dailySales}
                invoices={invoices}
                checks={checks}
                clients={clients}
                suppliers={suppliers}
                currencies={currencies}
                onAddDailySale={handleAddDailySale}
                onUpdateDailySale={handleUpdateDailySale}
                onCancelDailySale={handleCancelDailySale}
                onAddInvoice={handleAddInvoice}
                onUpdateInvoice={handleUpdateInvoice}
                onCancelInvoice={handleCancelInvoice}
                onAddCheck={handleAddCheck}
                onUpdateCheckStatus={handleUpdateCheckStatus}
                onUpdateInvoiceStatus={handleUpdateInvoiceStatus}
                initialSubTab={salesSubTab}
                navNonce={navNonce}
              />
            )}
            {activeTab === 'financials' && (
              <AccountingHubView
                journalEntries={journalEntries}
                expenses={expenses}
                payrolls={payrolls}
                currencies={currencies}
                partners={partners}
                clients={clients}
                suppliers={suppliers}
                products={products}
                dailySales={dailySales}
                invoices={invoices}
                checks={checks}
                partnerMovements={partnerMovements}
                onAddJournalEntry={handleAddJournalEntry}
                onAddExpense={handleAddExpense}
                onAddPayroll={handleAddPayroll}
                onTogglePayrollStatus={handleTogglePayrollStatus}
                onAddCurrency={handleAddCurrency}
                onUpdateCurrency={handleUpdateCurrency}
                initialSubTab={accountingSubTab}
                navNonce={navNonce}
              />
            )}
            {activeTab === 'solar-systems' && (
              <SolarHubView
                systems={solarSystems}
                products={products}
                onAddSystem={handleAddSolarSystem}
                onUpdateSystem={handleUpdateSolarSystem}
                onUpdateProduct={handleUpdateProduct}
                onAddProject={handleAddProject}
                initialSubTab={solarSubTab}
                navNonce={navNonce}
              />
            )}
            {activeTab === 'maintenance' && (
              <MaintenanceView
                tickets={tickets}
                projects={projects}
                products={products}
                onAddTicket={handleAddTicket}
                onUpdateStatus={handleUpdateTicketStatus}
              />
            )}
            {activeTab === 'reports' && (
              <ReportsPartnersHubView
                invoices={invoices}
                expenses={expenses}
                dailySales={dailySales}
                payrolls={payrolls}
                partners={partners}
                partnerMovements={partnerMovements}
                journalEntries={journalEntries}
                currencies={currencies}
                onAddPartner={handleAddPartner}
                onUpdatePartner={handleUpdatePartner}
                onDeletePartner={handleDeletePartner}
                onAddPartnerMovement={handleAddPartnerMovement}
                onDeletePartnerMovement={handleDeletePartnerMovement}
                initialSubTab={reportsSubTab}
                navNonce={navNonce}
              />
            )}
            {activeTab === 'public-site' && (
              <PublicSiteAdminView
                products={products}
                solarSystems={solarSystems}
                projects={projects}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onAddSolarSystem={handleAddSolarSystem}
                onUpdateSolarSystem={handleUpdateSolarSystem}
                onDeleteSolarSystem={handleDeleteSolarSystem}
                onAddProject={handleAddProject}
                onUpdateProject={handleUpdateProject}
                onDeleteProject={handleDeleteProject}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                currentTheme={currentTheme}
                onThemeChange={handleThemeChange}
                onSyncCurrencyRates={handleSyncCurrencyRates}
                onSyncPartnerFromManager={handleSyncPartnerFromManager}
                onReseedMissingProducts={handleReseedMissingProducts}
                onMigrateLocalToCloud={() => migrateLegacyLocalStorageToCloud(false)}
                onResetOperationalData={handleResetOperationalData}
                backupSnapshot={cloudBackupSnapshot}
                onRestoreBackupSnapshot={handleRestoreBackupSnapshot}
                pendingWritesCount={pendingWritesCount}
                isRetryingPendingWrites={isRetryingPendingWrites}
                onRetryPendingWrites={handleRetryPendingWrites}
              />
            )}
              </motion.div>
            </AnimatePresence>
          </MotionConfig>
        </main>
      </div>

      {/* Floating Quick Actions Menu */}
      <QuickActionsMenu
        products={products}
        clients={clients}
        partners={partners}
        dailySales={dailySales}
        invoices={invoices}
        onAddDailySale={handleAddDailySale}
        onAddExpense={handleAddExpense}
        onAddProject={handleAddProject}
        onAddJournalEntry={handleAddJournalEntry}
        onAddPartnerMovement={handleAddPartnerMovement}
        onNavigateTab={navigateToTab}
      />
    </div>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  );
}
