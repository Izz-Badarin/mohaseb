import React, { useState } from 'react';
import {
  ContractCurrencyCode,
  ContractEquipmentItem,
  ContractSupplierDirectoryItem,
  PaymentTermType,
  PowerType,
  Product,
  Supplier,
  SupplierTransaction,
} from '../types';
import { CONTRACT_CURRENCY_META } from '../mockData';
import {
  Building2,
  Edit3,
  FileText,
  Globe,
  PackagePlus,
  Phone,
  Plus,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface UnifiedSuppliersViewProps {
  suppliers: Supplier[];
  products: Product[];
  catalog: ContractEquipmentItem[];
  suppliersDirectory: ContractSupplierDirectoryItem[];
  currency: ContractCurrencyCode;
  onAddSupplier: (supplier: Supplier, dirItem: ContractSupplierDirectoryItem) => void;
  onUpdateSupplier: (supplier: Supplier, dirItem: ContractSupplierDirectoryItem) => void;
  onAddTransaction: (supplierId: string, tx: SupplierTransaction) => void;
  onAddOrLinkGoodToSupplier: (params: {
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
  }) => void;
  onUpdateGoodSupplierTerms: (
    eqId: string,
    supplierId: string,
    cost: number,
    term: PaymentTermType,
    days: number
  ) => void;
}

const EQUIPMENT_CATEGORIES = [
  'ألواح شمسية',
  'طاقة الرياح',
  'عواكس (Inverters)',
  'بطاريات (BESS)',
  'قواطع وحماية',
  'هياكل وتركيب',
];

export const UnifiedSuppliersView: React.FC<UnifiedSuppliersViewProps> = ({
  suppliers,
  products,
  catalog,
  suppliersDirectory,
  currency,
  onAddSupplier,
  onUpdateSupplier,
  onAddTransaction,
  onAddOrLinkGoodToSupplier,
  onUpdateGoodSupplierTerms,
}) => {
  const { currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [isSupModalOpen, setIsSupModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [isAddTxModalOpen, setIsAddTxModalOpen] = useState(false);
  const [isAddGoodModalOpen, setIsAddGoodModalOpen] = useState(false);

  const sym = CONTRACT_CURRENCY_META[currency]?.symbol || currencySymbol;

  // Supplier form (Company Name + Supplier Person Name + Contact + Payment Terms)
  const [supForm, setSupForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    country: 'فلسطين - الخليل',
    balance: 0,
    paymentTerm: 'cheque' as PaymentTermType,
    paymentDays: 60,
  });

  // Add Good for Supplier form
  const [goodForm, setGoodForm] = useState({
    mode: 'new' as 'new' | 'existing',
    existingEqId: catalog[0]?.id || '',
    supplierId: suppliers[0]?.id || suppliersDirectory[0]?.id || '',
    category: 'ألواح شمسية',
    name: '',
    warranty: '5 سنوات',
    powerType: 'none' as PowerType,
    power: 0,
    cost: 1000,
    term: 'cheque' as PaymentTermType,
    days: 60,
  });

  const [newTx, setNewTx] = useState({
    type: 'payment' as 'purchase' | 'payment' | 'return',
    amount: 1000,
    description: '',
    referenceNumber: `TR-${Math.floor(Math.random() * 8999 + 1000)}`,
  });

  // Merge directory and ERP suppliers list cleanly
  const mergedSuppliers = suppliers.map((s) => {
    const dir = suppliersDirectory.find((d) => d.id === s.id);
    return {
      ...s,
      companyName: s.companyName || dir?.companyName || s.name,
      contactPerson: s.contactPerson || dir?.contactPerson || 'المسؤول',
      paymentTerm: s.paymentTerm || dir?.term || 'cheque',
      paymentDays: s.paymentDays ?? dir?.days ?? 60,
    };
  });

  const handleOpenAddSup = () => {
    setEditingSupplier(null);
    setSupForm({
      companyName: '',
      contactPerson: '',
      phone: '',
      email: '',
      country: 'فلسطين - الخليل',
      balance: 0,
      paymentTerm: 'cheque',
      paymentDays: 60,
    });
    setIsSupModalOpen(true);
  };

  const handleOpenEditSup = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupForm({
      companyName: sup.companyName || sup.name,
      contactPerson: sup.contactPerson,
      phone: sup.phone,
      email: sup.email,
      country: sup.country,
      balance: convertFromIls(sup.balance),
      paymentTerm: sup.paymentTerm || 'cheque',
      paymentDays: sup.paymentDays ?? 60,
    });
    setIsSupModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const company = supForm.companyName.trim();
    const person = supForm.contactPerson.trim();
    const days = supForm.paymentTerm === 'cash' ? 0 : Math.max(0, Number(supForm.paymentDays) || 0);
    const balanceIls = convertToIls(Number(supForm.balance) || 0);

    if (editingSupplier) {
      const updatedSup: Supplier = {
        ...editingSupplier,
        name: company,
        companyName: company,
        contactPerson: person,
        phone: supForm.phone,
        email: supForm.email,
        country: supForm.country,
        balance: balanceIls,
        paymentTerm: supForm.paymentTerm,
        paymentDays: days,
      };
      const updatedDir: ContractSupplierDirectoryItem = {
        id: editingSupplier.id,
        name: company,
        companyName: company,
        contactPerson: person,
        phone: supForm.phone,
        term: supForm.paymentTerm,
        days,
      };
      onUpdateSupplier(updatedSup, updatedDir);
    } else {
      const newId = `sup-${Date.now()}`;
      const newSup: Supplier = {
        id: newId,
        name: company,
        companyName: company,
        contactPerson: person,
        phone: supForm.phone || '0590000000',
        email: supForm.email || 'supplier@rawafed.ps',
        country: supForm.country,
        balance: balanceIls,
        paymentTerm: supForm.paymentTerm,
        paymentDays: days,
        transactions: [],
      };
      const newDir: ContractSupplierDirectoryItem = {
        id: newId,
        name: company,
        companyName: company,
        contactPerson: person,
        phone: supForm.phone || '0590000000',
        term: supForm.paymentTerm,
        days,
      };
      onAddSupplier(newSup, newDir);
    }
    setIsSupModalOpen(false);
  };

  const handleOpenAddGoodForSupplier = (supplierId?: string) => {
    const targetSupId = supplierId || mergedSuppliers[0]?.id || '';
    const sup = mergedSuppliers.find((s) => s.id === targetSupId);
    setGoodForm({
      mode: 'new',
      existingEqId: catalog[0]?.id || '',
      supplierId: targetSupId,
      category: 'ألواح شمسية',
      name: '',
      warranty: '5 سنوات',
      powerType: 'none',
      power: 0,
      cost: 1000,
      term: sup?.paymentTerm || 'cheque',
      days: sup?.paymentDays ?? 60,
    });
    setIsAddGoodModalOpen(true);
  };

  const handleSaveGood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goodForm.supplierId) return;
    if (goodForm.mode === 'new' && !goodForm.name.trim()) return;

    onAddOrLinkGoodToSupplier({
      existingEqId: goodForm.mode === 'existing' ? goodForm.existingEqId : undefined,
      category: goodForm.category,
      name: goodForm.name.trim(),
      warranty: goodForm.warranty.trim() || '5 سنوات',
      powerType: goodForm.powerType,
      power: goodForm.powerType === 'none' ? 0 : Number(goodForm.power) || 0,
      supplierId: goodForm.supplierId,
      cost: Number(goodForm.cost) || 0,
      term: goodForm.term,
      days: goodForm.term === 'cash' ? 0 : Math.max(0, Number(goodForm.days) || 0),
    });
    setIsAddGoodModalOpen(false);
  };

  const handleCreateTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    const amountIls = convertToIls(Number(newTx.amount) || 0);
    const tx: SupplierTransaction = {
      id: `st-${Date.now()}`,
      supplierId: selectedSupplier.id,
      date: new Date().toISOString().split('T')[0],
      type: newTx.type,
      description:
        newTx.description || (newTx.type === 'payment' ? 'سداد مالي للمورد' : 'أمر شراء بضاعة'),
      amount: amountIls,
      referenceNumber: newTx.referenceNumber,
    };

    onAddTransaction(selectedSupplier.id, tx);
    setIsAddTxModalOpen(false);
    setNewTx({
      type: 'payment',
      amount: 1000,
      description: '',
      referenceNumber: `TR-${Math.floor(Math.random() * 8999 + 1000)}`,
    });

    const updatedBalance =
      newTx.type === 'payment'
        ? selectedSupplier.balance - amountIls
        : selectedSupplier.balance + amountIls;
    const updatedTransactions = [...(selectedSupplier.transactions || []), tx];
    setSelectedSupplier({
      ...selectedSupplier,
      balance: updatedBalance,
      transactions: updatedTransactions,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Truck className="w-6 h-6 text-amber-400" />
            إدارة الموردين وبضائعهم وأسعارهم (شيكات / كاش) والذمم
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            أضف اسم المورد واسم شركته، وأضف كل صنف بضاعة بسعره مع تحديد ما إذا كان الصنف يقبل شيكات أو كاش فقط، وتابع الحسابات المالية.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleOpenAddGoodForSupplier()}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg transition flex items-center gap-2"
          >
            <PackagePlus className="w-4 h-4" />
            إضافة بضاعة وسعر لمورد
          </button>
          <button
            type="button"
            onClick={handleOpenAddSup}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            إضافة مورد وشركة جديدة
          </button>
        </div>
      </div>

      {/* Suppliers Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {mergedSuppliers.map((sup) => {
          const linkedCatalogGoods = catalog.filter((eq) =>
            eq.suppliers.some((sp) => sp.supplierId === sup.id)
          );
          const erpProductsCount = products.filter(
            (p) => p.supplierName === sup.name || p.supplierName === sup.companyName
          ).length;
          const isDebt = sup.balance > 0;
          const isCredit = sup.balance < 0;

          return (
            <div
              key={sup.id}
              className="bg-slate-900/95 rounded-2xl border border-slate-800 p-5 shadow-lg flex flex-col justify-between hover:border-amber-500/40 transition space-y-4"
            >
              {/* Top Info */}
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-medium">
                        {sup.country}
                      </span>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded font-bold ${
                          sup.paymentTerm === 'cash'
                            ? 'bg-red-500/15 text-red-400 border border-red-500/25'
                            : sup.paymentTerm === 'cheque'
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                            : 'bg-blue-500/15 text-blue-400 border border-blue-500/25'
                        }`}
                      >
                        {sup.paymentTerm === 'cash'
                          ? 'افتراضي: كاش فقط'
                          : sup.paymentTerm === 'cheque'
                          ? `افتراضي: شيكات (${sup.paymentDays || 60} يوم)`
                          : `افتراضي: آجل (${sup.paymentDays || 30} يوم)`}
                      </span>
                    </div>
                    <h3 className="font-black text-white text-base flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                      {sup.companyName}
                    </h3>
                    <p className="text-xs text-amber-300 font-semibold flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" />
                      اسم المورد: {sup.contactPerson}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenEditSup(sup)}
                    className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
                    title="تعديل بيانات المورد والشركة"
                  >
                    <Edit3 className="w-4 h-4 text-amber-400" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-slate-300 pt-2 border-t border-slate-800">
                  <span className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-amber-400" /> {sup.phone}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-amber-400" /> {sup.email}
                  </span>
                </div>

                {/* Goods & Per-Item Pricing / Cheque-vs-Cash Rules */}
                <div className="bg-slate-950/70 rounded-xl border border-slate-800 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      بضائع هذا المورد وأسعارها ({linkedCatalogGoods.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenAddGoodForSupplier(sup.id)}
                      className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20"
                    >
                      <Plus className="w-3 h-3" /> إضافة بضاعة
                    </button>
                  </div>

                  {linkedCatalogGoods.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-2 text-center">
                      لا توجد بضائع مربوطة بعد. اضغط «+ إضافة بضاعة» لإضافة صنف وسعره (شيك أو كاش).
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {linkedCatalogGoods.map((eq) => {
                        const sp = eq.suppliers.find((x) => x.supplierId === sup.id);
                        if (!sp) return null;
                        return (
                          <div
                            key={eq.id}
                            className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-[10px] text-amber-400 font-semibold">{eq.category}</span>
                                <div className="font-bold text-white leading-snug">{eq.name}</div>
                              </div>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                                  sp.term === 'cash'
                                    ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                                    : sp.term === 'cheque'
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                    : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                                }`}
                              >
                                {sp.term === 'cash'
                                  ? 'كاش فقط'
                                  : sp.term === 'cheque'
                                  ? `يقبل شيك (${sp.days} يوم)`
                                  : `آجل (${sp.days} يوم)`}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <label className="text-slate-400">السعر ({sym}):</label>
                              <input
                                type="number"
                                step="any"
                                value={sp.cost}
                                onChange={(e) =>
                                  onUpdateGoodSupplierTerms(
                                    eq.id,
                                    sup.id,
                                    parseFloat(e.target.value) || 0,
                                    sp.term,
                                    sp.days
                                  )
                                }
                                className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-center"
                              />

                              <select
                                value={sp.term}
                                onChange={(e) => {
                                  const nextTerm = e.target.value as PaymentTermType;
                                  onUpdateGoodSupplierTerms(
                                    eq.id,
                                    sup.id,
                                    sp.cost,
                                    nextTerm,
                                    nextTerm === 'cash' ? 0 : sp.days || 60
                                  );
                                }}
                                className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white"
                              >
                                <option value="cheque">يقبل شيك</option>
                                <option value="cash">كاش فقط</option>
                                <option value="credit">آجل</option>
                              </select>

                              {sp.term !== 'cash' && (
                                <input
                                  type="number"
                                  min={0}
                                  value={sp.days}
                                  onChange={(e) =>
                                    onUpdateGoodSupplierTerms(
                                      eq.id,
                                      sup.id,
                                      sp.cost,
                                      sp.term,
                                      parseInt(e.target.value, 10) || 0
                                    )
                                  }
                                  className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white text-center font-mono"
                                  title="أيام الأجل"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Balance & Ledger Action */}
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                    isDebt
                      ? 'bg-amber-950/30 border-amber-500/30 text-amber-400'
                      : isCredit
                      ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400'
                      : 'bg-slate-950/50 border-slate-800 text-slate-400'
                  }`}
                >
                  <span>رصيد المورد (ذمم) • أصناف المخزون ({erpProductsCount}):</span>
                  <span className="font-bold font-mono text-sm">
                    {isDebt
                      ? `له مستحق: ${formatMoney(sup.balance)}`
                      : isCredit
                      ? `عليه للشركة: ${formatMoney(Math.abs(sup.balance))}`
                      : `خالص (${formatMoney(0)})`}
                  </span>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedSupplier(sup)}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700 text-xs font-medium transition flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" /> دفتر المعاملات المالية والدفعات
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Supplier Modal */}
      {isSupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingSupplier ? 'تعديل بيانات المورد والشركة' : 'إضافة مورد وشركة جديدة'}
              </h3>
              <button onClick={() => setIsSupModalOpen(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم الشركة *</label>
                <input
                  type="text"
                  required
                  value={supForm.companyName}
                  onChange={(e) => setSupForm({ ...supForm, companyName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="مثال: شركة النور للطاقة - الخليل"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم المورد (الشخص المسؤول) *</label>
                <input
                  type="text"
                  required
                  value={supForm.contactPerson}
                  onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="مثال: أ. سامر الجعبري"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    required
                    value={supForm.phone}
                    onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                    placeholder="059xxxxxxx"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المدينة / الدولة</label>
                  <input
                    type="text"
                    required
                    value={supForm.country}
                    onChange={(e) => setSupForm({ ...supForm, country: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    value={supForm.email}
                    onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                    placeholder="info@supplier.ps"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الرصيد الحالي ({currencySymbol})</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={supForm.balance}
                    onChange={(e) => setSupForm({ ...supForm, balance: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">شروط الدفع الافتراضية</label>
                  <select
                    value={supForm.paymentTerm}
                    onChange={(e) => setSupForm({ ...supForm, paymentTerm: e.target.value as PaymentTermType })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="cheque">يقبل شيكات</option>
                    <option value="cash">كاش فقط (Cash Only)</option>
                    <option value="credit">ذمم / آجل</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">مدة الأجل (أيام)</label>
                  <input
                    type="number"
                    min={0}
                    disabled={supForm.paymentTerm === 'cash'}
                    value={supForm.paymentTerm === 'cash' ? 0 : supForm.paymentDays}
                    onChange={(e) => setSupForm({ ...supForm, paymentDays: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSupModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  حفظ المورد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Good / Price / Cheque-vs-Cash Rule to Supplier Modal */}
      {isAddGoodModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl max-w-lg w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <PackagePlus className="w-5 h-5 text-emerald-400" />
                إضافة بضاعة وسعرها لمورد (تحديد شيك أم كاش)
              </h3>
              <button onClick={() => setIsAddGoodModalOpen(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveGood} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">المورد والشركة *</label>
                <select
                  required
                  value={goodForm.supplierId}
                  onChange={(e) => setGoodForm({ ...goodForm, supplierId: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  {mergedSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName} — ({s.contactPerson})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGoodForm({ ...goodForm, mode: 'new' })}
                  className={`py-2 rounded-xl font-bold border transition ${
                    goodForm.mode === 'new'
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-950 text-slate-300 border-slate-700'
                  }`}
                >
                  إضافة صنف بضاعة جديد
                </button>
                <button
                  type="button"
                  onClick={() => setGoodForm({ ...goodForm, mode: 'existing' })}
                  className={`py-2 rounded-xl font-bold border transition ${
                    goodForm.mode === 'existing'
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-950 text-slate-300 border-slate-700'
                  }`}
                >
                  ربط بصنف موجود في الكتالوج
                </button>
              </div>

              {goodForm.mode === 'existing' ? (
                <div>
                  <label className="block text-slate-300 font-medium mb-1">اختر الصنف من الكتالوج</label>
                  <select
                    value={goodForm.existingEqId}
                    onChange={(e) => setGoodForm({ ...goodForm, existingEqId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    {catalog.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.category}: {eq.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-medium mb-1">التصنيف</label>
                      <select
                        value={goodForm.category}
                        onChange={(e) => setGoodForm({ ...goodForm, category: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      >
                        {EQUIPMENT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-300 font-medium mb-1">الكفالة</label>
                      <input
                        type="text"
                        value={goodForm.warranty}
                        onChange={(e) => setGoodForm({ ...goodForm, warranty: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-medium mb-1">اسم البضاعة والمواصفات الفنية *</label>
                    <input
                      type="text"
                      required
                      value={goodForm.name}
                      onChange={(e) => setGoodForm({ ...goodForm, name: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      placeholder="مثال: لوح شمسي Jinko 720W أو عاكس Deye 8kW"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-medium mb-1">نوع القدرة</label>
                      <select
                        value={goodForm.powerType}
                        onChange={(e) => {
                          const pt = e.target.value as PowerType;
                          setGoodForm({
                            ...goodForm,
                            powerType: pt,
                            power: pt === 'none' ? 0 : pt === 'solar_w' ? 720 : pt === 'inverter_kw' ? 12 : 3,
                          });
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="none">بدون قدرة إنتاجية</option>
                        <option value="solar_w">لوح شمسي (واط W)</option>
                        <option value="inverter_kw">عاكس (كيلوواط kW)</option>
                        <option value="wind_kw">توربين رياح (كيلوواط kW)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-300 font-medium mb-1">قيمة القدرة</label>
                      <input
                        type="number"
                        min={0}
                        disabled={goodForm.powerType === 'none'}
                        value={goodForm.power}
                        onChange={(e) => setGoodForm({ ...goodForm, power: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-50"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">سعر التكلفة ({sym})</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={goodForm.cost}
                    onChange={(e) => setGoodForm({ ...goodForm, cost: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-amber-400 font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">دفع هذا الصنف</label>
                  <select
                    value={goodForm.term}
                    onChange={(e) => setGoodForm({ ...goodForm, term: e.target.value as PaymentTermType })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="cheque">يقبل شيكات</option>
                    <option value="cash">كاش فقط</option>
                    <option value="credit">آجل / ذمم</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">أيام الشيك/الأجل</label>
                  <input
                    type="number"
                    min={0}
                    disabled={goodForm.term === 'cash'}
                    value={goodForm.term === 'cash' ? 0 : goodForm.days}
                    onChange={(e) => setGoodForm({ ...goodForm, days: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-50 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddGoodModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  حفظ البضاعة والسعر
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Ledger Modal */}
      {selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs text-amber-400 font-semibold">دفتر حسابات المورد والشركة</span>
                <h3 className="text-xl font-bold text-white">
                  {selectedSupplier.companyName || selectedSupplier.name} — {selectedSupplier.contactPerson}
                </h3>
              </div>
              <button
                onClick={() => setSelectedSupplier(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-1">
                <span className="text-slate-400">الموقع والهاتف:</span>
                <p className="font-bold text-white">
                  {selectedSupplier.country} - {selectedSupplier.phone}
                </p>
              </div>
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-1">
                <span className="text-slate-400">اسم المورد:</span>
                <p className="font-bold text-white">{selectedSupplier.contactPerson}</p>
              </div>
              <div className="bg-amber-500/10 p-4 rounded-xl border border-amber-500/30 text-xs space-y-1 text-center">
                <span className="text-amber-400">رصيد المورد (ذمم دائنة):</span>
                <p className="text-lg font-black text-amber-400 font-mono">
                  {formatMoney(selectedSupplier.balance)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-400" /> سجل المعاملات المالية
              </h4>
              <button
                onClick={() => setIsAddTxModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> تسجيل معاملة جديدة
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400">
                  <tr>
                    <th className="p-3">التاريخ</th>
                    <th className="p-3">رقم المرجع</th>
                    <th className="p-3">نوع الحركة</th>
                    <th className="p-3">البيان</th>
                    <th className="p-3">المبلغ ({currencySymbol})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {selectedSupplier.transactions && selectedSupplier.transactions.length > 0 ? (
                    selectedSupplier.transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-800/40">
                        <td className="p-3 text-slate-400 font-mono">{tx.date}</td>
                        <td className="p-3 font-mono text-amber-400">{tx.referenceNumber}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                              tx.type === 'purchase'
                                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                                : tx.type === 'payment'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                            }`}
                          >
                            {tx.type === 'purchase' ? 'أمر شراء' : tx.type === 'payment' ? 'سداد مالي' : 'مرتجع'}
                          </span>
                        </td>
                        <td className="p-3 text-white font-medium">{tx.description}</td>
                        <td className="p-3 font-bold font-mono text-white">{formatMoney(tx.amount)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="text-center py-6 text-slate-400">
                        لا توجد معاملات مالية مسجلة لهذا المورد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {isAddTxModalOpen && selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                تسجيل معاملة مع {selectedSupplier.companyName || selectedSupplier.name}
              </h3>
              <button onClick={() => setIsAddTxModalOpen(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTx} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">نوع المعاملة</label>
                <select
                  value={newTx.type}
                  onChange={(e) => setNewTx({ ...newTx, type: e.target.value as 'purchase' | 'payment' | 'return' })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="payment">سداد مالي للمورد (Payment)</option>
                  <option value="purchase">أمر شراء بضاعة (Purchase)</option>
                  <option value="return">مرتجع بضاعة (Return)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">المبلغ ({currencySymbol})</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={newTx.amount}
                  onChange={(e) => setNewTx({ ...newTx, amount: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">رقم المرجع</label>
                <input
                  type="text"
                  required
                  value={newTx.referenceNumber}
                  onChange={(e) => setNewTx({ ...newTx, referenceNumber: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">البيان / الوصف</label>
                <input
                  type="text"
                  required
                  value={newTx.description}
                  onChange={(e) => setNewTx({ ...newTx, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddTxModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  حفظ المعاملة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
