import React, { useState } from 'react';
import { Plus, Minus, Check, Sparkles, ZoomIn } from 'lucide-react';
import { Product, ProductVariant } from '../types/catalog';
import { formatCurrency } from '../utils/whatsapp';

interface ProductCardProps {
  product: Product;
  onAddToCart: (
    product: Product,
    variant: ProductVariant,
    quantity: number,
    fragrance?: string,
    color?: string
  ) => void;
  onQuickView: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onAddToCart,
  onQuickView,
}) => {
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant>(product.variants[0]);
  const [selectedFragrance, setSelectedFragrance] = useState<string | undefined>(
    product.fragrances ? product.fragrances[0] : undefined
  );
  const [selectedColor, setSelectedColor] = useState<string | undefined>(
    product.colors ? product.colors[0] : undefined
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [justAdded, setJustAdded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleAdd = () => {
    onAddToCart(product, selectedVariant, quantity, selectedFragrance, selectedColor);
    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
    }, 1500);
  };

  // Identify manufacturer line for authenticity
  const isFlashLimp =
    product.name.toLowerCase().includes('mop') ||
    product.name.toLowerCase().includes('flash') ||
    product.name.toLowerCase().includes('esponja') ||
    product.name.toLowerCase().includes('pano') ||
    product.name.toLowerCase().includes('vassoura') ||
    product.name.toLowerCase().includes('rodo') ||
    product.name.toLowerCase().includes('espanador');

  const brandTag = isFlashLimp ? 'Linha FlashLimp' : 'Indústria Dino';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden group">
      {/* Product Image Section */}
      <div 
        onClick={() => onQuickView(product)}
        className="relative h-44 sm:h-48 bg-gradient-to-b from-slate-50 to-slate-100/60 p-3 flex items-center justify-center cursor-pointer overflow-hidden border-b border-slate-100"
      >
        {/* Floating Badges */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
          <span className="px-2.5 py-1 bg-amber-400 text-slate-900 font-black text-xs tracking-wider rounded-md shadow-xs">
            {product.code}
          </span>
          {product.featured && (
            <span className="px-2 py-0.5 bg-emerald-700 text-white font-bold text-[10px] rounded-md shadow-2xs">
              Destaque
            </span>
          )}
        </div>

        <div className="absolute top-3 right-3 z-10 flex items-center gap-1">
          <span className="text-[10px] font-semibold text-slate-500 bg-white/90 backdrop-blur-xs px-2 py-0.5 rounded-md border border-slate-200/80">
            Pág. {product.page.toString().padStart(2, '0')}
          </span>
        </div>

        {/* Product Image or Fallback */}
        {product.imageUrl && !imgError ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-contain group-hover:scale-108 transition-transform duration-300 drop-shadow-sm"
            loading="lazy"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 gap-1.5">
            <Sparkles className="w-8 h-8 text-amber-500/80" />
            <span className="text-[11px] font-semibold text-slate-500">{brandTag}</span>
            <span className="text-[10px] text-slate-400">Foto Original do Catálogo</span>
          </div>
        )}

        {/* Quick Zoom Indicator */}
        <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900/70 text-white p-1.5 rounded-lg backdrop-blur-xs">
          <ZoomIn className="w-3.5 h-3.5" />
        </div>

        <div className="absolute bottom-2 left-3">
          <span className="text-[10px] font-medium text-slate-400 bg-white/80 px-1.5 py-0.5 rounded-sm">
            {brandTag}
          </span>
        </div>
      </div>

      {/* Card Info: Title, Description, Variants */}
      <div className="p-4 pb-0 flex-1 flex flex-col">
        {/* Product Title */}
        <h3 
          onClick={() => onQuickView(product)}
          className="font-bold text-slate-900 text-sm sm:text-base leading-snug group-hover:text-emerald-800 transition-colors cursor-pointer line-clamp-1"
          title={product.name}
        >
          {product.name}
        </h3>

        {/* Product Description */}
        {product.description && (
          <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        )}
      </div>

      {/* Options: Variants, Fragrances, Colors */}
      <div className="p-4 pt-3 space-y-3">
        {/* Variants Selection (e.g. 2L, 5L, 40cm, etc.) */}
        {product.variants.length > 1 && (
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Tamanho / Variação:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {product.variants.map((v) => {
                const isSelected = selectedVariant.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariant(v)}
                    className={`px-2 py-1 text-xs font-medium rounded-lg border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900 shadow-2xs font-bold'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Fragrances Selection */}
        {product.fragrances && product.fragrances.length > 0 && (
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Fragrância / Aroma:
            </label>
            <select
              value={selectedFragrance}
              onChange={(e) => setSelectedFragrance(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-600 cursor-pointer"
            >
              {product.fragrances.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Colors Selection */}
        {product.colors && product.colors.length > 0 && (
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cor:
            </label>
            <div className="flex items-center gap-1.5">
              {product.colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedColor(c)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                    selectedColor === c
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Price & Quantity Box */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-semibold block leading-none">
              Preço
            </span>
            <span className="text-base sm:text-lg font-black text-slate-900 tabular-nums">
              {formatCurrency(selectedVariant.price)}
            </span>
          </div>

          {/* Stepper */}
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              className="w-6 h-6 flex items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              title="Diminuir"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="w-7 text-center text-xs font-bold text-slate-800 tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              className="w-6 h-6 flex items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-all"
              title="Aumentar"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 gap-2 pt-1">
          <button
            type="button"
            onClick={handleAdd}
            className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
              justAdded
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-700 hover:bg-emerald-800 active:scale-98 text-white shadow-xs hover:shadow-md'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>Adicionado ao Pedido!</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Adicionar ao Pedido</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
