import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShoppingCart,
  FileText,
  Phone,
  MapPin,
  ChevronDown,
  Menu,
  X,
  CornerDownRight,
} from 'lucide-react';
import { CategoryId, CategoryInfo } from '../types/catalog';
import { CATEGORIES, STORE_INFO } from '../data/categories';
import { formatCurrency } from '../utils/whatsapp';

interface HeaderProps {
  categories?: CategoryInfo[];
  selectedCategory?: CategoryId | null;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  onOpenPdf: () => void;
  onSelectCategory: (id: CategoryId | null) => void;
  onLogoClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  categories = CATEGORIES,
  selectedCategory = null,
  cartCount,
  cartTotal,
  onOpenCart,
  onOpenPdf,
  onSelectCategory,
  onLogoClick,
}) => {
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  const { topCategories, subcategoriesByParent } = useMemo(() => {
    const subsMap: Record<string, CategoryInfo[]> = {};
    const topIds = new Set<string>();
    const tops: CategoryInfo[] = [];

    categories.forEach((cat) => {
      if (!cat.parentId) {
        tops.push(cat);
        topIds.add(cat.id);
      }
    });

    categories.forEach((cat) => {
      if (cat.parentId) {
        if (topIds.has(cat.parentId)) {
          if (!subsMap[cat.parentId]) subsMap[cat.parentId] = [];
          subsMap[cat.parentId].push(cat);
        } else {
          tops.push(cat);
        }
      }
    });

    return { topCategories: tops, subcategoriesByParent: subsMap };
  }, [categories]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenDropdownId(null);
        setMobileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdownId(null);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleMenuSelect = (id: CategoryId | null) => {
    setOpenDropdownId(null);
    setMobileMenuOpen(false);
    onSelectCategory(id);
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs"
    >
      {/* Top micro-announcement bar for condomínio delivery */}
      <div className="bg-emerald-900 text-emerald-100 text-xs py-1.5 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 truncate">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-medium text-emerald-300">Região de Araraquara/SP:</span>
            <span className="truncate">
              ENTREGA SEMANAL NO SEU CONDOMÍNIO POR UM VALOR FIXO DE R$10,00
            </span>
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

      {/* Main Top Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
        {/* Brand Wordmark Element */}
        <div
          onClick={() => {
            setOpenDropdownId(null);
            setMobileMenuOpen(false);
            if (onLogoClick) {
              onLogoClick();
            } else {
              onSelectCategory(null);
            }
          }}
          className="flex items-center gap-3 cursor-pointer select-none group shrink-0"
        >
          <img
            src="/assets/aistudio/logo-lojao-da-7_f84b5433.jpg"
            alt="Logo Lojão da 7"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-cover shadow-md group-hover:scale-105 transition-transform border border-amber-300 shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 brand-font">
                LOJÃO DA 7
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              A loja vai até o seu condomínio
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenPdf}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-emerald-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            title="Abrir PDF original do catálogo"
          >
            <FileText className="w-4 h-4 text-emerald-700" />
            <span>Catálogo PDF</span>
          </button>

          <button
            type="button"
            onClick={onOpenPdf}
            className="md:hidden p-2 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Abrir PDF original do catálogo"
            aria-label="Abrir PDF original do catálogo"
          >
            <FileText className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            aria-expanded={mobileMenuOpen}
            aria-label="Abrir menu de categorias"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            <span>Categorias</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Ver carrinho com ${cartCount} itens`}
            className="relative flex items-center gap-2.5 px-3.5 sm:px-4 py-2 sm:py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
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

      {/* Desktop Top Menu Bar: All Categories & Subcategories */}
      <nav
        aria-label="Menu de categorias e subcategorias"
        className="hidden md:block border-t border-slate-100 bg-slate-50/90"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-1 py-1.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => handleMenuSelect(null)}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                selectedCategory === null
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/70 hover:text-emerald-800'
              }`}
            >
              Todos os Produtos
            </button>

            {topCategories.map((cat) => {
              const subs = subcategoriesByParent[cat.id] || [];
              const isParentSelected = selectedCategory === cat.id;
              const isSubSelected = subs.some((s) => s.id === selectedCategory);
              const isActive = isParentSelected || isSubSelected;
              const isOpen = openDropdownId === cat.id;

              if (subs.length === 0) {
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleMenuSelect(cat.id)}
                    className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-200/70 hover:text-emerald-800'
                    }`}
                  >
                    {cat.shortName}
                  </button>
                );
              }

              return (
                <div
                  key={cat.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdownId(cat.id)}
                  onMouseLeave={() => setOpenDropdownId(null)}
                >
                  <div
                    className={`inline-flex items-center rounded-lg transition-colors ${
                      isActive
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-200/70 hover:text-emerald-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleMenuSelect(cat.id)}
                      className="pl-3 pr-1.5 py-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {cat.shortName}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenDropdownId((prev) => (prev === cat.id ? null : cat.id));
                      }}
                      aria-expanded={isOpen}
                      aria-label={`Subcategorias de ${cat.name}`}
                      className="pr-2 pl-0.5 py-1.5 cursor-pointer"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  {isOpen && (
                    <div className="absolute left-0 top-full pt-1 z-50 min-w-[230px]">
                      <div className="bg-white rounded-xl border border-slate-200 shadow-xl py-1.5">
                        <button
                          type="button"
                          onClick={() => handleMenuSelect(cat.id)}
                          className={`w-full text-left px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                            isParentSelected
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'text-slate-900 hover:bg-slate-50 hover:text-emerald-800'
                          }`}
                        >
                          <span>Tudo em {cat.shortName}</span>
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        {subs.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleMenuSelect(sub.id)}
                            className={`w-full text-left px-3.5 py-2 text-xs transition-colors cursor-pointer flex items-center gap-2 ${
                              selectedCategory === sub.id
                                ? 'bg-emerald-50 text-emerald-800 font-bold'
                                : 'text-slate-700 hover:bg-slate-50 hover:text-emerald-800 font-medium'
                            }`}
                          >
                            <CornerDownRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{sub.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Mobile Drawer Menu: All Categories & Subcategories */}
      {mobileMenuOpen && (
        <nav
          aria-label="Menu mobile de categorias e subcategorias"
          className="md:hidden border-t border-slate-200 bg-white max-h-[70vh] overflow-y-auto shadow-lg"
        >
          <div className="px-4 py-3 space-y-1 text-xs">
            <button
              type="button"
              onClick={() => handleMenuSelect(null)}
              className={`w-full text-left px-3 py-2.5 rounded-xl font-bold transition-colors cursor-pointer ${
                selectedCategory === null
                  ? 'bg-emerald-800 text-white'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              Todos os Produtos
            </button>

            {topCategories.map((cat) => {
              const subs = subcategoriesByParent[cat.id] || [];
              const isParentSelected = selectedCategory === cat.id;
              return (
                <div key={cat.id} className="pt-1">
                  <button
                    type="button"
                    onClick={() => handleMenuSelect(cat.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl font-bold transition-colors cursor-pointer flex items-center justify-between ${
                      isParentSelected
                        ? 'bg-emerald-800 text-white'
                        : 'text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span>{cat.name}</span>
                    {subs.length > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          isParentSelected
                            ? 'bg-emerald-700 text-emerald-100'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {subs.length} sub
                      </span>
                    )}
                  </button>

                  {subs.length > 0 && (
                    <div className="pl-4 mt-0.5 space-y-0.5 border-l-2 border-emerald-200 ml-3">
                      {subs.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleMenuSelect(sub.id)}
                          className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer flex items-center gap-2 ${
                            selectedCategory === sub.id
                              ? 'bg-emerald-50 text-emerald-800 font-bold'
                              : 'text-slate-600 hover:bg-slate-100 font-medium'
                          }`}
                        >
                          <CornerDownRight className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>{sub.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
};
