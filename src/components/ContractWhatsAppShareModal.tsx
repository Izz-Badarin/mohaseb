import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  Image as ImageIcon,
  MessageCircle,
  Share2,
  Table2,
  X,
} from 'lucide-react';
import { ContractEquipmentItem, ContractState } from '../types';
import { CONTRACT_CURRENCY_META } from '../mockData';
import { RawafidLogo } from './RawafidLogo';
import { buildWhatsAppUrl, normalizeWhatsAppPhone } from '../utils/whatsapp';
import {
  exportElementToPngFile,
  generateA4PagesPdfFile,
  triggerBlobDownload,
} from '../utils/pdfExport';
import {
  buildContractWhatsAppTableMessage,
  ContractSummaryMetrics,
  formatContractMoney,
  getContractExpiryDateForDisplay,
  getContractTypeArabicLabel,
} from '../utils/contractWhatsAppFormatter';

interface ContractWhatsAppShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractId: string;
  contractState: ContractState;
  metrics: ContractSummaryMetrics;
  catalog: ContractEquipmentItem[];
  initialPhone: string;
  companyNameAr: string;
  companyPhone?: string;
  companyAddress?: string;
  customLogoUrl?: string;
  contractA4ContainerRef: React.RefObject<HTMLDivElement | null>;
  initialMode?: 'image' | 'table';
  initialIntroNote?: string;
  onSyncPhoneToContract?: (contractId: string, phone: string) => void;
  onRecordSent?: (contractId: string, phone: string) => void;
  onNotify?: (msg: string) => void;
}

export const ContractWhatsAppShareModal: React.FC<ContractWhatsAppShareModalProps> = ({
  isOpen,
  onClose,
  contractId,
  contractState,
  metrics,
  catalog,
  initialPhone,
  companyNameAr,
  companyPhone,
  companyAddress,
  customLogoUrl,
  contractA4ContainerRef,
  initialMode = 'image',
  initialIntroNote,
  onSyncPhoneToContract,
  onRecordSent,
  onNotify,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [phone, setPhone] = useState(initialPhone);
  const [deliveryMode, setDeliveryMode] = useState<'image' | 'table'>(initialMode);
  const [includeTableTextWithImage, setIncludeTableTextWithImage] = useState(true);
  const [customMessage, setCustomMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [stepFeedback, setStepFeedback] = useState<string | null>(null);
  const [pdfReadyName, setPdfReadyName] = useState<string | null>(null);
  const [imageCopiedOrDownloaded, setImageCopiedOrDownloaded] = useState(false);

  const generatedTableMessage = useMemo(
    () =>
      buildContractWhatsAppTableMessage({
        state: contractState,
        metrics,
        companyNameAr,
        catalog,
        customIntro: initialIntroNote,
        includeEquipmentRows: true,
      }),
    [contractState, metrics, companyNameAr, catalog, initialIntroNote]
  );

  useEffect(() => {
    if (!isOpen) return;
    setPhone(initialPhone || contractState.clientPhone || '');
    setDeliveryMode(initialMode);
    setCustomMessage(generatedTableMessage);
    setStepFeedback(null);
    setPdfReadyName(null);
    setImageCopiedOrDownloaded(false);
  }, [isOpen, contractId, initialPhone, initialMode, generatedTableMessage, contractState.clientPhone]);

  if (!isOpen) return null;

  const safeNum = (contractState.contractNumber || 'contract').replace(/[^0-9A-Za-z\u0600-\u06FF_-]/g, '_');
  const typeLabel = getContractTypeArabicLabel(
    contractState.contractType,
    contractState.isCompanionMaintenance
  );
  const expiryDate = getContractExpiryDateForDisplay(contractState);
  const remaining = Math.max(
    0,
    (Number(contractState.contractTotal) || 0) - (Number(contractState.downPayment) || 0)
  );
  const installmentValue =
    contractState.installmentsCount > 0 ? remaining / contractState.installmentsCount : 0;
  const currencyMeta = CONTRACT_CURRENCY_META[contractState.currency];

  const compactImageCaption = [
    `*${companyNameAr}*`,
    `مرحباً *${contractState.clientName || 'عميلنا الكريم'}*،`,
    `مرفق طياً *نسخة العقد الرسمية بصيغة PDF* رقم (${contractState.contractNumber}) مع بطاقة جدول البيانات والمواصفات المعتمدة.`,
    `القيمة الإجمالية: *${formatContractMoney(contractState.contractTotal, contractState.currency)}*`,
  ].join('\n');

  const outgoingWhatsAppText =
    deliveryMode === 'table' || includeTableTextWithImage ? customMessage : compactImageCaption;

  const canUseWebShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  const generateContractPdfBundle = async () => {
    return generateA4PagesPdfFile(contractA4ContainerRef.current, `rawafid-contract-${safeNum}.pdf`, {
      pageSelector: '.contract-a4-page',
    });
  };

  const generateCardPngBundle = async () => {
    return exportElementToPngFile(cardRef.current, `rawafid-summary-${safeNum}.png`, 2);
  };

  const handleDownloadPdfOnly = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const pdfRes = await generateContractPdfBundle();
      triggerBlobDownload(pdfRes.blob, pdfRes.filename);
      setPdfReadyName(pdfRes.filename);
      setStepFeedback(`تم إنشاء وتحميل ملف العقد PDF (${pdfRes.filename}).`);
      onNotify?.(`تم تحميل نسخة العقد PDF (${pdfRes.filename}) جاهزة للإرفاق في واتساب.`);
    } catch (err) {
      setStepFeedback(err instanceof Error ? err.message : 'تعذر تصدير ملف PDF للعقد.');
    } finally {
      setIsBusy(false);
    }
  };

  const copyPngToClipboardOrDownload = async (blob: Blob, filename: string): Promise<'copied' | 'downloaded'> => {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return 'copied';
      } catch {
        // Fallback to download when clipboard image write is blocked by iframe permissions
      }
    }
    triggerBlobDownload(blob, filename);
    return 'downloaded';
  };

  const handleCopyOrDownloadCardImage = async (forceDownload = false) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const pngRes = await generateCardPngBundle();
      if (forceDownload) {
        triggerBlobDownload(pngRes.blob, pngRes.filename);
        setImageCopiedOrDownloaded(true);
        setStepFeedback(`تم تحميل صورة جدول بيانات العقد (${pngRes.filename}).`);
      } else {
        const result = await copyPngToClipboardOrDownload(pngRes.blob, pngRes.filename);
        setImageCopiedOrDownloaded(true);
        if (result === 'copied') {
          setStepFeedback('تم نسخ صورة جدول العقد إلى الحافظة — يمكنك لصقها مباشرة داخل واتساب (Ctrl+V).');
        } else {
          setStepFeedback(`تم تحميل صورة جدول العقد (${pngRes.filename}) جاهزة للإرسال في واتساب.`);
        }
      }
    } catch (err) {
      setStepFeedback(err instanceof Error ? err.message : 'تعذر تجهيز صورة جدول العقد.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyTextTable = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(outgoingWhatsAppText);
      }
      setStepFeedback('تم نسخ جدول بيانات العقد النصي إلى الحافظة.');
    } catch {
      setStepFeedback('تعذر النسخ التلقائي — يمكنك تحديد النص ونسخه يدوياً.');
    }
  };

  const handleNativeShareBundle = async () => {
    if (isBusy || !canUseWebShareFiles) return;
    setIsBusy(true);
    try {
      const pdfRes = await generateContractPdfBundle();
      const files: File[] = [pdfRes.file];
      if (deliveryMode === 'image' && cardRef.current) {
        const pngRes = await generateCardPngBundle();
        files.push(pngRes.file);
      }
      if (!navigator.canShare({ files })) {
        triggerBlobDownload(pdfRes.blob, pdfRes.filename);
        setStepFeedback('المتصفح الحالي لا يدعم إرفاق الملفات عبر المشاركة المباشرة؛ تم تحميل ملف PDF تلقائياً.');
        return;
      }
      await navigator.share({
        title: `عقد رقم ${contractState.contractNumber} — ${contractState.clientName}`,
        text: outgoingWhatsAppText,
        files,
      });
      if (phone.trim()) onSyncPhoneToContract?.(contractId, phone);
      onRecordSent?.(contractId, phone);
      setPdfReadyName(pdfRes.filename);
      setStepFeedback('تمت مشاركة ملف العقد PDF وبيانات العقد بنجاح.');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setStepFeedback(err instanceof Error ? err.message : 'تعذر إتمام المشاركة المباشرة.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handlePrepareAssetsOnWhatsAppClick = () => {
    if (phone.trim()) {
      onSyncPhoneToContract?.(contractId, phone);
    }
    onRecordSent?.(contractId, phone);
    onNotify?.(
      `تم فتح محادثة واتساب للعميل ${contractState.clientName} وتجهيز نسخة العقد PDF (${safeNum}).`
    );

    void (async () => {
      try {
        const pdfRes = await generateContractPdfBundle();
        triggerBlobDownload(pdfRes.blob, pdfRes.filename);
        setPdfReadyName(pdfRes.filename);

        if (deliveryMode === 'image' && cardRef.current) {
          const pngRes = await generateCardPngBundle();
          const imgOutcome = await copyPngToClipboardOrDownload(pngRes.blob, pngRes.filename);
          setImageCopiedOrDownloaded(true);
          setStepFeedback(
            imgOutcome === 'copied'
              ? `تم تحميل العقد PDF (${pdfRes.filename}) ونسخ صورة الجدول — أرفق الـ PDF والصق الصورة داخل واتساب.`
              : `تم تحميل العقد PDF (${pdfRes.filename}) وصورة الجدول (${pngRes.filename}) لإرفاقهما في واتساب.`
          );
        } else {
          setStepFeedback(`تم تحميل العقد PDF (${pdfRes.filename}) وإدراج جدول البيانات داخل رسالة واتساب.`);
        }
      } catch (err) {
        setStepFeedback(err instanceof Error ? err.message : 'تعذر توليد ملف PDF التلقائي.');
      }
    })();
  };

  const normalizedPhone = normalizeWhatsAppPhone(phone);

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="إرسال العقد PDF وجدول البيانات عبر WhatsApp"
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">
                إرسال العقد عبر WhatsApp (نسخة PDF + جدول / صورة المعلومات)
              </h3>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {contractState.contractNumber} · {contractState.clientName || 'بدون اسم عميل'} · {typeLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* Top Controls Row */}
          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-3 items-start">
            <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 space-y-2">
              <label className="block text-[11px] font-bold text-slate-300">
                رقم واتساب العميل
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="مثال: 0599123456"
                className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500"
              />
              <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                {normalizedPhone ? `الرقم الدولي: +${normalizedPhone}` : 'أدخل رقم الهاتف لإرسال الرسالة مباشرة'}
              </div>
            </div>

            <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-300">طريقة عرض معلومات العقد للعميل</span>
                <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('image')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition ${
                      deliveryMode === 'image'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    صورة جدول المعلومات + PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('table')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition ${
                      deliveryMode === 'table'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    جدول نصي في الرسالة + PDF
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={deliveryMode === 'table' ? true : includeTableTextWithImage}
                    disabled={deliveryMode === 'table'}
                    onChange={(e) => setIncludeTableTextWithImage(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                  />
                  إدراج الجدول النصي أيضاً داخل رسالة الواتساب بجانب الصورة وملف PDF
                </label>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleDownloadPdfOnly}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center gap-1.5 transition disabled:opacity-60"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    تحميل العقد PDF
                  </button>
                  {deliveryMode === 'image' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCopyOrDownloadCardImage(false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/35 font-bold text-[11px] flex items-center gap-1.5 transition disabled:opacity-60"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        نسخ صورة الجدول (Ctrl+V)
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCopyOrDownloadCardImage(true)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-[11px] flex items-center gap-1.5 transition disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        تحميل الصورة PNG
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {stepFeedback && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                {stepFeedback}
              </span>
              <div className="flex items-center gap-2 text-[11px] text-emerald-300 font-mono shrink-0">
                {pdfReadyName && <span>PDF جاهز</span>}
                {imageCopiedOrDownloaded && <span>PNG جاهز</span>}
              </div>
            </div>
          )}

          {/* Visual Card Preview OR Text Table Editor */}
          {deliveryMode === 'image' ? (
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 sm:p-4 overflow-x-auto">
              <div className="text-[11px] text-slate-400 mb-2.5 flex items-center justify-between gap-2">
                <span>معاينة بطاقة جدول العقد التي سيتم إرسالها كصورة عالية الدقة عبر واتساب</span>
                <span className="font-mono text-slate-500">PNG · Official Summary Card</span>
              </div>

              {/* Official White Document Table Card (Captured cleanly to PNG via html2canvas) */}
              <div
                ref={cardRef}
                dir="rtl"
                className="mx-auto w-[700px] bg-white text-slate-900 rounded-xl border border-slate-300 overflow-hidden shadow-lg"
                style={{ fontFamily: 'Cairo, sans-serif' }}
              >
                {/* Header */}
                <div className="bg-[#06294e] text-white px-6 py-4 flex items-center justify-between gap-4 border-b-4 border-amber-500">
                  <div className="flex items-center gap-3.5">
                    <RawafidLogo variant="icon" width={74} height={50} customSrc={customLogoUrl} />
                    <div>
                      <h4 className="text-base font-black leading-snug">{companyNameAr}</h4>
                      <div className="text-[11px] text-slate-200">
                        {companyAddress || 'الخليل - فلسطين'}
                        {companyPhone ? ` · هاتف: ${companyPhone}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-xs font-bold text-amber-300">{typeLabel}</div>
                    <div className="text-base font-black font-mono tabular-nums tracking-tight">
                      {contractState.contractNumber}
                    </div>
                    <div className="text-[11px] text-slate-200 font-mono tabular-nums">
                      التاريخ: {contractState.contractDate}
                    </div>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  {/* Table 1: Client & Contract Info */}
                  <div>
                    <div className="text-xs font-black text-[#06294e] mb-1.5">
                      أولاً: جدول بيانات العميل والعقد
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        <tr>
                          <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-1.5 w-28">
                            اسم العميل
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 font-extrabold text-slate-900">
                            {contractState.clientName || '—'}
                          </td>
                          <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-1.5 w-28">
                            رقم الهاتف
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 font-mono tabular-nums text-slate-800">
                            {phone || contractState.clientPhone || '—'}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-1.5">
                            العنوان / الموقع
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-slate-800">
                            {contractState.clientAddress || '—'}
                          </td>
                          <td className="border border-slate-300 bg-slate-100 font-bold text-[#06294e] px-3 py-1.5">
                            {expiryDate ? 'انتهاء / تجديد' : 'مدة التنفيذ'}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 font-mono tabular-nums font-bold text-slate-900">
                            {expiryDate || `${contractState.executionDays || 0} يوم عمل`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Table 2: System Capacity + Selected Equipment */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-black text-[#06294e]">
                        ثانياً: جدول القدرات الفنية والمعدات المشمولة
                      </span>
                      <span className="text-[11px] font-bold text-slate-700 font-mono tabular-nums">
                        {(() => {
                          const batteryKwh =
                            metrics.batteryKwh ??
                            contractState.selectedItems.reduce((sum, item) => {
                              const eq = catalog.find((c) => c.id === item.eqId);
                              if (!eq || !eq.category.includes('بطار')) return sum;
                              const match = eq.name.match(/(\d+(?:\.\d+)?)\s*kwh/i);
                              return sum + (match ? parseFloat(match[1]) : 16) * (item.qty || 1);
                            }, 0);
                          return (
                            <>
                              ألواح {metrics.solarKwp.toFixed(2)} kWp · عاكس {metrics.inverterKw.toFixed(1)} kW
                              {batteryKwh > 0 ? ` · تخزين ${batteryKwh.toFixed(1)} kWh` : ''}
                              {metrics.windKw > 0 ? ` · رياح ${metrics.windKw.toFixed(1)} kW` : ''}
                            </>
                          );
                        })()}
                      </span>
                    </div>
                    <table className="w-full border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#06294e] text-white">
                          <th className="border border-[#06294e] px-2.5 py-1.5 text-right w-10">#</th>
                          <th className="border border-[#06294e] px-2.5 py-1.5 text-right">المعدة / الصنف</th>
                          <th className="border border-[#06294e] px-2.5 py-1.5 text-right w-28">التصنيف</th>
                          <th className="border border-[#06294e] px-2.5 py-1.5 text-center w-16">الكمية</th>
                          <th className="border border-[#06294e] px-2.5 py-1.5 text-center w-24">الكفالة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {contractState.selectedItems.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="border border-slate-300 px-3 py-3 text-center text-slate-500">
                              بند صيانة / خدمات فنية حسب تفاصيل العقد المرفق بصيغة PDF
                            </td>
                          </tr>
                        ) : (
                          contractState.selectedItems.slice(0, 10).map((item, idx) => {
                            const eq = catalog.find((c) => c.id === item.eqId);
                            return (
                              <tr key={`${item.eqId}-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                                <td className="border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums text-slate-600">
                                  {idx + 1}
                                </td>
                                <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-900">
                                  {eq?.name || item.eqId}
                                </td>
                                <td className="border border-slate-300 px-2.5 py-1.5 text-slate-700">
                                  {eq?.category || '—'}
                                </td>
                                <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono font-black tabular-nums text-slate-900">
                                  {item.qty}
                                </td>
                                <td className="border border-slate-300 px-2.5 py-1.5 text-center text-slate-700">
                                  {eq?.warranty || 'حسب العقد'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                    {contractState.selectedItems.length > 10 && (
                      <div className="text-[10px] text-slate-500 mt-1">
                        * يضم العقد {contractState.selectedItems.length - 10} بنود إضافية مفصلة في ملف العقد PDF المرفق.
                      </div>
                    )}
                  </div>

                  {/* Table 3: Financial Summary */}
                  <div>
                    <div className="text-xs font-black text-[#06294e] mb-1.5">
                      ثالثاً: الجدول المالي وشروط السداد
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-amber-50 text-[#06294e]">
                          <th className="border border-slate-300 px-2.5 py-1.5">الإجمالي الكلي</th>
                          <th className="border border-slate-300 px-2.5 py-1.5">الدفعة الأولى</th>
                          <th className="border border-slate-300 px-2.5 py-1.5">المبلغ المتبقي</th>
                          <th className="border border-slate-300 px-2.5 py-1.5">الأقساط / التسديد</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="text-center font-black tabular-nums">
                          <td className="border border-slate-300 px-2.5 py-2 text-[#06294e] text-sm">
                            {formatContractMoney(contractState.contractTotal, contractState.currency)}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 text-emerald-700">
                            {formatContractMoney(contractState.downPayment, contractState.currency)}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 text-slate-900">
                            {formatContractMoney(remaining, contractState.currency)}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 text-slate-800">
                            {contractState.installmentsCount > 0
                              ? `${contractState.installmentsCount} × ${formatContractMoney(
                                  installmentValue,
                                  contractState.currency
                                )}`
                              : 'دفعة واحدة'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                    {contractState.paymentNotes && (
                      <div className="mt-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
                        <strong className="text-[#06294e]">ملاحظات السداد ({currencyMeta.name}): </strong>
                        {contractState.paymentNotes}
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                    <span>مرفق نسخة العقد الكاملة بصيغة PDF للمراجعة والاعتماد</span>
                    <span className="font-bold text-[#06294e]">{companyNameAr}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-slate-300">
                  رسالة الجدول النصية المنسقة لواتساب (قابلة للتعديل قبل الإرسال)
                </label>
                <button
                  type="button"
                  onClick={() => setCustomMessage(generatedTableMessage)}
                  className="text-[11px] font-bold text-amber-400 hover:text-amber-300"
                >
                  استعادة القالب الجدولي
                </button>
              </div>
              <textarea
                rows={12}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                dir="rtl"
                className="w-full px-3.5 py-3 rounded-xl border border-slate-700 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyTextTable}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold flex items-center gap-1.5 transition"
            >
              <Copy className="w-3.5 h-3.5" />
              نسخ الجدول النصي
            </button>
            {canUseWebShareFiles && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleNativeShareBundle}
                className="px-3.5 py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/40 font-bold flex items-center gap-1.5 transition disabled:opacity-60"
                title="مشاركة ملف العقد PDF وصورة الجدول مباشرة عبر نافذة مشاركة النظام"
              >
                <Share2 className="w-3.5 h-3.5" />
                مشاركة مباشرة (PDF + صورة)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition"
            >
              إغلاق
            </button>
          </div>

          <a
            href={buildWhatsAppUrl(phone, outgoingWhatsAppText)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handlePrepareAssetsOnWhatsAppClick}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition"
          >
            <MessageCircle className="w-4 h-4" />
            فتح واتساب + تنزيل العقد PDF {deliveryMode === 'image' ? 'ونسخ صورة الجدول' : 'مع الجدول'}
          </a>
        </div>
      </div>
    </div>
  );
};
