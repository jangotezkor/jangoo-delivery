import React from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, Truck, MapPin, TrendingUp, Star, Check, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FilterSortBy } from '../types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export const FilterModal: React.FC = () => {
  const {
    isFilterModalOpen,
    setIsFilterModalOpen,
    categories,
    products,
    advancedFilter,
    setAdvancedFilter,
    lang
  } = useApp();

  useBodyScrollLock(isFilterModalOpen);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(isFilterModalOpen, () => setIsFilterModalOpen(false));

  if (!isFilterModalOpen) return null;

  const toggleCategory = (catId: string) => {
    setAdvancedFilter(prev => {
      const exists = prev.categories.includes(catId);
      return {
        ...prev,
        categories: exists
          ? prev.categories.filter(c => c !== catId)
          : [...prev.categories, catId]
      };
    });
  };

  const sortOptions: { id: FilterSortBy; labelUz: string; labelRu: string; icon: React.ElementType }[] = [
    { id: 'fast_delivery', labelUz: 'Tezkor yetkazish', labelRu: 'Быстрая доставка', icon: Truck },
    { id: 'near_you', labelUz: 'Yaqiningizda', labelRu: 'Рядом с вами', icon: MapPin },
    { id: 'trending', labelUz: 'Trendda', labelRu: 'В тренде', icon: TrendingUp },
    { id: 'popular', labelUz: 'Ommabop', labelRu: 'Популярные', icon: Star },
  ];

  const handleReset = () => {
    setAdvancedFilter({ categories: [], sortBy: 'default' });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="absolute inset-0" onClick={() => setIsFilterModalOpen(false)} />

      <div className="relative z-10 w-full max-w-md max-h-[90vh] bg-[#EFF0F0] dark:bg-app-bg rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-gray-200 dark:border-app-border flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200">
        {/* Header */}
        <div className="bg-white dark:bg-app-surface px-4 py-3.5 flex items-center justify-between border-b border-gray-100 dark:border-app-border">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-bold text-gray-500 dark:text-app-muted hover:text-brand-700 flex items-center space-x-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'uz' ? 'Tozalash' : 'Сброс'}</span>
          </button>

          <h3 className="text-sm font-bold uppercase tracking-wider text-gray-900 dark:text-app-text">
            {lang === 'uz' ? 'FILTRNI SOZLASH' : 'НАСТРОЙКА ФИЛЬТРА'}
          </h3>

          <button
            type="button"
            onClick={() => setIsFilterModalOpen(false)}
            className="w-8 h-8 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-600 dark:text-app-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-5 no-scrollbar">
          {/* Categories Multi-Select Grid (UberEatsClone 2x4 icon tiles) */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-sm font-bold text-gray-900 dark:text-app-text">
                {lang === 'uz' ? 'Kategoriyalar' : 'Категории'}
              </h4>
              {advancedFilter.categories.length > 0 && (
                <span className="text-xs font-bold text-brand-700 dark:text-brand-400">
                  {advancedFilter.categories.length} ta tanlandi
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {categories.filter(c => products.some(p => p.categoryId === c.id)).map(cat => {
                const isSelected = advancedFilter.categories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className="flex flex-col items-center space-y-1.5 group focus:outline-hidden active:scale-95 transition-transform"
                  >
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shadow-2xs transition-all relative ${
                      isSelected
                        ? 'bg-brand-500 text-white shadow-md shadow-brand-500/30 ring-2 ring-brand-500/40'
                        : 'bg-white dark:bg-app-surface text-gray-800 dark:text-white border border-gray-200/70 dark:border-app-border hover:border-brand-500'
                    }`}>
                      <span>{cat.icon}</span>
                      {isSelected && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-brand-700 text-white flex items-center justify-center border border-white">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span className={`text-xs font-bold line-clamp-1 ${
                      isSelected ? 'text-brand-700 dark:text-brand-400' : 'text-gray-700 dark:text-app-text'
                    }`}>
                      {lang === 'uz' ? cat.nameUz : cat.nameRu}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sort By 2x2 Grid */}
          <div>
            <h4 className="text-sm font-bold text-gray-900 dark:text-app-text mb-2.5">
              {lang === 'uz' ? 'Saralash' : 'Сортировать по'}
            </h4>
            <div className="grid grid-cols-2 gap-2.5">
              {sortOptions.map(opt => {
                const isSelected = advancedFilter.sortBy === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAdvancedFilter(prev => ({
                      ...prev,
                      sortBy: prev.sortBy === opt.id ? 'default' : opt.id
                    }))}
                    className={`p-3 rounded-2xl border flex items-center space-x-2.5 transition-all active:scale-98 ${
                      isSelected
                        ? 'bg-brand-500 border-brand-500 text-white font-black shadow-md shadow-brand-500/25'
                        : 'bg-white dark:bg-app-surface border-gray-200/80 dark:border-app-border text-gray-800 dark:text-app-text font-bold hover:border-brand-500'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-[#2680eb]'}`} />
                    <span className="text-xs truncate">{lang === 'uz' ? opt.labelUz : opt.labelRu}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Apply Filter Footer */}
        <div className="p-4 bg-white dark:bg-app-surface border-t border-gray-100 dark:border-app-border">
          <button
            type="button"
            onClick={() => setIsFilterModalOpen(false)}
            className="w-full py-3.5 bg-brand-500 hover:bg-[#6ab835] active:scale-[0.98] text-white font-bold text-sm uppercase tracking-wider rounded-2xl shadow-lg shadow-brand-500/25 transition-all"
          >
            {lang === 'uz' ? "FILTRNI QO'LLASH" : 'ПРИМЕНИТЬ ФИЛЬТР'}
          </button>
        </div>
      </div>
    </div>
  );
};
