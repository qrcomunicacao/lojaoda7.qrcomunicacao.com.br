import React from 'react';
import { Search, X, Sparkles, Layers, Shirt, HeartHandshake, Wrench, Brush, Trash2, Droplets, Grid } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { CategoryId } from '../types/catalog';

interface CategoryFilterProps {
  selectedCategory: CategoryId | null;
  onSelectCategory: (category: CategoryId | null) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  categoryCounts: Record<string, number>;
  totalProductsCount: number;
}

export const CategoryFilter: React.FC<CategoryFilterProps> = ({
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  categoryCounts,
  totalProductsCount,
}) => {
  const getCategoryIcon = (id: CategoryId) => {
    switch (id) {
      case 'limpeza-casa':
        return <Sparkles className="w-4 h-4 text-teal-600" />;
      case 'pisos-especifica':
        return <Layers className="w-4 h-4 text-amber-600" />;
      case 'roupas-lavanderia':
        return <Shirt className="w-4 h-4 text-indigo-600" />;
      case 'perfumes-cuidados':
        return <HeartHandshake className="w-4 h-4 text-rose-600" />;
      case 'mops-acessorios':
        return <Wrench className="w-4 h-4 text-emerald-600" />;
      case 'panos-escovas-esponjas':
        return <Brush className="w-4 h-4 text-blue-600" />;
      case 'sacos-lixo':
        return <Trash2 className="w-4 h-4 text-slate-600" />;
      case 'piscina':
        return <Droplets className="w-4 h-4 text-cyan-600" />;
      default:
        return <Grid className="w-4 h-4 text-slate-600" />;
    }
  };

  return (
    <div className="bg-white border-b border-slate-200 sticky top-18 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 space-y-3">
        {/* Search & Sort Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por código (ex: 006), produto, aroma ou tamanho..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-10 pr-9 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-transparent text-slate-800 placeholder-slate-400 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                title="Limpar busca"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Sort Dropdown */}
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <span className="text-xs text-slate-500 hidden sm:inline">Ordenar:</span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            >
              <option value="code-asc">Cód. Catálogo (001 → 081)</option>
              <option value="featured">Destaques Recomendados</option>
              <option value="price-asc">Menor Preço</option>
              <option value="price-desc">Maior Preço</option>
              <option value="name-asc">Nome (A - Z)</option>
            </select>
          </div>
        </div>

        {/* Category Horizontal Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs">
          <button
            onClick={() => onSelectCategory(null)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
              selectedCategory === null
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Todos</span>
            <span className={`text-[10px] ml-0.5 opacity-80 tabular-nums`}>
              ({totalProductsCount})
            </span>
          </button>

          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const count = categoryCounts[cat.id] || 0;
            return (
              <button
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {getCategoryIcon(cat.id)}
                <span>{cat.shortName}</span>
                <span className="text-[10px] opacity-75 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
