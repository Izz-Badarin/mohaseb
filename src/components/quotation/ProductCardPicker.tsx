import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Cable,
  Cpu,
  GripVertical,
  Package,
  Plus,
  Search,
  Shield,
  Star,
  Sun,
  Wrench,
} from 'lucide-react';
import { Product } from '../../types';
import { getCategoryFallbackImage } from '../../utils/productThumbnails';
import { getProductAvailability } from '../../services/inventoryReservation';
import { QuantityDialog } from './QuantityDialog';

export type PickerCategoryFilter =
  | 'all'
  | 'panels'
  | 'inverters'
  | 'batteries'
  | 'mounting'
  | 'protection'
  | 'cables'
  | 'other';

interface ProductCardPickerProps {
  products: Product[];
  reservedByProductId?: Record<string, number>;
  selectedQtyByProductId?: Record<string, number>;
  formatMoney: (ils: number) => string;
  showCostPrice?: boolean;
  enforceStockLimit?: boolean;
  maxCardsHeightClass?: string;
  onAddProduct: (product: Product, qty: number) => void;
}

const CATEGORY_PILLS: Array<{
  id: PickerCategoryFilter;
  label: string;
  emoji: string;
}> = [
  { id: 'all', label: 'الكل', emoji: '' },
  { id: 'panels', label: 'ألواح', emoji: '☀️' },
  { id: 'inverters', label: 'انفيرترات', emoji: '⚡' },
  { id: 'batteries', label: 'بطاريات', emoji: '🔋' },
  { id: 'mounting', label: 'هياكل', emoji: '🔩' },
  { id: 'protection', label: 'حمايات', emoji: '🛡️' },
  { id: 'cables', label: 'كوابل', emoji: '🔌' },
  { id: 'other', label: 'أخرى', emoji: '📦' },
];

function mapProductToPickerCat(cat: Product['category']): PickerCategoryFilter {
  if (cat === 'panels') return 'panels';
  if (cat === 'inverters') return 'inverters';
  if (cat === 'batteries') return 'batteries';
  if (cat === 'mounting') return 'mounting';
  if (cat === 'breakers') return 'protection';
  if (cat === 'cables') return 'cables';
  return 'other';
}

function getCategoryIcon(cat: Product['category']) {
  if (cat === 'panels') return Sun;
  if (cat === 'inverters') return Cpu;
  if (cat === 'batteries') return BatteryCharging;
  if (cat === 'breakers') return Shield;
  if (cat === 'cables') return Cable;
  if (cat === 'mounting') return Wrench;
  return Package;
}

export const ProductCardPicker: React.FC<ProductCardPickerProps> = ({
  products,
  reservedByProductId = {},
  selectedQtyByProductId = {},
  formatMoney,
  showCostPrice = true,
  enforceStockLimit = true,
  maxCardsHeightClass = 'max-h-[420px]',
  onAddProduct,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<PickerCategoryFilter>('all');
  const [showInactive, setShowInactive] = useState(false);
  const [qtyTargetProduct, setQtyTargetProduct] = useState<Product | null>(null);

  const popularProducts = useMemo(() => {
    const activeOnly = products.filter((p) => p.active !== false);
    const flagged = activeOnly.filter((p) => p.isPopular);
    if (flagged.length > 0) return flagged.slice(0, 6);
    const priorityOrder: Product['category'][] = ['panels', 'inverters', 'batteries'];
    return [...activeOnly]
      .sort((a, b) => {
        const ai = priorityOrder.indexOf(a.category);
        const bi = priorityOrder.indexOf(b.category);
        return (ai === -1 ? 9 : ai) - (bi === -1 ? 9 : bi);
      })
      .slice(0, 4);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const tokens = searchTerm
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return products.filter((p) => {
      if (!showInactive && p.active === false) {
        return false;
      }
      if (categoryFilter !== 'all' && mapProductToPickerCat(p.category) !== categoryFilter) {
        return false;
      }
      if (tokens.length === 0) return true;
      const haystack = `${p.name} ${p.nameEn || ''} ${p.brand || ''} ${p.model || ''} ${p.sku || ''} ${p.barcode || ''} ${p.subcategory || ''} ${p.specs || ''} ${p.category}`.toLowerCase();
      return tokens.every((tk) => haystack.includes(tk));
    });
  }, [products, categoryFilter, searchTerm, showInactive]);

  return (
    <div className="space-y-3">
      {/* Search Bar & Inactive Toggle */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="🔍 البحث بالاسم، الإنجليزية، رمز SKU، الباركود، الفئة أو القدرة..."
            className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:outline-none"
          />
        </div>
        <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300 cursor-pointer shrink-0 select-none">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="accent-amber-500 w-3.5 h-3.5"
          />
          <span>عرض غير النشطة</span>
        </label>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_PILLS.map((pill) => {
          const active = categoryFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCategoryFilter(pill.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition whitespace-nowrap flex items-center gap-1 ${
                active
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                  : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
              }`}
            >
              {pill.emoji && <span>{pill.emoji}</span>}
              <span>{pill.label}</span>
            </button>
          );
        })}
      </div>

      {/* Pinned Popular Products Strip */}
      {categoryFilter === 'all' && !searchTerm.trim() && popularProducts.length > 0 && (
        <div className="bg-amber-500/5 border border-amber-500/25 rounded-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
            <span className="flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              الأكثر استخداماً (إضافة سريعة)
            </span>
            <span className="text-[10px] text-slate-400 font-normal">اسحب البطاقة أو اضغط إضافة</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {popularProducts.map((prod) => {
              const avail = getProductAvailability(prod, reservedByProductId);
              const existingQty = selectedQtyByProductId[prod.id] || 0;
              const remainingAddable = Math.max(0, avail.availableQty - existingQty);
              const disabled = enforceStockLimit && remainingAddable <= 0;
              return (
                <button
                  key={`pop-${prod.id}`}
                  type="button"
                  disabled={disabled}
                  draggable={!disabled}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-rawafid-product', prod.id);
                    e.dataTransfer.setData('text/plain', prod.id);
                  }}
                  onClick={() => setQtyTargetProduct(prod)}
                  className="shrink-0 min-w-[165px] max-w-[190px] text-right p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/45 transition disabled:opacity-45 flex flex-col justify-between gap-1"
                >
                  <div className="font-bold text-white text-[11px] truncate">{prod.name}</div>
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatMoney(prod.sellingPrice)}
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        remainingAddable === 0 ? 'text-rose-400' : 'text-slate-300'
                      }`}
                    >
                      متاح: {avail.availableQty}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Visual Cards Grid (single column on mobile, 2 cols on sm+) */}
      <div className={`${maxCardsHeightClass} overflow-y-auto pr-0.5`}>
        {filteredProducts.length === 0 ? (
          <div className="text-center py-8 px-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
            لا توجد منتجات مطابقة للبحث أو التصنيف المختار.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredProducts.map((prod) => {
              const avail = getProductAvailability(prod, reservedByProductId);
              const existingQty = selectedQtyByProductId[prod.id] || 0;
              const remainingAddable = Math.max(0, avail.availableQty - existingQty);
              const disabled = enforceStockLimit && remainingAddable <= 0;
              const CatIcon = getCategoryIcon(prod.category);
              const fallbackThumb = getCategoryFallbackImage(prod.category, prod.brand || prod.name);
              const imgSrc = prod.thumbnailUrl || prod.imageUrl || fallbackThumb;

              return (
                <div
                  key={prod.id}
                  draggable={!disabled}
                  onDragStart={(e) => {
                    if (disabled) return;
                    e.dataTransfer.setData('application/x-rawafid-product', prod.id);
                    e.dataTransfer.setData('text/plain', prod.id);
                  }}
                  className={`rounded-xl border bg-slate-950/85 p-3 flex flex-col justify-between gap-2.5 transition ${
                    disabled
                      ? 'border-rose-500/25 opacity-65'
                      : 'border-slate-800 hover:border-amber-500/50 cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-slate-800 bg-slate-900 shrink-0">
                      <img
                        src={imgSrc}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (e.currentTarget.src !== fallbackThumb) e.currentTarget.src = fallbackThumb;
                        }}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-0.5 left-0.5 p-0.5 rounded bg-slate-950/85 text-amber-400">
                        <CatIcon className="w-2.5 h-2.5" />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1">
                        <h4 className="font-bold text-white text-xs leading-snug line-clamp-2">
                          {prod.name}
                        </h4>
                        <GripVertical className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {prod.brand} {prod.model ? `• ${prod.model}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Stock & Price strip */}
                  <div className="flex items-center justify-between gap-2 text-[11px] bg-slate-900/90 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-slate-400">
                        المتاح: <strong className="font-mono text-white tabular-nums">{avail.availableQty}</strong>
                        {avail.reservedQty > 0 && (
                          <span className="text-amber-400 font-mono mr-1">({avail.reservedQty} محجوز)</span>
                        )}
                      </span>
                      <span
                        className={`inline-block w-fit mt-0.5 px-1.5 py-0.5 rounded border text-[9px] font-bold ${avail.badgeClass}`}
                      >
                        {avail.badgeText}
                      </span>
                    </div>

                    <div className="text-left">
                      <div className="font-mono font-black text-emerald-400 text-xs tabular-nums">
                        {formatMoney(prod.sellingPrice)}
                      </div>
                      {showCostPrice && (
                        <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                          شراء: {formatMoney(prod.costPrice || prod.supplierPrice)}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setQtyTargetProduct(prod)}
                    className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1 transition whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{disabled ? 'نفذ من المخزون' : 'إضافة'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <QuantityDialog
        open={Boolean(qtyTargetProduct)}
        product={qtyTargetProduct}
        reservedByProductId={reservedByProductId}
        existingSelectedQty={qtyTargetProduct ? selectedQtyByProductId[qtyTargetProduct.id] || 0 : 0}
        formatMoney={formatMoney}
        enforceStockLimit={enforceStockLimit}
        onClose={() => setQtyTargetProduct(null)}
        onConfirm={(prod, qty) => onAddProduct(prod, qty)}
      />
    </div>
  );
};
