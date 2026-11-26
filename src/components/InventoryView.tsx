import React, { useState } from 'react';
import { Product } from '../types';
import { Package, Plus, AlertTriangle, Search, Barcode, DollarSign, X, ShieldCheck, Truck, Trash2 } from 'lucide-react';

interface InventoryViewProps {
  products: Product[];
  onAddProduct: (product: Product) => void;
  onUpdateStock: (productId: string, newQty: number) => void;
  onUpdateSerials?: (productId: string, serialNumbers: string[]) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({ products, onAddProduct, onUpdateStock, onUpdateSerials }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [serialModalProduct, setSerialModalProduct] = useState<Product | null>(null);
  const [newSerialInput, setNewSerialInput] = useState('');

  // New product form
  const [newProd, setNewProd] = useState({
    name: '',
    category: 'panels' as Product['category'],
    brand: '',
    model: '',
    costPrice: 100,
    sellingPrice: 150,
    stockQty: 20,
    minLimit: 5,
    unit: 'قطعة',
    supplierName: 'شركة جينكو سولار العالمية (Jinko Global)',
    supplierPrice: 95
  });

  const categories = [
    { id: 'all', label: 'جميع الأصناف' },
    { id: 'panels', label: 'ألواح شمسية' },
    { id: 'inverters', label: 'إنفرترات' },
    { id: 'batteries', label: 'بطاريات تخزين' },
    { id: 'cables', label: 'كابلات وملحقات' },
    { id: 'mounting', label: 'هياكل تثبيت' },
  ];

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.brand.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const created: Product = {
      id: `prod-${Date.now()}`,
      name: newProd.name,
      category: newProd.category,
      brand: newProd.brand,
      model: newProd.model,
      costPrice: Number(newProd.costPrice),
      sellingPrice: Number(newProd.sellingPrice),
      stockQty: Number(newProd.stockQty),
      minLimit: Number(newProd.minLimit),
      unit: newProd.unit,
      serialNumbers: [`SN-${Math.floor(Math.random() * 89999 + 10000)}`],
      supplierName: newProd.supplierName,
      supplierPrice: Number(newProd.supplierPrice)
    };
    onAddProduct(created);
    setIsAddModalOpen(false);
    setNewProd({
      name: '',
      category: 'panels',
      brand: '',
      model: '',
      costPrice: 100,
      sellingPrice: 150,
      stockQty: 20,
      minLimit: 5,
      unit: 'قطعة',
      supplierName: 'شركة جينكو سولار العالمية (Jinko Global)',
      supplierPrice: 95
    });
  };

  const handleAddSerial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialModalProduct || !newSerialInput.trim()) return;
    const trimmed = newSerialInput.trim();
    if (serialModalProduct.serialNumbers.includes(trimmed)) {
      alert('هذا الرقم التسلسلي موجود مسبقاً!');
      return;
    }
    const updatedSerials = [...serialModalProduct.serialNumbers, trimmed];
    if (onUpdateSerials) {
      onUpdateSerials(serialModalProduct.id, updatedSerials);
    }
    setSerialModalProduct({ ...serialModalProduct, serialNumbers: updatedSerials });
    setNewSerialInput('');
  };

  const handleRemoveSerial = (serialToRemove: string) => {
    if (!serialModalProduct) return;
    const updatedSerials = serialModalProduct.serialNumbers.filter(s => s !== serialToRemove);
    if (onUpdateSerials) {
      onUpdateSerials(serialModalProduct.id, updatedSerials);
    }
    setSerialModalProduct({ ...serialModalProduct, serialNumbers: updatedSerials });
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Package className="w-6 h-6 text-amber-400" />
            إدارة المخزون وتتبع الأرقام التسلسلية للضمان (Inventory & Serial Numbers)
          </h2>
          <p className="text-xs text-slate-400 mt-1">تتبع أسعار الموردين لكل صنف، وإدارة السيريال نمبر الفردي لكل قطعة لضمان إدارة الضمان بدقة.</p>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة صنف جديد للمستودع
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
        
        {/* Category Pills */}
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition ${
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search input */}
        <div className="relative w-full md:w-72">
          <Search className="absolute right-3.5 top-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث بالاسم أو الماركة أو المورد..."
            className="w-full bg-slate-950 text-white text-xs rounded-xl pr-10 pl-4 py-2.5 border border-slate-700 focus:outline-none focus:ring-1 focus:ring-amber-400"
          />
        </div>

      </div>

      {/* Products Table */}
      <div className="bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm text-slate-300">
            <thead className="text-xs text-slate-400 bg-slate-950/50 uppercase border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">الصنف والمواصفات</th>
                <th className="px-5 py-3.5">المورد الرئيسي وسعره</th>
                <th className="px-5 py-3.5">سعر البيع</th>
                <th className="px-5 py-3.5">الكمية</th>
                <th className="px-5 py-3.5">سجل الأرقام التسلسلية (الضمان)</th>
                <th className="px-5 py-3.5 text-center">تعديل المخزون</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredProducts.map((prod) => {
                const isLow = prod.stockQty <= prod.minLimit;
                return (
                  <tr key={prod.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-5 py-4">
                      <div className="font-bold text-white text-sm">{prod.name}</div>
                      <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                        <span>{prod.brand} ({prod.model})</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]">{prod.category}</span>
                      </div>
                    </td>

                    {/* Supplier Name & Supplier Price */}
                    <td className="px-5 py-4 text-xs">
                      <div className="font-medium text-white flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-amber-400" />
                        {prod.supplierName || 'المورد العام'}
                      </div>
                      <div className="text-amber-400 font-bold font-mono mt-0.5">
                        سعر التوريد: ${prod.supplierPrice || prod.costPrice}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-xs font-mono font-bold text-emerald-400">${prod.sellingPrice}</td>
                    
                    <td className="px-5 py-4 text-xs">
                      <span className={`font-bold px-2.5 py-1 rounded-lg ${isLow ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'text-white'}`}>
                        {prod.stockQty} {prod.unit}
                      </span>
                      {isLow && <span className="block text-[10px] text-red-400 mt-0.5">منخفض (حد: {prod.minLimit})</span>}
                    </td>

                    {/* Serial Numbers & Warranty Tracker Button */}
                    <td className="px-5 py-4 text-xs">
                      <button
                        onClick={() => setSerialModalProduct(prod)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 font-medium flex items-center gap-1.5 transition"
                      >
                        <Barcode className="w-4 h-4" />
                        عرض الجدول التفصيلي ({prod.serialNumbers?.length || 0})
                      </button>
                    </td>

                    <td className="px-5 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => onUpdateStock(prod.id, Math.max(0, prod.stockQty - 1))}
                          className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 hover:bg-red-500 hover:text-white font-bold transition flex items-center justify-center"
                          title="صرف 1"
                        >
                          -
                        </button>
                        <span className="text-xs font-mono font-bold w-8 text-center">{prod.stockQty}</span>
                        <button
                          onClick={() => onUpdateStock(prod.id, prod.stockQty + 1)}
                          className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 hover:bg-emerald-500 hover:text-white font-bold transition flex items-center justify-center"
                          title="توريد 1"
                        >
                          +
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Serial Numbers Table Modal */}
      {serialModalProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="inventory-serial-management-section bg-slate-900 border border-amber-500/30 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-6">
            
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">سجل الأرقام التسلسلية الفردية (Serial Numbers Registry)</span>
                <h3 className="text-xl font-bold text-white">{serialModalProduct.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{serialModalProduct.brand} • المورد: {serialModalProduct.supplierName}</p>
              </div>
              <button onClick={() => setSerialModalProduct(null)} className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Add Serial Form */}
            <form onSubmit={handleAddSerial} className="flex gap-2 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              <input
                type="text"
                required
                value={newSerialInput}
                onChange={(e) => setNewSerialInput(e.target.value)}
                placeholder="أدخل رقم السيريال الجديد للقطعة (مثال: SN-WARRANTY-2026-99)..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" /> إضافة سيريال
              </button>
            </form>

            {/* Detailed Serial Table */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Barcode className="w-4 h-4 text-amber-400" /> الجدول التفصيلي للقطع المتوفرة وأرقام الضمان ({serialModalProduct.serialNumbers?.length || 0} قطعة)
              </h4>

              <div className="bg-slate-950/80 rounded-xl border border-slate-800 overflow-hidden">
                <table className="w-full text-right text-xs text-slate-300">
                  <thead className="bg-slate-900 text-slate-400 uppercase">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">الرقم التسلسلي (Serial Number)</th>
                      <th className="p-3">حالة الضمان</th>
                      <th className="p-3 text-center">إجراء فردي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {serialModalProduct.serialNumbers && serialModalProduct.serialNumbers.length > 0 ? (
                      serialModalProduct.serialNumbers.map((sn, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40">
                          <td className="p-3 text-slate-400 font-mono">{idx + 1}</td>
                          <td className="p-3 font-mono font-bold text-amber-400 flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-400" /> {sn}
                          </td>
                          <td className="p-3">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] font-medium">
                              نشط في المستودع (تحت الضمان)
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveSerial(sn)}
                              className="px-2.5 py-1 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30 transition text-[11px] font-medium inline-flex items-center gap-1"
                              title="حذف هذا السيريال"
                            >
                              <Trash2 className="w-3 h-3" /> حذف
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="text-center py-8 text-slate-400">لا توجد أرقام تسلسلية مسجلة لهذا الصنف حتى الآن.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSerialModalProduct(null)}
                className="px-5 py-2 rounded-xl bg-slate-800 text-white text-xs font-medium"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-lg w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">إضافة منتج جديد وتحديد المورد</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم الصنف والمواصفات</label>
                <input
                  type="text"
                  required
                  value={newProd.name}
                  onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  placeholder="مثلاً: لوح شمسي 580W"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الفئة</label>
                  <select
                    value={newProd.category}
                    onChange={(e) => setNewProd({ ...newProd, category: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="panels">ألواح شمسية</option>
                    <option value="inverters">إنفرترات</option>
                    <option value="batteries">بطاريات</option>
                    <option value="cables">كابلات وملحقات</option>
                    <option value="mounting">هياكل تثبيت</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">وحدة القياس</label>
                  <input
                    type="text"
                    required
                    value={newProd.unit}
                    onChange={(e) => setNewProd({ ...newProd, unit: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                    placeholder="قطعة / متر"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الماركة</label>
                  <input
                    type="text"
                    required
                    value={newProd.brand}
                    onChange={(e) => setNewProd({ ...newProd, brand: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الموديل</label>
                  <input
                    type="text"
                    required
                    value={newProd.model}
                    onChange={(e) => setNewProd({ ...newProd, model: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Supplier info */}
              <div className="grid grid-cols-2 gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المورد الرئيسي</label>
                  <input
                    type="text"
                    required
                    value={newProd.supplierName}
                    onChange={(e) => setNewProd({ ...newProd, supplierName: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">سعر الشراء من المورد ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newProd.supplierPrice}
                    onChange={(e) => setNewProd({ ...newProd, supplierPrice: Number(e.target.value) })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">سعر البيع ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newProd.sellingPrice}
                    onChange={(e) => setNewProd({ ...newProd, sellingPrice: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الكمية</label>
                  <input
                    type="number"
                    required
                    value={newProd.stockQty}
                    onChange={(e) => setNewProd({ ...newProd, stockQty: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">حد النقص</label>
                  <input
                    type="number"
                    required
                    value={newProd.minLimit}
                    onChange={(e) => setNewProd({ ...newProd, minLimit: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  حفظ الصنف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
