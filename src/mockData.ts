import { Product, Project, Invoice, JournalEntry, User, Supplier, ExpenseRecord, Client, DailySale, SolarSystemPackage, MaintenanceTicket, TechnicianPayroll, CheckRecord, Currency, Partner } from './types';

export const currentUser: User = {
  id: 'usr-1',
  name: 'م. عبدالله الروافد',
  role: 'manager',
  roleTitle: 'المدير العام',
  avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
};

export const initialPartners: Partner[] = [
  {
    id: 'part-1',
    name: 'المهندس عبدالله الروافد',
    sharePercentage: 60,
    investedCapital: 150000,
    phone: '+966 50 111 2233',
    notes: 'الشريك المؤسس والمدير العام'
  },
  {
    id: 'part-2',
    name: 'الشيخ فهد بن خالد التميمي',
    sharePercentage: 40,
    investedCapital: 100000,
    phone: '+966 55 444 5566',
    notes: 'شريك استراتيجي ومستثمر'
  }
];

export const initialCurrencies: Currency[] = [
  { code: 'USD', name: 'الدولار الأمريكي', symbol: '$', rateToUSD: 1.0 },
  { code: 'SAR', name: 'الريال السعودي', symbol: 'ر.س', rateToUSD: 3.75 },
  { code: 'AED', name: 'الدرهم الإماراتي', symbol: 'د.إ', rateToUSD: 3.67 },
  { code: 'EUR', name: 'اليورو الأوروبي', symbol: '€', rateToUSD: 0.95 }
];

export const initialClients: Client[] = [
  {
    id: 'cli-1',
    name: 'شركة النور للمواد الغذائية',
    phone: '+966 50 123 4567',
    email: 'info@alnoor.com',
    address: 'الرياض',
    balance: 4900,
    clientType: 'commercial'
  }
];

export const initialSuppliers: Supplier[] = [
  {
    id: 'sup-1',
    name: 'شركة جينكو سولار العالمية (Jinko Global)',
    contactPerson: 'Mr. Zhang Wei',
    phone: '+86 21 5183 3000',
    email: 'sales@jinkosolar.cn',
    balance: 14500,
    country: 'الصين'
  }
];

export const initialSolarSystems: SolarSystemPackage[] = [
  {
    id: 'sys-1',
    name: 'منظومة الروافد السكنية الذكية (5 كيلوواط)',
    capacityKW: 5,
    price: 4500,
    description: 'نظام شمسي سكني متكامل لتشغيل أحمال المنزل الأساسية.',
    components: ['9 ألواح Jinko 550W', 'إنفرتر Growatt 5kW'],
    warrantyYears: 25,
    targetAudience: 'سكني'
  }
];

export const initialChecks: CheckRecord[] = [
  {
    id: 'chk-1',
    checkNumber: 'CHK-99201',
    bankName: 'مصرف الراجحي',
    amount: 15000,
    dueDate: '2026-03-15',
    drawerName: 'شركة النور للمواد الغذائية',
    type: 'incoming',
    status: 'pending'
  }
];

export const initialTickets: MaintenanceTicket[] = [
  {
    id: 'tkt-1',
    clientName: 'د. طارق العتيبي',
    clientPhone: '+966 55 987 6543',
    systemInfo: 'منظومة 15kW - Growatt',
    issueDescription: 'طلب فحص دوري سنوي وتنظيف الألواح الشمسية.',
    status: 'open',
    priority: 'normal',
    date: '2026-02-25',
    technician: 'م. سعيد الغامدي'
  }
];

export const initialPayrolls: TechnicianPayroll[] = [
  {
    id: 'pay-1',
    technicianName: 'م. خالد الدوسري',
    projectName: 'مشروع مصنع النور 50kW',
    amount: 1500,
    date: '2026-02-15',
    status: 'paid'
  }
];

export const initialExpenses: ExpenseRecord[] = [
  {
    id: 'exp-1',
    date: '2026-02-20',
    category: 'transport',
    amount: 350,
    description: 'نقل ألواح شمسية لموقع مشروع مصنع النور',
    paymentMethod: 'cash',
    recordedBy: 'م. عبدالله الروافد'
  }
];

export const initialDailySales: DailySale[] = [
  {
    id: 'sale-1',
    date: '2026-02-20',
    invoiceNumber: 'INV-2026-001',
    clientName: 'شركة النور للمواد الغذائية',
    projectName: 'مشروع مصنع النور 50kW',
    amount: 9800,
    tax: 1278.26,
    paymentMethod: 'bank_transfer',
    status: 'paid',
    salesRep: 'محمد المبيعات'
  }
];

export const initialProducts: Product[] = [
  {
    id: 'prod-1',
    name: 'لوح شمسي 550 واط مونوكريستالين',
    category: 'panels',
    brand: 'Jinko Solar',
    model: 'Tiger Neo 550W',
    costPrice: 130,
    sellingPrice: 185,
    stockQty: 45,
    minLimit: 10,
    unit: 'لوح',
    serialNumbers: ['JK-550-2026-001', 'JK-550-2026-002'],
    supplierName: 'شركة جينكو سولار العالمية',
    supplierPrice: 125
  }
];

export const initialProjects: Project[] = [
  {
    id: 'proj-1',
    clientId: 'cli-1',
    clientName: 'شركة النور للمواد الغذائية',
    clientPhone: '+966 50 123 4567',
    clientAddress: 'الرياض',
    projectName: 'مشروع طاقة شمسية مصنع النور (50 كيلوواط)',
    status: 'active',
    totalContractValue: 24500,
    startDate: '2026-02-10',
    assignedEngineer: 'م. خالد الدوسري',
    materials: [],
    milestones: [],
    sitePhotos: [],
    notes: ''
  }
];

export const initialInvoices: Invoice[] = [
  {
    id: 'inv-1',
    invoiceNumber: 'INV-2026-001',
    projectId: 'proj-1',
    clientName: 'شركة النور للمواد الغذائية',
    issueDate: '2026-02-10',
    dueDate: '2026-02-20',
    subTotal: 8521.74,
    taxAmount: 1278.26,
    totalAmount: 9800,
    status: 'paid',
    items: [
      { description: 'دفعة مقدمة - مشروع طاقة شمسية مصنع النور', qty: 1, price: 8521.74, total: 8521.74 }
    ]
  }
];

export const initialJournalEntries: JournalEntry[] = [
  {
    id: 'je-1',
    date: '2026-02-10',
    description: 'استلام دفعة مقدمة مشروع مصنع النور',
    debitAccount: 'البنك الأهلي التجاري (1120)',
    creditAccount: 'حساب العملاء - ذمم مدينة (1210)',
    amount: 9800
  }
];
