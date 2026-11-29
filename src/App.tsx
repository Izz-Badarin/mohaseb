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
} from './types';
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
import { SettingsProvider, useAppSettings } from './contexts/SettingsContext';
import { useAuth } from './contexts/AuthContext';
import {
  BatteryWarrantyAlert,
  computeBatteryWarrantyInfo,
} from './utils/batteryWarrantyMonitor';
import {
  ErpCollectionName,
  checkWorkspaceHasData,
  deleteErpDoc,
  pushCollectionDataset,
  saveWorkspaceSettings,
  subscribeWorkspaceCollection,
  upsertErpDoc,
} from './services/firestoreErp';
import { getCategoryFallbackImage } from './utils/productThumbnails';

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
    return {
      ...p,
      imageUrl: p.imageUrl || seed?.imageUrl || getCategoryFallbackImage(p.category, p.brand || p.name),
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
  const { settings, updateSettings } = useAppSettings();
  const { profile, isCloudActive } = useAuth();
  const canSyncCloud = Boolean(
    isCloudActive &&
      profile?.workspaceId &&
      (profile.role !== 'pending' || profile.workspaceId === `ws-${profile.uid}`)
  );
  const seededWorkspaceRef = useRef<string | null>(null);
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

  const [currentTheme, setCurrentTheme] = useState<string>(() => {
    return localStorage.getItem('rawafid_theme') || 'slate';
  });

  useEffect(() => {
    localStorage.setItem('rawafid_theme', currentTheme);
    document.documentElement.setAttribute('data-theme', currentTheme);
  }, [currentTheme]);

  // State with LocalStorage persistence
  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem('rawafid_projects');
    return saved ? JSON.parse(saved) : initialProjects;
  });

  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('rawafid_products');
    if (!saved) {
      localStorage.setItem('rawafid_catalog_v2_merged', 'true');
      return initialProducts;
    }
    const parsed: Product[] = JSON.parse(saved);
    if (!localStorage.getItem('rawafid_catalog_v2_merged')) {
      localStorage.setItem('rawafid_catalog_v2_merged', 'true');
      return migrateInitialProducts(parsed);
    }
    return parsed.map((p) => ({
      ...p,
      imageUrl: p.imageUrl || getCategoryFallbackImage(p.category, p.brand || p.name),
    }));
  });

  const [solarSystems, setSolarSystems] = useState<SolarSystemPackage[]>(() => {
    const saved = localStorage.getItem('rawafid_solar_systems');
    return saved ? JSON.parse(saved) : initialSolarSystems;
  });

  const [currencies, setCurrencies] = useState<Currency[]>(() => {
    const saved = localStorage.getItem('rawafid_currencies');
    if (!saved) return initialCurrencies;
    const parsed: Currency[] = JSON.parse(saved);
    const hasIls = parsed.some((c) => c.code === 'ILS');
    return hasIls ? parsed : [initialCurrencies[0], ...parsed];
  });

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

  const [partners, setPartners] = useState<Partner[]>(() => {
    const saved = localStorage.getItem('rawafid_partners');
    if (!saved) {
      localStorage.setItem('rawafid_partners_zero_capital_v1', 'true');
      localStorage.setItem('rawafid_partners_unified_v2', 'true');
      return initialPartners;
    }
    let parsed: Partner[] = JSON.parse(saved);
    if (!localStorage.getItem('rawafid_partners_zero_capital_v1')) {
      localStorage.setItem('rawafid_partners_zero_capital_v1', 'true');
      const savedMovsRaw = localStorage.getItem('rawafid_partner_movements_v1');
      const savedMovs: PartnerMovement[] = savedMovsRaw ? JSON.parse(savedMovsRaw) : [];
      const hasCapitalDeposit = savedMovs.some((m) => m.type === 'capital_deposit');
      if (!hasCapitalDeposit) {
        parsed = parsed.map((p) =>
          (p.id === 'part-1' || p.id === 'part-2') && p.investedCapital === 120000
            ? { ...p, investedCapital: 0 }
            : p
        );
      }
    }
    if (!localStorage.getItem('rawafid_partners_unified_v2')) {
      localStorage.setItem('rawafid_partners_unified_v2', 'true');
      parsed = normalizePartnerConsistency(parsed);
    }
    return parsed;
  });

  const [partnerMovements, setPartnerMovements] = useState<PartnerMovement[]>(() => {
    const saved = localStorage.getItem('rawafid_partner_movements_v1');
    return saved ? JSON.parse(saved) : initialPartnerMovements;
  });

  const [checks, setChecks] = useState<CheckRecord[]>(() => {
    const saved = localStorage.getItem('rawafid_checks');
    return saved ? JSON.parse(saved) : initialChecks;
  });

  const [tickets, setTickets] = useState<MaintenanceTicket[]>(() => {
    const saved = localStorage.getItem('rawafid_tickets');
    return saved ? JSON.parse(saved) : initialTickets;
  });

  const [payrolls, setPayrolls] = useState<TechnicianPayroll[]>(() => {
    const saved = localStorage.getItem('rawafid_payrolls');
    return saved ? JSON.parse(saved) : initialPayrolls;
  });

  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem('rawafid_suppliers');
    return saved ? JSON.parse(saved) : initialSuppliers;
  });

  const [clients, setClients] = useState<Client[]>(() => {
    const saved = localStorage.getItem('rawafid_clients');
    return saved ? JSON.parse(saved) : initialClients;
  });

  const [dailySales, setDailySales] = useState<DailySale[]>(() => {
    const saved = localStorage.getItem('rawafid_daily_sales');
    return saved ? JSON.parse(saved) : initialDailySales;
  });

  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => {
    const saved = localStorage.getItem('rawafid_expenses');
    return saved ? JSON.parse(saved) : initialExpenses;
  });

  const [invoices, setInvoices] = useState<Invoice[]>(() => {
    const saved = localStorage.getItem('rawafid_invoices');
    return saved ? JSON.parse(saved) : initialInvoices;
  });

  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() => {
    const saved = localStorage.getItem('rawafid_journal');
    return saved ? JSON.parse(saved) : initialJournalEntries;
  });

  const [contractCatalog, setContractCatalog] = useState<ContractEquipmentItem[]>(() => {
    try {
      const saved = localStorage.getItem('rawafid_catalog_v3');
      return saved ? JSON.parse(saved) : DEFAULT_CONTRACT_CATALOG;
    } catch {
      return DEFAULT_CONTRACT_CATALOG;
    }
  });

  const [suppliersDirectory, setSuppliersDirectory] = useState<ContractSupplierDirectoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('rawafid_suppliers_v1');
      return saved ? JSON.parse(saved) : DEFAULT_CONTRACT_SUPPLIERS;
    } catch {
      return DEFAULT_CONTRACT_SUPPLIERS;
    }
  });

  const [savedContracts, setSavedContracts] = useState<SavedContract[]>(() => {
    try {
      const saved = localStorage.getItem('rawafid_saved_contracts_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [dailyGoals, setDailyGoals] = useState<DailyGoal[]>(() => {
    try {
      const saved = localStorage.getItem('rawafid_daily_goals_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return initialDailyGoals;
  });

  const [contractAttachments, setContractAttachments] = useState<ContractAttachment[]>(() => {
    try {
      const saved = localStorage.getItem('rawafid_contract_attachments_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    if (activeTab !== 'dashboard') return;
    try {
      const saved = localStorage.getItem('rawafid_saved_contracts_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setSavedContracts(parsed);
      }
    } catch {}
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem('rawafid_projects', JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem('rawafid_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem('rawafid_solar_systems', JSON.stringify(solarSystems));
  }, [solarSystems]);

  useEffect(() => {
    localStorage.setItem('rawafid_currencies', JSON.stringify(currencies));
  }, [currencies]);

  useEffect(() => {
    localStorage.setItem('rawafid_partners', JSON.stringify(partners));
  }, [partners]);

  useEffect(() => {
    localStorage.setItem('rawafid_partner_movements_v1', JSON.stringify(partnerMovements));
  }, [partnerMovements]);

  useEffect(() => {
    localStorage.setItem('rawafid_checks', JSON.stringify(checks));
  }, [checks]);

  useEffect(() => {
    localStorage.setItem('rawafid_tickets', JSON.stringify(tickets));
  }, [tickets]);

  useEffect(() => {
    localStorage.setItem('rawafid_payrolls', JSON.stringify(payrolls));
  }, [payrolls]);

  useEffect(() => {
    localStorage.setItem('rawafid_suppliers', JSON.stringify(suppliers));
  }, [suppliers]);

  useEffect(() => {
    localStorage.setItem('rawafid_clients', JSON.stringify(clients));
  }, [clients]);

  useEffect(() => {
    localStorage.setItem('rawafid_daily_sales', JSON.stringify(dailySales));
  }, [dailySales]);

  useEffect(() => {
    localStorage.setItem('rawafid_expenses', JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem('rawafid_invoices', JSON.stringify(invoices));
  }, [invoices]);

  useEffect(() => {
    localStorage.setItem('rawafid_journal', JSON.stringify(journalEntries));
  }, [journalEntries]);

  useEffect(() => {
    try {
      localStorage.setItem('rawafid_catalog_v3', JSON.stringify(contractCatalog));
    } catch {}
  }, [contractCatalog]);

  useEffect(() => {
    try {
      localStorage.setItem('rawafid_suppliers_v1', JSON.stringify(suppliersDirectory));
    } catch {}
  }, [suppliersDirectory]);

  useEffect(() => {
    try {
      localStorage.setItem('rawafid_daily_goals_v1', JSON.stringify(dailyGoals));
    } catch {}
  }, [dailyGoals]);

  useEffect(() => {
    try {
      localStorage.setItem('rawafid_contract_attachments_v1', JSON.stringify(contractAttachments));
    } catch {}
  }, [contractAttachments]);

  // Keep suppliersDirectory synchronized with ERP suppliers
  useEffect(() => {
    setSuppliersDirectory((prev) => {
      const byId = new Map(prev.map((d) => [d.id, d]));
      let changed = false;
      suppliers.forEach((sup) => {
        const existing = byId.get(sup.id);
        const mapped: ContractSupplierDirectoryItem = {
          id: sup.id,
          name: sup.name,
          companyName: sup.companyName || sup.name,
          contactPerson: sup.contactPerson,
          phone: sup.phone,
          term: sup.paymentTerm || 'credit',
          days: sup.paymentDays ?? 30,
        };
        if (
          !existing ||
          existing.name !== mapped.name ||
          existing.companyName !== mapped.companyName ||
          existing.contactPerson !== mapped.contactPerson ||
          existing.phone !== mapped.phone ||
          existing.term !== mapped.term ||
          existing.days !== mapped.days
        ) {
          byId.set(sup.id, mapped);
          changed = true;
        }
      });
      return changed ? Array.from(byId.values()) : prev;
    });
  }, [suppliers]);

  const syncUpsert = (col: ErpCollectionName, item: Record<string, any>) => {
    if (canSyncCloud && profile?.workspaceId) {
      void upsertErpDoc(col, profile.workspaceId, item);
    }
  };

  const syncDelete = (col: ErpCollectionName, id: string) => {
    if (canSyncCloud && profile?.workspaceId) {
      void deleteErpDoc(col, id);
    }
  };

  const migrateLocalToCloud = async (): Promise<{ uploadedCount: number }> => {
    if (!canSyncCloud || !profile?.workspaceId) {
      return { uploadedCount: 0 };
    }
    const wsId = profile.workspaceId;
    let uploadedCount = 0;

    uploadedCount += await pushCollectionDataset('projects', wsId, projects);
    uploadedCount += await pushCollectionDataset('products', wsId, products);
    uploadedCount += await pushCollectionDataset('clients', wsId, clients);
    uploadedCount += await pushCollectionDataset('suppliers', wsId, suppliers);
    uploadedCount += await pushCollectionDataset('invoices', wsId, invoices);
    uploadedCount += await pushCollectionDataset('dailySales', wsId, dailySales);
    uploadedCount += await pushCollectionDataset('expenses', wsId, expenses);
    uploadedCount += await pushCollectionDataset('checks', wsId, checks);
    uploadedCount += await pushCollectionDataset('payrolls', wsId, payrolls);
    uploadedCount += await pushCollectionDataset('tickets', wsId, tickets);
    uploadedCount += await pushCollectionDataset('solarSystems', wsId, solarSystems);
    uploadedCount += await pushCollectionDataset(
      'currencies',
      wsId,
      currencies.map((c) => ({ ...c, id: c.code }))
    );
    uploadedCount += await pushCollectionDataset('partners', wsId, partners);
    uploadedCount += await pushCollectionDataset('partnerMovements', wsId, partnerMovements);
    uploadedCount += await pushCollectionDataset('journalEntries', wsId, journalEntries);
    uploadedCount += await pushCollectionDataset('contractCatalog', wsId, contractCatalog);
    uploadedCount += await pushCollectionDataset('contractAttachments', wsId, contractAttachments);
    await saveWorkspaceSettings(wsId, settings);

    return { uploadedCount };
  };

  const handleAddContractAttachment = (att: ContractAttachment) => {
    setContractAttachments((prev) => [att, ...prev.filter((x) => x.id !== att.id)]);
    syncUpsert('contractAttachments', att);
  };

  const handleDeleteContractAttachment = (id: string) => {
    setContractAttachments((prev) => prev.filter((x) => x.id !== id));
    syncDelete('contractAttachments', id);
  };

  // Phase 1: Real-Time Firestore Workspace Subscriptions + Auto-Seeding on Empty Workspace
  useEffect(() => {
    if (!canSyncCloud || !profile?.workspaceId) return;
    const wsId = profile.workspaceId;
    let active = true;
    let initialSyncSettled = false;

    const bootstrapWorkspace = async () => {
      try {
        const hasData = await checkWorkspaceHasData(wsId);
        if (!active) return;
        const seedKey = `${profile.uid}:${wsId}`;
        if (!hasData && seededWorkspaceRef.current !== seedKey) {
          seededWorkspaceRef.current = seedKey;
          await migrateLocalToCloud();
        }
      } catch {
        // Error handler already logs/raises if Firestore permissions disallow
      } finally {
        if (active) {
          initialSyncSettled = true;
        }
      }
    };
    void bootstrapWorkspace();

    const unsubscribers = [
      subscribeWorkspaceCollection<Project>('projects', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setProjects(items);
      }),
      subscribeWorkspaceCollection<Product>('products', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) {
          setProducts(
            items.map((p) => ({
              ...p,
              imageUrl: p.imageUrl || getCategoryFallbackImage(p.category, p.brand || p.name),
            }))
          );
        }
      }),
      subscribeWorkspaceCollection<Client>('clients', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setClients(items);
      }),
      subscribeWorkspaceCollection<Supplier>('suppliers', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setSuppliers(items);
      }),
      subscribeWorkspaceCollection<Invoice>('invoices', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setInvoices(items);
      }),
      subscribeWorkspaceCollection<DailySale>('dailySales', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setDailySales(items);
      }),
      subscribeWorkspaceCollection<ExpenseRecord>('expenses', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setExpenses(items);
      }),
      subscribeWorkspaceCollection<CheckRecord>('checks', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setChecks(items);
      }),
      subscribeWorkspaceCollection<TechnicianPayroll>('payrolls', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setPayrolls(items);
      }),
      subscribeWorkspaceCollection<MaintenanceTicket>('tickets', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setTickets(items);
      }),
      subscribeWorkspaceCollection<SolarSystemPackage>('solarSystems', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setSolarSystems(items);
      }),
      subscribeWorkspaceCollection<Currency>('currencies', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setCurrencies(items);
      }),
      subscribeWorkspaceCollection<Partner>('partners', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setPartners(normalizePartnerConsistency(items));
      }),
      subscribeWorkspaceCollection<PartnerMovement>('partnerMovements', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setPartnerMovements(items);
      }),
      subscribeWorkspaceCollection<JournalEntry>('journalEntries', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setJournalEntries(items);
      }),
      subscribeWorkspaceCollection<ContractEquipmentItem>('contractCatalog', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) setContractCatalog(items);
      }),
      subscribeWorkspaceCollection<SavedContract>('savedContracts', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) {
          setSavedContracts(items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')));
        }
      }),
      subscribeWorkspaceCollection<ContractAttachment>('contractAttachments', wsId, (items) => {
        if (items.length > 0 || initialSyncSettled) {
          setContractAttachments(
            items.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''))
          );
        }
      }),
    ];

    return () => {
      active = false;
      unsubscribers.forEach((unsub) => unsub());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSyncCloud, profile?.workspaceId, profile?.uid]);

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
    missing.forEach((p) => syncUpsert('products', p));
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

    if ((enrichedSale.paymentMethod === 'credit' || enrichedSale.status === 'unpaid') && matchedClient) {
      const updatedClient: Client = {
        ...matchedClient,
        balance: Number((matchedClient.balance + enrichedSale.amount).toFixed(2)),
      };
      setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
      syncUpsert('clients', updatedClient);
    }

    const je: JournalEntry = {
      id: `je-${Date.now()}`,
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
      id: `je-${Date.now()}`,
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
        id: `pm-exp-${Date.now()}`,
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

    const jeId = `je-inv-${Date.now()}`;
    const isImmediatePaid = enrichedInv.status === 'paid';
    const storedInv: Invoice = isImmediatePaid
      ? { ...enrichedInv, paidJournalId: enrichedInv.paidJournalId || jeId }
      : enrichedInv;

    setInvoices((prev) => [storedInv, ...prev]);
    syncUpsert('invoices', storedInv);

    if (!isImmediatePaid && matchedClient) {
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
    if (!inv || inv.status === status) return;

    const matchedClient = findMatchingClient(clients, inv.clientId, inv.clientName);
    const todayIso = new Date().toISOString().split('T')[0];

    let updatedInv: Invoice = { ...inv, status };

    if (status === 'paid' && !inv.paidJournalId) {
      const payJeId = `je-inv-pay-${Date.now()}`;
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
        id: `je-inv-rev-${Date.now()}`,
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

    let finalProj: Project = { ...payload.project, clientId: targetClient.id };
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

    const finalInvoice: Invoice = { ...payload.invoice, clientId: targetClient.id };
    setInvoices((prev) => [finalInvoice, ...prev]);
    syncUpsert('invoices', finalInvoice);

    const arJe: JournalEntry = {
      id: `je-ct-ar-${Date.now()}`,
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
      }));
      setChecks((prev) => [...finalChecks, ...prev]);
      finalChecks.forEach((chk) => syncUpsert('checks', chk));
    }
  };

  const handleAddDailyGoal = (goal: Omit<DailyGoal, 'id'>) => {
    const created: DailyGoal = {
      ...goal,
      id: `goal-${Date.now()}`,
    };
    setDailyGoals((prev) => [created, ...prev]);
  };

  const handleToggleDailyGoalStatus = (goalId: string) => {
    const nowIso = new Date().toISOString();
    setDailyGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goalId) return g;
        const nextStatus = g.status === 'achieved' ? 'pending' : 'achieved';
        return {
          ...g,
          status: nextStatus,
          achievedAt: nextStatus === 'achieved' ? nowIso : undefined,
        };
      })
    );
  };

  const handleDeleteDailyGoal = (goalId: string) => {
    setDailyGoals((prev) => prev.filter((g) => g.id !== goalId));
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
        onThemeChange={setCurrentTheme}
        products={products}
        clients={clients}
        suppliers={suppliers}
        projects={projects}
        invoices={invoices}
        tickets={tickets}
        checks={checks}
        onNavigateTab={navigateToTab}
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
          className={`theme-main flex-1 ${
            settings.displayDensity === 'compact' ? 'p-3 md:p-5' : 'p-4 md:p-7'
          } overflow-y-auto print:p-0 print:bg-none print:bg-white print:overflow-visible`}
        >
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
                contractAttachments={contractAttachments}
                projects={projects}
                onAddContractAttachment={handleAddContractAttachment}
                onDeleteContractAttachment={handleDeleteContractAttachment}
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
                onAddInvoice={handleAddInvoice}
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
            {activeTab === 'settings' && (
              <SettingsView
                currentTheme={currentTheme}
                onThemeChange={setCurrentTheme}
                onSyncCurrencyRates={handleSyncCurrencyRates}
                onSyncPartnerFromManager={handleSyncPartnerFromManager}
                onReseedMissingProducts={handleReseedMissingProducts}
                onMigrateLocalToCloud={migrateLocalToCloud}
                backupSnapshot={{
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
                  settings,
                }}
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
        dailySalesCount={dailySales.length}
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
