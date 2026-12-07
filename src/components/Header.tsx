import React from 'react';
import { ShoppingCart, FileText, Phone, MapPin } from 'lucide-react';
import { CategoryId } from '../types/catalog';
import { STORE_INFO } from '../data/categories';
import { formatCurrency } from '../utils/whatsapp';

interface HeaderProps {
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  onOpenPdf: () => void;
  onSelectCategory: (id: CategoryId | null) => void;
}

export const Header: React.FC<HeaderProps> = ({
  cartCount,
  cartTotal,
  onOpenCart,
  onOpenPdf,
  onSelectCategory,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
      {/* Top micro-announcement bar for condomínio delivery */}
      <div className="bg-emerald-900 text-emerald-100 text-xs py-1.5 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 truncate">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-medium text-emerald-300">Região de Araraquara/SP:</span>
            <span className="truncate">ENTREGA SEMANAL NO SEU CONDOMÍNIO POR UM VALOR FIXO DE R$10,00</span>
          </div>
          <a
            href={`https://wa.me/${STORE_INFO.whatsappRaw}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center gap-1.5 hover:text-white transition-colors shrink-0 text-emerald-300 hover:underline"
          >
            <Phone className="w-3 h-3 text-emerald-400" />
            <span>WhatsApp: {STORE_INFO.whatsappDisplay}</span>
          </a>
        </div>
      </div>

      {/* Main Top Bar Contract: Zone 1 (Brand) - Zone 2 (Nav Links) - Zone 3 (Action) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark Element */}
        <div 
          onClick={() => onSelectCategory(null)}
          className="flex items-center gap-3 cursor-pointer select-none group shrink-0"
        >
          <img
            src="/assets/aistudio/logo-lojao-da-7_f84b5433.jpg"
            alt="Logo Lojão da 7"
            className="w-11 h-11 rounded-xl object-cover shadow-md group-hover:scale-105 transition-transform border border-amber-300 shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold tracking-tight text-slate-900 brand-font">
                LOJÃO DA 7
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              A loja vai até o seu condomínio
            </p>
          </div>
        </div>

        {/* Zone 2: Navigation Links (Single-line whitespace-nowrap) */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            onClick={() => onSelectCategory(null)}
            className="hover:text-emerald-700 transition-colors whitespace-nowrap"
          >
            Todos os Produtos
          </button>
          <button
            onClick={() => onSelectCategory('limpeza-casa')}
            className="hover:text-emerald-700 transition-colors whitespace-nowrap"
          >
            Limpeza da Casa
          </button>
          <button
            onClick={() => onSelectCategory('pisos-especifica')}
            className="hover:text-emerald-700 transition-colors whitespace-nowrap"
          >
            Pisos & Porcelanato
          </button>
          <button
            onClick={() => onSelectCategory('roupas-lavanderia')}
            className="hover:text-emerald-700 transition-colors whitespace-nowrap"
          >
            Lavanderia
          </button>
          <button
            onClick={() => onSelectCategory('mops-acessorios')}
            className="hover:text-emerald-700 transition-colors whitespace-nowrap"
          >
            Mops & Rodos
          </button>
        </nav>

        {/* Zone 3: Primary Action (Cart Drawer Trigger) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={onOpenPdf}
            className="lg:hidden p-2 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded-lg transition-colors"
            title="Abrir PDF original do catálogo"
          >
            <FileText className="w-5 h-5" />
          </button>

          <button
            onClick={onOpenCart}
            aria-label={`Ver carrinho com ${cartCount} itens`}
            className="relative flex items-center gap-2.5 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95"
          >
            <div className="relative">
              <ShoppingCart className="w-5 h-5 text-white" />
              {cartCount > 0 && (
                <span className="absolute -top-2 -right-2 bg-rose-600 text-white text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                  {cartCount}
                </span>
              )}
            </div>
            <div className="text-left hidden sm:block">
              <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-200 leading-none">
                Meu Pedido
              </div>
              <div className="text-xs font-bold text-white tabular-nums leading-tight">
                {cartCount === 0 ? 'Vazio' : formatCurrency(cartTotal)}
              </div>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
