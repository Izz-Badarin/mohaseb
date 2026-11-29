import { AppSettings, DailySale, ExpenseRecord, Invoice, JournalEntry, Partner, TechnicianPayroll } from '../types';
import { convertIlsToDisplay, DEFAULT_APP_SETTINGS, formatMoney, getCurrencySymbol } from './settings';

export type ExportScope = 'all' | 'journal' | 'summary';
export type ExportFormat = 'csv' | 'xlsx';

export interface FinancialExportPayload {
  journalEntries: JournalEntry[];
  invoices: Invoice[];
  expenses: ExpenseRecord[];
  dailySales: DailySale[];
  payrolls: TechnicianPayroll[];
  partners: Partner[];
}

type CellValue = string | number | boolean | null | undefined;

interface SheetDefinition {
  name: string;
  headers: string[];
  rows: CellValue[][];
  totalsRow?: CellValue[];
}

const EXPENSE_CATEGORY_LABELS: Record<ExpenseRecord['category'], string> = {
  transport: 'نقل وشحن',
  tools: 'أدوات ومعدات',
  salaries: 'رواتب',
  office: 'مكتبية وإدارية',
  fuel: 'وقود وسيارات',
  maintenance: 'صيانة',
  other: 'أخرى',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'نقداً',
  bank_transfer: 'تحويل بنكي',
  check: 'شيك',
  credit: 'آجل / ذمم',
};

const STATUS_LABELS: Record<string, string> = {
  paid: 'مدفوعة / مسددة',
  partial: 'مدفوعة جزئياً',
  unpaid: 'غير مدفوعة',
  pending: 'قيد الانتظار',
};

function sanitizeText(value: string): string {
  // Strip invalid XML 1.0 control characters
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function escapeCsvCell(value: CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'نعم' : 'لا';
  }
  let text = sanitizeText(String(value));
  // Neutralize potential spreadsheet formula injection for string values
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function escapeXml(text: string): string {
  return sanitizeText(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getDateStamp(): string {
  return new Date().toISOString().split('T')[0];
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildFinancialMetrics(data: FinancialExportPayload) {
  const totalRevenue = data.dailySales.reduce((sum, s) => sum + s.amount, 0);
  const totalSalesTax = data.dailySales.reduce((sum, s) => sum + (s.tax || 0), 0);
  const totalExpenses = data.expenses.reduce((sum, e) => sum + e.amount, 0);
  const paidPayrolls = data.payrolls
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.amount, 0);
  const pendingPayrolls = data.payrolls
    .filter((p) => p.status !== 'paid')
    .reduce((sum, p) => sum + p.amount, 0);
  const netProfit = totalRevenue - (totalExpenses + paidPayrolls);

  const totalInvoiced = data.invoices.reduce((sum, i) => sum + i.totalAmount, 0);
  const totalInvoiceTax = data.invoices.reduce((sum, i) => sum + i.taxAmount, 0);
  const paidInvoicesTotal = data.invoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.totalAmount, 0);
  const unpaidInvoicesTotal = data.invoices
    .filter((i) => i.status !== 'paid')
    .reduce((sum, i) => sum + i.totalAmount, 0);

  const totalJournalVolume = data.journalEntries.reduce((sum, j) => sum + j.amount, 0);

  return {
    totalRevenue,
    totalSalesTax,
    totalExpenses,
    paidPayrolls,
    pendingPayrolls,
    netProfit,
    totalInvoiced,
    totalInvoiceTax,
    paidInvoicesTotal,
    unpaidInvoicesTotal,
    totalJournalVolume,
  };
}

function buildSheets(data: FinancialExportPayload, scope: ExportScope, settings: AppSettings = DEFAULT_APP_SETTINGS): SheetDefinition[] {
  const metrics = buildFinancialMetrics(data);
  const sym = getCurrencySymbol(settings);
  const conv = (val: number) => convertIlsToDisplay(val, settings);
  const companyLabel = settings.companyNameAr || 'شركة الروافد لحلول الطاقة البديلة';
  const exportTimestamp = new Date().toLocaleString('ar-EG');

  const summarySheet: SheetDefinition = {
    name: 'الملخص المالي',
    headers: ['البند المالي', 'التصنيف', `القيمة (${sym})`, 'ملاحظات'],
    rows: [
      ['تاريخ التصدير', 'معلومات التقرير', exportTimestamp, `${companyLabel} (${settings.officialCurrency})`],
      ['إجمالي الإيرادات (المبيعات اليومية)', 'الإيرادات', conv(metrics.totalRevenue), `${data.dailySales.length} عملية بيع`],
      ['ضرائب المبيعات اليومية', 'الضرائب', conv(metrics.totalSalesTax), 'إجمالي الضريبة المحتسبة'],
      ['إجمالي المصاريف التشغيلية', 'المصاريف', conv(metrics.totalExpenses), `${data.expenses.length} سجل مصروف`],
      ['أجور الفنيين والمقاولين (المسددة)', 'الأجور', conv(metrics.paidPayrolls), `${data.payrolls.filter((p) => p.status === 'paid').length} دفعة مسددة`],
      ['أجور الفنيين (المعلقة)', 'التزامات', conv(metrics.pendingPayrolls), `${data.payrolls.filter((p) => p.status !== 'paid').length} دفعة قيد الانتظار`],
      ['صافي الربح التشغيلي (Net Profit)', 'الأرباح والخسائر', conv(metrics.netProfit), 'الإيرادات مطروحاً منها المصاريف والأجور المسددة'],
      ['إجمالي قيمة الفواتير الصادرة', 'الفوترة', conv(metrics.totalInvoiced), `${data.invoices.length} فاتورة`],
      ['ضريبة القيمة المضافة على الفواتير', 'الضرائب', conv(metrics.totalInvoiceTax), 'VAT'],
      ['إجمالي الفواتير المحصلة', 'التحصيل', conv(metrics.paidInvoicesTotal), 'فواتير بحالة مدفوعة'],
      ['إجمالي الفواتير غير المحصلة / الجزئية', 'الذمم المدينة', conv(metrics.unpaidInvoicesTotal), 'متابعة التحصيل'],
      ['إجمالي حركة قيود اليومية', 'دفتر اليومية', conv(metrics.totalJournalVolume), `${data.journalEntries.length} قيد محاسبي`],
    ],
  };

  const expenseCategoriesMap: Record<string, number> = {};
  data.expenses.forEach((exp) => {
    const label = EXPENSE_CATEGORY_LABELS[exp.category] || exp.category;
    expenseCategoriesMap[label] = (expenseCategoriesMap[label] || 0) + exp.amount;
  });

  const expenseBreakdownRows: CellValue[][] = Object.entries(expenseCategoriesMap).map(([categoryName, amount]) => [
    categoryName,
    conv(amount),
    metrics.totalExpenses > 0 ? Number(((amount / metrics.totalExpenses) * 100).toFixed(1)) : 0,
  ]);

  const expenseBreakdownSheet: SheetDefinition = {
    name: 'توزيع المصاريف',
    headers: ['فئة المصروف', `المبلغ الإجمالي (${sym})`, 'النسبة من المصاريف (%)'],
    rows: expenseBreakdownRows,
    totalsRow: ['الإجمالي', conv(metrics.totalExpenses), expenseBreakdownRows.length > 0 ? 100 : 0],
  };

  const partnersSheet: SheetDefinition = {
    name: 'أرباح الشركاء',
    headers: [
      'اسم الشريك',
      'رقم التواصل',
      'نسبة الحصة (%)',
      `رأس المال المستثمر (${sym})`,
      `حصة الأرباح الصافية (${sym})`,
      `إجمالي حقوق الملكية (${sym})`,
      'العائد على الاستثمار (%)',
      'ملاحظات',
    ],
    rows: data.partners.map((partner) => {
      const partnerProfit = Math.round((metrics.netProfit * partner.sharePercentage) / 100);
      const totalEquity = partner.investedCapital + partnerProfit;
      const roi = partner.investedCapital > 0 ? Number(((partnerProfit / partner.investedCapital) * 100).toFixed(1)) : 0;
      return [
        partner.name,
        partner.phone,
        partner.sharePercentage,
        conv(partner.investedCapital),
        conv(partnerProfit),
        conv(totalEquity),
        roi,
        partner.notes || '',
      ];
    }),
    totalsRow: [
      'الإجمالي',
      '',
      data.partners.reduce((sum, p) => sum + p.sharePercentage, 0),
      conv(data.partners.reduce((sum, p) => sum + p.investedCapital, 0)),
      conv(data.partners.reduce((sum, p) => sum + Math.round((metrics.netProfit * p.sharePercentage) / 100), 0)),
      conv(
        data.partners.reduce(
          (sum, p) => sum + p.investedCapital + Math.round((metrics.netProfit * p.sharePercentage) / 100),
          0
        )
      ),
      '',
      '',
    ],
  };

  const journalSheet: SheetDefinition = {
    name: 'قيود اليومية',
    headers: ['رقم القيد', 'التاريخ', 'البيان (الوصف)', 'الحساب المدين (Debit)', 'الحساب الدائن (Credit)', `المبلغ (${sym})`],
    rows: data.journalEntries.map((je) => [
      je.id,
      je.date,
      je.description,
      je.debitAccount,
      je.creditAccount,
      conv(je.amount),
    ]),
    totalsRow: ['الإجمالي', '', `${data.journalEntries.length} قيد يومية`, '', '', conv(metrics.totalJournalVolume)],
  };

  const invoicesSheet: SheetDefinition = {
    name: 'الفواتير',
    headers: ['رقم الفاتورة', 'اسم العميل', 'تاريخ الإصدار', 'تاريخ الاستحقاق', `المبلغ الفرعي (${sym})`, `الضريبة (${sym})`, `الإجمالي (${sym})`, 'الحالة'],
    rows: data.invoices.map((inv) => [
      inv.invoiceNumber,
      inv.clientName,
      inv.issueDate,
      inv.dueDate,
      conv(inv.subTotal),
      conv(inv.taxAmount),
      conv(inv.totalAmount),
      STATUS_LABELS[inv.status] || inv.status,
    ]),
    totalsRow: [
      'الإجمالي',
      '',
      '',
      '',
      conv(data.invoices.reduce((s, i) => s + i.subTotal, 0)),
      conv(metrics.totalInvoiceTax),
      conv(metrics.totalInvoiced),
      '',
    ],
  };

  const dailySalesSheet: SheetDefinition = {
    name: 'المبيعات اليومية',
    headers: ['رقم الفاتورة', 'التاريخ', 'العميل', 'المشروع', `المبلغ (${sym})`, `الضريبة (${sym})`, 'طريقة الدفع', 'الحالة', 'المسؤول'],
    rows: data.dailySales.map((sale) => [
      sale.invoiceNumber,
      sale.date,
      sale.clientName,
      sale.projectName,
      conv(sale.amount),
      conv(sale.tax),
      PAYMENT_METHOD_LABELS[sale.paymentMethod] || sale.paymentMethod,
      STATUS_LABELS[sale.status] || sale.status,
      sale.salesRep,
    ]),
    totalsRow: ['الإجمالي', '', '', '', conv(metrics.totalRevenue), conv(metrics.totalSalesTax), '', '', ''],
  };

  const expensesSheet: SheetDefinition = {
    name: 'المصاريف التشغيلية',
    headers: ['التاريخ', 'الفئة', 'البيان', `المبلغ (${sym})`, 'طريقة الدفع', 'مصدر السداد', 'سجل بواسطة'],
    rows: data.expenses.map((exp) => [
      exp.date,
      EXPENSE_CATEGORY_LABELS[exp.category] || exp.category,
      exp.description,
      conv(exp.amount),
      PAYMENT_METHOD_LABELS[exp.paymentMethod] || exp.paymentMethod,
      exp.paidSource === 'partner' && exp.paidByPartnerName
        ? `شريك: ${exp.paidByPartnerName}`
        : exp.paidSource === 'bank'
        ? 'الحساب البنكي'
        : 'الصندوق الرئيسي',
      exp.recordedBy,
    ]),
    totalsRow: ['الإجمالي', '', `${data.expenses.length} سجل`, conv(metrics.totalExpenses), '', '', ''],
  };

  const payrollsSheet: SheetDefinition = {
    name: 'أجور الفنيين',
    headers: ['اسم الفني / المقاول', 'المشروع', 'التاريخ', `المبلغ (${sym})`, 'الحالة'],
    rows: data.payrolls.map((pay) => [
      pay.technicianName,
      pay.projectName,
      pay.date,
      conv(pay.amount),
      STATUS_LABELS[pay.status] || pay.status,
    ]),
    totalsRow: [
      'الإجمالي',
      '',
      '',
      conv(data.payrolls.reduce((sum, p) => sum + p.amount, 0)),
      `مسدد: ${formatMoney(metrics.paidPayrolls, settings)}`,
    ],
  };

  if (scope === 'journal') {
    return [journalSheet];
  }

  if (scope === 'summary') {
    return [summarySheet, partnersSheet, expenseBreakdownSheet];
  }

  return [
    summarySheet,
    partnersSheet,
    journalSheet,
    invoicesSheet,
    dailySalesSheet,
    expensesSheet,
    payrollsSheet,
    expenseBreakdownSheet,
  ];
}

export function exportFinancialCsv(
  data: FinancialExportPayload,
  scope: ExportScope = 'all',
  settings: AppSettings = DEFAULT_APP_SETTINGS
): string {
  const sheets = buildSheets(data, scope, settings);
  const lines: string[] = [];

  sheets.forEach((sheet, index) => {
    if (index > 0) {
      lines.push('');
    }
    lines.push(escapeCsvCell(`=== ${sheet.name} ===`));
    lines.push(sheet.headers.map(escapeCsvCell).join(','));
    sheet.rows.forEach((row) => {
      lines.push(row.map(escapeCsvCell).join(','));
    });
    if (sheet.totalsRow) {
      lines.push(sheet.totalsRow.map(escapeCsvCell).join(','));
    }
  });

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const scopeSuffix = scope === 'journal' ? 'journal-entries' : scope === 'summary' ? 'summary-report' : 'full-financial-report';
  const filename = `rawafid-${scopeSuffix}-${getDateStamp()}.csv`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
  return filename;
}

// =========================================================================
// Pure TypeScript OOXML (.xlsx) Multi-Sheet Generator with RTL Support
// =========================================================================

function colIndexToLetter(index: number): string {
  let col = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function sanitizeSheetName(name: string, fallbackIndex: number): string {
  const cleaned = name.replace(/[:\\/?*\[\]]/g, ' ').trim();
  const sliced = cleaned.slice(0, 31).trim();
  return sliced || `Sheet${fallbackIndex + 1}`;
}

function computeColumnWidths(sheet: SheetDefinition): number[] {
  const colCount = sheet.headers.length;
  const widths = new Array<number>(colCount).fill(14);
  const allRows: CellValue[][] = [sheet.headers, ...sheet.rows];
  if (sheet.totalsRow) allRows.push(sheet.totalsRow);

  allRows.forEach((row) => {
    for (let c = 0; c < colCount; c++) {
      const val = row[c];
      if (val !== null && val !== undefined) {
        const len = String(val).length;
        widths[c] = Math.min(48, Math.max(widths[c], len + 5));
      }
    }
  });

  return widths;
}

function buildWorksheetXml(sheet: SheetDefinition): string {
  const colWidths = computeColumnWidths(sheet);
  const colsXml = colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const renderRow = (rowValues: CellValue[], rowIndex1Based: number, isHeader = false, isTotal = false): string => {
    const cellsXml = rowValues
      .map((val, colIdx) => {
        const ref = `${colIndexToLetter(colIdx)}${rowIndex1Based}`;
        if (val === null || val === undefined || val === '') {
          const styleId = isHeader ? 1 : isTotal ? 3 : 0;
          return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t></t></is></c>`;
        }
        if (typeof val === 'number' && Number.isFinite(val)) {
          const styleId = isHeader ? 1 : isTotal ? 4 : 2;
          return `<c r="${ref}" t="n" s="${styleId}"><v>${val}</v></c>`;
        }
        const styleId = isHeader ? 1 : isTotal ? 3 : 0;
        const text = typeof val === 'boolean' ? (val ? 'نعم' : 'لا') : String(val);
        return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
      })
      .join('');
    return `<row r="${rowIndex1Based}">${cellsXml}</row>`;
  };

  const rowsXml: string[] = [];
  let rowNum = 1;
  rowsXml.push(renderRow(sheet.headers, rowNum++, true, false));
  sheet.rows.forEach((r) => {
    rowsXml.push(renderRow(r, rowNum++, false, false));
  });
  if (sheet.totalsRow) {
    rowsXml.push(renderRow(sheet.totalsRow, rowNum++, false, true));
  }

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="20"/>` +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowsXml.join('')}</sheetData>` +
    `</worksheet>`
  );
}

function buildStylesXml(): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>` +
    `<fonts count="3">` +
    `<font><sz val="11"/><name val="Arial"/></font>` +
    `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>` +
    `<font><b/><sz val="11"/><color rgb="FF06294E"/><name val="Arial"/></font>` +
    `</fonts>` +
    `<fills count="4">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF06294E"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="2">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="5">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="center"/></xf>` +
    `<xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="2" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="164" fontId="2" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `</cellXfs>` +
    `</styleSheet>`
  );
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

function createZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  entries.forEach((entry) => {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = entry.data;
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  });

  const centralDirSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralDirSize + eocd.length;
  const archive = new Uint8Array(totalSize);
  let cursor = 0;
  localParts.forEach((p) => {
    archive.set(p, cursor);
    cursor += p.length;
  });
  centralParts.forEach((p) => {
    archive.set(p, cursor);
    cursor += p.length;
  });
  archive.set(eocd, cursor);

  return archive;
}

export function exportFinancialXlsx(
  data: FinancialExportPayload,
  scope: ExportScope = 'all',
  settings: AppSettings = DEFAULT_APP_SETTINGS
): string {
  const sheets = buildSheets(data, scope, settings);
  const encoder = new TextEncoder();

  const usedNames = new Set<string>();
  const normalizedSheets = sheets.map((sheet, idx) => {
    let baseName = sanitizeSheetName(sheet.name, idx);
    if (usedNames.has(baseName)) {
      baseName = `${baseName.slice(0, 28)}_${idx + 1}`;
    }
    usedNames.add(baseName);
    return { ...sheet, safeName: baseName };
  });

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    normalizedSheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>` +
    normalizedSheets
      .map((s, i) => `<sheet name="${escapeXml(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    `</sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    normalizedSheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${normalizedSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const zipEntries: ZipEntryInput[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(buildStylesXml()) },
    ...normalizedSheets.map((sheet, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(sheet)),
    })),
  ];

  const xlsxBytes = createZipArchive(zipEntries);
  const scopeSuffix = scope === 'journal' ? 'journal-entries' : scope === 'summary' ? 'summary-report' : 'full-financial-report';
  const filename = `rawafid-${scopeSuffix}-${getDateStamp()}.xlsx`;
  const blob = new Blob([xlsxBytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename);
  return filename;
}
