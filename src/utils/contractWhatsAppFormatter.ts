import {
  ContractCurrencyCode,
  ContractEquipmentItem,
  ContractState,
  ContractType,
} from '../types';
import { CONTRACT_CURRENCY_META } from '../mockData';

export interface ContractSummaryMetrics {
  inverterKw: number;
  solarKwp: number;
  windKw: number;
  batteryKwh?: number;
}

export function getContractTypeArabicLabel(
  contractType: ContractType,
  isCompanionMaintenance?: boolean
): string {
  if (contractType === 'turnkey') return 'توريد وتركيب وتشغيل';
  if (contractType === 'supply') return 'بيع وتوريد (بدون تركيب)';
  return isCompanionMaintenance !== false ? 'صيانة سنوية (ملازم)' : 'صيانة سنوية';
}

export function formatContractMoney(amount: number, currency: ContractCurrencyCode): string {
  const sym = CONTRACT_CURRENCY_META[currency]?.symbol || '₪';
  return `${Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${sym}`;
}

export function getContractExpiryDateForDisplay(contractState: ContractState): string {
  if (contractState.contractType === 'maintenance') {
    return contractState.maintRenew || contractState.maintEnd || '';
  }
  return contractState.maintRenew || contractState.maintEnd || '';
}

function padRightCell(text: string, width: number): string {
  const clean = (text || '—').replace(/\s+/g, ' ').trim();
  if (clean.length >= width) return clean.slice(0, width);
  return `${clean}${' '.repeat(width - clean.length)}`;
}

export function buildContractWhatsAppTableMessage(params: {
  state: ContractState;
  metrics: ContractSummaryMetrics;
  companyNameAr: string;
  catalog: ContractEquipmentItem[];
  customIntro?: string;
  includeEquipmentRows?: boolean;
}): string {
  const {
    state,
    metrics,
    companyNameAr,
    catalog,
    customIntro,
    includeEquipmentRows = true,
  } = params;

  const remaining = Math.max(0, (Number(state.contractTotal) || 0) - (Number(state.downPayment) || 0));
  const installmentAmount = state.installmentsCount > 0 ? remaining / state.installmentsCount : 0;
  const expiryDate = getContractExpiryDateForDisplay(state);
  const typeLabel = getContractTypeArabicLabel(state.contractType, state.isCompanionMaintenance);

  const derivedBatteryKwh =
    metrics.batteryKwh ??
    state.selectedItems.reduce((sum, item) => {
      const eq = catalog.find((c) => c.id === item.eqId);
      if (!eq || !eq.category.includes('بطار')) return sum;
      const match = eq.name.match(/(\d+(?:\.\d+)?)\s*kwh/i);
      const unitKwh = match ? parseFloat(match[1]) : 16;
      return sum + unitKwh * (item.qty || 1);
    }, 0);

  const infoRows: Array<[string, string]> = [
    ['رقم العقد', state.contractNumber || '—'],
    ['نوع العقد', typeLabel],
    ['اسم العميل', state.clientName || 'عميلنا الكريم'],
    ['الموقع', state.clientAddress || '—'],
    ['تاريخ العقد', state.contractDate || '—'],
    ['القدرة الكلية', `ألواح ${metrics.solarKwp.toFixed(2)} kWp | عاكس ${metrics.inverterKw.toFixed(1)} kW`],
    ...(derivedBatteryKwh > 0
      ? [['سعة التخزين', `${derivedBatteryKwh.toFixed(1)} kWh`] as [string, string]]
      : []),
    ...(metrics.windKw > 0
      ? [['طاقة الرياح', `${metrics.windKw.toFixed(1)} kW`] as [string, string]]
      : []),
    ['قيمة العقد', formatContractMoney(state.contractTotal, state.currency)],
    ['الدفعة الأولى', formatContractMoney(state.downPayment, state.currency)],
    ['المبلغ المتبقي', formatContractMoney(remaining, state.currency)],
    [
      'الأقساط',
      state.installmentsCount > 0
        ? `${state.installmentsCount} × ${formatContractMoney(installmentAmount, state.currency)}`
        : 'دفعة واحدة عند التسليم',
    ],
    ...(expiryDate ? [['تاريخ الانتهاء', expiryDate] as [string, string]] : []),
  ];

  const col1Width = 14;
  const tableLines = [
    '```',
    `┌${'─'.repeat(col1Width + 2)}┬${'─'.repeat(24)}┐`,
    `│ ${padRightCell('البند', col1Width)} │ ${padRightCell('التفاصيل المعتمدة', 22)} │`,
    `├${'─'.repeat(col1Width + 2)}┼${'─'.repeat(24)}┤`,
    ...infoRows.map(([k, v]) => `│ ${padRightCell(k, col1Width)} │ ${v}`),
    `└${'─'.repeat(col1Width + 2)}┴${'─'.repeat(24)}┘`,
    '```',
  ];

  const sections: string[] = [
    customIntro || `*${companyNameAr}*\nمرحباً *${state.clientName || 'عميلنا الكريم'}*، مرفق لكم نسخة العقد بصيغة *PDF* مع ملخص بيانات العقد:`,
    '',
    '*جدول بيانات العقد والملخص المالي:*',
    tableLines.join('\n'),
  ];

  if (includeEquipmentRows && state.selectedItems.length > 0) {
    const eqRows = state.selectedItems.slice(0, 8).map((item, idx) => {
      const eq = catalog.find((c) => c.id === item.eqId);
      const name = eq?.name || `معدة رقم ${idx + 1}`;
      return `${idx + 1}. ${name}  |  الكمية: *${item.qty}*`;
    });
    if (state.selectedItems.length > 8) {
      eqRows.push(`... وعدد (${state.selectedItems.length - 8}) بنود إضافية في ملف PDF المرفق.`);
    }
    sections.push('', '*جدول المعدات والتجهيزات المشمولة:*', '```', ...eqRows, '```');
  }

  if (state.paymentNotes) {
    sections.push('', `*آلية السداد:* ${state.paymentNotes}`);
  }

  sections.push('', '_مرفق: نسخة العقد الرسمية الكاملة بصيغة PDF_');

  return sections.join('\n');
}
