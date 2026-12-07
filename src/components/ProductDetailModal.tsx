import React, { useState, useEffect } from 'react';
import { X, Plus, Minus, Check, FileText, Sparkles, Building2 } from 'lucide-react';
import { Product, ProductVariant } from '../types/catalog';
import { formatCurrency } from '../utils/whatsapp';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (
    product: Product,
    variant: ProductVariant,
    quantity: number,
    fragrance?: string,
    color?: string
  ) => void;
  onOpenPdfPage: (page: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAddToCart,
  onOpenPdfPage,
}) => {
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedFragrance, setSelectedFragrance] = useState<string | undefined>();
  const [selectedColor, setSelectedColor] = useState<string | undefined>();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0]);
      setSelectedFragrance(product.fragrances ? product.fragrances[0] : undefined);
      setSelectedColor(product.colors ? product.colors[0] : undefined);
      setQuantity(1);
      setAdded(false);
      setImgError(false);
    }
  }, [product]);

  if (!product || !selectedVariant) return null;

  const handleAdd = () => {
    onAddToCart(product, selectedVariant, quantity, selectedFragrance, selectedColor);
    setAdded(true);
    setTimeout(() => {
      setAdded(false);
      onClose();
    }, 1200);
  };

  const isFlashLimp =
    product.name.toLowerCase().includes('mop') ||
    product.name.toLowerCase().includes('flash') ||
    product.name.toLowerCase().includes('esponja') ||
    product.name.toLowerCase().includes('pano') ||
    product.name.toLowerCase().includes('vassoura') ||
    product.name.toLowerCase().includes('rodo') ||
    product.name.toLowerCase().includes('espanador');

  const brandTag = isFlashLimp ? 'Linha FlashLimp' : 'Indústria Dino Química';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 bg-amber-400 text-slate-950 font-black text-xs tracking-wider rounded-md">
              {product.code}
            </span>
            <span className="text-xs text-slate-300 font-medium">
              Página {product.page.toString().padStart(2, '0')} do Catálogo
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Top Split: Image + Info */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
            {/* Image Box */}
            <div className="sm:col-span-5 bg-gradient-to-b from-slate-50 to-slate-100 rounded-2xl p-4 h-56 flex items-center justify-center border border-slate-200/80 relative">
              {product.imageUrl && !imgError ? (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-contain drop-shadow-md"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400 text-center gap-1">
                  <Sparkles className="w-8 h-8 text-amber-500" />
                  <span className="text-xs font-semibold text-slate-600">{brandTag}</span>
                  <span className="text-[10px] text-slate-400">Embalagem Oficial</span>
                </div>
              )}
              <div className="absolute bottom-2.5 left-2.5">
                <span className="text-[10px] font-semibold text-slate-600 bg-white/90 px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
                  {brandTag}
                </span>
              </div>
            </div>

            {/* Title & Description */}
            <div className="sm:col-span-7 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs text-emerald-800 font-semibold bg-emerald-50 px-2.5 py-1 rounded-md">
                <Building2 className="w-3.5 h-3.5" />
                <span>Origem: {brandTag}</span>
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                {product.name}
              </h2>

              {product.description && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {product.description}
                </p>
              )}
            </div>
          </div>

          {/* Variants */}
          {product.variants.length > 1 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Escolha o Tamanho / Apresentação:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {product.variants.map((v) => {
                  const isSelected = selectedVariant.id === v.id;
                  return (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVariant(v)}
                      className={`p-3 text-left rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-700 bg-emerald-50/70 text-emerald-950 font-bold shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="text-xs">{v.label}</div>
                      <div className="text-sm font-black text-slate-900 mt-1">
                        {formatCurrency(v.price)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Fragrances */}
          {product.fragrances && product.fragrances.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Fragrâncias Disponíveis:
              </label>
              <div className="flex flex-wrap gap-2">
                {product.fragrances.map((f) => (
                  <button
                    key={f}
                    onClick={() => setSelectedFragrance(f)}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-all cursor-pointer ${
                      selectedFragrance === f
                        ? 'bg-slate-900 text-white border-slate-900 font-semibold shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Colors */}
          {product.colors && product.colors.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Cor:
              </label>
              <div className="flex gap-2">
                {product.colors.map((c) => (
                  <button
                    key={c}
                    onClick={() => setSelectedColor(c)}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-all cursor-pointer ${
                      selectedColor === c
                        ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Price & Quantity Box */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 block">Subtotal deste item</span>
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {formatCurrency(selectedVariant.price * quantity)}
              </span>
            </div>

            <div className="flex items-center bg-white rounded-xl p-1 border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-bold text-slate-800 tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-6 bg-slate-50 border-t border-slate-200 space-y-2.5">
          <button
            onClick={handleAdd}
            className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              added
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-md'
            }`}
          >
            {added ? (
              <>
                <Check className="w-5 h-5" />
                <span>Adicionado com Sucesso!</span>
              </>
            ) : (
              <>
                <Plus className="w-5 h-5" />
                <span>Adicionar ao Pedido Geral</span>
              </>
            )}
          </button>

          <button
            onClick={() => {
              onClose();
              onOpenPdfPage(product.page);
            }}
            className="w-full py-2.5 px-3 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 flex items-center justify-center gap-1.5 transition-colors"
          >
            <FileText className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Ver no PDF Original</span>
          </button>
        </div>
      </div>
    </div>
  );
};
