import React, { useState, useEffect } from 'react';
import { currentUser as defaultUser, initialProducts, initialProjects, initialInvoices, initialJournalEntries, initialSuppliers, initialExpenses, initialClients, initialDailySales, initialSolarSystems, initialTickets, initialPayrolls, initialChecks, initialCurrencies, initialPartners } from './mockData';
import { User, UserRole, Project, Product, Invoice, JournalEntry, ProjectStatus, Supplier, SupplierTransaction, ExpenseRecord, Client, DailySale, SolarSystemPackage, MaintenanceTicket, TechnicianPayroll, CheckRecord, Currency, Partner } from './types';
import { Navbar } from './components/Navbar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ProjectsView } from './components/ProjectsView';
import { InventoryView } from './components/InventoryView';
import { SalesView } from './components/SalesView';
import { CalculatorView } from './components/CalculatorView';
import { FinancialsView } from './components/FinancialsView';
import { SupplierLedgerView } from './components/SupplierLedgerView';
import { DailyExpensesView } from './components/DailyExpensesView';
import { ClientsView } from './components/ClientsView';
import { DailySalesView } from './components/DailySalesView';
import { SolarSystemsView } from './components/SolarSystemsView';
import { MaintenanceView } from './components/MaintenanceView';
import { PayrollView } from './components/PayrollView';
import { ReportsView } from './components/ReportsView';
import { QuotationBuilderView } from './components/QuotationBuilderView';
import { ChecksView } from './components/ChecksView';
import { CurrenciesView } from './components/CurrenciesView';
import { PartnersView } from './components/PartnersView';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User>(defaultUser);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [currentTheme, setCurrentTheme] = useState<string>(() => {
    return localStorage.getItem('rawafid_theme') || 'slate';
  });

  useEffect(() => {
    localStorage.setItem('rawafid_theme', currentTheme);
  }, [currentTheme]);

  // State with LocalStorage persistence
  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem('rawafid_projects');
    return saved ? JSON.parse(saved) : initialProjects;
  });

  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('rawafid_products');
    return saved ? JSON.parse(saved) : initialProducts;
  });

  const [solarSystems, setSolarSystems] = useState<SolarSystemPackage[]>(() => {
    const saved = localStorage.getItem('rawafid_solar_systems');
    return saved ? JSON.parse(saved) : initialSolarSystems;
  });

  const [currencies, setCurrencies] = useState<Currency[]>(() => {
    const saved = localStorage.getItem('rawafid_currencies');
    return saved ? JSON.parse(saved) : initialCurrencies;
  });

  const [partners, setPartners] = useState<Partner[]>(() => {
    const saved = localStorage.getItem('rawafid_partners');
    return saved ? JSON.parse(saved) : initialPartners;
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
  const handleRoleChange = (role: UserRole) => {
    const roleTitles: Record<UserRole, string> = {
      manager: 'المدير العام',
      accountant: 'المحاسب المالي',
      sales: 'مسؤول المبيعات',
      warehouse: 'أمين المستودع',
      technician: 'مهندس الموقع والفني'
    };
    setCurrentUser({
      ...currentUser,
      role,
      roleTitle: roleTitles[role]
    });
  };

  const handleAddProject = (newProj: Project) => {
    setProjects([newProj, ...projects]);
  };

  const handleUpdateProjectStatus = (projId: string, status: ProjectStatus) => {
    setProjects(projects.map(p => p.id === projId ? { ...p, status } : p));
  };

  const handleAddProduct = (newProd: Product) => {
    setProducts([newProd, ...products]);
  };

  const handleUpdateStock = (productId: string, newQty: number) => {
    setProducts(products.map(p => p.id === productId ? { ...p, stockQty: newQty } : p));
  };

  const handleUpdateSerials = (productId: string, serialNumbers: string[]) => {
    setProducts(products.map(p => p.id === productId ? { ...p, serialNumbers } : p));
  };

  const handleAddSolarSystem = (sys: SolarSystemPackage) => {
    setSolarSystems([...solarSystems, sys]);
  };

  const handleUpdateSolarSystem = (sys: SolarSystemPackage) => {
    setSolarSystems(solarSystems.map(s => s.id === sys.id ? sys : s));
  };

  const handleAddCurrency = (cur: Currency) => {
    setCurrencies([...currencies, cur]);
  };

  const handleUpdateCurrency = (cur: Currency) => {
    setCurrencies(currencies.map(c => c.code === cur.code ? cur : c));
  };

  const handleAddPartner = (partner: Partner) => {
    setPartners([...partners, partner]);
  };

  const handleUpdatePartner = (partner: Partner) => {
    setPartners(partners.map(p => p.id === partner.id ? partner : p));
  };

  const handleAddCheck = (chk: CheckRecord) => {
    setChecks([chk, ...checks]);
  };

  const handleUpdateCheckStatus = (id: string, status: CheckRecord['status']) => {
    setChecks(checks.map(c => c.id === id ? { ...c, status } : c));
  };

  const handleAddTicket = (tkt: MaintenanceTicket) => {
    setTickets([tkt, ...tickets]);
  };

  const handleUpdateTicketStatus = (ticketId: string, status: MaintenanceTicket['status']) => {
    setTickets(tickets.map(t => t.id === ticketId ? { ...t, status } : t));
  };

  const handleAddPayroll = (pay: TechnicianPayroll) => {
    setPayrolls([pay, ...payrolls]);
  };

  const handleTogglePayrollStatus = (id: string) => {
    setPayrolls(payrolls.map(p => p.id === id ? { ...p, status: p.status === 'paid' ? 'pending' : 'paid' } : p));
  };

  const handleAddSupplier = (newSup: Supplier) => {
    setSuppliers([...suppliers, newSup]);
  };

  const handleUpdateSupplier = (updatedSup: Supplier) => {
    setSuppliers(suppliers.map(s => s.id === updatedSup.id ? updatedSup : s));
  };

  const handleAddSupplierTransaction = (supplierId: string, tx: SupplierTransaction) => {
    setSuppliers(suppliers.map(sup => {
      if (sup.id === supplierId) {
        const newBalance = tx.type === 'payment' ? sup.balance - tx.amount : sup.balance + tx.amount;
        return {
          ...sup,
          balance: newBalance,
          transactions: [...(sup.transactions || []), tx]
        };
      }
      return sup;
    }));
  };

  const handleAddClient = (newCli: Client) => {
    setClients([...clients, newCli]);
  };

  const handleUpdateClient = (updatedCli: Client) => {
    setClients(clients.map(c => c.id === updatedCli.id ? updatedCli : c));
  };

  const handleAddDailySale = (newSale: DailySale) => {
    setDailySales([newSale, ...dailySales]);
    const je: JournalEntry = {
      id: `je-${Date.now()}`,
      date: newSale.date,
      description: `مبيعات يومية - فاتورة ${newSale.invoiceNumber} للعميل ${newSale.clientName}`,
      debitAccount: newSale.paymentMethod === 'cash' ? 'الصندوق الرئيسي (1110)' : newSale.paymentMethod === 'bank_transfer' ? 'البنك الأهلي التجاري (1120)' : 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: 'إيرادات عقود التركيب والبيع (4110)',
      amount: newSale.amount
    };
    setJournalEntries([je, ...journalEntries]);
  };

  const handleAddExpense = (newExp: ExpenseRecord) => {
    setExpenses([newExp, ...expenses]);
    const newJe: JournalEntry = {
      id: `je-${Date.now()}`,
      date: newExp.date,
      description: `مصروف يومي: ${newExp.description}`,
      debitAccount: 'مصاريف تشغيلية (5100)',
      creditAccount: newExp.paymentMethod === 'cash' ? 'الصندوق الرئيسي (1110)' : 'البنك (1120)',
      amount: newExp.amount
    };
    setJournalEntries([newJe, ...journalEntries]);
  };

  const handleAddInvoice = (newInv: Invoice) => {
    setInvoices([newInv, ...invoices]);
    const je: JournalEntry = {
      id: `je-${Date.now()}`,
      date: newInv.issueDate,
      description: `إصدار فاتورة مبيعات ${newInv.invoiceNumber} للعميل ${newInv.clientName}`,
      debitAccount: 'حساب العملاء - ذمم مدينة (1210)',
      creditAccount: 'إيرادات عقود التركيب والبيع (4110)',
      amount: newInv.totalAmount
    };
    setJournalEntries([je, ...journalEntries]);
  };

  const handleAddJournalEntry = (entry: JournalEntry) => {
    setJournalEntries([entry, ...journalEntries]);
  };

  const lowStockCount = products.filter(p => p.stockQty <= p.minLimit).length;

  // Theme styling map
  const themeClasses: Record<string, string> = {
    slate: 'bg-slate-950 text-slate-100',
    solar: 'bg-stone-950 text-amber-50',
    midnight: 'bg-zinc-950 text-blue-50',
    emerald: 'bg-teal-950 text-emerald-50'
  };

  return (
    <div className={`min-h-screen ${themeClasses[currentTheme] || themeClasses.slate} flex flex-col font-sans`} dir="rtl">
      
      {/* Top Navbar */}
      <Navbar
        currentUser={currentUser}
        onRoleChange={handleRoleChange}
        currentTheme={currentTheme}
        onThemeChange={setCurrentTheme}
      />

      {/* Main Body Layout */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        
        {/* Sidebar */}
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} lowStockCount={lowStockCount} />

        {/* Content Area */}
        <main className="flex-1 p-4 md:p-8 overflow-y-auto bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
          <div className="max-w-7xl mx-auto">
            {activeTab === 'dashboard' && (
              <DashboardView
                projects={projects}
                products={products}
                invoices={invoices}
                onNavigateTab={setActiveTab}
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
                onAddProduct={handleAddProduct}
                onUpdateStock={handleUpdateStock}
                onUpdateSerials={handleUpdateSerials}
              />
            )}
            {activeTab === 'solar-systems' && (
              <SolarSystemsView
                systems={solarSystems}
                onAddSystem={handleAddSolarSystem}
                onUpdateSystem={handleUpdateSolarSystem}
              />
            )}
            {activeTab === 'quote-builder' && (
              <QuotationBuilderView
                products={products}
              />
            )}
            {activeTab === 'checks' && (
              <ChecksView
                checks={checks}
                onAddCheck={handleAddCheck}
                onUpdateStatus={handleUpdateCheckStatus}
              />
            )}
            {activeTab === 'currencies' && (
              <CurrenciesView
                currencies={currencies}
                onAddCurrency={handleAddCurrency}
                onUpdateCurrency={handleUpdateCurrency}
              />
            )}
            {activeTab === 'maintenance' && (
              <MaintenanceView
                tickets={tickets}
                onAddTicket={handleAddTicket}
                onUpdateStatus={handleUpdateTicketStatus}
              />
            )}
            {activeTab === 'payroll' && (
              <PayrollView
                payrolls={payrolls}
                onAddPayroll={handleAddPayroll}
                onToggleStatus={handleTogglePayrollStatus}
              />
            )}
            {activeTab === 'reports' && (
              <ReportsView
                invoices={invoices}
                expenses={expenses}
                dailySales={dailySales}
                payrolls={payrolls}
                partners={partners}
              />
            )}
            {activeTab === 'partners' && (
              <PartnersView
                partners={partners}
                onAddPartner={handleAddPartner}
                onUpdatePartner={handleUpdatePartner}
                totalNetProfit={dailySales.reduce((sum, s) => sum + s.amount, 0) - (expenses.reduce((sum, e) => sum + e.amount, 0) + payrolls.filter(p => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0))}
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
            {activeTab === 'suppliers' && (
              <SupplierLedgerView
                suppliers={suppliers}
                products={products}
                onAddTransaction={handleAddSupplierTransaction}
                onAddSupplier={handleAddSupplier}
                onUpdateSupplier={handleUpdateSupplier}
              />
            )}
            {activeTab === 'daily-sales' && (
              <DailySalesView
                dailySales={dailySales}
                onAddDailySale={handleAddDailySale}
              />
            )}
            {activeTab === 'expenses' && (
              <DailyExpensesView
                expenses={expenses}
                onAddExpense={handleAddExpense}
              />
            )}
            {activeTab === 'sales' && (
              <SalesView
                invoices={invoices}
                onAddInvoice={handleAddInvoice}
              />
            )}
            {activeTab === 'calculator' && (
              <CalculatorView
                products={products}
                onAddProject={handleAddProject}
              />
            )}
            {activeTab === 'financials' && (
              <FinancialsView
                journalEntries={journalEntries}
                onAddJournalEntry={handleAddJournalEntry}
              />
            )}
          </div>
        </main>

      </div>

    </div>
  );
}
