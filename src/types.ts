export type UserRole = 'manager' | 'accountant' | 'sales' | 'warehouse' | 'technician';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  roleTitle: string;
  avatar: string;
}

export type ProjectStatus = 'survey' | 'quotation' | 'active' | 'installed' | 'warranty';

export interface Currency {
  code: string;
  name: string;
  symbol: string;
  rateToUSD: number;
}

export interface Partner {
  id: string;
  name: string;
  sharePercentage: number; // نسبة الحصة %
  investedCapital: number; // رأس المال المستثمر ($)
  phone: string;
  notes: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  balance: number;
  clientType: 'residential' | 'commercial' | 'industrial';
}

export interface SupplierTransaction {
  id: string;
  supplierId: string;
  date: string;
  type: 'purchase' | 'payment' | 'return';
  description: string;
  amount: number;
  referenceNumber: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  balance: number;
  country: string;
  transactions?: SupplierTransaction[];
}

export interface ExpenseRecord {
  id: string;
  date: string;
  category: 'transport' | 'tools' | 'salaries' | 'office' | 'fuel' | 'maintenance' | 'other';
  amount: number;
  description: string;
  paymentMethod: 'cash' | 'bank_transfer';
  recordedBy: string;
}

export interface DailySale {
  id: string;
  date: string;
  invoiceNumber: string;
  clientName: string;
  projectName: string;
  amount: number;
  tax: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'check' | 'credit';
  status: 'paid' | 'partial' | 'unpaid';
  salesRep: string;
}

export interface SolarSystemPackage {
  id: string;
  name: string;
  capacityKW: number;
  price: number;
  description: string;
  components: string[];
  warrantyYears: number;
  targetAudience: 'سكني' | 'تجاري' | 'زراعي';
}

export interface MaintenanceTicket {
  id: string;
  clientName: string;
  clientPhone: string;
  systemInfo: string;
  issueDescription: string;
  status: 'open' | 'in_progress' | 'resolved';
  priority: 'normal' | 'urgent';
  date: string;
  technician: string;
}

export interface TechnicianPayroll {
  id: string;
  technicianName: string;
  projectName: string;
  amount: number;
  date: string;
  status: 'paid' | 'pending';
}

export interface CheckRecord {
  id: string;
  checkNumber: string;
  bankName: string;
  amount: number;
  dueDate: string;
  drawerName: string;
  type: 'incoming' | 'outgoing';
  status: 'pending' | 'cleared' | 'bounced';
  notes?: string;
}

export interface QuotationItem {
  productId: string;
  name: string;
  qty: number;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  category: 'panels' | 'inverters' | 'batteries' | 'cables' | 'mounting' | 'accessories';
  brand: string;
  model: string;
  costPrice: number;
  sellingPrice: number;
  stockQty: number;
  minLimit: number;
  unit: string;
  serialNumbers: string[];
  supplierName: string;
  supplierPrice: number;
}

export interface ProjectMaterial {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
}

export interface PaymentMilestone {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
  status: 'paid' | 'pending' | 'overdue';
  paymentMethod?: 'cash' | 'bank_transfer' | 'check';
}

export interface Project {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientAddress: string;
  gpsLocation?: string;
  projectName: string;
  status: ProjectStatus;
  totalContractValue: number;
  startDate: string;
  endDate?: string;
  assignedEngineer: string;
  materials: ProjectMaterial[];
  milestones: PaymentMilestone[];
  sitePhotos: string[];
  notes: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  projectId?: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  subTotal: number;
  taxAmount: number;
  totalAmount: number;
  status: 'unpaid' | 'partial' | 'paid';
  items: { description: string; qty: number; price: number; total: number }[];
}

export interface JournalEntry {
  id: string;
  date: string;
  description: string;
  debitAccount: string;
  creditAccount: string;
  amount: number;
}
