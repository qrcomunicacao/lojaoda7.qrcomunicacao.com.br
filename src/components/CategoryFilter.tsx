import React, { useMemo } from 'react';
import {
  Search,
  X,
  Sparkles,
  Layers,
  Shirt,
  HeartHandshake,
  Wrench,
  Brush,
  Trash2,
  Droplets,
  Package,
  Tag,
  Star,
  Grid,
  CornerDownRight,
} from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { CategoryId, CategoryInfo } from '../types/catalog';

interface CategoryFilterProps {
  categories?: CategoryInfo[];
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
  categories = CATEGORIES,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  categoryCounts,
  totalProductsCount,
}) => {
  const { topCategories, activeParentId, activeSubcategories } = useMemo(() => {
    const topIds = new Set(categories.filter((c) => !c.parentId).map((c) => c.id));
    const tops = categories.filter((c) => !c.parentId || !topIds.has(c.parentId));

    const selectedObj = selectedCategory
      ? categories.find((c) => c.id === selectedCategory) || null
      : null;
    const parentId = selectedObj
      ? selectedObj.parentId && topIds.has(selectedObj.parentId)
        ? selectedObj.parentId
        : selectedObj.id
      : null;
    const subs = parentId ? categories.filter((c) => c.parentId === parentId) : [];

    return {
      topCategories: tops,
      activeParentId: parentId,
      activeSubcategories: subs,
    };
  }, [categories, selectedCategory]);

  const getCategoryIcon = (iconName: string, badgeColor: string) => {
    const colorMap: Record<string, string> = {
      teal: 'text-teal-600',
      amber: 'text-amber-600',
      indigo: 'text-indigo-600',
      rose: 'text-rose-600',
      emerald: 'text-emerald-600',
      blue: 'text-blue-600',
      zinc: 'text-slate-600',
      cyan: 'text-cyan-600',
      slate: 'text-slate-600',
    };
    const cls = `w-4 h-4 ${colorMap[badgeColor] || 'text-emerald-600'}`;
    switch (iconName) {
      case 'Sparkles':
        return <Sparkles className={cls} />;
      case 'Layers':
        return <Layers className={cls} />;
      case 'Shirt':
        return <Shirt className={cls} />;
      case 'HeartHandshake':
        return <HeartHandshake className={cls} />;
      case 'Wrench':
        return <Wrench className={cls} />;
      case 'Brush':
        return <Brush className={cls} />;
      case 'Trash2':
        return <Trash2 className={cls} />;
      case 'Droplets':
        return <Droplets className={cls} />;
      case 'Package':
        return <Package className={cls} />;
      case 'Tag':
        return <Tag className={cls} />;
      case 'Star':
        return <Star className={cls} />;
      default:
        return <Grid className={cls} />;
    }
  };

  return (
    <div className="bg-white border-b border-slate-200 shadow-xs">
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
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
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
            type="button"
            onClick={() => onSelectCategory(null)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
              selectedCategory === null
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Todos</span>
            <span className="text-[10px] ml-0.5 opacity-80 tabular-nums">
              ({totalProductsCount})
            </span>
          </button>

          {topCategories.map((cat) => {
            const isSelected = activeParentId === cat.id;
            const count = categoryCounts[cat.id] || 0;
            return (
              <button
                type="button"
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {getCategoryIcon(cat.iconName, cat.badgeColor)}
                <span>{cat.shortName}</span>
                <span className="text-[10px] opacity-75 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Subcategories Bar (when active parent has subcategories) */}
        {activeParentId && activeSubcategories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-slate-100 scrollbar-none text-xs">
            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 shrink-0">
              <CornerDownRight className="w-3.5 h-3.5 text-emerald-600" />
              <span>Subcategorias:</span>
            </span>
            <button
              type="button"
              onClick={() => onSelectCategory(activeParentId)}
              className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                selectedCategory === activeParentId
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              Todas ({categoryCounts[activeParentId] || 0})
            </button>
            {activeSubcategories.map((sub) => {
              const isSubSelected = selectedCategory === sub.id;
              const count = categoryCounts[sub.id] || 0;
              return (
                <button
                  type="button"
                  key={sub.id}
                  onClick={() => onSelectCategory(sub.id)}
                  className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                    isSubSelected
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sub.shortName}{' '}
                  <span className="text-[10px] opacity-75 tabular-nums">({count})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
