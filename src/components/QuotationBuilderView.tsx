import React, { useState } from 'react';
import { Product, QuotationItem } from '../types';
import { FileText, Plus, Printer, Share2, Trash2, CheckCircle2 } from 'lucide-react';
import { RawafidLogo } from './RawafidLogo';
import { useAppSettings } from '../contexts/SettingsContext';

interface QuotationBuilderViewProps {
  products: Product[];
}

export const QuotationBuilderView: React.FC<QuotationBuilderViewProps> = ({ products }) => {
  const { settings, formatMoney } = useAppSettings();
  const [clientName, setClientName] = useState('أبو محمد منير الكومي');
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [projectName, projectNameSet] = useState('مشروع منظومة هجينة Deye 12kW + Jinko 720W');
  const [items, setItems] = useState<QuotationItem[]>([
    { productId: products[0]?.id || 'p1', name: products[0]?.name || 'لوح شمسي Jinko 720W', qty: 14, price: products[0]?.sellingPrice || 460 },
    { productId: products[1]?.id || 'p2', name: products[1]?.name || 'عاكس هجين Deye 12kW', qty: 1, price: products[1]?.sellingPrice || 7200 }
  ]);

  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [addQty, setAddQty] = useState(1);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find(p => p.id === selectedProdId);
    if (!prod) return;

    const existingIndex = items.findIndex(i => i.productId === prod.id);
    if (existingIndex >= 0) {
      const updated = [...items];
      updated[existingIndex].qty += Number(addQty);
      setItems(updated);
    } else {
      setItems([...items, { productId: prod.id, name: `${prod.brand} - ${prod.name}`, qty: Number(addQty), price: prod.sellingPrice }]);
    }
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const subTotal = items.reduce((sum, item) => sum + (item.qty * item.price), 0);
  const taxRate = (settings.vatRate ?? 16) / 100;
  const taxAmount = subTotal * taxRate;
  const totalAmount = subTotal + taxAmount;

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-400" />
            منشئ عروض الأسعار التفاعلي المتقدم (Interactive Quotation Builder)
          </h2>
          <p className="text-xs text-slate-400 mt-1">إنشاء عروض أسعار رسمية واحترافية بشعار {settings.companyNameAr}، إضافة الأجزاء، حساب الضريبة، والطباعة والتصدير.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setShareToast(`تم تجهيز عرض السعر لـ "${clientName}" بقيمة ${formatMoney(totalAmount)} للإرسال عبر الواتساب!`);
              setTimeout(() => setShareToast(null), 4000);
            }}
            className="px-4 py-2.5 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 font-bold text-xs hover:bg-emerald-600/30 transition flex items-center gap-1.5"
          >
            <Share2 className="w-4 h-4" /> إرسال واتساب
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> طباعة عرض السعر PDF
          </button>
        </div>
      </div>

      {shareToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{shareToast}</span>
        </div>
      )}

      {/* Builder Form & Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Controls (1 col) */}
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg space-y-4">
          <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-3">إعدادات عرض السعر</h3>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1">اسم العميل</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">عنوان المشروع</label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => projectNameSet(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
            </div>

            <form onSubmit={handleAddItem} className="pt-3 border-t border-slate-800 space-y-3">
              <label className="block text-amber-400 font-bold">إضافة صنف من المستودع</label>
              <div>
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({formatMoney(p.sellingPrice)})</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  value={addQty}
                  onChange={(e) => setAddQty(Number(e.target.value))}
                  className="w-24 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-center font-mono"
                />
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" /> إضافة للقائمة
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Live PDF-like Preview (2 cols) */}
        <div className="lg:col-span-2 bg-slate-900 rounded-2xl border border-amber-500/30 p-6 shadow-2xl space-y-6">
          
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-4 gap-3">
            <div className="flex items-center gap-3">
              <div className="bg-white rounded-xl p-1.5 shadow">
                <RawafidLogo variant="full" width={96} height={60} customSrc={settings.logoDataUrl || undefined} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">{settings.companyNameAr}</h3>
                <p className="text-xs text-slate-400">عرض سعر رسمي معتمد (Official Quotation) — {settings.locationAr}</p>
              </div>
            </div>
            <div className="text-left font-mono text-xs text-slate-300">
              <p><strong className="text-white">التاريخ:</strong> {new Date().toISOString().split('T')[0]}</p>
              <p><strong className="text-white">الرقم:</strong> QT-2026-99</p>
            </div>
          </div>

          {/* Client info */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs space-y-1">
            <p><strong className="text-white">إلى السادة:</strong> {clientName}</p>
            <p><strong className="text-white">المشروع:</strong> {projectName}</p>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">وصف الصنف والمواصفات</th>
                  <th className="p-3">الكمية</th>
                  <th className="p-3">سعر الوحدة</th>
                  <th className="p-3">الإجمالي</th>
                  <th className="p-3 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {items.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40">
                    <td className="p-3 text-slate-400 font-mono">{idx + 1}</td>
                    <td className="p-3 text-white font-medium">{item.name}</td>
                    <td className="p-3">{item.qty}</td>
                    <td className="p-3 font-mono">{formatMoney(item.price)}</td>
                    <td className="p-3 font-bold font-mono text-amber-400">{formatMoney(item.qty * item.price)}</td>
                    <td className="p-3 text-center">
                      <button
                        onClick={() => handleRemoveItem(idx)}
                        className="text-red-400 hover:text-red-300"
                        title="حذف البند"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>المجموع الفرعي (Subtotal):</span>
              <span className="font-mono">{formatMoney(subTotal)}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>ضريبة القيمة المضافة (VAT {settings.vatRate}%):</span>
              <span className="font-mono">{formatMoney(taxAmount)}</span>
            </div>
            <div className="flex justify-between text-white font-bold text-sm pt-2 border-t border-slate-800">
              <span>إجمالي عرض السعر النهائي:</span>
              <span className="font-mono text-amber-400">{formatMoney(totalAmount)}</span>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
