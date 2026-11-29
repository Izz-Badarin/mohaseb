import React, { useEffect, useRef, useState } from 'react';
import { MaintenanceTicket, Product, Project, Supplier } from '../types';
import {
  Package,
  Plus,
  AlertTriangle,
  Search,
  Barcode,
  X,
  ShieldCheck,
  Truck,
  Trash2,
  Edit3,
  Upload,
  Sparkles,
  LayoutGrid,
  List,
  Image as ImageIcon,
  Loader2,
  Link2,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';
import { getCategoryFallbackImage } from '../utils/productThumbnails';

interface InventoryViewProps {
  products: Product[];
  suppliers?: Supplier[];
  projects?: Project[];
  tickets?: MaintenanceTicket[];
  onAddProduct: (product: Product) => void;
  onUpdateProduct?: (product: Product) => void;
  onDeleteProduct?: (productId: string) => void;
  onUpdateStock: (productId: string, newQty: number) => void;
  onUpdateSerials?: (productId: string, serialNumbers: string[]) => void;
  initialOnlyLowStock?: boolean;
  navNonce?: number;
}

const CATEGORY_LABELS: Record<Product['category'], string> = {
  panels: 'ألواح شمسية',
  inverters: 'عواكس (Inverters)',
  batteries: 'بطاريات تخزين',
  wind: 'طاقة الرياح',
  breakers: 'قواطع وحماية',
  cables: 'كابلات وموصلات',
  mounting: 'هياكل تثبيت',
  accessories: 'ملحقات وأدوات فحص',
};

const MAX_IMAGE_DATA_URL_CHARS = 140000;

async function compressImageDataUrlToMaxLength(
  src: string,
  initialMaxDim = 480,
  maxChars = MAX_IMAGE_DATA_URL_CHARS
): Promise<string> {
  if (!src.startsWith('data:image/')) return src;
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(src);
    img.onload = () => {
      const dims = [initialMaxDim, 360, 280, 220];
      const qualities = [0.82, 0.68, 0.54, 0.42];
      let best = src;
      for (const dim of dims) {
        const scale = Math.min(1, dim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(best);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        for (const q of qualities) {
          const webp = canvas.toDataURL('image/webp', q);
          best = webp.length <= best.length ? webp : best;
          if (webp.length <= maxChars) {
            resolve(webp);
            return;
          }
          const jpeg = canvas.toDataURL('image/jpeg', q);
          best = jpeg.length <= best.length ? jpeg : best;
          if (jpeg.length <= maxChars) {
            resolve(jpeg);
            return;
          }
        }
      }
      resolve(best);
    };
    img.src = src;
  });
}

async function resizeImageFileToDataUrl(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
    reader.onload = () => {
      const src = reader.result as string;
      void compressImageDataUrlToMaxLength(src, maxDim, MAX_IMAGE_DATA_URL_CHARS).then(resolve);
    };
    reader.readAsDataURL(file);
  });
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  suppliers = [],
  projects = [],
  tickets = [],
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateStock,
  onUpdateSerials,
  initialOnlyLowStock = false,
  navNonce,
}) => {
  const { settings, currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [onlyLowStock, setOnlyLowStock] = useState<boolean>(Boolean(initialOnlyLowStock));
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  useEffect(() => {
    setOnlyLowStock(Boolean(initialOnlyLowStock));
    if (initialOnlyLowStock) {
      setSelectedCategory('all');
    }
  }, [initialOnlyLowStock, navNonce]);

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [serialModalProduct, setSerialModalProduct] = useState<Product | null>(null);
  const [newSerialInput, setNewSerialInput] = useState('');
  const [serialError, setSerialError] = useState<string | null>(null);

  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccess, setAiSuccess] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [formState, setFormState] = useState({
    name: '',
    sku: '',
    category: 'panels' as Product['category'],
    brand: '',
    model: '',
    specs: '',
    costPriceDisplay: 380,
    sellingPriceDisplay: 460,
    stockQty: 20,
    minLimit: 5,
    unit: 'قطعة',
    supplierName: suppliers[0]?.name || 'وكيل Jinko المعتمد - الخليل',
    supplierPriceDisplay: 380,
    imageUrl: '',
  });

  const categories = [
    { id: 'all', label: 'جميع الأصناف' },
    { id: 'panels', label: 'ألواح شمسية' },
    { id: 'inverters', label: 'عواكس (Inverters)' },
    { id: 'batteries', label: 'بطاريات تخزين' },
    { id: 'wind', label: 'طاقة الرياح' },
    { id: 'breakers', label: 'قواطع وحماية' },
    { id: 'cables', label: 'كابلات وموصلات' },
    { id: 'mounting', label: 'هياكل تثبيت' },
    { id: 'accessories', label: 'ملحقات وأدوات فحص' },
  ];

  const filteredProducts = products.filter((p) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.model.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.specs || '').toLowerCase().includes(q) ||
      p.supplierName.toLowerCase().includes(q);
    const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
    const matchesLow = !onlyLowStock || p.stockQty <= p.minLimit;
    return matchesSearch && matchesCat && matchesLow;
  });

  const totalInventoryCostValue = products.reduce(
    (sum, p) => sum + (p.supplierPrice || p.costPrice) * Math.max(0, p.stockQty),
    0
  );
  const lowStockCount = products.filter((p) => p.stockQty <= p.minLimit).length;

  const openAddModal = () => {
    setEditingProduct(null);
    setAiError(null);
    setAiSuccess(null);
    setFormState({
      name: '',
      sku: '',
      category: 'panels',
      brand: '',
      model: '',
      specs: '',
      costPriceDisplay: convertFromIls(380),
      sellingPriceDisplay: convertFromIls(460),
      stockQty: 20,
      minLimit: 5,
      unit: 'قطعة',
      supplierName: suppliers[0]?.name || 'وكيل Jinko المعتمد - الخليل',
      supplierPriceDisplay: convertFromIls(380),
      imageUrl: '',
    });
    setIsFormModalOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setAiError(null);
    setAiSuccess(null);
    setFormState({
      name: prod.name,
      sku: prod.sku || '',
      category: prod.category,
      brand: prod.brand,
      model: prod.model,
      specs: prod.specs || '',
      costPriceDisplay: convertFromIls(prod.costPrice),
      sellingPriceDisplay: convertFromIls(prod.sellingPrice),
      stockQty: prod.stockQty,
      minLimit: prod.minLimit,
      unit: prod.unit,
      supplierName: prod.supplierName,
      supplierPriceDisplay: convertFromIls(prod.supplierPrice || prod.costPrice),
      imageUrl: prod.imageUrl || '',
    });
    setIsFormModalOpen(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      setFormState((prev) => ({ ...prev, imageUrl: dataUrl }));
      setAiError(null);
    } catch {
      setAiError('تعذر معالجة ملف الصورة المرفوع.');
    }
  };

  const handleGenerateAiImage = async () => {
    if (!formState.name.trim()) {
      setAiError('أدخل اسم الصنف أولاً ليتمكن الذكاء الاصطناعي من رسم صورة دقيقة له.');
      return;
    }
    setIsGeneratingAi(true);
    setAiError(null);
    setAiSuccess(null);
    try {
      const response = await fetch('/api/ai/generate-product-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formState.name,
          category: formState.category,
          brand: formState.brand,
          model: formState.model,
          specs: formState.specs,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.imageUrl) {
        throw new Error(data.error || 'تعذر توليد الصورة عبر الخادم');
      }
      const optimizedUrl = await compressImageDataUrlToMaxLength(
        String(data.imageUrl),
        480,
        MAX_IMAGE_DATA_URL_CHARS
      );
      setFormState((prev) => ({
        ...prev,
        imageUrl: optimizedUrl,
        specs: prev.specs.trim() ? prev.specs : data.suggestedSpecs || prev.specs,
      }));
      setAiSuccess('تم توليد صورة المنتج بالذكاء الاصطناعي المجاني وضغطها للحفظ السحابي بنجاح.');
    } catch (err: any) {
      setAiError(err?.message || 'تعذر الاتصال بخدمة الذكاء الاصطناعي المجانية.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const supplierPriceIls = convertToIls(Number(formState.supplierPriceDisplay));
    const costPriceIls = convertToIls(Number(formState.costPriceDisplay)) || supplierPriceIls;
    const sellingPriceIls = convertToIls(Number(formState.sellingPriceDisplay));
    const resolvedImg =
      formState.imageUrl.trim() ||
      getCategoryFallbackImage(formState.category, formState.brand || formState.name);

    if (editingProduct && onUpdateProduct) {
      onUpdateProduct({
        ...editingProduct,
        name: formState.name,
        sku: formState.sku || undefined,
        category: formState.category,
        brand: formState.brand,
        model: formState.model,
        specs: formState.specs || undefined,
        costPrice: costPriceIls,
        supplierPrice: supplierPriceIls,
        sellingPrice: sellingPriceIls,
        stockQty: Number(formState.stockQty),
        minLimit: Number(formState.minLimit),
        unit: formState.unit,
        supplierName: formState.supplierName,
        imageUrl: resolvedImg,
      });
    } else {
      const created: Product = {
        id: `prod-${Date.now()}`,
        sku: formState.sku || undefined,
        name: formState.name,
        category: formState.category,
        brand: formState.brand,
        model: formState.model,
        specs: formState.specs || undefined,
        costPrice: costPriceIls,
        supplierPrice: supplierPriceIls,
        sellingPrice: sellingPriceIls,
        stockQty: Number(formState.stockQty),
        minLimit: Number(formState.minLimit),
        unit: formState.unit,
        serialNumbers: [`SN-${Math.floor(Math.random() * 89999 + 10000)}`],
        supplierName: formState.supplierName,
        imageUrl: resolvedImg,
      };
      onAddProduct(created);
    }
    setIsFormModalOpen(false);
  };

  const handleAddSerial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialModalProduct || !newSerialInput.trim()) return;
    const trimmed = newSerialInput.trim();
    if (serialModalProduct.serialNumbers.includes(trimmed)) {
      setSerialError('هذا الرقم التسلسلي مسجل مسبقاً لهذا الصنف.');
      return;
    }
    setSerialError(null);
    const updatedSerials = [...serialModalProduct.serialNumbers, trimmed];
    onUpdateSerials?.(serialModalProduct.id, updatedSerials);
    setSerialModalProduct({ ...serialModalProduct, serialNumbers: updatedSerials });
    setNewSerialInput('');
  };

  const handleRemoveSerial = (serialToRemove: string) => {
    if (!serialModalProduct) return;
    const updatedSerials = serialModalProduct.serialNumbers.filter((s) => s !== serialToRemove);
    onUpdateSerials?.(serialModalProduct.id, updatedSerials);
    setSerialModalProduct({ ...serialModalProduct, serialNumbers: updatedSerials });
  };

  // Price warnings in form
  const formSupplierVal = Number(formState.supplierPriceDisplay);
  const formSellingVal = Number(formState.sellingPriceDisplay);
  const formPriceWarnings: string[] = [];
  if (settings.showPriceWarnings) {
    if (formSellingVal <= 0 || formSupplierVal < 0) {
      formPriceWarnings.push('تنبيه سعري: سعر البيع صفر أو سالب — تأكد من صحة التسعير قبل الاعتماد.');
    } else if (formSellingVal < formSupplierVal) {
      formPriceWarnings.push('تنبيه سعري: سعر البيع أقل من سعر الشراء/التوريد (بيع بخسارة).');
    } else if (formSupplierVal > 0 && formSellingVal > formSupplierVal * 3) {
      formPriceWarnings.push('تنبيه سعري: هامش الربح يتجاوز 200% عن سعر التوريد — يرجى المراجعة.');
    }
    if (Number(formState.stockQty) < 0) {
      formPriceWarnings.push('تنبيه كمية: الكمية المدخلة سالبة.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Package className="w-6 h-6 text-amber-400" />
            إدارة المستودع والمخزون والكتالوج المصوّر ({products.length} صنف)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            شامل لألواح الطاقة، العواكس، البطاريات، الرياح، القواطع، الكابلات، الهياكل، وأدوات الفحص — مع صور ذكية وتتبع السيريال نمبر.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs">
            <span className="text-slate-400">قيمة المخزون (التكلفة): </span>
            <span className="font-mono font-bold text-emerald-400">{formatMoney(totalInventoryCostValue)}</span>
          </div>
          <button
            onClick={openAddModal}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            إضافة صنف جديد
          </button>
        </div>
      </div>

      {/* Filters, Low-Stock Toggle, View Switcher & Search */}
      <div className="flex flex-col gap-3 bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between pt-2 border-t border-slate-800/80">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute right-3.5 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث بالاسم، الماركة، الموديل، الكود SKU، أو المورد..."
              className="w-full bg-slate-950 text-white text-xs rounded-xl pr-10 pl-4 py-2 border border-slate-700 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyLowStock((prev) => !prev)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                onlyLowStock
                  ? 'bg-red-500/20 border-red-500/50 text-red-300'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
              نواقص المخزون ({lowStockCount})
            </button>

            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                  viewMode === 'grid' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="عرض البطاقات بالصور"
              >
                <LayoutGrid className="w-3.5 h-3.5" /> بطاقات
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                  viewMode === 'table' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="عرض الجدول"
              >
                <List className="w-3.5 h-3.5" /> جدول
              </button>
            </div>
          </div>
        </div>
      </div>

      {onlyLowStock && (
        <div className="bg-red-500/10 border border-red-500/35 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-red-300">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              يتم الآن عرض أصناف المخزون الحرجة فقط (الكمية أقل من أو تساوي حد التنبيه: {filteredProducts.length} صنف)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnlyLowStock(false)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-red-500/40 text-red-200 text-xs font-bold transition"
          >
            عرض جميع أصناف المستودع ({products.length})
          </button>
        </div>
      )}

      {/* Product Grid or Table */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProducts.map((prod) => {
            const isLow = prod.stockQty <= prod.minLimit;
            const imgSrc = prod.imageUrl || getCategoryFallbackImage(prod.category, prod.brand || prod.name);
            const isBelowCost = settings.showPriceWarnings && prod.sellingPrice < (prod.supplierPrice || prod.costPrice);

            return (
              <div
                key={prod.id}
                className="bg-slate-900/90 rounded-2xl border border-slate-800 hover:border-amber-500/40 shadow-lg overflow-hidden flex flex-col justify-between transition"
              >
                <div>
                  <div className="relative h-36 bg-slate-950 border-b border-slate-800 overflow-hidden flex items-center justify-center">
                    <img src={imgSrc} alt={prod.name} className="w-full h-full object-cover" />
                    <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-950/85 text-amber-400 border border-amber-500/30">
                      {CATEGORY_LABELS[prod.category] || prod.category}
                    </span>
                    {prod.sku && (
                      <span className="absolute bottom-2 left-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950/85 text-slate-300 border border-slate-700">
                        {prod.sku}
                      </span>
                    )}
                    {isLow && (
                      <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded bg-red-600/90 text-white">
                        نقص (حد {prod.minLimit})
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
                    <h3 className="font-bold text-white text-sm leading-snug line-clamp-2">{prod.name}</h3>
                    <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
                      <span>
                        {prod.brand} • {prod.model}
                      </span>
                    </div>
                    {prod.specs && <p className="text-[11px] text-slate-400 line-clamp-2">{prod.specs}</p>}

                    <div className="bg-slate-950/70 rounded-xl p-2.5 border border-slate-800 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">التوريد:</span>
                        <span className="font-mono font-bold text-amber-400">
                          {formatMoney(prod.supplierPrice || prod.costPrice)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">سعر البيع:</span>
                        <span className="font-mono font-bold text-emerald-400">{formatMoney(prod.sellingPrice)}</span>
                      </div>
                      {isBelowCost && (
                        <div className="text-[10px] text-amber-400 flex items-center gap-1 pt-0.5">
                          <AlertTriangle className="w-3 h-3" /> البيع أقل من التوريد
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 space-y-2">
                  <div className="flex items-center justify-between bg-slate-950/60 px-2.5 py-1.5 rounded-xl border border-slate-800">
                    <span className="text-[11px] text-slate-400">المتوفر ({prod.unit}):</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateStock(prod.id, Math.max(0, prod.stockQty - 1))}
                        className="w-6 h-6 rounded-lg bg-slate-800 text-slate-300 hover:bg-red-500 hover:text-white font-bold text-xs flex items-center justify-center"
                      >
                        -
                      </button>
                      <span className={`text-xs font-mono font-bold ${isLow ? 'text-red-400' : 'text-white'}`}>
                        {prod.stockQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateStock(prod.id, prod.stockQty + 1)}
                        className="w-6 h-6 rounded-lg bg-slate-800 text-slate-300 hover:bg-emerald-500 hover:text-white font-bold text-xs flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSerialModalProduct(prod)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <Barcode className="w-3.5 h-3.5" />
                      السيريال ({prod.serialNumbers?.length || 0})
                    </button>
                    {onUpdateProduct && (
                      <button
                        type="button"
                        onClick={() => openEditModal(prod)}
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700"
                        title="تعديل الصنف والصورة والسعر"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                      </button>
                    )}
                    {onDeleteProduct &&
                      (deleteConfirmId === prod.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProduct(prod.id);
                            setDeleteConfirmId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold"
                        >
                          تأكيد الحذف
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(prod.id)}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20"
                          title="حذف الصنف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm text-slate-300">
              <thead className="text-xs text-slate-400 bg-slate-950/50 uppercase border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5">الصورة والصنف</th>
                  <th className="px-4 py-3.5">المورد وسعره</th>
                  <th className="px-4 py-3.5">سعر البيع</th>
                  <th className="px-4 py-3.5">الكمية</th>
                  <th className="px-4 py-3.5">سجل السيريال</th>
                  <th className="px-4 py-3.5 text-center">إدارة وتعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredProducts.map((prod) => {
                  const isLow = prod.stockQty <= prod.minLimit;
                  const imgSrc = prod.imageUrl || getCategoryFallbackImage(prod.category, prod.brand || prod.name);
                  return (
                    <tr key={prod.id} className="hover:bg-slate-800/40 transition">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={imgSrc}
                            alt={prod.name}
                            className="w-14 h-11 rounded-lg object-cover border border-slate-700 bg-slate-950 shrink-0"
                          />
                          <div>
                            <div className="font-bold text-white text-sm">{prod.name}</div>
                            <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5 flex-wrap">
                              <span>
                                {prod.brand} ({prod.model})
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]">
                                {CATEGORY_LABELS[prod.category] || prod.category}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-medium text-white flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-amber-400" />
                          {prod.supplierName || 'المورد العام'}
                        </div>
                        <div className="text-amber-400 font-bold font-mono mt-0.5">
                          التوريد: {formatMoney(prod.supplierPrice || prod.costPrice)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs font-mono font-bold text-emerald-400">
                        {formatMoney(prod.sellingPrice)}
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <span
                          className={`font-bold px-2.5 py-1 rounded-lg ${
                            isLow ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'text-white'
                          }`}
                        >
                          {prod.stockQty} {prod.unit}
                        </span>
                        {isLow && <span className="block text-[10px] text-red-400 mt-0.5">منخفض (حد: {prod.minLimit})</span>}
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <button
                          onClick={() => setSerialModalProduct(prod)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 font-medium flex items-center gap-1.5 transition"
                        >
                          <Barcode className="w-4 h-4" />
                          السيريال ({prod.serialNumbers?.length || 0})
                        </button>
                      </td>

                      <td className="px-4 py-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => onUpdateStock(prod.id, Math.max(0, prod.stockQty - 1))}
                            className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 hover:bg-red-500 hover:text-white font-bold transition flex items-center justify-center"
                          >
                            -
                          </button>
                          <button
                            onClick={() => onUpdateStock(prod.id, prod.stockQty + 1)}
                            className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 hover:bg-emerald-500 hover:text-white font-bold transition flex items-center justify-center"
                          >
                            +
                          </button>
                          {onUpdateProduct && (
                            <button
                              onClick={() => openEditModal(prod)}
                              className="p-1.5 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700"
                              title="تعديل الصنف"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteProduct && (
                            <button
                              onClick={() => onDeleteProduct(prod.id)}
                              className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20"
                              title="حذف الصنف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Serial Numbers Table Modal */}
      {serialModalProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="inventory-serial-management-section bg-slate-900 border border-amber-500/30 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">
                  سجل الأرقام التسلسلية الفردية (Serial Numbers Registry)
                </span>
                <h3 className="text-xl font-bold text-white">{serialModalProduct.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {serialModalProduct.brand} • المورد: {serialModalProduct.supplierName}
                </p>
              </div>
              <button
                onClick={() => setSerialModalProduct(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSerial} className="space-y-2 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={newSerialInput}
                  onChange={(e) => {
                    setNewSerialInput(e.target.value);
                    setSerialError(null);
                  }}
                  placeholder="أدخل رقم السيريال الجديد للقطعة..."
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4" /> إضافة سيريال
                </button>
              </div>
              {serialError && <p className="text-xs text-red-400 font-semibold">{serialError}</p>}
            </form>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Barcode className="w-4 h-4 text-amber-400" /> القطع المسجلة بالضمان (
                {serialModalProduct.serialNumbers?.length || 0} قطعة)
              </h4>

              <div className="bg-slate-950/80 rounded-xl border border-slate-800 overflow-hidden">
                <table className="w-full text-right text-xs text-slate-300">
                  <thead className="bg-slate-900 text-slate-400 uppercase">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">الرقم التسلسلي</th>
                      <th className="p-3">حالة الضمان</th>
                      <th className="p-3 text-center">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {serialModalProduct.serialNumbers && serialModalProduct.serialNumbers.length > 0 ? (
                      serialModalProduct.serialNumbers.map((sn, idx) => {
                        const matchedTicket = tickets.find(
                          (t) => t.serialNumber === sn || (t.productId === serialModalProduct.id && t.serialNumber === sn)
                        );
                        return (
                          <tr key={idx} className="hover:bg-slate-800/40">
                            <td className="p-3 text-slate-400 font-mono">{idx + 1}</td>
                            <td className="p-3 font-mono font-bold text-amber-400">
                              <div className="flex items-center gap-2">
                                <ShieldCheck className="w-4 h-4 text-emerald-400" /> {sn}
                              </div>
                              {matchedTicket && (
                                <div className="text-[10px] text-sky-300 font-sans mt-0.5">
                                  تذكرة صيانة: {matchedTicket.clientName} ({matchedTicket.date})
                                </div>
                              )}
                            </td>
                            <td className="p-3">
                              {matchedTicket?.warrantyEndDate ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-medium">
                                  ضمان حتى {matchedTicket.warrantyEndDate}
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] font-medium">
                                  نشط تحت الضمان
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveSerial(sn)}
                                className="px-2.5 py-1 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30 transition text-[11px] font-medium inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> حذف
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} className="text-center py-8 text-slate-400">
                          لا توجد أرقام تسلسلية مسجلة لهذا الصنف حتى الآن.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {projects.filter((p) => p.materials.some((m) => m.productId === serialModalProduct.id)).length > 0 && (
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 space-y-1.5">
                  <div className="text-xs font-bold text-amber-400">المشاريع التي استخدمت هذا الصنف:</div>
                  {projects
                    .filter((p) => p.materials.some((m) => m.productId === serialModalProduct.id))
                    .map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-[11px] text-slate-300">
                        <span>
                          {p.projectName} — <strong className="text-white">{p.clientName}</strong>
                        </span>
                        <span className="font-mono text-slate-400">{p.startDate}</span>
                      </div>
                    ))}
                </div>
              )}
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

      {/* Add / Edit Product Modal with Image Upload + Free AI Image Generation */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingProduct ? 'تعديل بيانات الصنف والصورة والسعر' : 'إضافة صنف جديد للمستودع'}
              </h3>
              <button onClick={() => setIsFormModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
              {/* Image Picker & Free AI Generator */}
              <div className="bg-slate-950/70 p-4 rounded-xl border border-slate-800 flex flex-col sm:flex-row gap-4 items-center">
                <div className="w-36 h-28 rounded-xl bg-slate-900 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                  {formState.imageUrl ? (
                    <img src={formState.imageUrl} alt="معاينة الصنف" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center text-slate-500 p-2 flex flex-col items-center gap-1">
                      <ImageIcon className="w-6 h-6" />
                      <span className="text-[10px]">معاينة الصورة</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5 border border-slate-700 transition"
                    >
                      <Upload className="w-3.5 h-3.5 text-amber-400" />
                      رفع صورة من الجهاز
                    </button>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadImage}
                      className="hidden"
                    />

                    <button
                      type="button"
                      disabled={isGeneratingAi}
                      onClick={handleGenerateAiImage}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 disabled:opacity-60 text-slate-950 font-bold flex items-center gap-1.5 transition"
                    >
                      {isGeneratingAi ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {isGeneratingAi ? 'جاري التوليد بالذكاء الاصطناعي...' : 'توليد صورة بالذكاء الاصطناعي (AI مجاني)'}
                    </button>
                  </div>

                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-slate-500 absolute right-3 top-2.5" />
                    <input
                      type="text"
                      value={formState.imageUrl}
                      onChange={(e) => setFormState({ ...formState, imageUrl: e.target.value })}
                      placeholder="أو الصق رابط صورة خارجي (https://...)"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pr-8 pl-3 py-2 text-white font-mono text-[11px] focus:outline-none"
                    />
                  </div>

                  {aiError && <p className="text-[11px] text-red-400 font-semibold">{aiError}</p>}
                  {aiSuccess && <p className="text-[11px] text-emerald-400 font-semibold">{aiSuccess}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-medium mb-1">اسم الصنف والمواصفات الرئيسية</label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                    placeholder="مثلاً: كابل شمسي DC أحمر 6 ملم"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رمز الصنف (SKU اختياري)</label>
                  <input
                    type="text"
                    value={formState.sku}
                    onChange={(e) => setFormState({ ...formState, sku: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                    placeholder="CBL-6MM-RD"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الفئة</label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value as Product['category'] })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="panels">ألواح شمسية</option>
                    <option value="inverters">عواكس (Inverters)</option>
                    <option value="batteries">بطاريات تخزين</option>
                    <option value="wind">طاقة الرياح</option>
                    <option value="breakers">قواطع وحماية</option>
                    <option value="cables">كابلات وموصلات</option>
                    <option value="mounting">هياكل تثبيت</option>
                    <option value="accessories">ملحقات وأدوات فحص</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">وحدة القياس</label>
                  <input
                    type="text"
                    required
                    value={formState.unit}
                    onChange={(e) => setFormState({ ...formState, unit: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                    placeholder="قطعة / متر / لفة"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الماركة</label>
                  <input
                    type="text"
                    required
                    value={formState.brand}
                    onChange={(e) => setFormState({ ...formState, brand: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الموديل</label>
                  <input
                    type="text"
                    required
                    value={formState.model}
                    onChange={(e) => setFormState({ ...formState, model: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">المواصفات الفنية المختصرة</label>
                <input
                  type="text"
                  value={formState.specs}
                  onChange={(e) => setFormState({ ...formState, specs: e.target.value })}
                  placeholder="مثال: نحاس نقي 100% مقصدر يتحمل حتى 1500V DC"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                />
              </div>

              {/* Supplier & Uncapped Pricing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المورد الرئيسي</label>
                  <input
                    type="text"
                    list="inventory-suppliers-list"
                    required
                    value={formState.supplierName}
                    onChange={(e) => setFormState({ ...formState, supplierName: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none"
                  />
                  <datalist id="inventory-suppliers-list">
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    سعر الشراء/التوريد ({currencySymbol}) — إدخال حر
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formState.supplierPriceDisplay}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        supplierPriceDisplay: Number(e.target.value),
                        costPriceDisplay: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    سعر البيع ({currencySymbol}) — إدخال حر
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formState.sellingPriceDisplay}
                    onChange={(e) => setFormState({ ...formState, sellingPriceDisplay: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الكمية بالمستودع</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formState.stockQty}
                    onChange={(e) => setFormState({ ...formState, stockQty: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">حد التنبيه للنقص</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formState.minLimit}
                    onChange={(e) => setFormState({ ...formState, minLimit: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                  />
                </div>
              </div>

              {formPriceWarnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 space-y-1">
                  {formPriceWarnings.map((w, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  {editingProduct ? 'حفظ التعديلات' : 'حفظ الصنف بالمستودع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
