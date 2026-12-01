import {
  Product,
  QuotationActivityLog,
  QuotationContractDraft,
  QuotationItem,
  QuotationPricingBreakdown,
  QuotationStatus,
  QuotationSystemSpec,
  QuotationVersionRecord,
  SavedQuotation,
} from '../types';

export type NormalizedQuotationStatus =
  | 'draft'
  | 'sent'
  | 'negotiation'
  | 'accepted'
  | 'converted'
  | 'rejected'
  | 'cancelled';

export function normalizeQuotationStatus(status?: QuotationStatus): NormalizedQuotationStatus {
  if (!status) return 'draft';
  if (status === 'approved') return 'accepted';
  return status;
}

export interface QuotationStatusMeta {
  key: NormalizedQuotationStatus;
  label: string;
  shortLabel: string;
  dotColorClass: string;
  badgeClass: string;
  columnHeaderClass: string;
}

export const QUOTATION_STATUS_META: Record<NormalizedQuotationStatus, QuotationStatusMeta> = {
  draft: {
    key: 'draft',
    label: 'مسودة',
    shortLabel: 'مسودة',
    dotColorClass: 'bg-sky-500',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
    columnHeaderClass: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
  },
  sent: {
    key: 'sent',
    label: 'مرسل للعميل',
    shortLabel: 'مرسل',
    dotColorClass: 'bg-violet-500',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    columnHeaderClass: 'border-violet-500/35 bg-violet-500/10 text-violet-300',
  },
  negotiation: {
    key: 'negotiation',
    label: 'قيد التفاوض',
    shortLabel: 'تفاوض',
    dotColorClass: 'bg-orange-500',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    columnHeaderClass: 'border-orange-500/35 bg-orange-500/10 text-orange-300',
  },
  accepted: {
    key: 'accepted',
    label: 'مقبول',
    shortLabel: 'مقبول',
    dotColorClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    columnHeaderClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  },
  converted: {
    key: 'converted',
    label: 'محول لعقد',
    shortLabel: 'محول لعقد',
    dotColorClass: 'bg-slate-400',
    badgeClass: 'bg-slate-700/60 text-slate-200 border-slate-600',
    columnHeaderClass: 'border-slate-600/50 bg-slate-800/70 text-slate-200',
  },
  rejected: {
    key: 'rejected',
    label: 'مرفوض',
    shortLabel: 'مرفوض',
    dotColorClass: 'bg-rose-500',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    columnHeaderClass: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
  },
  cancelled: {
    key: 'cancelled',
    label: 'ملغي',
    shortLabel: 'ملغي',
    dotColorClass: 'bg-slate-500',
    badgeClass: 'bg-slate-800 text-slate-400 border-slate-700',
    columnHeaderClass: 'border-slate-700 bg-slate-900 text-slate-400',
  },
};

export const KANBAN_COLUMNS: NormalizedQuotationStatus[] = [
  'draft',
  'sent',
  'negotiation',
  'accepted',
  'converted',
  'rejected',
];

export const ALLOWED_QUOTATION_TRANSITIONS: Record<
  NormalizedQuotationStatus,
  NormalizedQuotationStatus[]
> = {
  draft: ['sent', 'cancelled'],
  sent: ['negotiation', 'accepted', 'rejected', 'cancelled'],
  negotiation: ['accepted', 'rejected', 'cancelled'],
  accepted: ['converted', 'negotiation', 'cancelled'],
  converted: [],
  rejected: ['negotiation', 'cancelled'],
  cancelled: ['draft'],
};

export function validateQuotationTransition(
  fromStatus: QuotationStatus | undefined,
  toStatus: NormalizedQuotationStatus
): { allowed: boolean; reason?: string } {
  const from = normalizeQuotationStatus(fromStatus);
  if (from === toStatus) return { allowed: true };
  if (from === 'draft' && toStatus === 'converted') {
    return {
      allowed: false,
      reason:
        'لا يمكن تحويل العرض من «مسودة» إلى «محول لعقد» مباشرة. يرجى تمريره أولاً عبر: مرسل للعميل ← مقبول.',
    };
  }
  const allowedTargets = ALLOWED_QUOTATION_TRANSITIONS[from] || [];
  if (!allowedTargets.includes(toStatus)) {
    return {
      allowed: false,
      reason: `الانتقال من «${QUOTATION_STATUS_META[from].label}» إلى «${QUOTATION_STATUS_META[toStatus].label}» غير مسموح وفق مسار العمل المعتمد.`,
    };
  }
  return { allowed: true };
}

export function computeQuotationTotals(
  items: QuotationItem[],
  discountIls: number,
  taxMode: 'exclusive' | 'inclusive' | 'none',
  vatRatePercent: number
) {
  const rawSubTotal = items.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.price) || 0), 0);
  const netAfterDiscount = Math.max(0, rawSubTotal - Math.max(0, Number(discountIls) || 0));
  const taxRate = (vatRatePercent ?? 16) / 100;

  let subTotal = netAfterDiscount;
  let taxAmount = 0;
  let totalAmount = netAfterDiscount;

  if (taxMode === 'exclusive') {
    taxAmount = netAfterDiscount * taxRate;
    totalAmount = netAfterDiscount + taxAmount;
  } else if (taxMode === 'inclusive') {
    subTotal = netAfterDiscount / (1 + taxRate);
    taxAmount = netAfterDiscount - subTotal;
    totalAmount = netAfterDiscount;
  }

  return { rawSubTotal, subTotal, taxAmount, totalAmount };
}

export function computePricingFromBreakdown(
  pricing: Omit<QuotationPricingBreakdown, 'totalPrice'>
): QuotationPricingBreakdown {
  const materials = Math.max(0, Number(pricing.materials) || 0);
  const steelAndInstallation = Math.max(0, Number(pricing.steelAndInstallation) || 0);
  const breakersAndAccessories = Math.max(0, Number(pricing.breakersAndAccessories) || 0);
  const extraCosts = Math.max(0, Number(pricing.extraCosts) || 0);
  const profit = Math.max(0, Number(pricing.profit) || 0);
  const totalPrice = materials + steelAndInstallation + breakersAndAccessories + extraCosts + profit;
  return {
    materials,
    steelAndInstallation,
    breakersAndAccessories,
    extraCosts,
    profit,
    totalPrice,
  };
}

export function summarizeQuotationSystem(
  quotation: Pick<SavedQuotation, 'items' | 'systemSpec' | 'pricing' | 'discount' | 'taxMode'>,
  products: Product[],
  vatRate = 16
) {
  if (quotation.systemSpec) {
    const spec = quotation.systemSpec;
    const panelCount = Math.max(0, Number(spec.panel?.quantity) || 0);
    const panelPower = Math.max(0, Number(spec.panel?.power) || 0);
    const totalKwp = Number(((panelCount * panelPower) / 1000).toFixed(2));
    const batteryCount =
      spec.battery?.type === 'None' ? 0 : Math.max(0, Number(spec.battery?.quantity) || 0);
    const totalBatteryKwh = Number(
      (batteryCount * Math.max(0, Number(spec.battery?.capacityPerBattery) || 0)).toFixed(1)
    );
    const inverterLabel =
      [spec.inverter?.brand, spec.inverter?.model].filter(Boolean).join(' ').trim() ||
      (spec.inverter?.powerKw ? `${spec.inverter.powerKw}kW` : 'غير محدد');

    const totals = computeQuotationTotals(quotation.items, quotation.discount, quotation.taxMode, vatRate);
    const finalPrice =
      quotation.pricing && quotation.pricing.totalPrice > 0 && quotation.items.length === 0
        ? quotation.pricing.totalPrice
        : quotation.pricing && quotation.pricing.totalPrice > 0
          ? quotation.pricing.totalPrice
          : totals.totalAmount;

    const profit = quotation.pricing?.profit ?? Math.round(finalPrice * 0.22);
    const totalCost = Math.max(0, finalPrice - profit);
    const marginPercent = finalPrice > 0 ? Math.round((profit / finalPrice) * 100) : 0;

    return {
      panelCount,
      panelLabel: `${spec.panel?.brand || 'Jinko'} ${panelPower ? `${panelPower}W` : ''}`.trim(),
      totalKwp,
      inverterLabel,
      inverterBrand: spec.inverter?.brand || '',
      inverterModel: spec.inverter?.model || '',
      inverterPowerKw: spec.inverter?.powerKw || 0,
      batteryCount,
      batteryType: spec.battery?.type || 'None',
      batteryUnitKwh: spec.battery?.capacityPerBattery || 0,
      totalBatteryKwh,
      bmsCount: spec.bms?.quantity || 0,
      cabinetCount: spec.storageCabinet?.quantity || 0,
      systemType: spec.systemType || 'Hybrid',
      phaseType: spec.phaseType || '3-Phase',
      finalPrice,
      totalCost,
      profit,
      marginPercent,
    };
  }

  let panelCount = 0;
  let panelPower = 0;
  let panelBrand = '';
  let batteryCount = 0;
  let totalBatteryKwh = 0;
  let inverterLabel = '';
  let inverterPowerKw = 0;
  let bmsCount = 0;
  let cabinetCount = 0;

  quotation.items.forEach((it) => {
    const qty = Math.max(0, Number(it.qty) || 0);
    const prod = products.find((p) => p.id === it.productId);
    const nameLower = (it.name || '').toLowerCase();
    const category = prod?.category || '';

    if (category === 'panels' || /لوح|ألواح|solar\s*panel|jinko|longi|trina|canadian/i.test(nameLower)) {
      if (it.productId.startsWith('sys-')) {
        const match = it.name.match(/(\d+)\s*لوح/);
        panelCount += match ? Number(match[1]) * qty : qty;
      } else {
        panelCount += qty;
      }
      if (!panelBrand) panelBrand = prod?.brand || 'Jinko';
      const wMatch = it.name.match(/(\d{3,4})\s*w/i);
      if (wMatch && !panelPower) panelPower = Number(wMatch[1]);
    }

    if (category === 'batteries' || /بطاري|ليثيوم|lithium|gel|battery/i.test(nameLower)) {
      if (it.productId.startsWith('sys-')) {
        const match = it.name.match(/(\d+)\s*بطار/);
        batteryCount += match ? Number(match[1]) * qty : qty;
      } else {
        batteryCount += qty;
      }
      const kwhMatch = it.name.match(/(\d+(?:\.\d+)?)\s*kwh/i);
      if (kwhMatch) totalBatteryKwh += Number(kwhMatch[1]) * qty;
      const bmsMatch = it.name.match(/(\d+)\s*bms/i);
      if (bmsMatch) bmsCount += Number(bmsMatch[1]);
      const cabMatch = it.name.match(/(\d+)\s*خزانة/i);
      if (cabMatch) cabinetCount += Number(cabMatch[1]);
    }

    if (
      category === 'inverters' ||
      /انفيرتر|إنفيرتر|عاكس|inverter|deye|growatt|huawei|solis|sungrow/i.test(nameLower)
    ) {
      if (!inverterLabel) {
        inverterLabel = prod
          ? prod.brand
            ? `${prod.brand} ${prod.model || prod.name}`
            : prod.name
          : it.name;
      }
      const kwMatch = it.name.match(/(\d+(?:\.\d+)?)\s*kw/i);
      if (kwMatch && !inverterPowerKw) inverterPowerKw = Number(kwMatch[1]);
    }
  });

  const totals = computeQuotationTotals(quotation.items, quotation.discount, quotation.taxMode, vatRate);
  const finalPrice = quotation.pricing?.totalPrice || totals.totalAmount;
  const estCost = quotation.items.reduce((sum, it) => {
    const prod = products.find((p) => p.id === it.productId);
    const unitCost = prod?.costPrice || it.price * 0.78;
    return sum + unitCost * (Number(it.qty) || 0);
  }, 0);
  const profit = quotation.pricing?.profit ?? Math.max(0, Math.round(finalPrice - estCost));
  const totalCost = Math.max(0, finalPrice - profit);
  const marginPercent = finalPrice > 0 ? Math.round((profit / finalPrice) * 100) : 0;

  return {
    panelCount,
    panelLabel: `${panelBrand || 'ألواح شمسية'} ${panelPower ? `${panelPower}W` : ''}`.trim(),
    totalKwp: Number(((panelCount * (panelPower || 585)) / 1000).toFixed(2)),
    inverterLabel: inverterLabel || 'غير محدد',
    inverterBrand: '',
    inverterModel: inverterLabel || '',
    inverterPowerKw,
    batteryCount,
    batteryType: batteryCount > 0 ? 'High Voltage' : 'None',
    batteryUnitKwh: batteryCount > 0 && totalBatteryKwh > 0 ? Number((totalBatteryKwh / batteryCount).toFixed(1)) : 5,
    totalBatteryKwh: Number(totalBatteryKwh.toFixed(1)),
    bmsCount,
    cabinetCount,
    systemType: batteryCount > 0 ? 'Hybrid' : 'On-Grid',
    phaseType: '3-Phase',
    finalPrice,
    totalCost,
    profit,
    marginPercent,
  };
}

export function buildItemsFromSystemAndPricing(
  spec: QuotationSystemSpec,
  pricing: QuotationPricingBreakdown
): QuotationItem[] {
  const items: QuotationItem[] = [];
  if (spec.panel.quantity > 0) {
    items.push({
      productId: spec.panel.productId || 'sys-panel',
      name: `ألواح شمسية ${spec.panel.brand} ${spec.panel.power}W`,
      qty: spec.panel.quantity,
      price: spec.panel.unitPrice,
    });
  }
  if (spec.inverter.quantity > 0) {
    items.push({
      productId: spec.inverter.productId || 'sys-inverter',
      name: `انفرتر ${spec.inverter.brand} ${spec.inverter.model} (${spec.phaseType})`,
      qty: spec.inverter.quantity,
      price: spec.inverter.unitPrice,
    });
  }
  if (spec.battery.type !== 'None' && spec.battery.quantity > 0) {
    items.push({
      productId: spec.battery.productId || 'sys-battery',
      name: `بطاريات ${spec.battery.type} ${spec.battery.model} (${spec.battery.capacityPerBattery}kWh)`,
      qty: spec.battery.quantity,
      price: spec.battery.unitPrice,
    });
  }
  if (spec.bms.quantity > 0 && spec.bms.unitPrice > 0) {
    items.push({
      productId: 'sys-bms',
      name: 'وحدة تحكم وإدارة البطاريات (BMS)',
      qty: spec.bms.quantity,
      price: spec.bms.unitPrice,
    });
  }
  if (spec.storageCabinet.quantity > 0 && spec.storageCabinet.unitPrice > 0) {
    items.push({
      productId: 'sys-cabinet',
      name: 'خزانة تخزين البطاريات (Storage Cabinet)',
      qty: spec.storageCabinet.quantity,
      price: spec.storageCabinet.unitPrice,
    });
  }
  if (pricing.steelAndInstallation > 0) {
    items.push({
      productId: 'srv-steel-install',
      name: 'الحديد وهياكل التثبيت والتركيب الهندسي',
      qty: 1,
      price: pricing.steelAndInstallation,
    });
  }
  if (pricing.breakersAndAccessories > 0) {
    items.push({
      productId: 'srv-breakers',
      name: 'القواطع والحماية والكوابل والمستلزمات',
      qty: 1,
      price: pricing.breakersAndAccessories,
    });
  }
  if (pricing.extraCosts > 0) {
    items.push({
      productId: 'srv-extra',
      name: 'تكاليف إضافية وتشغيل تجريبي',
      qty: 1,
      price: pricing.extraCosts,
    });
  }

  // Ensure item lines reflect final totalPrice cleanly if materials + profit differ from component sum
  const itemsSum = items.reduce((s, it) => s + it.qty * it.price, 0);
  const delta = pricing.totalPrice - itemsSum;
  if (Math.abs(delta) >= 1) {
    if (delta > 0) {
      items.push({
        productId: 'srv-engineering-margin',
        name: 'أعمال الإشراف الهندسي والربح والتجهيز الشامل',
        qty: 1,
        price: Math.round(delta),
      });
    } else if (items.length > 0) {
      // Spread proportional discount if custom totalPrice is lower
      const factor = Math.max(0, pricing.totalPrice / Math.max(1, itemsSum));
      return items.map((it) => ({
        ...it,
        price: Number((it.price * factor).toFixed(2)),
      }));
    }
  }
  return items;
}

export function buildQuotationVersionSnapshot(
  q: SavedQuotation,
  versionNo: number,
  actor: string,
  changeReason = 'إنشاء / تحديث نسخة العرض'
): QuotationVersionRecord {
  return {
    version: versionNo,
    status: normalizeQuotationStatus(q.status),
    changeReason,
    customer: {
      name: q.clientName,
      phone: q.clientPhone,
      location: q.clientAddress,
      email: q.clientEmail,
    },
    projectName: q.projectName,
    system: q.systemSpec ? JSON.parse(JSON.stringify(q.systemSpec)) : undefined,
    pricing: q.pricing ? { ...q.pricing } : undefined,
    items: q.items.map((it) => ({ ...it })),
    discount: q.discount,
    taxMode: q.taxMode,
    notes: q.notes,
    createdAt: new Date().toISOString(),
    createdBy: actor || q.assignedEngineer || 'الإدارة',
  };
}

export function appendQuotationLog(
  logs: QuotationActivityLog[] | undefined,
  entry: Omit<QuotationActivityLog, 'id' | 'timestampIso'>
): QuotationActivityLog[] {
  const newLog: QuotationActivityLog = {
    ...entry,
    id: `qlog-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    timestampIso: new Date().toISOString(),
  };
  return [newLog, ...(logs || [])].slice(0, 50);
}

export function ensureQuotationVersionsInitialized(
  q: SavedQuotation,
  defaultActor = 'الإدارة'
): SavedQuotation {
  const ver = Math.max(1, Number(q.currentVersion) || 1);
  const versions =
    q.versions && q.versions.length > 0
      ? q.versions
      : [buildQuotationVersionSnapshot(q, ver, q.createdBy || q.assignedEngineer || defaultActor, 'الإصدار الأول للعرض')];
  const activityLogs =
    q.activityLogs && q.activityLogs.length > 0
      ? q.activityLogs
      : [
          {
            id: `qlog-init-${q.id}`,
            action: 'إنشاء العرض',
            details: `تم إنشاء عرض السعر ${q.quotationNumber} (V${ver})`,
            actor: q.createdBy || q.assignedEngineer || defaultActor,
            newStatus: normalizeQuotationStatus(q.status),
            version: ver,
            timestampIso: q.createdAt || q.updatedAt || new Date().toISOString(),
          },
        ];

  return {
    ...q,
    status: normalizeQuotationStatus(q.status),
    currentVersion: ver,
    versions,
    activityLogs,
    createdAt: q.createdAt || q.updatedAt || new Date().toISOString(),
    createdBy: q.createdBy || q.assignedEngineer || defaultActor,
  };
}

export type VersionDiffType = 'unchanged' | 'modified' | 'added' | 'removed';

export interface VersionComparisonRow {
  key: string;
  label: string;
  values: Array<{ version: number; display: string; rawNum?: number; diff: VersionDiffType }>;
}

export function buildVersionComparisonMatrix(
  versions: QuotationVersionRecord[],
  products: Product[],
  formatMoney: (ils: number) => string,
  vatRate = 16
): VersionComparisonRow[] {
  if (versions.length === 0) return [];
  const sorted = [...versions].sort((a, b) => a.version - b.version);

  const summaries = sorted.map((v) => ({
    version: v.version,
    statusLabel: QUOTATION_STATUS_META[normalizeQuotationStatus(v.status)].label,
    summary: summarizeQuotationSystem(
      {
        items: v.items,
        systemSpec: v.system,
        pricing: v.pricing,
        discount: v.discount,
        taxMode: v.taxMode,
      },
      products,
      vatRate
    ),
    steel: v.pricing?.steelAndInstallation ?? 0,
    breakers: v.pricing?.breakersAndAccessories ?? 0,
    profit: v.pricing?.profit ?? 0,
  }));

  const classifyDiff = (
    idx: number,
    currDisplay: string,
    currNum: number | undefined,
    prevDisplay: string,
    prevNum: number | undefined
  ): VersionDiffType => {
    if (idx === 0) return 'unchanged';
    if (currDisplay === prevDisplay) return 'unchanged';
    if (typeof currNum === 'number' && typeof prevNum === 'number') {
      if (prevNum === 0 && currNum > 0) return 'added';
      if (prevNum > 0 && currNum === 0) return 'removed';
      return 'modified';
    }
    if ((!prevDisplay || prevDisplay === '—' || prevDisplay === 'غير محدد') && currDisplay) return 'added';
    if (prevDisplay && (!currDisplay || currDisplay === '—' || currDisplay === 'غير محدد')) return 'removed';
    return 'modified';
  };

  const makeRow = (
    key: string,
    label: string,
    getter: (s: (typeof summaries)[number]) => { display: string; rawNum?: number }
  ): VersionComparisonRow => {
    const vals = summaries.map((s) => getter(s));
    return {
      key,
      label,
      values: vals.map((v, idx) => ({
        version: summaries[idx].version,
        display: v.display,
        rawNum: v.rawNum,
        diff: idx === 0 ? 'unchanged' : classifyDiff(idx, v.display, v.rawNum, vals[idx - 1].display, vals[idx - 1].rawNum),
      })),
    };
  };

  return [
    makeRow('panelsQty', 'عدد الألواح', (s) => ({
      display: `${s.summary.panelCount} لوح`,
      rawNum: s.summary.panelCount,
    })),
    makeRow('panelType', 'نوع اللوح', (s) => ({
      display: s.summary.panelLabel || '—',
    })),
    makeRow('inverter', 'الانفيرتر', (s) => ({
      display: s.summary.inverterLabel,
    })),
    makeRow('batteries', 'البطاريات', (s) => ({
      display:
        s.summary.batteryCount > 0
          ? `${s.summary.batteryCount} (${s.summary.totalBatteryKwh} kWh)`
          : '0',
      rawNum: s.summary.batteryCount,
    })),
    makeRow('steel', 'الحديد والتثبيت', (s) => ({
      display: formatMoney(s.steel),
      rawNum: s.steel,
    })),
    makeRow('breakers', 'القواطع والمستلزمات', (s) => ({
      display: formatMoney(s.breakers),
      rawNum: s.breakers,
    })),
    makeRow('profit', 'الربح التقديري', (s) => ({
      display: formatMoney(s.profit || s.summary.profit),
      rawNum: s.profit || s.summary.profit,
    })),
    makeRow('total', 'الإجمالي النهائي', (s) => ({
      display: formatMoney(s.summary.finalPrice),
      rawNum: s.summary.finalPrice,
    })),
    makeRow('status', 'حالة العرض', (s) => ({
      display: s.statusLabel,
    })),
  ];
}

export function buildContractDraftFromQuotation(
  q: SavedQuotation,
  vatRate = 16,
  overrideVersionNo?: number
): QuotationContractDraft {
  const chosenVer =
    overrideVersionNo && q.versions
      ? q.versions.find((v) => v.version === overrideVersionNo)
      : q.versions?.find((v) => v.version === (q.currentVersion || 1));

  const items = chosenVer?.items && chosenVer.items.length > 0 ? chosenVer.items : q.items;
  const discount = chosenVer ? chosenVer.discount : q.discount;
  const taxMode = chosenVer ? chosenVer.taxMode : q.taxMode;
  const pricing = chosenVer?.pricing || q.pricing;
  const systemSpec = chosenVer?.system || q.systemSpec;
  const notes = chosenVer ? chosenVer.notes : q.notes;
  const totals = computeQuotationTotals(items, discount, taxMode, vatRate);
  const totalAmountIls = pricing?.totalPrice && pricing.totalPrice > 0 ? pricing.totalPrice : totals.totalAmount;

  return {
    quotationId: q.id,
    quotationNumber: q.quotationNumber,
    quotationVersion: chosenVer?.version || q.currentVersion || 1,
    clientId: q.clientId || undefined,
    clientName: chosenVer?.customer.name || q.clientName || 'عميل جديد',
    clientPhone: chosenVer?.customer.phone || q.clientPhone || undefined,
    clientAddress: chosenVer?.customer.location || q.clientAddress || undefined,
    clientEmail: chosenVer?.customer.email || q.clientEmail || undefined,
    projectName: chosenVer?.projectName || q.projectName || `منظومة عرض رقم ${q.quotationNumber}`,
    totalAmountIls,
    items,
    voltageClass:
      systemSpec?.battery?.type === 'High Voltage'
        ? 'HV'
        : systemSpec?.battery?.type === 'Low Voltage'
          ? 'LV'
          : undefined,
    systemType: systemSpec?.systemType,
    systemSpec,
    pricing,
    notes,
    nonce: Date.now(),
  };
}
