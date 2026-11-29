import React, { useState, useEffect } from 'react';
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
} from './mockData';
import {
  Project,
  Product,
  Invoice,
  JournalEntry,
  ProjectStatus,
  Supplier,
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
} from './types';
import { Navbar } from './components/Navbar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ProjectsView } from './components/ProjectsView';
import { InventoryView } from './components/InventoryView';
import { ClientsView } from './components/ClientsView';
import { MaintenanceView } from './components/MaintenanceView';
import { ContractsView, ContractsSubTab } from './components/ContractsView';
import { SalesHubView, SalesSubTab } from './components/SalesHubView';
import { AccountingHubView, AccountingSubTab } from './components/AccountingHubView';
import { SolarHubView, SolarSubTab } from './components/SolarHubView';
import { ReportsPartnersHubView, ReportsSubTab } from './components/ReportsPartnersHubView';
import { SettingsView } from './components/SettingsView';
import { QuickActionsMenu } from './components/QuickActionsMenu';
import { SettingsProvider, useAppSettings } from './contexts/SettingsContext';
import { getCategoryFallbackImage } from './utils/productThumbnails';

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

function AppContent() {
  const { settings } = useAppSettings();
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [contractsSubTab, setContractsSubTab] = useState<ContractsSubTab>('editor');
  const [salesSubTab, setSalesSubTab] = useState<SalesSubTab>('daily-sales');
  const [accountingSubTab, setAccountingSubTab] = useState<AccountingSubTab>('ledger');
  const [solarSubTab, setSolarSubTab] = useState<SolarSubTab>('systems');
  const [reportsSubTab, setReportsSubTab] = useState<ReportsSubTab>('reports');
  const [navNonce, setNavNonce] = useState(0);

  const navigateToTab = (tab: ActiveTab) => {
    setNavNonce((n) => n + 1);
    if (tab === 'quote-builder') {
      setContractsSubTab('quotations');
      setActiveTab('contracts');
    } else if (tab === 'suppliers') {
      setContractsSubTab('suppliers');
      setActiveTab('contracts');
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

  const [partners, setPartners] = useState<Partner[]>(() => {
    const saved = localStorage.getItem('rawafid_partners');
    return saved ? JSON.parse(saved) : initialPartners;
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

  // Handlers
  const handleAddProject = (newProj: Project) => {
    setProjects([newProj, ...projects]);
  };

  const handleUpdateProjectStatus = (projId: string, status: ProjectStatus) => {
    setProjects(projects.map((p) => (p.id === projId ? { ...p, status } : p)));
  };

  const handleAddProduct = (newProd: Product) => {
    const withImage: Product = {
      ...newProd,
      imageUrl: newProd.imageUrl || getCategoryFallbackImage(newProd.category, newProd.brand || newProd.name),
    };
    setProducts([withImage, ...products]);
  };

  const handleUpdateProduct = (updatedProd: Product) => {
    setProducts(products.map((p) => (p.id === updatedProd.id ? updatedProd : p)));
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts(products.filter((p) => p.id !== productId));
  };

  const handleUpdateStock = (productId: string, newQty: number) => {
    setProducts(products.map((p) => (p.id === productId ? { ...p, stockQty: newQty } : p)));
  };

  const handleUpdateSerials = (productId: string, serialNumbers: string[]) => {
    setProducts(products.map((p) => (p.id === productId ? { ...p, serialNumbers } : p)));
  };

  const handleReseedMissingProducts = (): number => {
    const existingIds = new Set(products.map((p) => p.id));
    const missing = initialProducts.filter((p) => !existingIds.has(p.id));
    setProducts(migrateInitialProducts(products));
    return missing.length;
  };

  const handleAddSolarSystem = (sys: SolarSystemPackage) => {
    setSolarSystems([...solarSystems, sys]);
  };

  const handleUpdateSolarSystem = (sys: SolarSystemPackage) => {
    setSolarSystems(solarSystems.map((s) => (s.id === sys.id ? sys : s)));
  };

  const handleAddCurrency = (cur: Currency) => {
    setCurrencies([...currencies, cur]);
  };

  const handleUpdateCurrency = (cur: Currency) => {
    setCurrencies(currencies.map((c) => (c.code === cur.code ? cur : c)));
  };

  const handleSyncCurrencyRates = (ilsPerUsd: number, ilsPerJod: number) => {
    const jodPerUsd = ilsPerJod > 0 ? Number((ilsPerUsd / ilsPerJod).toFixed(4)) : 0.71;
    setCurrencies((prev) =>
      prev.map((c) => {
        if (c.code === 'ILS') return { ...c, rateToUSD: ilsPerUsd };
        if (c.code === 'JOD') return { ...c, rateToUSD: jodPerUsd };
        return c;
      })
    );
  };

  const handleAddPartner = (partner: Partner) => {
    setPartners([...partners, partner]);
  };

  const handleUpdatePartner = (partner: Partner) => {
    setPartners(partners.map((p) => (p.id === partner.id ? partner : p)));
  };

  const handleDeletePartner = (partnerId: string) => {
    setPartners(partners.filter((p) => p.id !== partnerId));
  };

  const handleAddPartnerMovement = (mov: PartnerMovement) => {
    setPartnerMovements((prev) => [mov, ...prev]);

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
  };

  const handleDeletePartnerMovement = (movId: string) => {
    setPartnerMovements((prev) => prev.filter((m) => m.id !== movId));
  };

  const handleAddCheck = (chk: CheckRecord) => {
    setChecks([chk, ...checks]);
  };

  const handleUpdateCheckStatus = (id: string, status: CheckRecord['status']) => {
    setChecks(checks.map((c) => (c.id === id ? { ...c, status } : c)));
  };

  const handleAddTicket = (tkt: MaintenanceTicket) => {
    setTickets([tkt, ...tickets]);
  };

  const handleUpdateTicketStatus = (ticketId: string, status: MaintenanceTicket['status']) => {
    setTickets(tickets.map((t) => (t.id === ticketId ? { ...t, status } : t)));
  };

  const handleAddPayroll = (pay: TechnicianPayroll) => {
    setPayrolls([pay, ...payrolls]);
  };

  const handleTogglePayrollStatus = (id: string) => {
    setPayrolls(payrolls.map((p) => (p.id === id ? { ...p, status: p.status === 'paid' ? 'pending' : 'paid' } : p)));
  };

  const handleAddSupplier = (newSup: Supplier) => {
    setSuppliers([...suppliers, newSup]);
  };

  const handleUpdateSupplier = (updatedSup: Supplier) => {
    setSuppliers(suppliers.map((s) => (s.id === updatedSup.id ? updatedSup : s)));
  };

  const handleAddSupplierTransaction = (supplierId: string, tx: SupplierTransaction) => {
    setSuppliers(
      suppliers.map((sup) => {
        if (sup.id === supplierId) {
          const newBalance = tx.type === 'payment' ? sup.balance - tx.amount : sup.balance + tx.amount;
          return {
            ...sup,
            balance: newBalance,
            transactions: [...(sup.transactions || []), tx],
          };
        }
        return sup;
      })
    );
  };

  const handleAddClient = (newCli: Client) => {
    setClients([...clients, newCli]);
  };

  const handleUpdateClient = (updatedCli: Client) => {
    setClients(clients.map((c) => (c.id === updatedCli.id ? updatedCli : c)));
  };

  const handleAddDailySale = (newSale: DailySale) => {
    setDailySales([newSale, ...dailySales]);
    const je: JournalEntry = {
      id: `je-${Date.now()}`,
      date: newSale.date,
      description: `مبيعات يومية - فاتورة ${newSale.invoiceNumber} للعميل ${newSale.clientName}`,
      debitAccount:
        newSale.paymentMethod === 'cash'
          ? 'الصندوق الرئيسي (1110)'
          : newSale.paymentMethod === 'bank_transfer'
            ? 'الحساب البنكي - بنك فلسطين (1120)'
            : 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: 'إيرادات عقود التركيب والبيع (4110)',
      amount: newSale.amount,
    };
    setJournalEntries([je, ...journalEntries]);
  };

  const handleAddExpense = (newExp: ExpenseRecord) => {
    setExpenses([newExp, ...expenses]);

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
    setJournalEntries([newJe, ...journalEntries]);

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
    }
  };

  const handleAddInvoice = (newInv: Invoice) => {
    setInvoices([newInv, ...invoices]);
    const je: JournalEntry = {
      id: `je-${Date.now()}`,
      date: newInv.issueDate,
      description: `إصدار فاتورة مبيعات ${newInv.invoiceNumber} للعميل ${newInv.clientName}`,
      debitAccount: 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: 'إيرادات عقود التركيب والبيع (4110)',
      amount: newInv.totalAmount,
    };
    setJournalEntries([je, ...journalEntries]);
  };

  const handleAddJournalEntry = (entry: JournalEntry) => {
    setJournalEntries([entry, ...journalEntries]);
  };

  const lowStockCount = products.filter((p) => p.stockQty <= p.minLimit).length;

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
        projects={projects}
        invoices={invoices}
        tickets={tickets}
        onNavigateTab={navigateToTab}
      />

      {/* Main Body Layout */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Sidebar */}
        <Sidebar activeTab={activeTab} setActiveTab={navigateToTab} lowStockCount={lowStockCount} />

        {/* Content Area */}
        <main
          className={`theme-main flex-1 ${
            settings.displayDensity === 'compact' ? 'p-3 md:p-5' : 'p-4 md:p-8'
          } overflow-y-auto print:p-0 print:bg-none print:bg-white print:overflow-visible`}
        >
          <div className="max-w-7xl mx-auto print:max-w-none print:m-0">
            {activeTab === 'dashboard' && (
              <DashboardView
                projects={projects}
                products={products}
                invoices={invoices}
                partners={partners}
                partnerMovements={partnerMovements}
                expenses={expenses}
                dailySales={dailySales}
                onNavigateTab={navigateToTab}
              />
            )}
            {activeTab === 'contracts' && (
              <ContractsView
                clients={clients}
                suppliers={suppliers}
                products={products}
                initialSubTab={contractsSubTab}
                navNonce={navNonce}
                onRegisterProjectFromContract={(newProj) => {
                  handleAddProject(newProj);
                }}
                onAddSupplierToErp={handleAddSupplier}
                onUpdateSupplierInErp={handleUpdateSupplier}
                onAddSupplierTransaction={handleAddSupplierTransaction}
              />
            )}
            {activeTab === 'projects' && (
              <ProjectsView
                projects={projects}
                products={products}
                onAddProject={handleAddProject}
                onUpdateProjectStatus={handleUpdateProjectStatus}
              />
            )}
            {activeTab === 'inventory' && (
              <InventoryView
                products={products}
                suppliers={suppliers}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onUpdateStock={handleUpdateStock}
                onUpdateSerials={handleUpdateSerials}
              />
            )}
            {activeTab === 'clients' && (
              <ClientsView
                clients={clients}
                invoices={invoices}
                onAddClient={handleAddClient}
                onUpdateClient={handleUpdateClient}
              />
            )}
            {activeTab === 'sales' && (
              <SalesHubView
                dailySales={dailySales}
                invoices={invoices}
                checks={checks}
                onAddDailySale={handleAddDailySale}
                onAddInvoice={handleAddInvoice}
                onAddCheck={handleAddCheck}
                onUpdateCheckStatus={handleUpdateCheckStatus}
                initialSubTab={salesSubTab}
              />
            )}
            {activeTab === 'financials' && (
              <AccountingHubView
                journalEntries={journalEntries}
                expenses={expenses}
                payrolls={payrolls}
                currencies={currencies}
                partners={partners}
                onAddJournalEntry={handleAddJournalEntry}
                onAddExpense={handleAddExpense}
                onAddPayroll={handleAddPayroll}
                onTogglePayrollStatus={handleTogglePayrollStatus}
                onAddCurrency={handleAddCurrency}
                onUpdateCurrency={handleUpdateCurrency}
                initialSubTab={accountingSubTab}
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
              />
            )}
            {activeTab === 'maintenance' && (
              <MaintenanceView
                tickets={tickets}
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
                onAddPartner={handleAddPartner}
                onUpdatePartner={handleUpdatePartner}
                onDeletePartner={handleDeletePartner}
                onAddPartnerMovement={handleAddPartnerMovement}
                onDeletePartnerMovement={handleDeletePartnerMovement}
                initialSubTab={reportsSubTab}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                currentTheme={currentTheme}
                onThemeChange={setCurrentTheme}
                onSyncCurrencyRates={handleSyncCurrencyRates}
                onReseedMissingProducts={handleReseedMissingProducts}
              />
            )}
          </div>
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
