import {
  Product,
  QuotationActivityLog,
  QuotationComparisonOffer,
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

export const DEFAULT_QUOTATION_NOTES = [
  'الأسعار تشمل التوريد والتركيب.',
  'يشمل الفحص والتشغيل.',
  'يشمل جميع مستلزمات الربط والحماية.',
  'يخضع التنفيذ للكشف الفني النهائي في الموقع.',
].join('\n');

const LEGACY_PRELIMINARY_NOTE_RE =
  /عرض\s+سعر\s+أولي\s*[—–-]?\s*قابل\s+للتعديل\s+والمراجعة\s+حسب\s+رغبة\s+العميل\.?/i;

export function sanitizeQuotationNotes(rawNotes: string | undefined): string {
  if (!rawNotes) return '';
  return rawNotes
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !LEGACY_PRELIMINARY_NOTE_RE.test(line))
    .join('\n');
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

export function getPrimaryComparisonOffer(
  offers?: QuotationComparisonOffer[]
): QuotationComparisonOffer | undefined {
  if (!offers || offers.length === 0) return undefined;
  return offers.find((o) => o.isRecommended) || offers[0];
}

export function buildAutoProjectTitle(params: {
  isComparisonOffer?: boolean;
  comparisonOffers?: QuotationComparisonOffer[];
  totalKwp?: number;
  totalBatteryKwh?: number;
  systemType?: 'On-Grid' | 'Hybrid' | 'Off-Grid' | string;
  phaseType?: '1-Phase' | '3-Phase' | string;
}): string {
  if (params.isComparisonOffer && params.comparisonOffers && params.comparisonOffers.length > 0) {
    const parts = params.comparisonOffers.slice(0, 4).map((o) => {
      const cap = o.capacityKw > 0 ? `${o.capacityKw}kW` : '';
      const stor = o.batteryKwh > 0 ? `${o.batteryKwh}kWh` : 'بدون تخزين';
      return cap ? `${cap} (${stor})` : stor;
    });
    const extra = params.comparisonOffers.length > 4 ? ` +${params.comparisonOffers.length - 4}` : '';
    return `مقارنة ${params.comparisonOffers.length} أنظمة شمسية: ${parts.join(' / ')}${extra}`;
  }

  const kwp = Number(params.totalKwp) || 0;
  const batteryKwh = Number(params.totalBatteryKwh) || 0;
  const phaseLabel =
    params.phaseType === '3-Phase' ? '3 فاز' : params.phaseType === '1-Phase' ? '1 فاز' : '';
  const typeLabel =
    params.systemType === 'On-Grid'
      ? 'أون-جريد'
      : params.systemType === 'Off-Grid'
        ? 'أوف-جريد'
        : 'هجينة';

  if (kwp <= 0 && batteryKwh <= 0) {
    return 'منظومة طاقة شمسية متكاملة';
  }
  const capPart = kwp > 0 ? ` ${kwp} kWp` : '';
  const storagePart =
    batteryKwh > 0 ? ` مع تخزين ${batteryKwh} kWh` : ' بدون بطاريات تخزين';
  const phasePart = phaseLabel ? ` (${phaseLabel})` : '';
  return `منظومة طاقة شمسية ${typeLabel}${capPart}${storagePart}${phasePart}`.trim();
}

export function resolveQuotationFinancials(
  quotation: Pick<
    SavedQuotation,
    'items' | 'discount' | 'taxMode' | 'pricing' | 'isComparisonOffer' | 'comparisonOffers'
  >,
  vatRatePercent: number
) {
  const totals = computeQuotationTotals(
    quotation.items || [],
    quotation.discount || 0,
    quotation.taxMode || 'inclusive',
    vatRatePercent
  );
  const hasItems = (quotation.items || []).length > 0;
  const primaryOffer =
    quotation.isComparisonOffer && quotation.comparisonOffers?.length
      ? getPrimaryComparisonOffer(quotation.comparisonOffers)
      : undefined;

  const finalTotal = hasItems
    ? totals.totalAmount
    : quotation.pricing?.totalPrice && quotation.pricing.totalPrice > 0
      ? quotation.pricing.totalPrice
      : primaryOffer
        ? Math.max(0, Number(primaryOffer.finalPriceIls) || 0)
        : totals.totalAmount;

  return {
    rawSubTotal: hasItems ? totals.rawSubTotal : primaryOffer?.beforeDiscountPriceIls || finalTotal,
    discount: Math.max(0, Number(quotation.discount) || (hasItems ? 0 : Number(primaryOffer?.discountIls) || 0)),
    subTotal: totals.subTotal,
    taxAmount: totals.taxAmount,
    finalTotal,
  };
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

export function calculateMaterialCost(items: QuotationItem[], products: Product[]): number {
  return (items || []).reduce((sum, item) => {
    const qty = Math.max(0, Number(item.qty) || 0);
    const prod = products.find((p) => p.id === item.productId);
    const unitPurchaseCost =
      typeof item.costPriceSnapshot === 'number' && item.costPriceSnapshot >= 0
        ? item.costPriceSnapshot
        : prod
          ? Number(prod.costPrice || prod.supplierPrice || 0)
          : Math.max(0, Number(item.price) || 0) * 0.78;
    return sum + unitPurchaseCost * qty;
  }, 0);
}

export function calculateSellingPrice(items: QuotationItem[]): number {
  return (items || []).reduce((sum, item) => {
    const qty = Math.max(0, Number(item.qty) || 0);
    const unitSelling =
      typeof item.sellingPriceSnapshot === 'number' && item.sellingPriceSnapshot > 0
        ? Number(item.price) || item.sellingPriceSnapshot
        : Math.max(0, Number(item.price) || 0);
    return sum + unitSelling * qty;
  }, 0);
}

export function calculateProjectCost(params: {
  items: QuotationItem[];
  products: Product[];
  steelCost?: number;
  protectionCost?: number;
  extraCost?: number;
}): number {
  const materialsCost = calculateMaterialCost(params.items, params.products);
  const steel = Math.max(0, Number(params.steelCost) || 0);
  const protection = Math.max(0, Number(params.protectionCost) || 0);
  const extra = Math.max(0, Number(params.extraCost) || 0);
  return Math.round(materialsCost + steel + protection + extra);
}

export function calculateProfit(finalPrice: number, projectCost: number): number {
  return Math.round((Number(finalPrice) || 0) - (Number(projectCost) || 0));
}

export function calculateProfitMargin(profit: number, finalPrice: number): number {
  const total = Number(finalPrice) || 0;
  if (total <= 0) return 0;
  return Number((((Number(profit) || 0) / total) * 100).toFixed(1));
}

export function summarizeQuotationSystem(
  quotation: Pick<
    SavedQuotation,
    | 'items'
    | 'systemSpec'
    | 'pricing'
    | 'discount'
    | 'taxMode'
    | 'kwhTariffIls'
    | 'bmsCountOverride'
    | 'cabinetCountOverride'
    | 'phaseTypeOverride'
    | 'isComparisonOffer'
    | 'comparisonOffers'
  >,
  products: Product[],
  vatRate = 16
) {
  const financials = resolveQuotationFinancials(quotation, vatRate);
  const tariffIls =
    typeof quotation.kwhTariffIls === 'number' && quotation.kwhTariffIls > 0
      ? quotation.kwhTariffIls
      : 0.58;

  if (!quotation.systemSpec && quotation.items.length === 0 && quotation.isComparisonOffer && quotation.comparisonOffers?.length) {
    const primary = getPrimaryComparisonOffer(quotation.comparisonOffers)!;
    const finalPrice = Math.max(0, Number(primary.finalPriceIls) || 0);
    const profit = quotation.pricing?.profit ?? Math.round(finalPrice * 0.18);
    const totalCost = Math.max(0, finalPrice - profit);
    const marginPercent = finalPrice > 0 ? Math.round((profit / finalPrice) * 100) : 0;
    const expectedMonthlyKwh = primary.expectedMonthlyKwh || Math.round((primary.capacityKw || 0) * 161.3);
    const expectedAnnualKwh = expectedMonthlyKwh * 12;
    const expectedMonthlySavingsIls =
      primary.expectedMonthlySavingsIls || Math.round(expectedMonthlyKwh * tariffIls);
    const expectedAnnualSavingsIls = expectedMonthlySavingsIls * 12;
    const paybackYears =
      expectedAnnualSavingsIls > 0
        ? Number((finalPrice / expectedAnnualSavingsIls).toFixed(1))
        : 0;

    return {
      panelCount: Math.max(0, Number(primary.panelCount) || 0),
      panelPower: Math.max(0, Number(primary.panelPowerW) || 620),
      panelLabel: `${primary.panelBrand || 'Jinko'} ${primary.panelPowerW ? `${primary.panelPowerW}W` : ''}`.trim(),
      totalKwp: Math.max(0, Number(primary.capacityKw) || 0),
      inverterLabel: primary.inverterLabel || 'غير محدد',
      inverterBrand: '',
      inverterModel: primary.inverterLabel || '',
      inverterPowerKw: Math.max(0, Number(primary.capacityKw) || 0),
      batteryCount: primary.batteryKwh > 0 ? Math.max(1, Math.round(primary.batteryKwh / 5)) : 0,
      batteryType: primary.batteryKwh > 0 ? 'High Voltage' : 'None',
      batteryUnitKwh: 5,
      totalBatteryKwh: Math.max(0, Number(primary.batteryKwh) || 0),
      bmsCount: primary.bmsCount || 0,
      cabinetCount: primary.cabinetCount || 0,
      systemType: primary.systemType || 'Hybrid',
      phaseType: quotation.phaseTypeOverride || primary.phaseType || '3-Phase',
      finalPrice,
      totalCost,
      profit,
      marginPercent,
      expectedMonthlyKwh,
      expectedAnnualKwh,
      expectedMonthlySavingsIls,
      expectedAnnualSavingsIls,
      paybackYears,
    };
  }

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

    const finalPrice = financials.finalTotal;
    const profit = quotation.pricing?.profit ?? Math.round(finalPrice * 0.22);
    const totalCost = Math.max(0, finalPrice - profit);
    const marginPercent = finalPrice > 0 ? Math.round((profit / finalPrice) * 100) : 0;

    const effectiveKwp = totalKwp > 0 ? totalKwp : spec.inverter?.powerKw || 0;
    const expectedMonthlyKwh = Math.round(effectiveKwp * 161.3);
    const expectedAnnualKwh = expectedMonthlyKwh * 12;
    const expectedMonthlySavingsIls = Math.round(expectedMonthlyKwh * tariffIls);
    const expectedAnnualSavingsIls = expectedMonthlySavingsIls * 12;
    const paybackYears =
      expectedAnnualSavingsIls > 0
        ? Number((finalPrice / expectedAnnualSavingsIls).toFixed(1))
        : 0;

    return {
      panelCount,
      panelPower,
      panelLabel: `${spec.panel?.brand || 'Jinko'} ${panelPower ? `${panelPower}W` : ''}`.trim(),
      totalKwp: effectiveKwp,
      inverterLabel,
      inverterBrand: spec.inverter?.brand || '',
      inverterModel: spec.inverter?.model || '',
      inverterPowerKw: spec.inverter?.powerKw || 0,
      batteryCount,
      batteryType: spec.battery?.type || 'None',
      batteryUnitKwh: spec.battery?.capacityPerBattery || 0,
      totalBatteryKwh,
      bmsCount:
        typeof quotation.bmsCountOverride === 'number'
          ? quotation.bmsCountOverride
          : spec.bms?.quantity || 0,
      cabinetCount:
        typeof quotation.cabinetCountOverride === 'number'
          ? quotation.cabinetCountOverride
          : spec.storageCabinet?.quantity || 0,
      systemType: spec.systemType || 'Hybrid',
      phaseType: quotation.phaseTypeOverride || spec.phaseType || '3-Phase',
      finalPrice,
      totalCost,
      profit,
      marginPercent,
      expectedMonthlyKwh,
      expectedAnnualKwh,
      expectedMonthlySavingsIls,
      expectedAnnualSavingsIls,
      paybackYears,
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
    const nameLower = `${it.name || ''} ${it.description || ''}`.toLowerCase();
    const category = prod?.category || '';

    if (category === 'panels' || /لوح|ألواح|solar\s*panel|jinko|longi|trina|canadian/i.test(nameLower)) {
      if (it.productId.startsWith('sys-')) {
        const match = it.name.match(/(\d+)\s*لوح/);
        panelCount += match ? Number(match[1]) * qty : qty;
      } else {
        panelCount += qty;
      }
      if (!panelBrand) panelBrand = prod?.brand || 'Jinko';
      const wMatch = nameLower.match(/(\d{3,4})\s*(?:w|واط)/i);
      if (wMatch && !panelPower) panelPower = Number(wMatch[1]);
    }

    if (category === 'batteries' || /بطاري|ليثيوم|lithium|gel|battery/i.test(nameLower)) {
      if (it.productId.startsWith('sys-')) {
        const match = it.name.match(/(\d+)\s*بطار/);
        batteryCount += match ? Number(match[1]) * qty : qty;
      } else {
        batteryCount += qty;
      }
      const kwhMatch = nameLower.match(/(\d+(?:\.\d+)?)\s*kwh/i);
      if (kwhMatch) totalBatteryKwh += Number(kwhMatch[1]) * qty;
      const bmsMatch = nameLower.match(/(\d+)\s*bms/i);
      if (bmsMatch) bmsCount += Number(bmsMatch[1]);
      const cabMatch = nameLower.match(/(\d+)\s*خزانة/i);
      if (cabMatch) cabinetCount += Number(cabMatch[1]);
    }

    if (/\bbms\b|إدارة البطاريات/i.test(nameLower) && category !== 'batteries') {
      bmsCount += qty;
    }

    if (/cabinet|خزانة/i.test(nameLower) && category !== 'batteries') {
      cabinetCount += qty;
    }

    if (
      category === 'inverters' ||
      /انفيرتر|إنفيرتر|انفرتر|عاكس|inverter|deye|growatt|huawei|solis|sungrow/i.test(nameLower)
    ) {
      if (!inverterLabel) {
        inverterLabel = prod
          ? prod.brand
            ? `${prod.brand} ${prod.model || prod.name}`
            : prod.name
          : it.name;
      }
      const kwMatch = nameLower.match(/(\d+(?:\.\d+)?)\s*(?:kw|كيلو)/i);
      if (kwMatch && !inverterPowerKw) inverterPowerKw = Number(kwMatch[1]);
    }
  });

  const finalPrice = financials.finalTotal;
  const estMaterialCost = calculateMaterialCost(quotation.items || [], products);
  const extraOverhead =
    Math.max(0, Number(quotation.pricing?.steelAndInstallation) || 0) +
    Math.max(0, Number(quotation.pricing?.breakersAndAccessories) || 0) +
    Math.max(0, Number(quotation.pricing?.extraCosts) || 0);
  const hasRealCost = estMaterialCost > 0 || extraOverhead > 0;
  const computedCost = Math.round(estMaterialCost + extraOverhead);
  const profit =
    typeof quotation.pricing?.profit === 'number'
      ? Math.round(quotation.pricing.profit)
      : hasRealCost
        ? calculateProfit(finalPrice, computedCost)
        : Math.max(0, Math.round(finalPrice * 0.22));
  const totalCost = hasRealCost ? computedCost : Math.max(0, Math.round(finalPrice - profit));
  const marginPercent = calculateProfitMargin(profit, finalPrice);

  const totalKwp =
    panelCount > 0
      ? Number(((panelCount * (panelPower || 620)) / 1000).toFixed(2))
      : inverterPowerKw;
  const expectedMonthlyKwh = Math.round(totalKwp * 161.3);
  const expectedAnnualKwh = expectedMonthlyKwh * 12;
  const expectedMonthlySavingsIls = Math.round(expectedMonthlyKwh * tariffIls);
  const expectedAnnualSavingsIls = expectedMonthlySavingsIls * 12;
  const paybackYears =
    expectedAnnualSavingsIls > 0
      ? Number((finalPrice / expectedAnnualSavingsIls).toFixed(1))
      : 0;

  const detectedThreePhase =
    quotation.items.some((it) => /3\s*فاز|3-phase|3p/i.test(`${it.name} ${it.description || ''}`)) ||
    inverterPowerKw >= 10;

  return {
    panelCount,
    panelPower: panelPower || 620,
    panelLabel: `${panelBrand || 'ألواح شمسية'} ${panelPower ? `${panelPower}W` : ''}`.trim(),
    totalKwp,
    inverterLabel: inverterLabel || 'غير محدد',
    inverterBrand: '',
    inverterModel: inverterLabel || '',
    inverterPowerKw,
    batteryCount,
    batteryType: batteryCount > 0 ? 'High Voltage' : 'None',
    batteryUnitKwh: batteryCount > 0 && totalBatteryKwh > 0 ? Number((totalBatteryKwh / batteryCount).toFixed(1)) : 5,
    totalBatteryKwh: Number(totalBatteryKwh.toFixed(1)),
    bmsCount: typeof quotation.bmsCountOverride === 'number' ? quotation.bmsCountOverride : bmsCount,
    cabinetCount:
      typeof quotation.cabinetCountOverride === 'number' ? quotation.cabinetCountOverride : cabinetCount,
    systemType: batteryCount > 0 ? 'Hybrid' : 'On-Grid',
    phaseType: quotation.phaseTypeOverride || (detectedThreePhase ? '3-Phase' : '1-Phase'),
    finalPrice,
    totalCost,
    profit,
    marginPercent,
    expectedMonthlyKwh,
    expectedAnnualKwh,
    expectedMonthlySavingsIls,
    expectedAnnualSavingsIls,
    paybackYears,
  };
}

export interface QuotationInternalCostingBreakdown {
  panelsPrice: number;
  inverterPrice: number;
  batteriesPrice: number;
  steelAndInstallation: number;
  breakersAndAccessories: number;
  extraCosts: number;
  totalCost: number;
  profit: number;
  marginPercent: number;
  finalPrice: number;
}

export function computeQuotationInternalCosting(
  quotation: Pick<
    SavedQuotation,
    | 'items'
    | 'systemSpec'
    | 'pricing'
    | 'discount'
    | 'taxMode'
    | 'kwhTariffIls'
    | 'bmsCountOverride'
    | 'cabinetCountOverride'
    | 'phaseTypeOverride'
    | 'isComparisonOffer'
    | 'comparisonOffers'
  >,
  products: Product[],
  vatRate = 16
): QuotationInternalCostingBreakdown {
  const sys = summarizeQuotationSystem(quotation, products, vatRate);
  const spec = quotation.systemSpec;
  const pr = quotation.pricing;

  let panelsPrice = 0;
  let inverterPrice = 0;
  let batteriesPrice = 0;
  let itemSteel = 0;
  let itemBreakers = 0;
  let itemExtra = 0;

  if (spec) {
    panelsPrice = Math.max(0, (Number(spec.panel?.quantity) || 0) * (Number(spec.panel?.unitPrice) || 0));
    inverterPrice = Math.max(0, (Number(spec.inverter?.quantity) || 1) * (Number(spec.inverter?.unitPrice) || 0));
    batteriesPrice =
      spec.battery?.type !== 'None'
        ? Math.max(0, (Number(spec.battery?.quantity) || 0) * (Number(spec.battery?.unitPrice) || 0))
        : 0;
  }

  (quotation.items || []).forEach((it) => {
    const lineTotal = Math.max(0, (Number(it.qty) || 0) * (Number(it.price) || 0));
    const prod = products.find((p) => p.id === it.productId);
    const cat = prod?.category || '';
    const txt = `${it.name || ''} ${it.description || ''}`.toLowerCase();

    if (cat === 'panels' || /لوح|ألواح|solar\s*panel|jinko|longi|trina|canadian/i.test(txt)) {
      if (!spec) panelsPrice += lineTotal;
    } else if (cat === 'inverters' || /انفيرتر|إنفيرتر|انفرتر|عاكس|inverter|deye|growatt|huawei|solis/i.test(txt)) {
      if (!spec) inverterPrice += lineTotal;
    } else if (cat === 'batteries' || /بطاري|ليثيوم|lithium|battery|bess|\bbms\b|cabinet|خزانة/i.test(txt)) {
      if (!spec) batteriesPrice += lineTotal;
    } else if (cat === 'mounting' || /هيكل|هياكل|حديد|تثبيت|mounting|steel/i.test(txt)) {
      itemSteel += lineTotal;
    } else if (cat === 'breakers' || cat === 'cables' || cat === 'accessories' || /قاطع|قواطع|حماية|كوابل|كابل|مستلزمات|spd|breaker/i.test(txt)) {
      itemBreakers += lineTotal;
    } else {
      itemExtra += lineTotal;
    }
  });

  const steelAndInstallation =
    typeof pr?.steelAndInstallation === 'number' && pr.steelAndInstallation > 0
      ? pr.steelAndInstallation
      : itemSteel;
  const breakersAndAccessories =
    typeof pr?.breakersAndAccessories === 'number' && pr.breakersAndAccessories > 0
      ? pr.breakersAndAccessories
      : itemBreakers;
  const extraCosts =
    typeof pr?.extraCosts === 'number' && pr.extraCosts > 0
      ? pr.extraCosts
      : itemExtra;

  return {
    panelsPrice: Math.round(panelsPrice),
    inverterPrice: Math.round(inverterPrice),
    batteriesPrice: Math.round(batteriesPrice),
    steelAndInstallation: Math.round(steelAndInstallation),
    breakersAndAccessories: Math.round(breakersAndAccessories),
    extraCosts: Math.round(extraCosts),
    totalCost: Math.round(sys.totalCost),
    profit: Math.round(pr?.profit ?? sys.profit),
    marginPercent: sys.marginPercent,
    finalPrice: Math.round(sys.finalPrice),
  };
}

export function buildItemsFromSystemAndPricing(
  spec: QuotationSystemSpec,
  pricing: QuotationPricingBreakdown
): QuotationItem[] {
  const items: QuotationItem[] = [];
  if (spec.inverter.quantity > 0) {
    items.push({
      productId: spec.inverter.productId || 'sys-inverter',
      name: `العاكس (Inverter): ${spec.inverter.brand} ${spec.inverter.model}`.trim(),
      description: `انفيرتر ماركة ${spec.inverter.brand || 'Deye'} بقدرة ${spec.inverter.powerKw || 12} كيلوواط (${spec.phaseType === '3-Phase' ? '3 فاز' : '1 فاز'})`,
      warranty: '5 سنوات على الانفيرتر',
      qty: spec.inverter.quantity,
      price: spec.inverter.unitPrice,
    });
  }
  if (spec.battery.type !== 'None' && spec.battery.quantity > 0) {
    items.push({
      productId: spec.battery.productId || 'sys-battery',
      name: `البطاريات (${spec.battery.type === 'High Voltage' ? 'HV' : 'LV'}): ${spec.battery.model}`.trim(),
      description: `بطارية تخزين ليثيوم (${spec.battery.type}) بسعة ${spec.battery.capacityPerBattery}kWh للوحدة`,
      warranty: '5 سنوات للبطارية',
      qty: spec.battery.quantity,
      price: spec.battery.unitPrice,
    });
  }
  if (spec.panel.quantity > 0) {
    items.push({
      productId: spec.panel.productId || 'sys-panel',
      name: `الألواح الشمسية (${spec.panel.brand} ${spec.panel.power}W)`,
      description: `ألواح شمسية ماركة ${spec.panel.brand} بقدرة ${spec.panel.power} واط ذات كفاءة وعمر تشغيلي عالي`,
      warranty: '12 سنة مصنعية + 25 سنة كفالة إنتاج',
      qty: spec.panel.quantity,
      price: spec.panel.unitPrice,
    });
  }
  if (spec.bms.quantity > 0 && spec.bms.unitPrice > 0) {
    items.push({
      productId: 'sys-bms',
      name: 'وحدة تحكم وإدارة البطاريات (BMS)',
      description: 'وحدة تحكم ذكية لإدارة شحن وتفريغ وحماية البطاريات عالية الفولتية',
      warranty: '5 سنوات',
      qty: spec.bms.quantity,
      price: spec.bms.unitPrice,
    });
  }
  if (spec.storageCabinet.quantity > 0 && spec.storageCabinet.unitPrice > 0) {
    items.push({
      productId: 'sys-cabinet',
      name: 'خزانة تخزين البطاريات (Storage Cabinet)',
      description: 'خزانة مخصصة لتجميع وحماية البطاريات وتنظيم التمديدات',
      warranty: '5 سنوات',
      qty: spec.storageCabinet.quantity,
      price: spec.storageCabinet.unitPrice,
    });
  }
  if (pricing.steelAndInstallation > 0) {
    items.push({
      productId: 'srv-steel-install',
      name: 'الهياكل والحديد والتركيب الهندسي',
      description: 'هياكل تركيب معدنية مجلفنة مقاومة للصدأ وأجور التركيب والفحص والتشغيل',
      warranty: '5 سنوات ضد التآكل + كفالة تشغيل',
      qty: 1,
      price: pricing.steelAndInstallation,
    });
  }
  if (pricing.breakersAndAccessories > 0) {
    items.push({
      productId: 'srv-breakers',
      name: 'القواطع والحماية والكوابل والمستلزمات',
      description: 'قواطع حماية DC/AC وموصلات MC4 وحماية صواعق SPD وكوابل الطاقة المعتمدة',
      warranty: '5 سنوات استبدال',
      qty: 1,
      price: pricing.breakersAndAccessories,
    });
  }
  if (pricing.extraCosts > 0) {
    items.push({
      productId: 'srv-extra',
      name: 'مستلزمات إضافية وتشغيل تجريبي',
      description: 'أعمال فحص ومعايرة وتشغيل النظام في الموقع',
      warranty: 'كفالة تركيب وتشغيل',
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
        name: 'أجور العمال والمهندسين والتركيب والتجهيز الشامل',
        description: 'أجور التركيب وفريق المهندسين والفحص والتشغيل الكامل للمنظومة',
        warranty: 'كفالة تركيب وتشغيل',
        qty: 1,
        price: Math.round(delta),
      });
    } else if (items.length > 0) {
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
    templateType: q.templateType,
    preparedBy: q.preparedBy,
    reviewedBy: q.reviewedBy,
    systemDescription: q.systemDescription,
    showItemPrices: q.showItemPrices,
    isComparisonOffer: q.isComparisonOffer,
    comparisonOffers: q.comparisonOffers ? q.comparisonOffers.map((o) => ({ ...o })) : undefined,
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
    discount,
    taxMode,
    notes,
    nonce: Date.now(),
  };
}
