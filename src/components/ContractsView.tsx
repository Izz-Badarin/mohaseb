import React, { useState, useEffect, useMemo } from 'react';
import {
  Client,
  ContractCurrencyCode,
  ContractEquipmentItem,
  ContractState,
  ContractSupplierDirectoryItem,
  ContractType,
  ContractWizardTemplate,
  PaymentTermType,
  PowerType,
  Product,
  Project,
  SavedContract,
  Supplier,
  SupplierTransaction,
} from '../types';
import {
  COMPANY_INFO,
  CONTRACT_CURRENCY_META,
  DEFAULT_CONTRACT_CATALOG,
  DEFAULT_CONTRACT_STATE,
  DEFAULT_CONTRACT_SUPPLIERS,
} from '../mockData';
import { RawafidLogo } from './RawafidLogo';
import { ContractQuestionWizard } from './ContractQuestionWizard';
import { QuotationBuilderView } from './QuotationBuilderView';
import { UnifiedSuppliersView } from './UnifiedSuppliersView';
import {
  FileSignature,
  Printer,
  Upload,
  PackagePlus,
  Building2,
  Lock,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  FolderPlus,
  RotateCcw,
  Sparkles,
  BookmarkCheck,
  FileText,
  Truck,
  Copy,
  FolderOpen,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

export type ContractsSubTab = 'editor' | 'wizard' | 'saved' | 'quotations' | 'suppliers';

interface ContractsViewProps {
  clients: Client[];
  suppliers: Supplier[];
  products: Product[];
  onRegisterProjectFromContract?: (project: Project) => void;
  onAddSupplierToErp?: (supplier: Supplier) => void;
  onUpdateSupplierInErp?: (supplier: Supplier) => void;
  onAddSupplierTransaction?: (supplierId: string, tx: SupplierTransaction) => void;
  initialSubTab?: ContractsSubTab;
  navNonce?: number;
}

const EQUIPMENT_CATEGORIES = [
  'ألواح شمسية',
  'طاقة الرياح',
  'عواكس (Inverters)',
  'بطاريات (BESS)',
  'قواطع وحماية',
  'هياكل وتركيب',
];

const DEFAULT_WIZARD_TEMPLATES: ContractWizardTemplate[] = [
  {
    id: 'tpl-villa-12kw',
    name: 'باقة فيلا سكنية 12kW + تخزين 32kWh',
    description: 'نظام هايبرد 3 فاز مع عاكس Deye 12kW و18 لوح 720W وبطاريتين ليثيوم 32kWh.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'residential',
    targetKw: 12,
    phaseType: '3p',
    batteryOption: '32kwh',
    includeWind: false,
    includeProtectionAndMounting: true,
    mountingSurface: 'concrete_roof',
    priorityNeed: 'backup_power',
    currency: 'ILS',
    taxMode: 'inclusive',
    downPaymentPercent: 50,
    installmentsCount: 3,
    executionDays: 10,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 50% نقداً عند التوقيع، والباقي على 3 شيكات شهرية متتالية',
    customTerms: 'شامل التمديدات والكوابل حتى لوحة القواطع الرئيسية وتفعيل تطبيق المراقبة الذكي عبر Wi-Fi.',
    selectedItems: [],
  },
  {
    id: 'tpl-commercial-24kw',
    name: 'مشروع تجاري 24kW بدون بطاريات (توفير نهار)',
    description: 'محل أو شركة تجارية بقدرة 24kW لتخفيض فاتورة الكهرباء النهارية.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'commercial',
    targetKw: 24,
    phaseType: '3p',
    batteryOption: 'none',
    includeWind: false,
    includeProtectionAndMounting: true,
    mountingSurface: 'metal_roof',
    priorityNeed: 'bill_saving',
    currency: 'ILS',
    taxMode: 'inclusive',
    downPaymentPercent: 40,
    installmentsCount: 4,
    executionDays: 14,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 40% عند التوقيع والباقي شيكات بنكية شهرية',
    customTerms: 'شامل الفحص والتشغيل التجريبي والتنسيق الفني لعداد الطاقة.',
    selectedItems: [],
  },
  {
    id: 'tpl-hybrid-wind-offgrid',
    name: 'نظام هجين مستقل (شمس + رياح + 48kWh)',
    description: 'مزرعة أو منطقة نائية تحتاج استقلالية تامة عن الشبكة مع توربين رياح 3kW.',
    createdAt: '2026-01-01T00:00:00.000Z',
    isBuiltIn: true,
    contractType: 'turnkey',
    siteType: 'agricultural',
    targetKw: 12,
    phaseType: '3p',
    batteryOption: '48kwh',
    includeWind: true,
    includeProtectionAndMounting: true,
    mountingSurface: 'ground',
    priorityNeed: 'off_grid',
    currency: 'USD',
    taxMode: 'exclusive',
    downPaymentPercent: 50,
    installmentsCount: 2,
    executionDays: 18,
    warrantyYears: 5,
    paymentNotes: 'دفعة أولى 50% نقداً عند التوقيع و50% عند التسليم والتشغيل',
    customTerms: 'شامل قواعد خرسانية وبرج تثبيت توربين الرياح المقاوم للرياح العالية.',
    selectedItems: [],
  },
];

export const ContractsView: React.FC<ContractsViewProps> = ({
  clients,
  suppliers,
  products,
  onRegisterProjectFromContract,
  onAddSupplierToErp,
  onUpdateSupplierInErp,
  onAddSupplierTransaction,
  initialSubTab = 'editor',
  navNonce = 0,
}) => {
  const { settings } = useAppSettings();
  const [subTab, setSubTab] = useState<ContractsSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, navNonce]);
  const [state, setState] = useState<ContractState>(() => {
    try {
      const saved = localStorage.getItem('rawafid_contract_state_v5');
      return saved ? { ...DEFAULT_CONTRACT_STATE, ...JSON.parse(saved) } : DEFAULT_CONTRACT_STATE;
    } catch {
      return DEFAULT_CONTRACT_STATE;
    }
  });

  const [catalog, setCatalog] = useState<ContractEquipmentItem[]>(() => {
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

  const [logoDataUrl, setLogoDataUrl] = useState<string>(() => {
    return localStorage.getItem('rawafid_logo_v1') || settings.logoDataUrl || '';
  });

  const [savedContracts, setSavedContracts] = useState<SavedContract[]>(() => {
    try {
      const saved = localStorage.getItem('rawafid_saved_contracts_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      {
        id: 'sc-initial',
        updatedAt: new Date().toISOString(),
        state,
      },
    ];
  });

  const [activeContractId, setActiveContractId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('rawafid_active_contract_id_v1');
      if (saved) return saved;
    } catch {}
    return 'sc-initial';
  });

  const [wizardTemplates, setWizardTemplates] = useState<ContractWizardTemplate[]>(() => {
    try {
      const saved = localStorage.getItem('rawafid_wizard_templates_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_WIZARD_TEMPLATES;
  });

  const [savedSearch, setSavedSearch] = useState('');

  // Quick Add Bar state
  const [quickEqId, setQuickEqId] = useState<string>(() => DEFAULT_CONTRACT_CATALOG[0]?.id || '');
  const [quickQty, setQuickQty] = useState<number>(1);
  const [quickSupId, setQuickSupId] = useState<string>(() => DEFAULT_CONTRACT_CATALOG[0]?.suppliers[0]?.supplierId || '');

  // Catalog & Suppliers Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'goods' | 'suppliers'>('goods');
  const [catalogFilter, setCatalogFilter] = useState<string>('ALL');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // New Equipment Form state
  const [newEqCategory, setNewEqCategory] = useState('ألواح شمسية');
  const [newEqName, setNewEqName] = useState('');
  const [newEqWarranty, setNewEqWarranty] = useState('5 سنوات');
  const [newEqPowerType, setNewEqPowerType] = useState<PowerType>('none');
  const [newEqPower, setNewEqPower] = useState<number>(0);
  const [newEqSupplierVal, setNewEqSupplierVal] = useState<string>(suppliersDirectory[0]?.id || '__NEW__');
  const [newEqCost, setNewEqCost] = useState<number>(1000);
  const [inlineSupCompany, setInlineSupCompany] = useState('');
  const [inlineSupPerson, setInlineSupPerson] = useState('');
  const [inlineSupTerm, setInlineSupTerm] = useState<PaymentTermType>('cheque');
  const [inlineSupDays, setInlineSupDays] = useState<number>(60);

  // Standalone Supplier Form state
  const [supMgrCompany, setSupMgrCompany] = useState('');
  const [supMgrPerson, setSupMgrPerson] = useState('');
  const [supMgrTerm, setSupMgrTerm] = useState<PaymentTermType>('cheque');
  const [supMgrDays, setSupMgrDays] = useState<number>(60);
  const [supMgrLinkEq, setSupMgrLinkEq] = useState('');

  // Persist & Auto-Save current contract into savedContracts library
  useEffect(() => {
    try {
      localStorage.setItem('rawafid_contract_state_v5', JSON.stringify(state));
      localStorage.setItem('rawafid_active_contract_id_v1', activeContractId);
    } catch {}
    setSavedContracts((prev) => {
      const now = new Date().toISOString();
      const idx = prev.findIndex((c) => c.id === activeContractId);
      const next =
        idx >= 0
          ? prev.map((c, i) => (i === idx ? { ...c, updatedAt: now, state } : c))
          : [{ id: activeContractId, updatedAt: now, state }, ...prev];
      try {
        localStorage.setItem('rawafid_saved_contracts_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [state, activeContractId]);

  useEffect(() => {
    try {
      localStorage.setItem('rawafid_catalog_v3', JSON.stringify(catalog));
    } catch {}
  }, [catalog]);

  useEffect(() => {
    try {
      localStorage.setItem('rawafid_suppliers_v1', JSON.stringify(suppliersDirectory));
    } catch {}
  }, [suppliersDirectory]);

  useEffect(() => {
    try {
      localStorage.setItem('rawafid_wizard_templates_v1', JSON.stringify(wizardTemplates));
    } catch {}
  }, [wizardTemplates]);

  // Keep quickSupId synced with selected quickEqId
  useEffect(() => {
    const eq = catalog.find((e) => e.id === quickEqId);
    if (eq && eq.suppliers.length > 0) {
      if (!eq.suppliers.some((s) => s.supplierId === quickSupId)) {
        setQuickSupId(eq.suppliers[0].supplierId);
      }
    } else if (catalog.length > 0 && !eq) {
      setQuickEqId(catalog[0].id);
      setQuickSupId(catalog[0].suppliers[0]?.supplierId || '');
    }
  }, [quickEqId, catalog, quickSupId]);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const formatMoney = (amount: number, currency: ContractCurrencyCode = state.currency) => {
    const sym = CONTRACT_CURRENCY_META[currency].symbol;
    return `${Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${sym}`;
  };

  const updateField = <K extends keyof ContractState>(key: K, val: ContractState[K]) => {
    setState((prev) => ({ ...prev, [key]: val }));
  };

  const metrics = useMemo(() => {
    let inverterKw = 0;
    let solarWatts = 0;
    let windKw = 0;
    let cashOnlyCost = 0;
    let deferredCost = 0;

    state.selectedItems.forEach((item) => {
      const eq = catalog.find((c) => c.id === item.eqId);
      if (!eq) return;
      const qty = Number(item.qty) || 0;
      if (eq.powerType === 'inverter_kw') inverterKw += (Number(eq.power) || 0) * qty;
      if (eq.powerType === 'solar_w') solarWatts += (Number(eq.power) || 0) * qty;
      if (eq.powerType === 'wind_kw') windKw += (Number(eq.power) || 0) * qty;

      const sup = eq.suppliers.find((s) => s.supplierId === item.supplierId) || eq.suppliers[0];
      if (sup) {
        const lineCost = (Number(sup.cost) || 0) * qty;
        if (sup.term === 'cash') cashOnlyCost += lineCost;
        else deferredCost += lineCost;
      }
    });

    const solarKwp = solarWatts / 1000;
    const totalCost = cashOnlyCost + deferredCost;
    const netProfit = (Number(state.contractTotal) || 0) - totalCost;
    return { inverterKw, solarKwp, windKw, cashOnlyCost, deferredCost, totalCost, netProfit };
  }, [state.selectedItems, state.contractTotal, catalog]);

  const handleQuickAddItem = () => {
    if (!quickEqId) return;
    const qtyToAdd = Math.max(1, Number(quickQty) || 1);
    setState((prev) => {
      const existing = prev.selectedItems.find((i) => i.eqId === quickEqId);
      if (existing) {
        return {
          ...prev,
          selectedItems: prev.selectedItems.map((i) =>
            i.eqId === quickEqId
              ? { ...i, qty: i.qty + qtyToAdd, supplierId: quickSupId || i.supplierId }
              : i
          ),
        };
      }
      return {
        ...prev,
        selectedItems: [...prev.selectedItems, { eqId: quickEqId, qty: qtyToAdd, supplierId: quickSupId }],
      };
    });
    setQuickQty(1);
  };

  const handleUpdateItemQty = (eqId: string, qty: number) => {
    setState((prev) => ({
      ...prev,
      selectedItems: prev.selectedItems.map((i) =>
        i.eqId === eqId ? { ...i, qty: Math.max(1, Number(qty) || 1) } : i
      ),
    }));
  };

  const handleUpdateItemSupplier = (eqId: string, supplierId: string) => {
    setState((prev) => ({
      ...prev,
      selectedItems: prev.selectedItems.map((i) => (i.eqId === eqId ? { ...i, supplierId } : i)),
    }));
  };

  const handleRemoveSelectedItem = (eqId: string) => {
    setState((prev) => ({
      ...prev,
      selectedItems: prev.selectedItems.filter((i) => i.eqId !== eqId),
    }));
  };

  const handleToggleSelectEquipment = (eqId: string) => {
    const exists = state.selectedItems.some((i) => i.eqId === eqId);
    if (exists) {
      handleRemoveSelectedItem(eqId);
    } else {
      const eq = catalog.find((c) => c.id === eqId);
      const defaultSup = eq?.suppliers?.[0]?.supplierId || '';
      setState((prev) => ({
        ...prev,
        selectedItems: [...prev.selectedItems, { eqId, qty: 1, supplierId: defaultSup }],
      }));
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = (ev.target?.result as string) || '';
      setLogoDataUrl(result);
      try {
        localStorage.setItem('rawafid_logo_v1', result);
      } catch {}
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = () => {
    setLogoDataUrl('');
    localStorage.removeItem('rawafid_logo_v1');
  };

  const handlePowerTypeChange = (pType: PowerType) => {
    setNewEqPowerType(pType);
    if (pType === 'none') {
      setNewEqPower(0);
    } else if (newEqPower === 0) {
      setNewEqPower(pType === 'solar_w' ? 720 : pType === 'inverter_kw' ? 12 : 3);
    }
  };

  const handleAddNewEquipment = () => {
    const trimmedName = newEqName.trim();
    if (!trimmedName) {
      showNotice('يرجى إدخال اسم البضاعة والمواصفات الفنية.');
      return;
    }

    let supObj: {
      supplierId: string;
      name: string;
      cost: number;
      term: PaymentTermType;
      days: number;
    };

    if (newEqSupplierVal === '__NEW__') {
      const compName = inlineSupCompany.trim();
      const personName = inlineSupPerson.trim() || 'مسؤول المبيعات';
      if (!compName) {
        showNotice('يرجى إدخال اسم الشركة الموردة.');
        return;
      }
      const days = inlineSupTerm === 'cash' ? 0 : Math.max(0, Number(inlineSupDays) || 0);
      const newSupId = `sup-${Date.now()}`;
      const newDirSup: ContractSupplierDirectoryItem = {
        id: newSupId,
        name: compName,
        companyName: compName,
        contactPerson: personName,
        term: inlineSupTerm,
        days,
      };
      setSuppliersDirectory((prev) => [...prev, newDirSup]);
      onAddSupplierToErp?.({
        id: newSupId,
        name: compName,
        companyName: compName,
        contactPerson: personName,
        phone: '0590000000',
        email: 'supplier@rawafed.ps',
        balance: 0,
        country: 'فلسطين',
        paymentTerm: inlineSupTerm,
        paymentDays: days,
        transactions: [],
      });
      supObj = { supplierId: newSupId, name: compName, cost: Number(newEqCost) || 0, term: inlineSupTerm, days };
    } else {
      const dirSup = suppliersDirectory.find((s) => s.id === newEqSupplierVal) || suppliersDirectory[0];
      supObj = {
        supplierId: dirSup.id,
        name: dirSup.companyName || dirSup.name,
        cost: Number(newEqCost) || 0,
        term: dirSup.term,
        days: dirSup.days,
      };
    }

    const newId = `eq-${Date.now()}`;
    const newItem: ContractEquipmentItem = {
      id: newId,
      category: newEqCategory,
      name: trimmedName,
      warranty: newEqWarranty.trim() || '5 سنوات',
      power: newEqPowerType === 'none' ? 0 : Number(newEqPower) || 0,
      powerType: newEqPowerType,
      suppliers: [supObj],
    };

    setCatalog((prev) => [newItem, ...prev]);
    setState((prev) => ({
      ...prev,
      selectedItems: [...prev.selectedItems, { eqId: newId, qty: 1, supplierId: supObj.supplierId }],
    }));

    setNewEqName('');
    setInlineSupCompany('');
    setInlineSupPerson('');
    showNotice('تم حفظ البضاعة الجديدة وإضافتها إلى العقد.');
  };

  const handleSaveStandaloneSupplier = () => {
    const compName = supMgrCompany.trim();
    const personName = supMgrPerson.trim() || 'مسؤول المبيعات';
    if (!compName) {
      showNotice('يرجى إدخال اسم الشركة الموردة.');
      return;
    }
    const days = supMgrTerm === 'cash' ? 0 : Math.max(0, Number(supMgrDays) || 0);
    const supId = `sup-${Date.now()}`;

    setSuppliersDirectory((prev) => [
      { id: supId, name: compName, companyName: compName, contactPerson: personName, term: supMgrTerm, days },
      ...prev,
    ]);
    onAddSupplierToErp?.({
      id: supId,
      name: compName,
      companyName: compName,
      contactPerson: personName,
      phone: '0590000000',
      email: 'supplier@rawafed.ps',
      balance: 0,
      country: 'فلسطين',
      paymentTerm: supMgrTerm,
      paymentDays: days,
      transactions: [],
    });

    if (supMgrLinkEq) {
      setCatalog((prev) =>
        prev.map((eq) => {
          if (eq.id !== supMgrLinkEq) return eq;
          const baseCost = eq.suppliers[0]?.cost || 1000;
          return {
            ...eq,
            suppliers: [...eq.suppliers, { supplierId: supId, name: compName, cost: baseCost, term: supMgrTerm, days }],
          };
        })
      );
    }

    setSupMgrCompany('');
    setSupMgrPerson('');
    showNotice(`تم حفظ المورد "${compName} — ${personName}" بنجاح.`);
  };

  const handleAddOrLinkGoodFromHub = (params: {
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
      setCatalog((prev) =>
        prev.map((eq) => {
          if (eq.id !== params.existingEqId) return eq;
          const exists = eq.suppliers.some((sp) => sp.supplierId === params.supplierId);
          if (exists) {
            return {
              ...eq,
              suppliers: eq.suppliers.map((sp) =>
                sp.supplierId === params.supplierId
                  ? { ...sp, cost: params.cost, term: params.term, days: params.days }
                  : sp
              ),
            };
          }
          return {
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
        })
      );
      showNotice(`تم ربط البضاعة وتحديث سعرها (${supName}) بنجاح.`);
      return;
    }

    const newEqId = `eq-${Date.now()}`;
    const newItem: ContractEquipmentItem = {
      id: newEqId,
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
    setCatalog((prev) => [newItem, ...prev]);
    showNotice(`تمت إضافة "${params.name}" إلى بضائع ${supName} بنجاح.`);
  };

  const handleUpdateGoodSupplierTerms = (
    eqId: string,
    supplierId: string,
    cost: number,
    term: PaymentTermType,
    days: number
  ) => {
    setCatalog((prev) =>
      prev.map((eq) =>
        eq.id === eqId
          ? {
              ...eq,
              suppliers: eq.suppliers.map((sp) =>
                sp.supplierId === supplierId ? { ...sp, cost, term, days } : sp
              ),
            }
          : eq
      )
    );
  };

  const handleUpdateEquipmentSupplierCost = (eqId: string, supplierId: string, newCost: number) => {
    setCatalog((prev) =>
      prev.map((eq) =>
        eq.id === eqId
          ? {
              ...eq,
              suppliers: eq.suppliers.map((sp) =>
                sp.supplierId === supplierId ? { ...sp, cost: Number(newCost) || 0 } : sp
              ),
            }
          : eq
      )
    );
  };

  const handleSyncContractToProjects = (targetState: ContractState = state) => {
    if (!onRegisterProjectFromContract) return;
    const typeLabel =
      targetState.contractType === 'supply'
        ? 'توريد معدات'
        : targetState.contractType === 'turnkey'
        ? 'توريد وتركيب وتشغيل'
        : 'صيانة دورية';

    let invKw = 0;
    targetState.selectedItems.forEach((it) => {
      const eq = catalog.find((c) => c.id === it.eqId);
      if (eq?.powerType === 'inverter_kw') invKw += (Number(eq.power) || 0) * (Number(it.qty) || 0);
    });

    const newProj: Project = {
      id: `proj-${Date.now()}`,
      clientId: `cli-${Date.now()}`,
      clientName: targetState.clientName,
      clientPhone: targetState.clientPhone,
      clientAddress: targetState.clientAddress,
      projectName: `عقد ${targetState.contractNumber} (${typeLabel}) — ${invKw.toFixed(1)}kW`,
      status: 'active',
      totalContractValue: Number(targetState.contractTotal) || 0,
      startDate: targetState.contractDate,
      assignedEngineer: 'م. مالك حريبات',
      materials: [],
      milestones: [
        {
          id: `ms-1-${Date.now()}`,
          title: 'الدفعة الأولى عند التوقيع',
          amount: Number(targetState.downPayment) || 0,
          dueDate: targetState.contractDate,
          status: 'pending',
          paymentMethod: 'cash',
        },
      ],
      sitePhotos: [],
      notes: `${targetState.paymentNotes} | العملة: ${targetState.currency}`,
    };
    onRegisterProjectFromContract(newProj);
    showNotice(`تم ترحيل العقد رقم ${targetState.contractNumber} إلى إدارة المشاريع بنجاح.`);
  };

  const handleLoadSavedContract = (sc: SavedContract) => {
    setActiveContractId(sc.id);
    setState(sc.state);
    setSubTab('editor');
    showNotice(`تم فتح العقد رقم ${sc.state.contractNumber} (${sc.state.clientName}).`);
  };

  const handleReuseContractForNewClient = (sc: SavedContract) => {
    const newId = `sc-${Date.now()}`;
    const nextNum = `RW-2026-${String(savedContracts.length + 101).padStart(4, '0')}`;
    const clonedState: ContractState = {
      ...sc.state,
      contractNumber: nextNum,
      contractDate: new Date().toISOString().split('T')[0],
      clientName: `نسخة عميل جديد (من ${sc.state.clientName})`,
      clientId: '',
      clientPhone: '',
    };
    setActiveContractId(newId);
    setState(clonedState);
    setSubTab('editor');
    showNotice(
      `تم نسخ مواصفات العقد (${sc.state.contractNumber}) لعقد جديد برقم ${nextNum} — يمكنك الآن تعديل اسم وبيانات الزبون الجديد.`
    );
  };

  const handleDeleteSavedContract = (id: string) => {
    if (savedContracts.length <= 1) {
      showNotice('يجب بقاء عقد واحد على الأقل في السجل.');
      return;
    }
    const remaining = savedContracts.filter((c) => c.id !== id);
    setSavedContracts(remaining);
    try {
      localStorage.setItem('rawafid_saved_contracts_v1', JSON.stringify(remaining));
    } catch {}
    if (activeContractId === id && remaining[0]) {
      setActiveContractId(remaining[0].id);
      setState(remaining[0].state);
    }
    showNotice('تم حذف العقد من السجل المحفوظ.');
  };

  const handleSelectExistingClient = (clientId: string) => {
    const c = clients.find((cl) => cl.id === clientId);
    if (!c) return;
    setState((prev) => ({
      ...prev,
      clientName: c.name,
      clientPhone: c.phone,
      clientAddress: c.address,
    }));
  };

  const getTermBadge = (term: PaymentTermType, days: number) => {
    if (term === 'cash') {
      return (
        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800">
          نقدي فقط (Cash)
        </span>
      );
    }
    if (term === 'cheque') {
      return (
        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
          يقبل شيكات ({days} يوم)
        </span>
      );
    }
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
        آجل / ذمم ({days} يوم)
      </span>
    );
  };

  // A4 Document Shared Renderers
  const renderPageWatermark = () => (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-0">
      {logoDataUrl ? (
        <img
          src={logoDataUrl}
          alt=""
          className="w-[145mm] max-w-[76%] h-auto opacity-[0.085] -rotate-10 object-contain"
        />
      ) : (
        <div className="opacity-[0.085] -rotate-10">
          <RawafidLogo variant="full" width={480} height={280} />
        </div>
      )}
    </div>
  );

  const renderPageHeader = (copyLabel: string) => {
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
    return (
      <div className="flex justify-between items-center border-b-[2.5px] border-[#06294e] pb-2.5 mb-3 gap-2.5">
        <div className="text-right flex-1">
          <h2 className="text-[1.15rem] font-black text-[#06294e] leading-tight">{settings.companyNameAr}</h2>
          <div className="text-[0.76rem] font-bold text-[#f37021]">{settings.taglineAr}</div>
          <div className="text-[0.7rem] text-[#475569] mt-0.5">
            {settings.locationAr} | إدارة: {m0.name} ({m0.phone}) {m1 ? `• ${m1.name} (${m1.phone})` : ''}
          </div>
        </div>

        <div className="shrink-0 text-center flex flex-col items-center justify-center">
          {logoDataUrl ? (
            <img src={logoDataUrl} alt={settings.companyNameAr} className="w-[165px] h-[95px] object-contain block" />
          ) : (
            <RawafidLogo variant="full" width={165} height={95} />
          )}
          <div className="text-[0.65rem] font-extrabold text-[#f37021] mt-0.5">{copyLabel}</div>
        </div>

        <div className="text-left flex-1" dir="ltr">
          <h2 className="text-[0.9rem] font-black text-[#06294e] tracking-wide">{settings.companyNameEn}</h2>
          <div className="text-[0.71rem] font-bold text-[#f37021]">{settings.taglineEn}</div>
          <div className="text-[0.69rem] text-[#475569] mt-0.5">
            {settings.locationEn} | {settings.agentsEn}
          </div>
        </div>
      </div>
    );
  };

  const renderPageFooter = (pageNum: number, totalPages: number, copyLabel: string) => {
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
    return (
      <div className="relative z-10 border-t-[1.5px] border-[#06294e] pt-1.5 mt-2.5 flex justify-between items-center text-[0.72rem] text-[#475569] font-bold">
        <div>
          {settings.companyNameAr} — {settings.locationAr} | {m0.phone}
          {m1 ? ` / ${m1.phone}` : ''}
        </div>
        <div>{copyLabel}</div>
        <div className="bg-[#06294e] text-white px-2.5 py-0.5 rounded-md font-extrabold text-[0.75rem]">
          صفحة {pageNum}/{totalPages}
        </div>
      </div>
    );
  };

  const renderPartiesTable = (firstRole: string, secondRole: string) => {
    const m0 = settings.managers[0] || COMPANY_INFO.managers[0];
    const m1 = settings.managers[1] || COMPANY_INFO.managers[1];
    return (
      <table className="w-full border-collapse mb-3 text-[0.8rem] bg-white/90">
        <thead>
          <tr>
            <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[18%] text-center">
              البيان
            </th>
            <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[41%] text-center">
              الطرف الأول ({firstRole})
            </th>
            <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[41%] text-center">
              الطرف الثاني ({secondRole})
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">الاسم التجاري</td>
            <td className="border border-[#94a3b8] p-1.5 font-bold">{settings.companyNameAr}</td>
            <td className="border border-[#94a3b8] p-1.5 font-bold">{state.clientName}</td>
          </tr>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">العنوان / الموقع</td>
            <td className="border border-[#94a3b8] p-1.5">{settings.locationAr}</td>
            <td className="border border-[#94a3b8] p-1.5">{state.clientAddress}</td>
          </tr>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">الهوية / التسجيل</td>
            <td className="border border-[#94a3b8] p-1.5">{settings.agentsAr}</td>
            <td className="border border-[#94a3b8] p-1.5">{state.clientId}</td>
          </tr>
          <tr>
            <td className="border border-[#94a3b8] p-1.5 bg-slate-50 font-bold text-[#06294e] text-center">المفوض / الهاتف</td>
            <td className="border border-[#94a3b8] p-1.5">
              {m0.name} ({m0.phone}) {m1 ? `/ ${m1.name} (${m1.phone})` : ''}
            </td>
            <td className="border border-[#94a3b8] p-1.5">{state.clientPhone}</td>
          </tr>
        </tbody>
      </table>
    );
  };

  const renderAppendixTable = () => {
    const taxText =
      state.taxMode === 'inclusive'
        ? 'شامل ضريبة القيمة المضافة'
        : 'غير شامل ضريبة القيمة المضافة (يضاف 16% حسب الأصول)';

    return (
      <>
        <div className="grid grid-cols-4 gap-2 bg-[#fff5ee]/95 border-[1.5px] border-[#f37021] rounded-lg p-2.5 mb-3 text-center">
          <div>
            <div className="text-[0.7rem] text-[#475569] font-bold">القدرة الإجمالية للعاكس</div>
            <div className="text-[0.92rem] font-black text-[#06294e]">{metrics.inverterKw.toFixed(1)} kW</div>
          </div>
          <div>
            <div className="text-[0.7rem] text-[#475569] font-bold">قدرة الألواح الشمسية</div>
            <div className="text-[0.92rem] font-black text-[#06294e]">{metrics.solarKwp.toFixed(2)} kWp</div>
          </div>
          <div>
            <div className="text-[0.7rem] text-[#475569] font-bold">قدرة طاقة الرياح</div>
            <div className="text-[0.92rem] font-black text-[#06294e]">{metrics.windKw.toFixed(1)} kW</div>
          </div>
          <div>
            <div className="text-[0.7rem] text-[#475569] font-bold">المجموع الإجمالي للعقد</div>
            <div className="text-[0.92rem] font-black text-[#f37021]">{formatMoney(state.contractTotal)}</div>
          </div>
        </div>

        <table className="w-full border-collapse mb-3 text-[0.79rem] bg-white/90">
          <thead>
            <tr>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[6%]">#</th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[17%]">
                التصنيف
              </th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold">
                المعدات والمواصفات الفنية المعتمدة
              </th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[10%]">
                الكمية
              </th>
              <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e] font-extrabold w-[22%]">
                الكفالة والضمان
              </th>
            </tr>
          </thead>
          <tbody>
            {state.selectedItems.map((item, idx) => {
              const eq = catalog.find((c) => c.id === item.eqId);
              if (!eq) return null;
              return (
                <tr key={item.eqId}>
                  <td className="border border-[#94a3b8] p-1.5 text-center font-extrabold">{idx + 1}</td>
                  <td className="border border-[#94a3b8] p-1.5 text-center font-bold text-[#06294e]">{eq.category}</td>
                  <td className="border border-[#94a3b8] p-1.5 font-bold">{eq.name}</td>
                  <td className="border border-[#94a3b8] p-1.5 text-center font-black text-[0.86rem]">{item.qty}</td>
                  <td className="border border-[#94a3b8] p-1.5 text-center">{eq.warranty}</td>
                </tr>
              );
            })}
            <tr className="bg-[#fff5ee]/95">
              <td colSpan={3} className="border border-[#94a3b8] p-2 text-left font-black text-[#06294e]">
                المجموع الإجمالي النهائي للعقد ({taxText}) — لا تظهر أسعار إفرادية للبنود:
              </td>
              <td colSpan={2} className="border border-[#94a3b8] p-2 text-center font-black text-[0.98rem] text-[#f37021]">
                {formatMoney(state.contractTotal)}
              </td>
            </tr>
          </tbody>
        </table>

        {(state.clientNeedsSummary || state.executionDays || state.warrantySummary || state.customTerms) && (
          <div className="border border-[#94a3b8] rounded-lg p-2.5 bg-slate-50/95 text-[0.76rem] text-[#1e293b] space-y-1 mb-3">
            <div className="font-extrabold text-[#06294e] border-b border-slate-300 pb-1 mb-1">
              مواصفات الاحتياج والشروط الخاصة المعتمدة:
            </div>
            {state.clientNeedsSummary && (
              <div>
                <strong>نطاق الاحتياج والموقع:</strong> {state.clientNeedsSummary}
              </div>
            )}
            {state.executionDays && (
              <div>
                <strong>مدة التنفيذ والتسليم المتفق عليها:</strong> خلال ({state.executionDays}) يوم عمل من تاريخ توقيع العقد واستلام الدفعة الأولى.
              </div>
            )}
            {state.warrantySummary && (
              <div>
                <strong>الضمان والكفالة:</strong> {state.warrantySummary}
              </div>
            )}
            {state.customTerms && (
              <div className="whitespace-pre-line">
                <strong>بنود وشروط إضافية:</strong> {state.customTerms}
              </div>
            )}
          </div>
        )}
      </>
    );
  };

  const renderSignatures = (firstTitle: string, secondTitle: string) => (
    <div className="grid grid-cols-2 gap-5 mt-3.5 pt-2.5 border-t-2 border-[#06294e]">
      <div className="border border-[#cbd5e1] rounded-lg p-2.5 px-3.5 bg-slate-50/90 min-h-[110px]">
        <h4 className="text-[0.85rem] font-extrabold text-[#06294e] mb-1.5 border-b border-dashed border-[#94a3b8] pb-1">
          الطرف الأول ({firstTitle}): {COMPANY_INFO.nameAr}
        </h4>
        <div className="text-[0.78rem] mb-1 text-[#334155]">
          <strong>المفوض بالتوقيع:</strong> {COMPANY_INFO.managers[0].name} / {COMPANY_INFO.managers[1].name}
        </div>
        <div className="text-[0.78rem] mb-1 text-[#334155]">
          <strong>التوقيع والختم:</strong> ......................................................
        </div>
        <div className="text-[0.78rem] text-[#334155]">
          <strong>التاريخ:</strong> {state.contractDate}
        </div>
      </div>

      <div className="border border-[#cbd5e1] rounded-lg p-2.5 px-3.5 bg-slate-50/90 min-h-[110px]">
        <h4 className="text-[0.85rem] font-extrabold text-[#06294e] mb-1.5 border-b border-dashed border-[#94a3b8] pb-1">
          الطرف الثاني ({secondTitle}): {state.clientName}
        </h4>
        <div className="text-[0.78rem] mb-1 text-[#334155]">
          <strong>الاسم الكامل:</strong> {state.clientName}
        </div>
        <div className="text-[0.78rem] mb-1 text-[#334155]">
          <strong>التوقيع والختم:</strong> ......................................................
        </div>
        <div className="text-[0.78rem] text-[#334155]">
          <strong>التاريخ:</strong> {state.contractDate}
        </div>
      </div>
    </div>
  );

  const renderClauseBlock = (title: string, children: React.ReactNode) => (
    <div className="mb-2.5">
      <div className="text-[0.86rem] font-extrabold text-[#06294e] bg-slate-100/95 border-r-4 border-[#f37021] py-0.5 px-2.5 mb-1">
        {title}
      </div>
      <div className="text-[0.79rem] text-[#1e293b] text-justify pr-1.5">{children}</div>
    </div>
  );

  const renderDocTitleBar = (title: string, pills: string[]) => (
    <div className="bg-gradient-to-l from-[#124275] to-[#06294e] text-white py-2 px-4 rounded-lg flex justify-between items-center mb-3">
      <h3 className="text-[1rem] font-extrabold">{title}</h3>
      <div className="flex gap-2.5 text-[0.75rem] font-bold">
        {pills.map((p, idx) => (
          <span key={idx} className="bg-white/15 px-2.5 py-0.5 rounded-md">
            {p}
          </span>
        ))}
      </div>
    </div>
  );

  const renderCopyPages = (copyIndex: number, totalCopies: number) => {
    const copyLabel =
      totalCopies === 2
        ? copyIndex === 1
          ? 'نسخة أصلية (1/2) — خاصة بالطرف الأول (الروافد)'
          : 'نسخة أصلية (2/2) — خاصة بالطرف الثاني (المشتري)'
        : 'نسخة أصلية معتمدة';

    const remaining = Math.max(0, (Number(state.contractTotal) || 0) - (Number(state.downPayment) || 0));
    const eachInstallment = state.installmentsCount > 0 ? remaining / state.installmentsCount : 0;
    const currencyFull = CONTRACT_CURRENCY_META[state.currency].name;

    if (state.contractType === 'supply') {
      const totalPages = 4;
      return (
        <React.Fragment key={copyIndex}>
          {/* Page 1 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('عقد شراء وتوريد معدات طاقة شمسية وطاقة رياح', [
                `رقم: ${state.contractNumber}`,
                `التاريخ: ${state.contractDate}`,
              ])}
              <p className="text-[0.79rem] text-[#1e293b] mb-2">
                إنه في يوم <strong>{state.contractDate}</strong> في <strong>{state.signingLocation}</strong>، تم
                الاتفاق والتراضي بين كل من:
              </p>
              {renderPartiesTable('البائع', 'المشتري')}
              <p className="text-[0.79rem] text-[#1e293b] mb-2">
                ويقر كل طرف بأهليته القانونية الكاملة للتعاقد والتصرف، واتفقا على إبرام هذا العقد وفق المواد التالية:
              </p>

              {renderClauseBlock(
                'المادة الأولى: التمهيد وملاحق العقد',
                'تعتبر المقدمة أعلاه وملحق المواصفات الفنية رقم (1) الموقع من الطرفين جزءاً لا يتجزأ من هذا العقد ويقرأ ويفسر معه كوحدة قانونية واحدة.'
              )}

              {renderClauseBlock(
                'المادة الثانية: موضوع العقد والتسليم',
                <>
                  اتفق البائع على بيع وتوريد معدات الطاقة الشمسية وطاقة الرياح وتخزين الطاقة المبينة في{' '}
                  <strong>ملحق رقم (1)</strong> بقدرة عاكس إجمالية{' '}
                  <strong>{metrics.inverterKw.toFixed(1)} kW</strong> وقدرة ألواح{' '}
                  <strong>{metrics.solarKwp.toFixed(2)} kWp</strong> وقدرة طاقة رياح{' '}
                  <strong>{metrics.windKw.toFixed(1)} kW</strong>، وقبل المشتري شراءها واستلامها بموجب محضر استلام
                  رسمي يثبت المطابقة الظاهرية وسلامة المعدات عند التسليم.
                </>
              )}

              {renderClauseBlock(
                'المادة الثالثة: ثمن الشراء وآلية السداد',
                <>
                  <table className="w-full border-collapse my-1.5 text-[0.79rem] bg-white/90">
                    <thead>
                      <tr>
                        <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e]">إجمالي ثمن الشراء</th>
                        <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e]">العملة المعتمدة</th>
                        <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e]">الدفعة الأولى</th>
                        <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e]">عدد الأقساط</th>
                        <th className="border border-[#94a3b8] p-1.5 bg-slate-100 text-[#06294e]">قيمة كل قسط</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="text-center font-extrabold">
                        <td className="border border-[#94a3b8] p-1.5 text-[#f37021] text-[0.9rem]">
                          {formatMoney(state.contractTotal)}
                        </td>
                        <td className="border border-[#94a3b8] p-1.5">{currencyFull}</td>
                        <td className="border border-[#94a3b8] p-1.5">{formatMoney(state.downPayment)}</td>
                        <td className="border border-[#94a3b8] p-1.5">{state.installmentsCount}</td>
                        <td className="border border-[#94a3b8] p-1.5">
                          {state.installmentsCount > 0 ? formatMoney(eachInstallment) : 'مسدد بالكامل'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p>
                    <strong>تفاصيل السداد:</strong> {state.paymentNotes}. وتعد الشيكات أو أوراق الدفع وسيلة وفاء ولا
                    يعد الجزء المقابل لها مسدداً إلا بعد تحصيلها الفعلي في حساب البائع.
                  </p>
                </>
              )}
            </div>
            {renderPageFooter(1, totalPages, copyLabel)}
          </div>

          {/* Page 2 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة الرابعة: احتفاظ البائع بالملكية وانتقالها (القرار بقانون رقم 11 لسنة 2016م)',
                'يقر المشتري ويوافق صراحةً على أن البائع (الروافد لحلول الطاقة البديلة) يحتفظ بالملكية القانونية الكاملة لكافة المعدات موضوع هذا العقد لحين سداد كامل ثمن الشراء المبين في المادة الثالثة وتحصيل جميع الشيكات والأقساط فعلياً. ولا يعتبر تسليم المعدات أو تركيبها أو حيازتها انتقالاً لملكيتها قبل السداد التام، وللبائع حق تسجيل إشعار ضمان في سجل حقوق الضمان في الأموال المنقولة وفق القرار بقانون رقم (11) لسنة 2016م.'
              )}
              {renderClauseBlock(
                'المادة الخامسة: حظر التصرف بالمعدات ونقلها قبل انتقال الملكية',
                'يحظر على المشتري قبل سداد كامل الثمن وانتقال الملكية إليه بيع المعدات أو رهنها أو تأجيرها أو ترتيب أي حق للغير عليها أو نقلها من موقع التركيب المحدد في صدر العقد دون موافقة خطية مسبقة من البائع، ويتحمل المشتري مخاطر الهلاك أو الفقد أو التلف منذ لحظة استلامها في الموقع.'
              )}
              {renderClauseBlock(
                'المادة السادسة: الكفالات والضمانات الفنية',
                <ul className="list-disc pr-5 space-y-1">
                  <li>
                    تخضع جميع المعدات الموردة للكفالات المصنعية الموضحة قرين كل بند في ملحق رقم (1) ووفق شروط الشركات
                    المصنعة (Deye / Jinko وغيرها).
                  </li>
                  <li>
                    يسقط الضمان فوراً في حال العبث بالبرمجة أو فتح الأجهزة من غير الطاقم الفني المعتمد لدى الروافد أو
                    التعرض لصواعق أو كوارث طبيعية أو أخطاء كهربائية ناتجة عن شبكة المبنى.
                  </li>
                </ul>
              )}
              {renderClauseBlock(
                'المادة السابعة: حالات الإخلال وحقوق البائع',
                'يعتبر تأخر المشتري عن سداد أي قسط أو ارتجاع أي شيك لأكثر من (15) يوماً أو مخالفة المادة الخامسة إخلالاً جوهرياً يخول البائع اعتبار كافة الأقساط المتبقية مستحقة الأداء فوراً، أو فسخ العقد واسترداد المعدات طوعاً أو عبر قاضي التنفيذ وفق المواد (36) إلى (44) من القرار بقانون رقم (11) لسنة 2016م مع حفظ حقه في التعويض.'
              )}
            </div>
            {renderPageFooter(2, totalPages, copyLabel)}
          </div>

          {/* Page 3 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة الثامنة: القانون الواجب التطبيق والاختصاص القضائي والأحكام العامة',
                <ul className="list-disc pr-5 space-y-1">
                  <li>
                    يخضع هذا العقد ويفسر وفق القوانين والتشريعات النافذة في دولة فلسطين، وتختص محاكم مدينة الخليل
                    النظامية بالنظر في أي نزاع ينشأ عنه.
                  </li>
                  <li>لا يعتد بأي تعديل أو إضافة على هذا العقد ما لم يكن مكتوباً وموقعاً من كلا الطرفين.</li>
                  <li>حرر هذا العقد من نسختين أصليتين باللغة العربية، بيد كل طرف نسخة للعمل بموجبها بعد التوقيع.</li>
                </ul>
              )}
              {renderSignatures('البائع', 'المشتري')}
            </div>
            {renderPageFooter(3, totalPages, copyLabel)}
          </div>

          {/* Page 4 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('ملحق رقم (1) — جدول المعدات والمواصفات الفنية المعتمدة', [
                `تابع للعقد: ${state.contractNumber}`,
              ])}
              {renderAppendixTable()}
              {renderSignatures('البائع', 'المشتري')}
            </div>
            {renderPageFooter(4, totalPages, copyLabel)}
          </div>
        </React.Fragment>
      );
    }

    if (state.contractType === 'turnkey') {
      const totalPages = 4;
      return (
        <React.Fragment key={copyIndex}>
          {/* Page 1 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('عقد توريد وتركيب وتشغيل نظام طاقة شمسية وطاقة رياح', [
                `رقم: ${state.contractNumber}`,
                `التاريخ: ${state.contractDate}`,
              ])}
              {renderPartiesTable('الطرف الأول / المقاول', 'الطرف الثاني / صاحب العمل')}
              {renderClauseBlock('المادة (1): التمهيد', 'تعتبر المقدمة أعلاه وملحق رقم (1) والمخططات الفنية جزءاً لا يتجزأ من هذا العقد.')}
              {renderClauseBlock(
                'المادة (2): نطاق الأعمال والقدرة الفنية',
                <>
                  يلتزم الطرف الأول بتوريد وتركيب وفحص وتشغيل نظام طاقة متجددة متكامل بقدرة عاكس{' '}
                  <strong>{metrics.inverterKw.toFixed(1)} kW</strong> وقدرة ألواح شمسية{' '}
                  <strong>{metrics.solarKwp.toFixed(2)} kWp</strong> وقدرة توربينات رياح{' '}
                  <strong>{metrics.windKw.toFixed(1)} kW</strong> في موقع الطرف الثاني المبين أعلاه.
                </>
              )}
              {renderClauseBlock(
                'المادة (3): القيمة الإجمالية وجدول الدفعات',
                <>
                  القيمة الإجمالية للعقد هي <strong>{formatMoney(state.contractTotal)}</strong> ({currencyFull})، تدفع
                  كالتالي: دفعة أولى <strong>{formatMoney(state.downPayment)}</strong> عند التوقيع، والرصيد المتبقي{' '}
                  <strong>{formatMoney(remaining)}</strong> على <strong>{state.installmentsCount}</strong> أقساط (
                  {state.paymentNotes}).
                </>
              )}
              {renderClauseBlock(
                'المادة (4): احتفاظ الطرف الأول بالملكية',
                'يحتفظ الطرف الأول بملكية كافة المعدات والأجهزة الموردة والمركبة لحين تحصيل كامل قيمة العقد وجميع الشيكات فعلياً وفق القرار بقانون رقم (11) لسنة 2016م.'
              )}
            </div>
            {renderPageFooter(1, totalPages, copyLabel)}
          </div>

          {/* Page 2 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة (5): التزامات الطرف الأول (الروافد)',
                'يلتزم الطرف الأول بتنفيذ الأعمال وفق أعلى المعايير الهندسية، وتثبيت الهياكل وأبراج الرياح بمقاومة عالية للرياح، وبرمجة العاكس ونظام المراقبة الذكي عبر Wi-Fi، وتسليم النظام جاهزاً للعمل.'
              )}
              {renderClauseBlock(
                'المادة (6): التزامات الطرف الثاني (العميل)',
                'يلتزم الطرف الثاني بتجهيز الموقع وتوفير نقطة تأريض (Earthing) مطابقة للمواصفات وتسهيل دخول الطواقم الفنية وسداد الدفعات في مواعيدها.'
              )}
              {renderClauseBlock(
                'المادة (7): المتابعة الفنية المجانية لمدة 3 شهور',
                'تتعهد الروافد بالمتابعة والمراقبة الحثيثة للنظام عن بعد وميدانياً لمدة ثلاثة (3) شهور كاملة من تاريخ التشغيل الفعلي لضمان أقصى كفاءة إنتاجية.'
              )}
              {renderClauseBlock(
                'المادة (8): الكفالات وحدود الإنتاجية',
                'تسري الكفالات وفق ملحق رقم (1). وتحسب الإنتاجية المتوقعة وفق الظروف المعيارية (STC) وسرعات الرياح التصميمية دون مسؤولية عن تغيرات الطقس أو استهلاك المبنى.'
              )}
              {renderClauseBlock(
                'المادة (9): سلامة الشبكة الداخلية للمبنى',
                'تخلي الروافد مسؤوليتها عن أي أعطال كهربائية سابقة في شبكة المبنى الداخلية أو أحمال غير متوازنة تتجاوز قدرة النظام التصميمية.'
              )}
            </div>
            {renderPageFooter(2, totalPages, copyLabel)}
          </div>

          {/* Page 3 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderClauseBlock(
                'المادة (10): حظر العبث أو التعديل من أطراف خارجية',
                'يلتزم الطرف الثاني بعدم السماح لأي جهة غير معتمدة من الروافد بتعديل إعدادات العاكس أو إضافة ألواح أو بطاريات أو توربينات تحت طائلة سقوط الكفالة.'
              )}
              {renderClauseBlock(
                'المادة (11): الإخلال والتأخر في السداد',
                'في حال تأخر سداد أي دفعة أو شيك مستحق، يحق للطرف الأول إيقاف الصيانة والضمان واسترداد المعدات المملوكة له قانوناً والمطالبة بكامل الرصيد والتعويض.'
              )}
              {renderClauseBlock(
                'المادة (12): الاختصاص القضائي ونسخ العقد',
                'يخضع هذا العقد للقوانين الفلسطينية وتختص محاكم الخليل بأي نزاع، وحرر من نسختين أصليتين بيد كل طرف نسخة للعمل بموجبها.'
              )}
              {renderSignatures('الطرف الأول', 'الطرف الثاني')}
            </div>
            {renderPageFooter(3, totalPages, copyLabel)}
          </div>

          {/* Page 4 */}
          <div className="contract-a4-page">
            {renderPageWatermark()}
            <div className="relative z-10 flex-1">
              {renderPageHeader(copyLabel)}
              {renderDocTitleBar('ملحق رقم (1) — مكونات النظام والمواصفات الفنية المعتمدة', [
                `تابع للعقد: ${state.contractNumber}`,
              ])}
              {renderAppendixTable()}
              {renderSignatures('الطرف الأول', 'الطرف الثاني')}
            </div>
            {renderPageFooter(4, totalPages, copyLabel)}
          </div>
        </React.Fragment>
      );
    }

    // Maintenance Contract (3 pages)
    const totalPages = 3;
    return (
      <React.Fragment key={copyIndex}>
        {/* Page 1 */}
        <div className="contract-a4-page">
          {renderPageWatermark()}
          <div className="relative z-10 flex-1">
            {renderPageHeader(copyLabel)}
            {renderDocTitleBar('عقد صيانة دورية ووقائية لأنظمة الطاقة الشمسية وطاقة الرياح', [
              `رقم: ${state.contractNumber}`,
              `التاريخ: ${state.contractDate}`,
            ])}
            {renderPartiesTable('مقدم خدمة الصيانة', 'العميل / المستفيد')}
            {renderClauseBlock(
              'المادة الأولى: التمهيد ونطاق الصيانة',
              <>
                تلتزم <strong>{COMPANY_INFO.nameAr}</strong> بتقديم خدمات الصيانة الدورية والوقائية والفحص الفني
                للأنظمة والمعدات المحددة في <strong>ملحق رقم (1)</strong> والموجودة في موقع العميل.
              </>
            )}
            {renderClauseBlock(
              'المادة الثانية: برنامج الزيارات التفقدية (Check List) والدعم الفني',
              <ul className="list-disc pr-5 space-y-1">
                <li>
                  يتضمن هذا العقد عدد <strong>({state.visitsPerYear})</strong> زيارات تفقدية سنوية مجدولة، بالإضافة إلى
                  الزيارات الطارئة عند الطلب والدعم الفني الهاتفي وعن بعد.
                </li>
                <li>
                  إعداد تقرير فني رسمي في كل زيارة وفق القائمة التفقدية (Check List) لفحص الألواح، توربينات الرياح،
                  العواكس، البطاريات، والقواطع.
                </li>
                <li>تحديث برمجيات العاكس ومنظمات الشحن حسب آخر إصدار رسمي (Software / Firmware Upgrade).</li>
                <li>تدريب الفنيين أو المشغلين العاملين لدى العميل على الاستخدام الآمن والمراقبة اليومية.</li>
              </ul>
            )}
            {renderClauseBlock(
              'المادة الثالثة: قيمة عقد الصيانة وآلية الدفع',
              <>
                قيمة عقد الصيانة السنوية هي <strong>{formatMoney(state.contractTotal)}</strong> ({currencyFull})، ويسدد
                المبلغ عند توقيع العقد. لا تشمل قيمة العقد أثمان قطع الغيار المستبدلة خارج الضمان المصنعي.
              </>
            )}
          </div>
          {renderPageFooter(1, totalPages, copyLabel)}
        </div>

        {/* Page 2 */}
        <div className="contract-a4-page">
          {renderPageWatermark()}
          <div className="relative z-10 flex-1">
            {renderPageHeader(copyLabel)}
            {renderClauseBlock(
              'المادة الرابعة: مدة سريان العقد وتجديده',
              <>
                يبدأ سريان هذا العقد اعتباراً من تاريخ <strong>{state.maintStart}</strong> وينتهي بتاريخ{' '}
                <strong>{state.maintEnd}</strong>، وتبدأ فترة إشعار التجديد السنوي بتاريخ{' '}
                <strong>{state.maintRenew}</strong>.
              </>
            )}
            {renderClauseBlock(
              'المادة الخامسة: شمولية التنقلات',
              'يشمل هذا العقد كافة مصاريف تنقلات الطواقم الهندسية والفنية التابعة للروافد إلى موقع العميل لأغراض الصيانة الدورية أو الطارئة.'
            )}
            {renderClauseBlock(
              'المادة السادسة: قطع الغيار الأصلية وحظر التحويل',
              'لا يجوز تحويل هذا العقد إلى طرف ثالث دون موافقة خطية مسبقة، وفي حال استخدام قطع غيار أو بطاريات غير أصلية أو تدخل فنيين من خارج الروافد يعتبر العقد لاغياً فوراً.'
            )}
            {renderClauseBlock(
              'المادة السابعة: حدود المسؤولية',
              'لا تتحمل الروافد أي مسؤولية عن الأعطال الناتجة عن الكوارث الطبيعية أو الصواعق أو الحريق أو سوء الاستخدام أو العبث بالأجهزة.'
            )}
            {renderClauseBlock(
              'المادة الثامنة: القانون والاختصاص',
              'يخضع هذا العقد للقوانين النافذة في دولة فلسطين وتختص محاكم الخليل بالنظر في أي نزاع، وحرر من نسختين أصليتين بيد كل طرف نسخة.'
            )}
            {renderSignatures('الطرف الأول (الروافد)', 'الطرف الثاني (العميل)')}
          </div>
          {renderPageFooter(2, totalPages, copyLabel)}
        </div>

        {/* Page 3 */}
        <div className="contract-a4-page">
          {renderPageWatermark()}
          <div className="relative z-10 flex-1">
            {renderPageHeader(copyLabel)}
            {renderDocTitleBar('ملحق رقم (1) — المعدات المشمولة بعقد الصيانة', [
              `تابع لعقد الصيانة: ${state.contractNumber}`,
            ])}
            {renderAppendixTable()}
            {renderSignatures('الطرف الأول (الروافد)', 'الطرف الثاني (العميل)')}
          </div>
          {renderPageFooter(3, totalPages, copyLabel)}
        </div>
      </React.Fragment>
    );
  };

  const quickSelectedEq = catalog.find((e) => e.id === quickEqId);
  const filteredCatalog =
    catalogFilter === 'ALL' ? catalog : catalog.filter((c) => c.category === catalogFilter);
  const filteredSavedContracts = savedContracts.filter((sc) => {
    const q = savedSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      sc.state.clientName.toLowerCase().includes(q) ||
      sc.state.contractNumber.toLowerCase().includes(q) ||
      sc.state.clientAddress.toLowerCase().includes(q)
    );
  });

  const subTabsConfig: { id: ContractsSubTab; label: string; count?: number; icon: React.FC<{ className?: string }> }[] = [
    { id: 'editor', label: 'محرر العقد وطباعة A4', icon: FileSignature },
    { id: 'wizard', label: 'معالج العقود والقوالب (Wizard)', count: wizardTemplates.length, icon: Sparkles },
    { id: 'saved', label: 'سجل العقود المحفوظة', count: savedContracts.length, icon: BookmarkCheck },
    { id: 'quotations', label: 'منشئ عروض الأسعار', icon: FileText },
    { id: 'suppliers', label: 'الموردين وبضائعهم (شيك/كاش)', count: suppliers.length, icon: Truck },
  ];

  return (
    <div className="space-y-4">
      {/* Unified Hub Sub-Navigation (Hidden in Print) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900/95 p-3 rounded-2xl border border-slate-800 shadow-lg">
        <div className="flex flex-wrap gap-2">
          {subTabsConfig.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                      active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-amber-400'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl self-start lg:self-auto">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>تم الحفظ التلقائي للعقد الحالي ({state.contractNumber})</span>
        </div>
      </div>

      {statusMessage && (
        <div className="no-print bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {statusMessage}
          </span>
          <button onClick={() => setStatusMessage(null)} className="text-emerald-300 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {subTab === 'wizard' && (
        <div className="no-print">
          <ContractQuestionWizard
            clients={clients}
            catalog={catalog}
            suppliersDirectory={suppliersDirectory}
            suggestedContractNumber={`RW-2026-${String(savedContracts.length + 101).padStart(4, '0')}`}
            templates={wizardTemplates}
            onSaveTemplate={(tpl) => {
              setWizardTemplates((prev) => [tpl, ...prev]);
              showNotice(`تم حفظ قالب المعالج "${tpl.name}" للاستخدام المستقبلي.`);
            }}
            onDeleteTemplate={(tplId) => {
              setWizardTemplates((prev) => prev.filter((t) => t.id !== tplId));
              showNotice('تم حذف القالب من القائمة.');
            }}
            onCancel={() => setSubTab('editor')}
            onCompleteBuildContract={(builtState) => {
              const newId = `sc-${Date.now()}`;
              setActiveContractId(newId);
              setState(builtState);
              setSubTab('editor');
              showNotice(
                `تم بناء النظام وتوليد العقد رقم ${builtState.contractNumber} للزبون (${builtState.clientName}) وحفظه تلقائياً.`
              );
            }}
          />
        </div>
      )}

      {subTab === 'saved' && (
        <div className="no-print space-y-5">
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <BookmarkCheck className="w-6 h-6 text-amber-400" />
                سجل العقود المحفوظة تلقائياً وإعادة الاستخدام
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                يُحفظ كل عقد تلقائياً أثناء العمل؛ يمكنك إعادة فتحه أو نسخ مواصفات النظام لزبون آخر بضغطة زر.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={savedSearch}
                  onChange={(e) => setSavedSearch(e.target.value)}
                  placeholder="بحث باسم الزبون أو رقم العقد..."
                  className="bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setSubTab('wizard')}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                عقد جديد (بطاقات الأسئلة)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSavedContracts.map((sc) => {
              const isCurrent = sc.id === activeContractId;
              const typeBadge =
                sc.state.contractType === 'turnkey'
                  ? 'توريد وتركيب وتشغيل'
                  : sc.state.contractType === 'supply'
                  ? 'توريد معدات'
                  : 'صيانة دورية';
              return (
                <div
                  key={sc.id}
                  className={`rounded-2xl border p-5 shadow-lg flex flex-col justify-between space-y-4 transition ${
                    isCurrent
                      ? 'bg-slate-900 border-amber-500 ring-1 ring-amber-500/40'
                      : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-amber-400">{sc.state.contractNumber}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold">
                        {typeBadge}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-white">{sc.state.clientName}</h3>
                    <p className="text-xs text-slate-400">
                      {sc.state.clientAddress} • {sc.state.clientPhone}
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                        <span className="text-[10px] text-slate-400 block">قيمة العقد</span>
                        <strong className="text-emerald-400 font-mono">
                          {formatMoney(sc.state.contractTotal, sc.state.currency)}
                        </strong>
                      </div>
                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                        <span className="text-[10px] text-slate-400 block">البنود والمعدات</span>
                        <strong className="text-white font-mono">{sc.state.selectedItems.length} أصناف</strong>
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      آخر تحديث: {new Date(sc.updatedAt).toLocaleString('ar-EG')}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => handleLoadSavedContract(sc)}
                      className="flex-1 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center justify-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      {isCurrent ? 'مفتوح حالياً' : 'فتح وتعديل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReuseContractForNewClient(sc)}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold flex items-center justify-center gap-1.5"
                      title="نسخ مواصفات النظام لزبون آخر"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      نسخ لزبون آخر
                    </button>
                    {onRegisterProjectFromContract && (
                      <button
                        type="button"
                        onClick={() => handleSyncContractToProjects(sc.state)}
                        className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                        title="ترحيل إلى إدارة المشاريع"
                      >
                        <FolderPlus className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedContract(sc.id)}
                      className="p-2 rounded-xl bg-red-500/15 text-red-400 hover:bg-red-500/25"
                      title="حذف من السجل"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'quotations' && <QuotationBuilderView products={products} />}

      {subTab === 'suppliers' && (
        <div className="no-print">
          <UnifiedSuppliersView
            suppliers={suppliers}
            products={products}
            catalog={catalog}
            suppliersDirectory={suppliersDirectory}
            currency={state.currency}
            onAddSupplier={(sup, dirItem) => {
              onAddSupplierToErp?.(sup);
              setSuppliersDirectory((prev) => [dirItem, ...prev]);
              showNotice(`تمت إضافة "${dirItem.companyName || dirItem.name}" (${dirItem.contactPerson}) بنجاح.`);
            }}
            onUpdateSupplier={(sup, dirItem) => {
              onUpdateSupplierInErp?.(sup);
              setSuppliersDirectory((prev) => {
                const exists = prev.some((d) => d.id === dirItem.id);
                return exists
                  ? prev.map((d) => (d.id === dirItem.id ? dirItem : d))
                  : [dirItem, ...prev];
              });
              showNotice(`تم تحديث بيانات المورد "${dirItem.companyName || dirItem.name}" بنجاح.`);
            }}
            onAddTransaction={(supId, tx) => {
              onAddSupplierTransaction?.(supId, tx);
            }}
            onAddOrLinkGoodToSupplier={handleAddOrLinkGoodFromHub}
            onUpdateGoodSupplierTerms={handleUpdateGoodSupplierTerms}
          />
        </div>
      )}

      {subTab === 'editor' && (
        <>
          {/* Top Action Bar (Hidden in Print) */}
          <div className="no-print bg-gradient-to-l from-[#06294e] to-[#041c36] text-white p-4 rounded-2xl border border-slate-700 shadow-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="bg-white p-0.5 rounded-xl border border-white/25 shadow">
                <RawafidLogo variant="icon" width={42} height={42} />
              </div>
              <div>
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <FileSignature className="w-5 h-5 text-[#f37021]" />
                  نظام العقود والمواصفات الفنية والموردين
                </h2>
                <p className="text-xs text-slate-300">
                  {COMPANY_INFO.nameAr} — {COMPANY_INFO.taglineAr}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSubTab('wizard')}
                className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black hover:bg-amber-400 transition inline-flex items-center gap-1.5 shadow"
              >
                <Sparkles className="w-4 h-4" />
                عقد جديد (بطاقات الأسئلة)
              </button>

              <select
                value={state.currency}
                onChange={(e) => updateField('currency', e.target.value as ContractCurrencyCode)}
                className="bg-slate-900/90 text-white text-xs font-bold px-3 py-2 rounded-lg border border-slate-600 focus:outline-none focus:border-[#f37021]"
              >
                <option value="ILS">العملة: شيكل (₪)</option>
                <option value="USD">العملة: دولار ($)</option>
                <option value="JOD">العملة: دينار (د.أ)</option>
              </select>

              <select
                value={state.copies}
                onChange={(e) => updateField('copies', parseInt(e.target.value, 10))}
                className="bg-slate-900/90 text-white text-xs font-bold px-3 py-2 rounded-lg border border-slate-600 focus:outline-none focus:border-[#f37021]"
              >
                <option value={2}>إصدار نسختين (عقدين للطرفين)</option>
                <option value={1}>نسخة واحدة فقط</option>
              </select>

              <label className="cursor-pointer px-3 py-2 rounded-lg bg-white text-[#06294e] text-xs font-bold hover:bg-slate-100 transition inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                تحميل شعار
                <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              </label>

              {logoDataUrl && (
                <button
                  type="button"
                  onClick={handleResetLogo}
                  className="px-2.5 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold hover:bg-slate-700 transition inline-flex items-center gap-1"
                  title="استعادة الشعار الافتراضي"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setModalTab('goods');
                  setIsModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 transition inline-flex items-center gap-1.5"
              >
                <PackagePlus className="w-4 h-4" />
                إدارة البضائع والموردين
              </button>

              {onRegisterProjectFromContract && (
                <button
                  type="button"
                  onClick={() => handleSyncContractToProjects(state)}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 text-amber-300 border border-amber-500/40 text-xs font-bold hover:bg-slate-700 transition inline-flex items-center gap-1.5"
                >
                  <FolderPlus className="w-4 h-4" />
                  ترحيل للمشاريع
                </button>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-[#f37021] text-white text-xs font-extrabold hover:bg-[#d95d14] transition inline-flex items-center gap-1.5 shadow-lg"
              >
                <Printer className="w-4 h-4" />
                طباعة / حفظ PDF
              </button>
            </div>
          </div>

          {/* Workspace Grid: Left Editor Controls + Right A4 Live Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-5 items-start print:block">
        {/* Editor Controls Panel */}
        <aside className="no-print bg-white text-slate-900 rounded-2xl shadow-xl p-4 space-y-3.5 xl:sticky xl:top-20 xl:max-h-[calc(100vh-100px)] xl:overflow-y-auto">
          {/* 1. Contract Type & Basic Info */}
          <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50">
            <h3 className="text-sm font-extrabold text-[#06294e] border-b-2 border-slate-200 pb-1.5 mb-2.5">
              1. نوع العقد والإعدادات الأساسية
            </h3>

            <div className="grid grid-cols-3 gap-1.5 mb-3">
              {[
                { id: 'supply' as ContractType, title: 'عقد شراء وتوريد', sub: '(8 مواد قانونية)' },
                { id: 'turnkey' as ContractType, title: 'توريد وتركيب وتشغيل', sub: '(12 مادة شاملة)' },
                { id: 'maintenance' as ContractType, title: 'عقد صيانة دورية', sub: '(8 مواد وقائية)' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateField('contractType', t.id)}
                  className={`p-2 rounded-lg border text-center text-[11px] font-bold transition ${
                    state.contractType === t.id
                      ? 'bg-[#06294e] text-white border-[#06294e]'
                      : 'bg-white text-slate-600 border-slate-300 hover:border-[#06294e]'
                  }`}
                >
                  <div>{t.title}</div>
                  <div className="text-[10px] opacity-80 font-normal">{t.sub}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">رقم العقد</label>
                <input
                  type="text"
                  value={state.contractNumber}
                  onChange={(e) => updateField('contractNumber', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">تاريخ التحرير</label>
                <input
                  type="date"
                  value={state.contractDate}
                  onChange={(e) => updateField('contractDate', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">مكان التوقيع</label>
                <input
                  type="text"
                  value={state.signingLocation}
                  onChange={(e) => updateField('signingLocation', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* 2. Client Details */}
          <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50">
            <div className="flex items-center justify-between border-b-2 border-slate-200 pb-1.5 mb-2.5">
              <h3 className="text-sm font-extrabold text-[#06294e]">2. بيانات الطرف الثاني (العميل)</h3>
              {clients.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => handleSelectExistingClient(e.target.value)}
                  className="text-[11px] px-2 py-1 rounded border border-slate-300 bg-white text-[#06294e] font-bold max-w-[140px]"
                >
                  <option value="" disabled>
                    استيراد من الزبائن...
                  </option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">اسم العميل / الشركة</label>
                <input
                  type="text"
                  value={state.clientName}
                  onChange={(e) => updateField('clientName', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">رقم الهوية / التسجيل</label>
                <input
                  type="text"
                  value={state.clientId}
                  onChange={(e) => updateField('clientId', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">رقم الهاتف</label>
                <input
                  type="text"
                  value={state.clientPhone}
                  onChange={(e) => updateField('clientPhone', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">العنوان وموقع التركيب</label>
                <input
                  type="text"
                  value={state.clientAddress}
                  onChange={(e) => updateField('clientAddress', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>
          </div>

          {/* Maintenance Specific Controls */}
          {state.contractType === 'maintenance' && (
            <div className="border border-orange-200 rounded-xl p-3.5 bg-orange-50/60">
              <h3 className="text-sm font-extrabold text-[#06294e] border-b border-orange-200 pb-1.5 mb-2.5">
                إعدادات عقد الصيانة الدورية
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-0.5">عدد الزيارات السنوية</label>
                  <input
                    type="number"
                    min={1}
                    value={state.visitsPerYear}
                    onChange={(e) => updateField('visitsPerYear', Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-0.5">تاريخ بدء السريان</label>
                  <input
                    type="date"
                    value={state.maintStart}
                    onChange={(e) => updateField('maintStart', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-0.5">تاريخ انتهاء العقد</label>
                  <input
                    type="date"
                    value={state.maintEnd}
                    onChange={(e) => updateField('maintEnd', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-0.5">موعد إشعار التجديد</label>
                  <input
                    type="date"
                    value={state.maintRenew}
                    onChange={(e) => updateField('maintRenew', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3. Capacities & Total Pricing */}
          <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50">
            <h3 className="text-sm font-extrabold text-[#06294e] border-b-2 border-slate-200 pb-1.5 mb-2.5">
              3. القدرات الفنية والقيمة الإجمالية للعقد
            </h3>
            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="bg-white border border-slate-300 rounded-lg p-2 text-center">
                <div className="text-sm font-extrabold text-[#06294e]">{metrics.inverterKw.toFixed(1)} kW</div>
                <div className="text-[10px] font-semibold text-slate-500">قدرة العاكس</div>
              </div>
              <div className="bg-white border border-slate-300 rounded-lg p-2 text-center">
                <div className="text-sm font-extrabold text-[#06294e]">{metrics.solarKwp.toFixed(2)} kWp</div>
                <div className="text-[10px] font-semibold text-slate-500">قدرة الألواح</div>
              </div>
              <div className="bg-white border border-slate-300 rounded-lg p-2 text-center">
                <div className="text-sm font-extrabold text-[#06294e]">{metrics.windKw.toFixed(1)} kW</div>
                <div className="text-[10px] font-semibold text-slate-500">طاقة الرياح</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">
                  المبلغ الإجمالي للعقد (للزبون)
                </label>
                <input
                  type="number"
                  value={state.contractTotal}
                  onChange={(e) => updateField('contractTotal', parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">شامل / غير شامل الضريبة</label>
                <select
                  value={state.taxMode}
                  onChange={(e) => updateField('taxMode', e.target.value as 'inclusive' | 'exclusive')}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="inclusive">شامل ضريبة القيمة المضافة</option>
                  <option value="exclusive">يضاف 16% ضريبة القيمة المضافة</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">الدفعة الأولى (عند التوقيع)</label>
                <input
                  type="number"
                  value={state.downPayment}
                  onChange={(e) => updateField('downPayment', parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">عدد الأقساط المتبقية</label>
                <input
                  type="number"
                  min={0}
                  value={state.installmentsCount}
                  onChange={(e) => updateField('installmentsCount', Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">آلية السداد وتواريخ الاستحقاق</label>
                <input
                  type="text"
                  value={state.paymentNotes}
                  onChange={(e) => updateField('paymentNotes', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">مدة التنفيذ (أيام)</label>
                <input
                  type="number"
                  min={1}
                  value={state.executionDays || ''}
                  placeholder="مثال: 10"
                  onChange={(e) => updateField('executionDays', e.target.value ? parseInt(e.target.value, 10) : undefined)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">ملخص احتياج العميل</label>
                <input
                  type="text"
                  value={state.clientNeedsSummary || ''}
                  placeholder="منزل / تجاري..."
                  onChange={(e) => updateField('clientNeedsSummary', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-0.5">شروط وبنود إضافية في العقد</label>
                <textarea
                  rows={2}
                  value={state.customTerms || ''}
                  placeholder="أضف شروطاً خاصة تظهر في الملحق..."
                  onChange={(e) => updateField('customTerms', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>
          </div>

          {/* Internal Confidential Profit & Supplier Liquidity Box */}
          <div className="bg-amber-50 border-[1.5px] border-amber-500 rounded-xl p-3 text-xs">
            <h4 className="font-extrabold text-amber-900 mb-2 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              ملخص الموردين والربحية (سري للإدارة فقط)
            </h4>
            <div className="flex justify-between py-1 border-b border-dashed border-amber-300">
              <span>إجمالي تكلفة الموردين (نقدي فقط):</span>
              <strong>{formatMoney(metrics.cashOnlyCost)}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-dashed border-amber-300">
              <span>إجمالي تكلفة الموردين (يقبل شيكات / آجل):</span>
              <strong>{formatMoney(metrics.deferredCost)}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-dashed border-amber-300">
              <span>إجمالي التكلفة التقديرية للبضائع:</span>
              <strong>{formatMoney(metrics.totalCost)}</strong>
            </div>
            <div className="flex justify-between pt-1.5 font-extrabold text-emerald-800">
              <span>صافي الهامش الربحي المتوقع:</span>
              <strong>{formatMoney(metrics.netProfit)}</strong>
            </div>
            {settings.showPriceWarnings && (state.contractTotal < metrics.totalCost || state.contractTotal <= 0) && (
              <div className="mt-2 p-2 rounded-lg bg-red-100 border border-red-400 text-red-800 flex items-center gap-1.5 text-[11px] font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>تنبيه تسعير: قيمة العقد أقل من إجمالي تكلفة البضائع أو تساوي صفراً!</span>
              </div>
            )}
          </div>

          {/* 4. Selected Goods & Suppliers */}
          <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50">
            <div className="flex items-center justify-between border-b-2 border-slate-200 pb-1.5 mb-2.5">
              <h3 className="text-sm font-extrabold text-[#06294e]">4. البضائع والموردون في الملحق (1)</h3>
              <button
                type="button"
                onClick={() => {
                  setModalTab('suppliers');
                  setIsModalOpen(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold hover:bg-teal-700 transition"
              >
                + مورد جديد
              </button>
            </div>

            {/* Quick Add Bar */}
            <div className="bg-white border-[1.5px] border-dashed border-[#124275] rounded-lg p-2.5 mb-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-[#06294e]">
                <span>⚡ إضافة سريعة لبند إلى العقد</span>
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('goods');
                    setIsModalOpen(true);
                  }}
                  className="px-2 py-0.5 rounded border border-slate-300 text-[#06294e] hover:bg-slate-50"
                >
                  + صنف جديد
                </button>
              </div>
              <div className="grid grid-cols-[1fr_62px_auto] gap-1.5 items-end">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">اختر البضاعة / المعدة</label>
                  <select
                    value={quickEqId}
                    onChange={(e) => setQuickEqId(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                  >
                    {catalog.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.category}: {eq.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">الكمية</label>
                  <input
                    type="number"
                    min={1}
                    value={quickQty}
                    onChange={(e) => setQuickQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] text-center"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleQuickAddItem}
                  className="h-[31px] px-3 rounded-lg bg-[#f37021] text-white font-bold text-[11px] hover:bg-[#d95d14]"
                >
                  إضافة
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                  المورد وشروط الدفع (للحساب الداخلي)
                </label>
                <select
                  value={quickSupId}
                  onChange={(e) => setQuickSupId(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                >
                  {(quickSelectedEq?.suppliers || []).map((s) => {
                    const termText =
                      s.term === 'cash' ? 'نقدي فقط' : s.term === 'cheque' ? `شيكات ${s.days} يوم` : `آجل ${s.days} يوم`;
                    return (
                      <option key={s.supplierId} value={s.supplierId}>
                        {s.name} — {formatMoney(s.cost)} ({termText})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Selected Items List */}
            {state.selectedItems.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-3">
                لم يتم إضافة أي بضائع بعد. استخدم الإضافة السريعة بالأعلى.
              </div>
            ) : (
              <div className="space-y-2">
                {state.selectedItems.map((item, idx) => {
                  const eq = catalog.find((c) => c.id === item.eqId);
                  if (!eq) return null;
                  return (
                    <div key={item.eqId} className="bg-white border border-slate-300 rounded-lg p-2 text-xs">
                      <div className="flex justify-between items-center font-bold text-[#06294e] gap-2">
                        <span className="text-[11px] leading-snug">
                          {idx + 1}. {eq.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSelectedItem(item.eqId)}
                          className="px-2 py-0.5 rounded bg-red-100 text-red-700 hover:bg-red-200 text-[10px] shrink-0"
                        >
                          حذف
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-slate-600">
                        <label className="font-bold">الكمية:</label>
                        <input
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) => handleUpdateItemQty(item.eqId, parseInt(e.target.value, 10))}
                          className="w-14 px-1.5 py-0.5 rounded border border-slate-300 text-center"
                        />
                        <label className="font-bold">المورد:</label>
                        <select
                          value={item.supplierId}
                          onChange={(e) => handleUpdateItemSupplier(item.eqId, e.target.value)}
                          className="flex-1 min-w-[140px] px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[11px]"
                        >
                          {eq.suppliers.map((s) => {
                            const termLabel =
                              s.term === 'cash'
                                ? 'نقدي فقط'
                                : s.term === 'cheque'
                                ? `شيكات ${s.days} يوم`
                                : `آجل ${s.days} يوم`;
                            return (
                              <option key={s.supplierId} value={s.supplierId}>
                                {s.name} ({formatMoney(s.cost)} - {termLabel})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right A4 Preview Container */}
        <main className="print-only-container flex flex-col items-center gap-6 overflow-x-auto pb-8">
          {Array.from({ length: state.copies }, (_, idx) => idx + 1).map((copyIndex) => (
            <React.Fragment key={copyIndex}>
              {state.copies === 2 && (
                <div className="no-print bg-[#06294e] text-white px-4 py-1.5 rounded-full text-xs font-bold shadow">
                  {copyIndex === 1
                    ? '📄 النسخة الأولى (1/2) — خاصة بالروافد لحلول الطاقة البديلة'
                    : '📄 النسخة الثانية (2/2) — خاصة بالعميل / المشتري'}
                </div>
              )}
              {renderCopyPages(copyIndex, state.copies)}
            </React.Fragment>
          ))}
        </main>
      </div>
        </>
      )}

      {/* Interactive Goods & Suppliers Manager Modal */}
      {isModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-[#06294e] text-white px-5 py-3.5 flex justify-between items-center">
              <h3 className="font-extrabold text-base">
                إدارة البضائع والموردين وشروط الدفع (نقدي / شيكات / آجل)
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1"
              >
                <X className="w-4 h-4" /> إغلاق
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setModalTab('goods')}
                  className={`px-4 py-2 rounded-lg border-[1.5px] font-extrabold text-xs transition ${
                    modalTab === 'goods'
                      ? 'bg-[#f37021] text-white border-[#f37021]'
                      : 'bg-white text-[#06294e] border-slate-300'
                  }`}
                >
                  ⚡ إضافة وإدارة البضائع والمعدات
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('suppliers')}
                  className={`px-4 py-2 rounded-lg border-[1.5px] font-extrabold text-xs transition ${
                    modalTab === 'suppliers'
                      ? 'bg-[#f37021] text-white border-[#f37021]'
                      : 'bg-white text-[#06294e] border-slate-300'
                  }`}
                >
                  🏢 إدارة الموردين وأسعارهم وشروط الدفع
                </button>
              </div>

              {modalTab === 'goods' ? (
                <div className="space-y-4">
                  {/* Add New Equipment Form */}
                  <div className="bg-slate-100 border border-slate-200 rounded-xl p-4">
                    <h4 className="font-extrabold text-sm text-[#06294e] mb-3 flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-[#f37021]" />
                      إضافة بضاعة / معدة جديدة وربطها بمورد
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">التصنيف</label>
                        <select
                          value={newEqCategory}
                          onChange={(e) => setNewEqCategory(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        >
                          {EQUIPMENT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-600 mb-1">اسم البضاعة والمواصفات الفنية</label>
                        <input
                          type="text"
                          value={newEqName}
                          onChange={(e) => setNewEqName(e.target.value)}
                          placeholder="مثال: توربين رياح 5kW أو قاطع DC 1000V أو بطارية ليثيوم"
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-600 mb-1">الكفالة</label>
                        <input
                          type="text"
                          value={newEqWarranty}
                          onChange={(e) => setNewEqWarranty(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-600 mb-1">نوع القدرة المؤثرة</label>
                        <select
                          value={newEqPowerType}
                          onChange={(e) => handlePowerTypeChange(e.target.value as PowerType)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="none">بدون قدرة إنتاجية</option>
                          <option value="solar_w">لوح شمسي (واط W)</option>
                          <option value="inverter_kw">عاكس (كيلوواط kW)</option>
                          <option value="wind_kw">توربين رياح (كيلوواط kW)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-600 mb-1">قيمة القدرة الرقمية</label>
                        <input
                          type="number"
                          min={0}
                          disabled={newEqPowerType === 'none'}
                          value={newEqPower}
                          onChange={(e) => setNewEqPower(parseFloat(e.target.value) || 0)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-200"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-600 mb-1">اختر مورداً من القائمة</label>
                        <select
                          value={newEqSupplierVal}
                          onChange={(e) => setNewEqSupplierVal(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        >
                          {suppliersDirectory.map((s) => {
                            const termText =
                              s.term === 'cash'
                                ? 'نقدي فقط'
                                : s.term === 'cheque'
                                ? `شيكات ${s.days} يوم`
                                : `آجل ${s.days} يوم`;
                            return (
                              <option key={s.id} value={s.id}>
                                {s.name} ({termText})
                              </option>
                            );
                          })}
                          <option value="__NEW__">+ إضافة مورد جديد مباشرة...</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-600 mb-1">سعر التكلفة من المورد</label>
                        <input
                          type="number"
                          min={0}
                          value={newEqCost}
                          onChange={(e) => setNewEqCost(parseFloat(e.target.value) || 0)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>

                      {newEqSupplierVal === '__NEW__' && (
                        <div className="md:col-span-4 bg-white p-3 rounded-lg border border-slate-300 grid grid-cols-1 md:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-bold text-slate-600 mb-1">اسم الشركة الموردة *</label>
                            <input
                              type="text"
                              value={inlineSupCompany}
                              onChange={(e) => setInlineSupCompany(e.target.value)}
                              placeholder="مثال: شركة النور للطاقة"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-600 mb-1">اسم المورد / المسؤول</label>
                            <input
                              type="text"
                              value={inlineSupPerson}
                              onChange={(e) => setInlineSupPerson(e.target.value)}
                              placeholder="مثال: أ. سامر الجعبري"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-600 mb-1">طريقة دفع هذه البضاعة</label>
                            <select
                              value={inlineSupTerm}
                              onChange={(e) => setInlineSupTerm(e.target.value as PaymentTermType)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="cheque">يقبل شيكات (دفع آجل)</option>
                              <option value="cash">نقدي فقط (Cash Only)</option>
                              <option value="credit">ذمم / آجل</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-bold text-slate-600 mb-1">مدة الأجل (أيام)</label>
                            <input
                              type="number"
                              min={0}
                              disabled={inlineSupTerm === 'cash'}
                              value={inlineSupTerm === 'cash' ? 0 : inlineSupDays}
                              onChange={(e) => setInlineSupDays(parseInt(e.target.value, 10) || 0)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 disabled:bg-slate-100"
                            />
                          </div>
                        </div>
                      )}

                      <div className="md:col-span-4 flex justify-end">
                        <button
                          type="button"
                          onClick={handleAddNewEquipment}
                          className="px-4 py-2 rounded-lg bg-[#f37021] text-white font-bold hover:bg-[#d95d14] transition"
                        >
                          حفظ البضاعة وإضافتها للعقد
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Filter */}
                  <div className="flex items-center gap-2 text-xs">
                    <strong>تصفية حسب الفئة:</strong>
                    <select
                      value={catalogFilter}
                      onChange={(e) => setCatalogFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="ALL">جميع البضائع</option>
                      {EQUIPMENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Catalog Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredCatalog.map((eq) => {
                      const isSel = state.selectedItems.some((i) => i.eqId === eq.id);
                      return (
                        <div
                          key={eq.id}
                          className={`border-[1.5px] rounded-xl p-3 flex flex-col justify-between gap-2 ${
                            isSel ? 'border-[#f37021] bg-orange-50/40' : 'border-slate-300 bg-white'
                          }`}
                        >
                          <div>
                            <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-[#06294e]">
                              {eq.category}
                            </span>
                            <div className="font-extrabold text-xs text-[#06294e] mt-1.5">{eq.name}</div>
                            <div className="text-[11px] text-slate-500 mt-1">الكفالة: {eq.warranty}</div>
                            <div className="mt-2 space-y-1">
                              <div className="text-[11px] font-bold text-[#06294e]">
                                الموردون وتكلفة الشراء وشروط الدفع:
                              </div>
                              {eq.suppliers.map((s) => (
                                <div
                                  key={s.supplierId}
                                  className="border border-slate-200 rounded-lg p-1.5 bg-slate-50 text-[11px] flex justify-between items-center gap-1.5"
                                >
                                  <div>
                                    <div className="font-bold text-slate-800">{s.name}</div>
                                    {getTermBadge(s.term, s.days)}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      value={s.cost}
                                      onChange={(e) =>
                                        handleUpdateEquipmentSupplierCost(
                                          eq.id,
                                          s.supplierId,
                                          parseFloat(e.target.value) || 0
                                        )
                                      }
                                      className="w-16 px-1.5 py-0.5 rounded border border-slate-300 text-center bg-white"
                                    />
                                    <span className="font-bold">{CONTRACT_CURRENCY_META[state.currency].symbol}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleSelectEquipment(eq.id)}
                            className={`w-full py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 ${
                              isSel
                                ? 'bg-red-100 text-red-700 hover:bg-red-200'
                                : 'bg-[#f37021] text-white hover:bg-[#d95d14]'
                            }`}
                          >
                            {isSel ? (
                              <>
                                <Trash2 className="w-3.5 h-3.5" /> ✓ مضاف للعقد (إزالة)
                              </>
                            ) : (
                              '+ إضافة للعقد'
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Add Standalone Supplier */}
                  <div className="bg-slate-100 border border-slate-200 rounded-xl p-4">
                    <h4 className="font-extrabold text-sm text-[#06294e] mb-3 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[#f37021]" />
                      إضافة مورد جديد وتحديد طريقة الدفع (نقدي / شيكات / آجل)
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-[1.5fr_1.3fr_1fr_0.8fr_1fr_auto] gap-2.5 items-end text-xs">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">اسم الشركة *</label>
                        <input
                          type="text"
                          value={supMgrCompany}
                          onChange={(e) => setSupMgrCompany(e.target.value)}
                          placeholder="مثال: مستودع الأمل للطاقة"
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">اسم المورد (المسؤول)</label>
                        <input
                          type="text"
                          value={supMgrPerson}
                          onChange={(e) => setSupMgrPerson(e.target.value)}
                          placeholder="مثال: أ. سامر الجعبري"
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">طريقة الدفع للمورد</label>
                        <select
                          value={supMgrTerm}
                          onChange={(e) => setSupMgrTerm(e.target.value as PaymentTermType)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="cheque">يقبل شيكات (آجل)</option>
                          <option value="cash">نقدي فقط (Cash Only)</option>
                          <option value="credit">ذمم / آجل بدون شيك</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">مدة الأجل</label>
                        <input
                          type="number"
                          min={0}
                          disabled={supMgrTerm === 'cash'}
                          value={supMgrTerm === 'cash' ? 0 : supMgrDays}
                          onChange={(e) => setSupMgrDays(parseInt(e.target.value, 10) || 0)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">ربط ببضاعة</label>
                        <select
                          value={supMgrLinkEq}
                          onChange={(e) => setSupMgrLinkEq(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="">— بدون ربط —</option>
                          {catalog.map((eq) => (
                            <option key={eq.id} value={eq.id}>
                              {eq.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveStandaloneSupplier}
                        className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold hover:bg-teal-700 transition"
                      >
                        + حفظ المورد
                      </button>
                    </div>
                  </div>

                  {/* Suppliers Directory Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {suppliersDirectory.map((s) => {
                      const linkedItems = catalog.filter((e) => e.suppliers.some((sp) => sp.supplierId === s.id));
                      return (
                        <div key={s.id} className="border-[1.5px] border-slate-300 rounded-xl p-3 bg-white space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <strong className="text-[#06294e] text-xs block">{s.companyName || s.name}</strong>
                              {s.contactPerson && (
                                <span className="text-[11px] text-slate-500">المورد: {s.contactPerson}</span>
                              )}
                            </div>
                            {getTermBadge(s.term, s.days)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            البضائع المرتبطة بهذا المورد ({linkedItems.length}):
                          </div>
                          {linkedItems.length > 0 ? (
                            <div className="space-y-1">
                              {linkedItems.map((item) => {
                                const sp = item.suppliers.find((x) => x.supplierId === s.id);
                                return (
                                  <div
                                    key={item.id}
                                    className="border border-slate-200 rounded-lg p-1.5 bg-slate-50 text-[11px] flex justify-between items-center gap-1.5"
                                  >
                                    <span className="line-clamp-1">{item.name}</span>
                                    <input
                                      type="number"
                                      value={sp ? sp.cost : 0}
                                      onChange={(e) =>
                                        handleUpdateEquipmentSupplierCost(
                                          item.id,
                                          s.id,
                                          parseFloat(e.target.value) || 0
                                        )
                                      }
                                      className="w-16 px-1.5 py-0.5 rounded border border-slate-300 text-center bg-white"
                                      title="سعر التكلفة"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400">
                              يمكن ربط هذا المورد بأي بضاعة من تبويب البضائع.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs">
              <span className="text-slate-500">يتم تحديث الملحق رقم (1) وحسابات الموردين والربحية فوراً.</span>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#f37021] text-white font-bold hover:bg-[#d95d14]"
              >
                اعتماد وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
