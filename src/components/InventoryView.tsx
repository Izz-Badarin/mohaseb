import React, { useEffect, useMemo, useState } from 'react';
import {
  MaintenanceTicket,
  Product,
  ProductConnectionType,
  ProductStockAvailability,
  Project,
  SavedContract,
  Supplier,
} from '../types';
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
  Globe,
  LayoutGrid,
  List,
  Loader2,
  CheckCircle2,
  SlidersHorizontal,
  Star,
  Eye,
} from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';
import { getCategoryFallbackImage } from '../utils/productThumbnails';
import { isSvgFallbackImage } from '../utils/imageCompress';
import { autoFetchBestProductImage, ProductImageManager } from './ProductImageManager';
import {
  computeReservedQtyByProductId,
  getProductAvailability,
} from '../services/inventoryReservation';

interface InventoryViewProps {
  products: Product[];
  suppliers?: Supplier[];
  projects?: Project[];
  tickets?: MaintenanceTicket[];
  savedContracts?: SavedContract[];
  reservedByProductId?: Record<string, number>;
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

const CONNECTION_TYPE_OPTIONS: Array<{ id: 'all' | ProductConnectionType; label: string }> = [
  { id: 'all', label: 'جميع الأنظمة' },
  { id: 'أون-جريد', label: 'أون-جريد (On-Grid)' },
  { id: 'أوف-جريد', label: 'أوف-جريد (Off-Grid)' },
  { id: 'هجين', label: 'هجين (Hybrid)' },
];

const STOCK_AVAILABILITY_OPTIONS: ProductStockAvailability[] = [
  'متوفر',
  'غير متوفر',
  'طلب مسبق',
];

function resolveConnectionType(prod: Pick<Product, 'connectionType'>): ProductConnectionType {
  return prod.connectionType || 'هجين';
}

function resolveStockAvailability(
  prod: Pick<Product, 'stockAvailability' | 'stockQty'>
): ProductStockAvailability {
  if (prod.stockAvailability) return prod.stockAvailability;
  return prod.stockQty > 0 ? 'متوفر' : 'غير متوفر';
}

function getStockAvailabilityBadgeClass(status: ProductStockAvailability): string {
  if (status === 'متوفر') {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  }
  if (status === 'طلب مسبق') {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
  }
  return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
}

function getConnectionTypeBadgeClass(type: ProductConnectionType): string {
  if (type === 'أون-جريد') {
    return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
  }
  if (type === 'أوف-جريد') {
    return 'bg-orange-500/15 text-orange-300 border-orange-500/35';
  }
  return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  suppliers = [],
  projects = [],
  tickets = [],
  savedContracts = [],
  reservedByProductId,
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
  const [selectedConnectionType, setSelectedConnectionType] = useState<'all' | ProductConnectionType>('all');
  const [onlyLowStock, setOnlyLowStock] = useState<boolean>(Boolean(initialOnlyLowStock));
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [stockTierFilter, setStockTierFilter] = useState<'all' | 'high' | 'low' | 'zero'>('all');
  const [priceMin, setPriceMin] = useState<string>('');
  const [priceMax, setPriceMax] = useState<string>('');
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
  const [detailsModalProduct, setDetailsModalProduct] = useState<Product | null>(null);

  const [serialModalProduct, setSerialModalProduct] = useState<Product | null>(null);
  const [newSerialInput, setNewSerialInput] = useState('');
  const [serialError, setSerialError] = useState<string | null>(null);

  const [bulkFetchStatus, setBulkFetchStatus] = useState<{
    running: boolean;
    done: number;
    total: number;
    message?: string;
  }>({ running: false, done: 0, total: 0 });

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
    connectionType: 'هجين' as ProductConnectionType,
    stockAvailability: 'متوفر' as ProductStockAvailability,
    isPopular: false,
    imageUrl: '',
    thumbnailUrl: '' as string | undefined,
    galleryImages: [] as string[],
  });

  const effectiveReserved = useMemo(() => {
    if (reservedByProductId) return reservedByProductId;
    return computeReservedQtyByProductId(savedContracts, projects, [], products);
  }, [reservedByProductId, savedContracts, projects, products]);

  const brandChips = useMemo(() => {
    const preferred = ['Jinko', 'Deye', 'Dyness', 'Pylontech'];
    const found = new Set<string>();
    products.forEach((p) => {
      if (p.brand?.trim()) found.add(p.brand.trim());
    });
    const sorted = Array.from(found).sort((a, b) => {
      const ia = preferred.findIndex((x) => x.toLowerCase() === a.toLowerCase());
      const ib = preferred.findIndex((x) => x.toLowerCase() === b.toLowerCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return sorted.slice(0, 12);
  }, [products]);

  const popularProducts = useMemo(() => {
    const starred = products.filter((p) => p.isPopular);
    if (starred.length > 0) return starred;
    return products.slice(0, 4);
  }, [products]);

  const categories = [
    { id: 'all', label: 'الكل' },
    { id: 'panels', label: '☀️ الألواح' },
    { id: 'inverters', label: '⚡ الانفيرترات' },
    { id: 'batteries', label: '🔋 البطاريات' },
    { id: 'breakers', label: '🛡️ الحمايات' },
    { id: 'mounting', label: '🔩 الهياكل' },
    { id: 'cables', label: '🔌 الكوابل' },
    { id: 'other', label: '📦 أخرى' },
  ];

  const filteredProducts = products.filter((p) => {
    const tokens = searchTerm.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const haystack = `${p.name} ${p.brand} ${p.model} ${p.sku || ''} ${p.specs || ''} ${p.supplierName}`.toLowerCase();
    const matchesSearch = tokens.length === 0 || tokens.every((tk) => haystack.includes(tk));
    const matchesCat =
      selectedCategory === 'all' ||
      (selectedCategory === 'other'
        ? p.category === 'wind' || p.category === 'accessories'
        : p.category === selectedCategory);
    const matchesConnection =
      selectedConnectionType === 'all' || resolveConnectionType(p) === selectedConnectionType;
    const matchesBrand =
      selectedBrand === 'all' || p.brand.trim().toLowerCase() === selectedBrand.trim().toLowerCase();
    const avail = getProductAvailability(p, effectiveReserved);
    const matchesLow = !onlyLowStock || avail.availableQty <= p.minLimit;
    const matchesTier =
      stockTierFilter === 'all' ||
      (stockTierFilter === 'high' && avail.availableQty > 20) ||
      (stockTierFilter === 'low' && avail.availableQty >= 1 && avail.availableQty <= 20) ||
      (stockTierFilter === 'zero' && avail.availableQty === 0);
    const displaySell = convertFromIls(p.sellingPrice);
    const minP = priceMin.trim() !== '' ? Number(priceMin) : null;
    const maxP = priceMax.trim() !== '' ? Number(priceMax) : null;
    const matchesPrice =
      (minP === null || Number.isNaN(minP) || displaySell >= minP) &&
      (maxP === null || Number.isNaN(maxP) || displaySell <= maxP);

    return (
      matchesSearch &&
      matchesCat &&
      matchesConnection &&
      matchesBrand &&
      matchesLow &&
      matchesTier &&
      matchesPrice
    );
  });

  const totalInventoryCostValue = products.reduce(
    (sum, p) => sum + (p.supplierPrice || p.costPrice) * Math.max(0, p.stockQty),
    0
  );
  const lowStockCount = products.filter((p) => p.stockQty <= p.minLimit).length;

  const missingImagesList = products.filter(
    (p) => !p.imageUrl || isSvgFallbackImage(p.imageUrl)
  );

  const openAddModal = () => {
    setEditingProduct(null);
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
      connectionType: 'هجين',
      stockAvailability: 'متوفر',
      isPopular: false,
      imageUrl: '',
      thumbnailUrl: undefined,
      galleryImages: [],
    });
    setIsFormModalOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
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
      connectionType: resolveConnectionType(prod),
      stockAvailability: resolveStockAvailability(prod),
      isPopular: Boolean(prod.isPopular),
      imageUrl: prod.imageUrl || '',
      thumbnailUrl: prod.thumbnailUrl,
      galleryImages: Array.isArray(prod.galleryImages) ? prod.galleryImages : [],
    });
    setIsFormModalOpen(true);
  };

  const handleBulkAutoFetchImages = async () => {
    if (!onUpdateProduct || bulkFetchStatus.running) return;
    const targets = missingImagesList.slice(0, 20);
    if (targets.length === 0) {
      setBulkFetchStatus({
        running: false,
        done: 0,
        total: 0,
        message: 'جميع المنتجات تمتلك صوراً مخصصة بالفعل.',
      });
      return;
    }

    setBulkFetchStatus({ running: true, done: 0, total: targets.length });
    let matchedCount = 0;

    for (let i = 0; i < targets.length; i += 1) {
      const prod = targets[i];
      const fetched = await autoFetchBestProductImage({
        name: prod.name,
        brand: prod.brand,
        model: prod.model,
        category: prod.category,
      });
      if (fetched.matchedOnline) {
        matchedCount += 1;
        const existingGallery = Array.isArray(prod.galleryImages)
          ? prod.galleryImages.filter((g) => !isSvgFallbackImage(g))
          : [];
        onUpdateProduct({
          ...prod,
          imageUrl: fetched.imageUrl,
          thumbnailUrl: fetched.thumbnailUrl,
          galleryImages: Array.from(new Set([fetched.imageUrl, ...existingGallery])).slice(0, 6),
        });
      }
      setBulkFetchStatus({ running: true, done: i + 1, total: targets.length });
    }

    setBulkFetchStatus({
      running: false,
      done: targets.length,
      total: targets.length,
      message:
        matchedCount > 0
          ? `تم جلب وتحديث صور حقيقية لـ ${matchedCount} منتج تلقائياً من الإنترنت.`
          : 'لم تُعثر نتائج إنترنت جديدة؛ تبقى الصور الافتراضية الاحترافية للفئة فعّالة ويمكنك التوليد بالذكاء.',
    });
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const supplierPriceIls = convertToIls(Number(formState.supplierPriceDisplay));
    const costPriceIls = convertToIls(Number(formState.costPriceDisplay)) || supplierPriceIls;
    const sellingPriceIls = convertToIls(Number(formState.sellingPriceDisplay));
    const hasCustomPhoto = Boolean(formState.imageUrl.trim() && !isSvgFallbackImage(formState.imageUrl.trim()));
    const resolvedImg =
      formState.imageUrl.trim() ||
      getCategoryFallbackImage(formState.category, formState.brand || formState.name);
    const cleanGallery = Array.isArray(formState.galleryImages)
      ? formState.galleryImages.filter((g) => Boolean(g) && !isSvgFallbackImage(g)).slice(0, 6)
      : [];

    let savedProduct: Product;
    if (editingProduct && onUpdateProduct) {
      savedProduct = {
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
        connectionType: formState.connectionType,
        stockAvailability: formState.stockAvailability,
        isPopular: formState.isPopular,
        imageUrl: resolvedImg,
        thumbnailUrl: formState.thumbnailUrl || undefined,
        galleryImages: cleanGallery,
      };
      onUpdateProduct(savedProduct);
    } else {
      savedProduct = {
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
        connectionType: formState.connectionType,
        stockAvailability: formState.stockAvailability,
        isPopular: formState.isPopular,
        imageUrl: resolvedImg,
        thumbnailUrl: formState.thumbnailUrl || undefined,
        galleryImages: cleanGallery,
      };
      onAddProduct(savedProduct);
    }
    setIsFormModalOpen(false);

    if (!hasCustomPhoto && onUpdateProduct) {
      void autoFetchBestProductImage({
        name: savedProduct.name,
        brand: savedProduct.brand,
        model: savedProduct.model,
        category: savedProduct.category,
      }).then((fetched) => {
        if (!fetched.matchedOnline) return;
        const nextGallery = Array.from(new Set([fetched.imageUrl, ...cleanGallery])).slice(0, 6);
        onUpdateProduct({
          ...savedProduct,
          imageUrl: fetched.imageUrl,
          thumbnailUrl: fetched.thumbnailUrl,
          galleryImages: nextGallery,
        });
      });
    }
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
          {onUpdateProduct && missingImagesList.length > 0 && (
            <button
              type="button"
              disabled={bulkFetchStatus.running}
              onClick={handleBulkAutoFetchImages}
              className="px-3.5 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-bold text-xs transition flex items-center gap-1.5 disabled:opacity-60"
            >
              {bulkFetchStatus.running ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Globe className="w-4 h-4" />
              )}
              {bulkFetchStatus.running
                ? `جاري جلب الصور (${bulkFetchStatus.done}/${bulkFetchStatus.total})...`
                : `جلب صور تلقائية (${missingImagesList.length})`}
            </button>
          )}
          <button
            onClick={openAddModal}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            إضافة صنف جديد
          </button>
        </div>
      </div>

      {bulkFetchStatus.message && (
        <div className="bg-sky-500/10 border border-sky-500/35 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-sky-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{bulkFetchStatus.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBulkFetchStatus((s) => ({ ...s, message: undefined }))}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters, Search, Category Tabs, Expandable Filter Drawer & Popular Strip */}
      <div className="flex flex-col gap-3 bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute right-3.5 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="🔍 ابحث بالاسم أو الموديل أو القدرة..."
              className="w-full bg-slate-950 text-white text-xs rounded-xl pr-10 pl-4 py-2 border border-slate-700 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                filtersOpen || selectedBrand !== 'all' || stockTierFilter !== 'all' || priceMin || priceMax || selectedConnectionType !== 'all'
                  ? 'bg-sky-500/20 border-sky-500/45 text-sky-300'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>⚙️ فلاتر</span>
            </button>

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

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800/80">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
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

        {/* Expandable Filter Panel */}
        {filtersOpen && (
          <div className="pt-3 border-t border-slate-800 space-y-3 text-xs bg-slate-950/50 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-400">الماركة (Brand):</span>
              <button
                type="button"
                onClick={() => setSelectedBrand('all')}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                  selectedBrand === 'all'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                الكل
              </button>
              {brandChips.map((br) => (
                <button
                  key={br}
                  type="button"
                  onClick={() => setSelectedBrand(br)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                    selectedBrand.toLowerCase() === br.toLowerCase()
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  {br}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">حالة المخزون المتاح للبيع:</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all' as const, label: 'الكل' },
                    { id: 'high' as const, label: 'متوفر (>20)' },
                    { id: 'low' as const, label: 'منخفض (1-20)' },
                    { id: 'zero' as const, label: 'نفذ (0)' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStockTierFilter(st.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                        stockTierFilter === st.id
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">نوع النظام:</label>
                <div className="flex flex-wrap gap-1.5">
                  {CONNECTION_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedConnectionType(opt.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                        selectedConnectionType === opt.id
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  نطاق سعر البيع ({currencySymbol}):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    placeholder="من"
                    value={priceMin}
                    onChange={(e) => setPriceMin(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono"
                  />
                  <span className="text-slate-500">—</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="إلى"
                    value={priceMax}
                    onChange={(e) => setPriceMax(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Popular Products Strip */}
      {popularProducts.length > 0 && (
        <div className="bg-amber-500/5 border border-amber-500/25 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-black text-amber-300 flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              ⭐ الأكثر استخداماً
            </span>
            <span className="text-[11px] text-slate-400">اضغط على أي صنف لاستعراض تفاصيله وحجوزاته</span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {popularProducts.map((pop) => {
              const av = getProductAvailability(pop, effectiveReserved);
              return (
                <button
                  key={`inv-pop-${pop.id}`}
                  type="button"
                  onClick={() => setDetailsModalProduct(pop)}
                  className="shrink-0 min-w-[200px] max-w-[230px] text-right p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/45 transition space-y-1"
                >
                  <div className="font-bold text-white text-xs truncate">{pop.name}</div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatMoney(pop.sellingPrice)}
                    </span>
                    <span className={`font-mono tabular-nums ${av.availableQty === 0 ? 'text-rose-400' : 'text-slate-300'}`}>
                      متاح: {av.availableQty}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {onlyLowStock && (
        <div className="bg-red-500/10 border border-red-500/35 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-red-300">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              يتم الآن عرض أصناف المخزون الحرجة فقط (المتاح أقل من أو يساوي حد التنبيه: {filteredProducts.length} صنف)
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
            const avail = getProductAvailability(prod, effectiveReserved);
            const isLow = avail.availableQty <= prod.minLimit;
            const fallbackThumb = getCategoryFallbackImage(prod.category, prod.brand || prod.name);
            const imgSrc = prod.thumbnailUrl || prod.imageUrl || fallbackThumb;
            const galleryCount = Array.isArray(prod.galleryImages) ? prod.galleryImages.length : 0;
            const isBelowCost = settings.showPriceWarnings && prod.sellingPrice < (prod.supplierPrice || prod.costPrice);

            return (
              <div
                key={prod.id}
                className="bg-slate-900/90 rounded-2xl border border-slate-800 hover:border-amber-500/40 shadow-lg overflow-hidden flex flex-col justify-between transition"
              >
                <div>
                  <div className="relative h-36 bg-slate-950 border-b border-slate-800 overflow-hidden flex items-center justify-center">
                    <img
                      src={imgSrc}
                      alt={prod.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (e.currentTarget.src !== fallbackThumb) e.currentTarget.src = fallbackThumb;
                      }}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-950/85 text-amber-400 border border-amber-500/30">
                      {CATEGORY_LABELS[prod.category] || prod.category}
                    </span>
                    {onUpdateProduct && (
                      <button
                        type="button"
                        onClick={() => onUpdateProduct({ ...prod, isPopular: !prod.isPopular })}
                        title={prod.isPopular ? 'إزالة من الأكثر استخداماً' : 'تثبيت في الأكثر استخداماً'}
                        className={`absolute top-2 left-2 p-1.5 rounded-lg bg-slate-950/85 border transition ${
                          prod.isPopular
                            ? 'border-amber-400 text-amber-400'
                            : 'border-slate-700 text-slate-400 hover:text-amber-300'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${prod.isPopular ? 'fill-amber-400' : ''}`} />
                      </button>
                    )}
                    {galleryCount > 1 && (
                      <span className="absolute bottom-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-950/85 text-sky-300 border border-sky-500/35">
                        +{galleryCount} صور
                      </span>
                    )}
                    {prod.sku && (
                      <span className="absolute bottom-2 left-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950/85 text-slate-300 border border-slate-700">
                        {prod.sku}
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getConnectionTypeBadgeClass(
                          resolveConnectionType(prod)
                        )}`}
                      >
                        {resolveConnectionType(prod)}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${avail.badgeClass}`}>
                        {avail.badgeText}
                      </span>
                    </div>
                    <h3 className="font-bold text-white text-sm leading-snug line-clamp-2">{prod.name}</h3>
                    <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
                      <span>
                        {prod.brand} • {prod.model}
                      </span>
                    </div>
                    {prod.specs && <p className="text-[11px] text-slate-400 line-clamp-2">{prod.specs}</p>}

                    {/* Warehouse Stock / Reserved / Available Breakdown */}
                    <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] bg-slate-950/80 rounded-xl p-2 border border-slate-800">
                      <div>
                        <span className="text-slate-400 block">بالمستودع</span>
                        <strong className="font-mono text-white text-xs tabular-nums">{avail.stockQty}</strong>
                      </div>
                      <div>
                        <span className="text-amber-300 block">محجوز للعقود</span>
                        <strong className="font-mono text-amber-400 text-xs tabular-nums">{avail.reservedQty}</strong>
                      </div>
                      <div>
                        <span className="text-emerald-300 block">المتاح للبيع</span>
                        <strong
                          className={`font-mono text-xs tabular-nums ${
                            isLow ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {avail.availableQty}
                        </strong>
                      </div>
                    </div>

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
                    <span className="text-[11px] text-slate-400">رصيد المستودع ({prod.unit}):</span>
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
                      onClick={() => setDetailsModalProduct(prod)}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 hover:bg-sky-500/25 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      تفاصيل
                    </button>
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
                  <th className="px-4 py-3.5">نوع النظام والتوفر</th>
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
                  const fallbackThumb = getCategoryFallbackImage(prod.category, prod.brand || prod.name);
                  const imgSrc = prod.thumbnailUrl || prod.imageUrl || fallbackThumb;
                  const connType = resolveConnectionType(prod);
                  const availability = resolveStockAvailability(prod);
                  return (
                    <tr key={prod.id} className="hover:bg-slate-800/40 transition">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={imgSrc}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              if (e.currentTarget.src !== fallbackThumb) e.currentTarget.src = fallbackThumb;
                            }}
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
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md border font-bold text-[11px] whitespace-nowrap ${getConnectionTypeBadgeClass(
                              connType
                            )}`}
                          >
                            {connType}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border font-bold text-[11px] whitespace-nowrap ${getStockAvailabilityBadgeClass(
                              availability
                            )}`}
                          >
                            {availability}
                          </span>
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
                          {onDeleteProduct &&
                            (deleteConfirmId === prod.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteProduct(prod.id);
                                    setDeleteConfirmId(null);
                                  }}
                                  className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold"
                                >
                                  تأكيد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(null)}
                                  className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[10px]"
                                >
                                  إلغاء
                                </button>
                              </div>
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
              {/* Multi-Source Image & Gallery Manager */}
              <ProductImageManager
                name={formState.name}
                category={formState.category}
                brand={formState.brand}
                model={formState.model}
                specs={formState.specs}
                imageUrl={formState.imageUrl}
                thumbnailUrl={formState.thumbnailUrl}
                galleryImages={formState.galleryImages}
                onChange={({ imageUrl, thumbnailUrl, galleryImages }) =>
                  setFormState((prev) => ({
                    ...prev,
                    imageUrl,
                    thumbnailUrl,
                    galleryImages,
                  }))
                }
                onSuggestedSpecs={(suggested) =>
                  setFormState((prev) => ({
                    ...prev,
                    specs: prev.specs.trim() ? prev.specs : suggested,
                  }))
                }
              />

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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">تصنيف نوع النظام (Connection Type)</label>
                  <select
                    value={formState.connectionType}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        connectionType: e.target.value as ProductConnectionType,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="أون-جريد">أون-جريد (On-Grid)</option>
                    <option value="أوف-جريد">أوف-جريد (Off-Grid)</option>
                    <option value="هجين">هجين (Hybrid)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">حالة التوفر في المخزون (Availability)</label>
                  <select
                    value={formState.stockAvailability}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        stockAvailability: e.target.value as ProductStockAvailability,
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  >
                    {STOCK_AVAILABILITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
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

              <label className="flex items-center gap-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.isPopular}
                  onChange={(e) => setFormState({ ...formState, isPopular: e.target.checked })}
                  className="accent-amber-500 w-4 h-4"
                />
                <span className="text-xs font-bold text-amber-200">
                  ⭐ تمييز هذا الصنف ضمن «الأكثر استخداماً» للاختيار السريع في العروض والعقود
                </span>
              </label>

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

      {/* Product Details Modal */}
      {detailsModalProduct && (() => {
        const dAvail = getProductAvailability(detailsModalProduct, effectiveReserved);
        const fallbackThumb = getCategoryFallbackImage(
          detailsModalProduct.category,
          detailsModalProduct.brand || detailsModalProduct.name
        );
        const imgSrc = detailsModalProduct.thumbnailUrl || detailsModalProduct.imageUrl || fallbackThumb;

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setDetailsModalProduct(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-amber-500/35 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden"
            >
              <div className="relative h-52 bg-slate-950 border-b border-slate-800 flex items-center justify-center">
                <img
                  src={imgSrc}
                  alt={detailsModalProduct.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== fallbackThumb) e.currentTarget.src = fallbackThumb;
                  }}
                  className="w-full h-full object-contain p-2"
                />
                <button
                  type="button"
                  onClick={() => setDetailsModalProduct(null)}
                  className="absolute top-3 left-3 p-2 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-300 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-black text-white">{detailsModalProduct.name}</h3>
                    <p className="text-slate-400 mt-0.5">
                      {detailsModalProduct.brand} {detailsModalProduct.model ? `• ${detailsModalProduct.model}` : ''}
                      {detailsModalProduct.sku ? ` • SKU: ${detailsModalProduct.sku}` : ''}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-md border font-bold text-[11px] ${dAvail.badgeClass}`}>
                    {dAvail.badgeText}
                  </span>
                </div>

                {detailsModalProduct.specs && (
                  <p className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-slate-300 leading-relaxed">
                    {detailsModalProduct.specs}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                  <div>
                    <span className="text-slate-400 block">الكمية بالمستودع</span>
                    <strong className="font-mono text-white text-base tabular-nums">{dAvail.stockQty}</strong>
                  </div>
                  <div>
                    <span className="text-amber-300 block">محجوز للعقود</span>
                    <strong className="font-mono text-amber-400 text-base tabular-nums">{dAvail.reservedQty}</strong>
                  </div>
                  <div>
                    <span className="text-emerald-300 block">المتاح للبيع</span>
                    <strong className="font-mono text-emerald-400 text-base tabular-nums">{dAvail.availableQty}</strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <div>
                    <span className="text-slate-400 block">سعر التوريد / الشراء</span>
                    <strong className="font-mono text-amber-400 text-sm">
                      {formatMoney(detailsModalProduct.supplierPrice || detailsModalProduct.costPrice)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">سعر البيع المعتمد</span>
                    <strong className="font-mono text-emerald-400 text-sm">
                      {formatMoney(detailsModalProduct.sellingPrice)}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailsModalProduct;
                      setDetailsModalProduct(null);
                      setSerialModalProduct(target);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold flex items-center gap-1.5"
                  >
                    <Barcode className="w-4 h-4" />
                    <span>سجل السيريال ({detailsModalProduct.serialNumbers?.length || 0})</span>
                  </button>
                  {onUpdateProduct && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailsModalProduct;
                        setDetailsModalProduct(null);
                        openEditModal(target);
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-1.5"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>تعديل الصنف</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
