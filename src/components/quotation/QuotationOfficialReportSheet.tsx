import React from 'react';
import { AppSettings, Product, QuotationItem, QuotationTemplateType, SavedQuotation } from '../../types';
import {
  DEFAULT_QUOTATION_NOTES,
  resolveQuotationFinancials,
  sanitizeQuotationNotes,
  summarizeQuotationSystem,
} from '../../services/quotationWorkflow';
import { RawafidLogo } from '../RawafidLogo';

interface QuotationOfficialReportSheetProps {
  quotation: SavedQuotation;
  products: Product[];
  settings: AppSettings;
  formatMoney: (ils: number) => string;
  vatRate: number;
}

const MONTH_LABELS_AR = [
  'ك2',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'ت1',
  'ت2',
  'ك1',
];

// Seasonal solar irradiance curve normalized around 1.00 average (Levant climate)
const MONTHLY_IRRADIANCE_FACTORS = [
  0.64, 0.72, 0.9, 1.04, 1.18, 1.27, 1.3, 1.23, 1.08, 0.92, 0.73, 0.59,
];

function parseNotesList(rawNotes: string | undefined): string[] {
  const cleaned =
    rawNotes === undefined ? DEFAULT_QUOTATION_NOTES : sanitizeQuotationNotes(rawNotes);
  if (!cleaned) return [];
  return cleaned
    .split(/\n+|•/)
    .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
    .filter(Boolean);
}

function getDefaultWarranty(item: QuotationItem): string {
  if (item.warranty && item.warranty.trim()) return item.warranty.trim();
  const n = `${item.name} ${item.description || ''}`.toLowerCase();
  if (/لوح|ألواح|jinko|longi|trina|panel/i.test(n)) return '12 سنة مصنعية + 25 سنة كفالة إنتاج';
  if (/انفيرتر|إنفيرتر|انفرتر|عاكس|inverter|deye/i.test(n)) return '5 سنوات على الانفيرتر';
  if (/بطاري|ليثيوم|battery|bess/i.test(n)) return '5 سنوات للبطارية';
  if (/هيكل|هياكل|حديد|mounting/i.test(n)) return '5 سنوات ضد التآكل';
  if (/قاطع|قواطع|حماية|كابل|كابلات|spd|breakers/i.test(n)) return '5 سنوات استبدال';
  if (/تركيب|مهندس|عمال|تشغيل/i.test(n)) return 'كفالة تركيب وتشغيل';
  return 'حسب مواصفات الوكيل المعتمد';
}

function getDefaultDescription(item: QuotationItem): string {
  if (item.description && item.description.trim()) return item.description.trim();
  return '';
}

function summarizeWarranties(items: QuotationItem[]): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  items.forEach((it) => {
    const w = getDefaultWarranty(it);
    if (!seen.has(w)) {
      seen.add(w);
      parts.push(w);
    }
  });
  if (parts.length === 0) return 'كفالة شاملة حسب مواصفات الوكيل المعتمد';
  return parts.slice(0, 3).join(' · ');
}

function chunkItems(items: QuotationItem[], firstChunkSize: number, nextChunkSize: number): QuotationItem[][] {
  if (items.length <= firstChunkSize) return [items];
  const pages: QuotationItem[][] = [];
  pages.push(items.slice(0, firstChunkSize));
  let idx = firstChunkSize;
  while (idx < items.length) {
    pages.push(items.slice(idx, idx + nextChunkSize));
    idx += nextChunkSize;
  }
  return pages;
}

export const QuotationOfficialReportSheet: React.FC<QuotationOfficialReportSheetProps> = ({
  quotation,
  products,
  settings,
  formatMoney,
  vatRate,
}) => {
  const template: QuotationTemplateType = quotation.templateType || 'professional';
  const financials = resolveQuotationFinancials(quotation, vatRate);
  const beforeDiscountTotals = resolveQuotationFinancials(
    { ...quotation, discount: 0 },
    vatRate
  );
  const beforeDiscountPrice = beforeDiscountTotals.finalTotal;
  const effectiveDiscount = Math.max(0, Math.round(beforeDiscountPrice - financials.finalTotal));
  const sys = summarizeQuotationSystem(quotation, products, vatRate);
  const notesList = parseNotesList(quotation.notes);

  const companyName = settings.companyNameAr || 'شركة الروافد للطاقة المتجددة';
  const companyPhone =
    quotation.companyPhone?.trim() ||
    settings.managers
      .map((m) => m.phone)
      .filter(Boolean)
      .slice(0, 2)
      .join(' / ') ||
    '0599-000000';
  const companyEmail =
    quotation.companyEmail?.trim() ||
    settings.publicSiteConfig?.contactEmail?.trim() ||
    'info@rawafid-energy.com';
  const companyWebsite =
    quotation.companyWebsite?.trim() || 'https://rawafid-nu.vercel.app';
  const companyLocation = settings.locationAr || 'فلسطين - الخليل';

  const preparedBy =
    quotation.preparedBy?.trim() ||
    quotation.assignedEngineer?.trim() ||
    settings.managers[0]?.name ||
    'مالك حريبات';
  const reviewedBy =
    quotation.reviewedBy?.trim() ||
    settings.managers[1]?.name ||
    'عزالدين بدارين';

  const validityDays = Math.max(1, Number(quotation.validityDays) || 15);
  const items = quotation.items || [];
  const showItemPrices = Boolean(quotation.showItemPrices);

  const renderLetterhead = (compactMode = false, continuationLabel?: string) => (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: '14px',
        paddingBottom: compactMode ? '10px' : '14px',
        borderBottom: '2px solid #06294e',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            padding: '4px',
            border: '1px solid #e2e8f0',
            flexShrink: 0,
          }}
        >
          <RawafidLogo
            variant="full"
            width={compactMode ? 76 : 94}
            height={compactMode ? 52 : 64}
            customSrc={settings.logoDataUrl || undefined}
          />
        </div>
        <div style={{ lineHeight: 1.55 }}>
          <div style={{ fontSize: compactMode ? '16px' : '19px', fontWeight: 900, color: '#06294e' }}>
            {companyName}
          </div>
          <div style={{ fontSize: '10.5px', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <span>{companyLocation}</span>
            <span>·</span>
            <span dir="ltr">{companyPhone}</span>
          </div>
          <div style={{ fontSize: '10px', color: '#64748b', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <span dir="ltr">{companyEmail}</span>
            <span>·</span>
            <span dir="ltr">{companyWebsite}</span>
          </div>
        </div>
      </div>

      <div
        style={{
          textAlign: 'left',
          backgroundColor: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: '10px',
          padding: compactMode ? '6px 10px' : '8px 13px',
          minWidth: '175px',
          fontSize: '10.5px',
          lineHeight: 1.7,
        }}
      >
        <div style={{ fontSize: '12px', fontWeight: 900, color: '#06294e', marginBottom: '2px' }}>
          {continuationLabel || (template === 'executive' ? 'عرض فني ومالي تنفيذي' : 'عرض سعر رسمي')}
        </div>
        <div>
          <span style={{ color: '#64748b' }}>رقم العرض: </span>
          <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>
            {quotation.quotationNumber} (V{quotation.currentVersion || 1})
          </strong>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>تاريخ العرض: </span>
          <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{quotation.date}</strong>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>مدة الصلاحية: </span>
          <strong style={{ color: '#b45309' }}>{validityDays} يوم</strong>
        </div>
      </div>
    </div>
  );

  const renderClientBar = (compactMode = false) => (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: '16px',
        padding: compactMode ? '8px 0' : '12px 0',
        borderBottom: '1px solid #e2e8f0',
      }}
    >
      <div>
        <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
          إلى السادة / الزبون:
        </div>
        <div style={{ fontSize: compactMode ? '14px' : '16px', fontWeight: 900, color: '#0f172a', marginTop: '2px' }}>
          {quotation.clientName || '—'}
        </div>
        {quotation.projectName && (
          <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '2px' }}>
            المشروع: <strong style={{ color: '#0f172a' }}>{quotation.projectName}</strong>
          </div>
        )}
      </div>

      <div style={{ textAlign: 'left' }}>
        <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
          رقم الهاتف / العنوان:
        </div>
        <div
          style={{
            fontSize: compactMode ? '12.5px' : '14px',
            fontWeight: 700,
            color: '#0f172a',
            marginTop: '2px',
            fontFamily: 'monospace',
          }}
        >
          {[quotation.clientPhone, quotation.clientAddress].filter(Boolean).join(' — ') || '—'}
        </div>
        {quotation.clientEmail && (
          <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }} dir="ltr">
            {quotation.clientEmail}
          </div>
        )}
      </div>
    </div>
  );

  const renderComponentsTable = (
    pageItems: QuotationItem[],
    startIndex: number,
    compactMode = false
  ) => (
    <table
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        marginTop: compactMode ? '8px' : '14px',
        fontSize: compactMode ? '10.5px' : '11.5px',
      }}
    >
      <thead>
        <tr
          style={{
            borderBottom: '2px solid #0f172a',
            color: '#475569',
            fontWeight: 800,
          }}
        >
          <th
            style={{
              padding: compactMode ? '6px 4px' : '9px 6px',
              textAlign: 'right',
              width: showItemPrices ? '48%' : '58%',
            }}
          >
            البند
          </th>
          <th
            style={{
              padding: compactMode ? '6px 4px' : '9px 6px',
              textAlign: 'center',
              width: showItemPrices ? '10%' : '14%',
            }}
          >
            الكمية
          </th>
          <th
            style={{
              padding: compactMode ? '6px 4px' : '9px 6px',
              textAlign: 'center',
              width: showItemPrices ? '25%' : '28%',
            }}
          >
            الكفالة
          </th>
          {showItemPrices && (
            <th style={{ padding: compactMode ? '6px 4px' : '9px 6px', textAlign: 'left', width: '17%' }}>
              السعر الإجمالي
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {pageItems.length === 0 ? (
          <tr>
            <td colSpan={showItemPrices ? 4 : 3} style={{ padding: '18px', textAlign: 'center', color: '#64748b' }}>
              لا توجد مكونات مسجلة في عرض السعر بعد.
            </td>
          </tr>
        ) : (
          pageItems.map((item, idx) => {
            const rowNum = startIndex + idx + 1;
            const desc = getDefaultDescription(item);
            const warrantyText = getDefaultWarranty(item);
            const lineTotal = (Number(item.qty) || 0) * (Number(item.price) || 0);
            return (
              <tr
                key={`${item.productId}-${rowNum}`}
                style={{
                  borderBottom: '1px solid #e2e8f0',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                }}
              >
                <td style={{ padding: compactMode ? '6px 4px' : '10px 6px', verticalAlign: 'top' }}>
                  <div style={{ fontWeight: 800, color: '#0f172a', fontSize: compactMode ? '11px' : '12px' }}>
                    {rowNum}. {item.name}
                  </div>
                  {desc && (
                    <div
                      style={{
                        fontSize: compactMode ? '9.5px' : '10.5px',
                        color: '#64748b',
                        marginTop: '2px',
                        lineHeight: 1.45,
                      }}
                    >
                      {desc}
                    </div>
                  )}
                </td>
                <td
                  style={{
                    padding: compactMode ? '6px 4px' : '10px 6px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    color: '#0f172a',
                  }}
                >
                  {item.qty}
                </td>
                <td
                  style={{
                    padding: compactMode ? '6px 4px' : '10px 6px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    color: '#047857',
                    fontWeight: 700,
                    fontSize: compactMode ? '10px' : '11px',
                  }}
                >
                  {warrantyText}
                </td>
                {showItemPrices && (
                  <td
                    style={{
                      padding: compactMode ? '6px 4px' : '10px 6px',
                      textAlign: 'left',
                      verticalAlign: 'middle',
                      fontFamily: 'monospace',
                      fontWeight: 800,
                      color: '#0f172a',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatMoney(lineTotal)}
                  </td>
                )}
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  );

  const renderFinancialSummary = (compactMode = false) => (
    <div
      style={{
        marginTop: compactMode ? '8px' : '12px',
        borderTop: '2px solid #0f172a',
        paddingTop: compactMode ? '8px' : '12px',
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
      }}
    >
      {showItemPrices ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#0f172a', fontWeight: 800, padding: '2px 0' }}>
            <span>المجموع الفرعي:</span>
            <span style={{ fontFamily: 'monospace' }}>{formatMoney(financials.rawSubTotal)}</span>
          </div>

          {financials.discount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#e11d48', fontWeight: 800, padding: '2px 0' }}>
              <span>الخصم الخاص:</span>
              <span style={{ fontFamily: 'monospace' }}>-{formatMoney(financials.discount)}</span>
            </div>
          )}

          {quotation.taxMode === 'exclusive' && financials.taxAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: '#334155', fontWeight: 700, padding: '2px 0' }}>
              <span>ضريبة القيمة المضافة ({vatRate}% مضافة):</span>
              <span style={{ fontFamily: 'monospace' }}>{formatMoney(financials.taxAmount)}</span>
            </div>
          )}

          {quotation.taxMode === 'inclusive' && financials.taxAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10.5px', color: '#64748b', padding: '2px 0' }}>
              <span>مشمول ضريبة القيمة المضافة ({vatRate}%):</span>
              <span style={{ fontFamily: 'monospace' }}>{formatMoney(financials.taxAmount)}</span>
            </div>
          )}
        </>
      ) : effectiveDiscount > 0 ? (
        <div style={{ marginBottom: compactMode ? '6px' : '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: compactMode ? '12px' : '13px', color: '#334155', fontWeight: 800, padding: '2px 0' }}>
            <span>السعر قبل الخصم</span>
            <span style={{ fontFamily: 'monospace' }}>{formatMoney(beforeDiscountPrice)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: compactMode ? '12px' : '13px', color: '#e11d48', fontWeight: 800, padding: '2px 0' }}>
            <span>الخصم</span>
            <span style={{ fontFamily: 'monospace' }}>-{formatMoney(effectiveDiscount)}</span>
          </div>
        </div>
      ) : null}

      <div
        style={{
          borderTop: showItemPrices || effectiveDiscount > 0 ? '1px solid #cbd5e1' : 'none',
          marginTop: showItemPrices || effectiveDiscount > 0 ? (compactMode ? '5px' : '8px') : '0',
          paddingTop: showItemPrices || effectiveDiscount > 0 ? (compactMode ? '6px' : '9px') : '4px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: !showItemPrices ? '#fffbeb' : 'transparent',
          border: !showItemPrices ? '1px solid #fde68a' : undefined,
          borderRadius: !showItemPrices ? '10px' : undefined,
          padding: !showItemPrices ? (compactMode ? '8px 12px' : '11px 14px') : undefined,
        }}
      >
        <div>
          <span style={{ fontSize: compactMode ? '15px' : '18px', fontWeight: 900, color: '#b45309' }}>
            {!showItemPrices && effectiveDiscount > 0 ? 'السعر النهائي' : 'المجموع النهائي المطلوب'}
          </span>
          {!showItemPrices && quotation.taxMode !== 'none' && (
            <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, marginTop: '2px' }}>
              شامل التوريد والتركيب وضريبة القيمة المضافة ({vatRate}%)
            </div>
          )}
        </div>
        <span
          style={{
            fontSize: compactMode ? '19px' : '24px',
            fontWeight: 900,
            color: '#b45309',
            fontFamily: 'monospace',
          }}
        >
          {formatMoney(financials.finalTotal)}
        </span>
      </div>
    </div>
  );

  const renderSystemAndTechSummary = (compactMode = false) => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1.35fr 1fr',
        gap: compactMode ? '8px' : '12px',
        marginTop: compactMode ? '8px' : '14px',
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
      }}
    >
      {/* ملخص النظام */}
      <div
        style={{
          backgroundColor: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: '10px',
          padding: compactMode ? '7px 10px' : '10px 12px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 900, color: '#06294e', marginBottom: '6px', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px' }}>
          ملخص النظام المقترح
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '5px 10px',
            fontSize: compactMode ? '9.5px' : '10.5px',
          }}
        >
          <div>
            <span style={{ color: '#64748b' }}>☀️ الألواح: </span>
            <strong style={{ color: '#0f172a' }}>
              {sys.panelCount > 0 ? `${sys.panelCount} لوح ${sys.panelLabel}` : 'غير محدد'}
            </strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>⚡ الانفيرتر: </span>
            <strong style={{ color: '#0f172a' }}>{sys.inverterLabel}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>🔋 البطاريات: </span>
            <strong style={{ color: '#0f172a' }}>
              {sys.batteryCount > 0
                ? `${sys.batteryCount} بطاريات ${sys.batteryType === 'High Voltage' ? 'High Voltage' : 'Low Voltage'}`
                : 'بدون بطاريات'}
            </strong>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <span>
              <span style={{ color: '#64748b' }}>🔋 BMS: </span>
              <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{sys.bmsCount}</strong>
            </span>
            <span>
              <span style={{ color: '#64748b' }}>🗄️ Cabinet: </span>
              <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{sys.cabinetCount}</strong>
            </span>
          </div>
          <div style={{ gridColumn: '1 / -1', borderTop: '1px dashed #e2e8f0', paddingTop: '4px', marginTop: '2px' }}>
            <span style={{ color: '#64748b' }}>🛡️ الكفالات: </span>
            <strong style={{ color: '#047857' }}>{summarizeWarranties(items)}</strong>
          </div>
        </div>
      </div>

      {/* المؤشرات الفنية والتوفير */}
      <div
        style={{
          backgroundColor: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: '10px',
          padding: compactMode ? '7px 10px' : '10px 12px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 900, color: '#06294e', marginBottom: '6px', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px' }}>
          المؤشرات الفنية والتوفير المتوقع
        </div>
        <div style={{ fontSize: compactMode ? '9.5px' : '10.5px', lineHeight: 1.7 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>القدرة الإجمالية:</span>
            <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{sys.totalKwp} kWp</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>📈 الإنتاج المتوقع:</span>
            <strong style={{ fontFamily: 'monospace', color: '#047857' }}>
              ≈ {sys.expectedMonthlyKwh.toLocaleString('en-US')} kWh / شهر
            </strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>💰 التوفير المتوقع:</span>
            <strong style={{ fontFamily: 'monospace', color: '#0369a1' }}>
              ≈ {formatMoney(sys.expectedMonthlySavingsIls)} / شهر
            </strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>نوع التوصيل:</span>
            <strong style={{ color: '#0f172a' }}>
              {sys.phaseType === '3-Phase' ? '3 فاز' : '1 فاز'}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );

  const renderNotesAndApprovals = (compactMode = false) => (
    <div
      style={{
        marginTop: compactMode ? '8px' : '14px',
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
      }}
    >
      {notesList.length > 0 && (
        <div
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '10px',
            padding: compactMode ? '7px 10px' : '10px 12px',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 900, color: '#92400e', marginBottom: '4px' }}>
            الملاحظات والشروط:
          </div>
          <ul
            style={{
              margin: 0,
              paddingRight: '16px',
              fontSize: compactMode ? '9.5px' : '10.5px',
              color: '#334155',
              lineHeight: compactMode ? 1.45 : 1.65,
              listStyleType: 'disc',
            }}
          >
            {notesList.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* الاعتماد والتواقيع */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '20px',
          marginTop: compactMode ? '10px' : '16px',
          paddingTop: compactMode ? '8px' : '12px',
          borderTop: '1px solid #cbd5e1',
          fontSize: '11px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span style={{ color: '#64748b' }}>إعداد: </span>
            <strong style={{ color: '#06294e', fontSize: '12px' }}>{preparedBy}</strong>
          </div>
          <span style={{ fontSize: '9.5px', color: '#94a3b8' }}>التوقيع: ...................</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span style={{ color: '#64748b' }}>مراجعة واعتماد: </span>
            <strong style={{ color: '#06294e', fontSize: '12px' }}>{reviewedBy}</strong>
          </div>
          <span style={{ fontSize: '9.5px', color: '#94a3b8' }}>الختم / التوقيع: ...................</span>
        </div>
      </div>

      <div
        style={{
          marginTop: '6px',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '9px',
          color: '#94a3b8',
          borderTop: '1px dashed #e2e8f0',
          paddingTop: '4px',
        }}
      >
        <span>{companyName} — {companyLocation}</span>
        <span>
          {quotation.quotationNumber} · V{quotation.currentVersion || 1}
        </span>
      </div>
    </div>
  );

  // Executive SVG Charts (Pure inline SVG so html2canvas-pro renders them 100% faithfully)
  const renderExecutiveCharts = () => {
    const monthlyKwhValues = MONTHLY_IRRADIANCE_FACTORS.map((f) =>
      Math.max(10, Math.round(sys.expectedMonthlyKwh * f))
    );
    const maxKwh = Math.max(100, ...monthlyKwhValues);

    const years = [1, 2, 3, 4, 5];
    const yearlyCumulativeSavings = years.map((yr) => Math.round(sys.expectedAnnualSavingsIls * yr));
    const maxChartVal = Math.max(
      financials.finalTotal * 1.15,
      yearlyCumulativeSavings[yearlyCumulativeSavings.length - 1] || 1000,
      1000
    );

    const investmentY = 128 - (financials.finalTotal / maxChartVal) * 106;

    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '12px',
          marginTop: '14px',
          breakInside: 'avoid',
          pageBreakInside: 'avoid',
        }}
      >
        {/* Chart 1: Monthly kWh Production */}
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px 12px', backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, color: '#06294e', marginBottom: '6px' }}>
            تقدير الإنتاج الشهري للطاقة (kWh / شهر)
          </div>
          <svg viewBox="0 0 320 148" width="100%" height="140" role="img" aria-label="الإنتاج الشهري المتوقع">
            <line x1="20" y1="122" x2="310" y2="122" stroke="#cbd5e1" strokeWidth="1" />
            {monthlyKwhValues.map((val, idx) => {
              const barH = Math.max(6, (val / maxKwh) * 96);
              const x = 24 + idx * 23.5;
              const y = 122 - barH;
              return (
                <g key={idx}>
                  <rect x={x} y={y} width="15" height={barH} rx="2" fill="#f37021" />
                  <text x={x + 7.5} y="135" fontSize="7.5" fill="#475569" textAnchor="middle">
                    {MONTH_LABELS_AR[idx]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Chart 2: 5-Year Cumulative ROI vs System Cost */}
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px 12px', backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, color: '#06294e', marginBottom: '6px' }}>
            العائد التراكمي لـ 5 سنوات مقابل تكلفة الاستثمار
          </div>
          <svg viewBox="0 0 320 148" width="100%" height="140" role="img" aria-label="العائد التراكمي للنظام">
            <line x1="22" y1="128" x2="306" y2="128" stroke="#cbd5e1" strokeWidth="1" />
            <line
              x1="22"
              y1={Math.max(16, Math.min(124, investmentY))}
              x2="306"
              y2={Math.max(16, Math.min(124, investmentY))}
              stroke="#06294e"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <text
              x="298"
              y={Math.max(12, Math.min(118, investmentY - 4))}
              fontSize="8"
              fill="#06294e"
              fontWeight="bold"
              textAnchor="end"
            >
              قيمة الاستثمار: {formatMoney(financials.finalTotal)}
            </text>
            {yearlyCumulativeSavings.map((cumVal, idx) => {
              const barH = Math.max(8, (cumVal / maxChartVal) * 106);
              const x = 36 + idx * 54;
              const y = 128 - barH;
              const isPaidBack = cumVal >= financials.finalTotal;
              return (
                <g key={idx}>
                  <rect
                    x={x}
                    y={y}
                    width="32"
                    height={barH}
                    rx="3"
                    fill={isPaidBack ? '#059669' : '#0284c7'}
                  />
                  <text x={x + 16} y={Math.max(12, y - 3)} fontSize="7.5" fill="#0f172a" fontWeight="bold" textAnchor="middle">
                    {Math.round(cumVal / 1000)}k
                  </text>
                  <text x={x + 16} y="140" fontSize="8" fill="#475569" textAnchor="middle">
                    السنة {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  };

  // 1. COMPACT TEMPLATE: Strictly 1 A4 Page
  if (template === 'compact') {
    const compactItems = items.slice(0, 12);
    return (
      <div data-quotation-report="compact">
        <div
          className="official-a4-page official-a4-page--compact"
          dir="rtl"
          style={{
            padding: '10mm 13mm',
            height: '296mm',
            minHeight: '296mm',
            maxHeight: '296mm',
          }}
        >
          <div>
            {renderLetterhead(true, 'عرض سعر مختصر')}
            {renderClientBar(true)}
            {renderComponentsTable(compactItems, 0, true)}
            {items.length > 12 && (
              <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '4px' }}>
                + ({items.length - 12}) بنود إضافية مشمولة ضمن الإجمالي النهائي للعرض.
              </div>
            )}
            {renderFinancialSummary(true)}
            {renderSystemAndTechSummary(true)}
          </div>
          {renderNotesAndApprovals(true)}
        </div>
      </div>
    );
  }

  // 2. EXECUTIVE TEMPLATE: Cover / Executive Analysis Page + Itemized Financial Pages
  if (template === 'executive') {
    const itemChunks = chunkItems(items, 10, 14);
    const executiveNarrative =
      quotation.systemDescription?.trim() ||
      `تم تصميم هذه المنظومة الشمسية بقدرة إجمالية ${sys.totalKwp} kWp لتوفير استقرار عالٍ للطاقة وتقليل فاتورة الكهرباء الشهرية بنسبة مثالية، باستخدام ألواح ${sys.panelLabel} وانفيرتر ${sys.inverterLabel}${
        sys.batteryCount > 0 ? ` مع ${sys.batteryCount} بطاريات تخزين بسعة إجمالية ${sys.totalBatteryKwh} kWh` : ''
      } وفق أعلى معايير السلامة والحماية الهندسية.`;

    return (
      <div data-quotation-report="executive" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Page 1: Executive Overview, ROI & Production Charts */}
        <div className="official-a4-page" dir="rtl">
          <div>
            {renderLetterhead(false, 'الملخص التنفيذي والجدوى')}
            {renderClientBar(false)}

            <div
              style={{
                marginTop: '14px',
                backgroundColor: '#f8fafc',
                borderRight: '4px solid #f37021',
                borderTop: '1px solid #e2e8f0',
                borderLeft: '1px solid #e2e8f0',
                borderBottom: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '12px 14px',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 900, color: '#06294e', marginBottom: '4px' }}>
                نظرة عامة على النظام المقترح
              </div>
              <p style={{ margin: 0, fontSize: '11.5px', color: '#334155', lineHeight: 1.75 }}>
                {executiveNarrative}
              </p>
            </div>

            {/* Executive KPI Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                gap: '10px',
                marginTop: '14px',
              }}
            >
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px', backgroundColor: '#ffffff' }}>
                <div style={{ fontSize: '10px', color: '#64748b' }}>قيمة الاستثمار النهائية</div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#d97706', fontFamily: 'monospace', marginTop: '3px' }}>
                  {formatMoney(financials.finalTotal)}
                </div>
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px', backgroundColor: '#ffffff' }}>
                <div style={{ fontSize: '10px', color: '#64748b' }}>التوفير الشهري المتوقع</div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#047857', fontFamily: 'monospace', marginTop: '3px' }}>
                  {formatMoney(sys.expectedMonthlySavingsIls)}
                </div>
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px', backgroundColor: '#ffffff' }}>
                <div style={{ fontSize: '10px', color: '#64748b' }}>التوفير السنوي المتوقع</div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#0369a1', fontFamily: 'monospace', marginTop: '3px' }}>
                  {formatMoney(sys.expectedAnnualSavingsIls)}
                </div>
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px', backgroundColor: '#ffffff' }}>
                <div style={{ fontSize: '10px', color: '#64748b' }}>فترة استرداد رأس المال</div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#06294e', fontFamily: 'monospace', marginTop: '3px' }}>
                  {sys.paybackYears > 0 ? `${sys.paybackYears} سنة` : '—'}
                </div>
              </div>
            </div>

            {renderSystemAndTechSummary(false)}
            {renderExecutiveCharts()}
          </div>

          <div
            style={{
              marginTop: '10px',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '9.5px',
              color: '#64748b',
              borderTop: '1px solid #e2e8f0',
              paddingTop: '6px',
            }}
          >
            <span>{companyName} — صفحة 1 من {1 + itemChunks.length}</span>
            <span>{showItemPrices ? 'تفاصيل المكونات والأسعار في الصفحة التالية' : 'جدول المكونات والسعر النهائي في الصفحة التالية'}</span>
          </div>
        </div>

        {/* Page 2+: Detailed Components Table, Financials, Notes & Approvals */}
        {itemChunks.map((chunk, chunkIdx) => {
          const isLast = chunkIdx === itemChunks.length - 1;
          const startIdx =
            chunkIdx === 0 ? 0 : 10 + (chunkIdx - 1) * 14;
          return (
            <div key={chunkIdx} className="official-a4-page" dir="rtl">
              <div>
                {renderLetterhead(
                  true,
                  `${showItemPrices ? 'جدول المكونات والتكاليف' : 'جدول المكونات والسعر النهائي'} (${chunkIdx + 2} / ${1 + itemChunks.length})`
                )}
                {chunkIdx === 0 && renderClientBar(true)}
                {renderComponentsTable(chunk, startIdx, false)}
                {isLast && renderFinancialSummary(false)}
              </div>
              {isLast ? (
                renderNotesAndApprovals(false)
              ) : (
                <div style={{ fontSize: '9.5px', color: '#64748b', textAlign: 'left', borderTop: '1px solid #e2e8f0', paddingTop: '6px' }}>
                  يتبع في الصفحة التالية — {quotation.quotationNumber}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // 3. PROFESSIONAL TEMPLATE (Default — clean white A4 report inspired by reference image)
  const profChunks = chunkItems(items, 8, 13);
  return (
    <div data-quotation-report="professional" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {profChunks.map((chunk, chunkIdx) => {
        const isLast = chunkIdx === profChunks.length - 1;
        const startIdx = chunkIdx === 0 ? 0 : 8 + (chunkIdx - 1) * 13;
        return (
          <div key={chunkIdx} className="official-a4-page" dir="rtl">
            <div>
              {renderLetterhead(
                chunkIdx > 0,
                chunkIdx > 0 ? `تابع عرض السعر (${chunkIdx + 1} / ${profChunks.length})` : undefined
              )}
              {chunkIdx === 0 && renderClientBar(false)}
              {renderComponentsTable(chunk, startIdx, false)}
              {isLast && renderFinancialSummary(false)}
              {isLast && renderSystemAndTechSummary(false)}
            </div>
            {isLast ? (
              renderNotesAndApprovals(false)
            ) : (
              <div style={{ fontSize: '9.5px', color: '#64748b', textAlign: 'left', borderTop: '1px solid #e2e8f0', paddingTop: '6px' }}>
                يتبع في الصفحة التالية — {quotation.quotationNumber}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
