import React, { useState, useMemo, useEffect } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, Search as SearchIcon, ArrowLeft, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from './ProductCard';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export const SearchModal: React.FC = () => {
  const { isSearchOpen, setIsSearchOpen, lang, products, categories, branches, setActiveBranchModal } = useApp();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // 200ms debounce to prevent high-frequency re-filtering on rapid typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const filteredProducts = useMemo(() => {
    const q = debouncedQuery.toLowerCase().trim();
    if (!q) return [];
    return products.filter(p => 
      p.titleUz.toLowerCase().includes(q) ||
      p.titleRu.toLowerCase().includes(q) ||
      p.descriptionUz.toLowerCase().includes(q) ||
      p.descriptionRu.toLowerCase().includes(q) ||
      p.categoryId.toLowerCase().includes(q) ||
      categories.some(c => c.id === p.categoryId && (c.nameUz.toLowerCase().includes(q) || c.nameRu.toLowerCase().includes(q)))
    );
  }, [debouncedQuery, products, categories]);

  const filteredBranches = useMemo(() => {
    const q = debouncedQuery.toLowerCase().trim();
    if (!q) return [];
    return branches.filter(b =>
      [b.nameUz, b.nameRu, b.addressUz, b.addressRu].some(v => (v || '').toLowerCase().includes(q))
    );
  }, [debouncedQuery, branches]);

  const popularTags = categories
    .filter(c => products.some(p => p.categoryId === c.id))
    .slice(0, 8)
    .map(c => (lang === 'uz' ? c.nameUz : c.nameRu));

  useBodyScrollLock(isSearchOpen);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(isSearchOpen, () => setIsSearchOpen(false));

  if (!isSearchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-app-bg text-gray-900 dark:text-app-text flex flex-col transition-colors duration-200">
      {/* Top Search Input Bar */}
      <div className="p-4 border-b border-gray-100 dark:border-app-border flex items-center space-x-3 bg-white/95 dark:bg-app-surface/95 backdrop-blur-md sticky top-0 z-10">
        <button
          onClick={() => setIsSearchOpen(false)}
          className="w-9 h-9 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-700 dark:text-app-text active:scale-95 transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex-1 relative">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'uz' ? 'Taom yoki restoran qidirish...' : 'Поиск блюд или ресторанов...'}
            className="w-full py-2.5 pl-10 pr-9 rounded-2xl bg-gray-100 dark:bg-app-raised text-sm font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-app-muted focus:outline-hidden focus:ring-2 focus:ring-brand-500/20"
          />
          <SearchIcon className="w-4 h-4 text-gray-400 dark:text-app-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="w-5 h-5 rounded-full bg-gray-300 dark:bg-app-hover text-gray-600 dark:text-app-muted flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-4 no-scrollbar">
        {!query ? (
          <div>
            <h4 className="text-xs font-bold text-gray-400 dark:text-app-muted uppercase tracking-wider mb-2.5">
              {lang === 'uz' ? 'Ommabop qidiruvlar' : 'Популярные запросы'}
            </h4>
            <div className="flex flex-wrap gap-2">
              {popularTags.map(tag => (
                <button
                  key={tag}
                  onClick={() => setQuery(tag)}
                  className="px-3.5 py-1.5 rounded-full bg-gray-100 dark:bg-app-raised hover:bg-brand-50 dark:hover:bg-brand-950/60 hover:text-brand-700 dark:hover:text-brand-300 text-xs font-semibold text-gray-700 dark:text-app-text transition-colors"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        ) : filteredProducts.length > 0 || filteredBranches.length > 0 ? (
          <div>
            {filteredBranches.length > 0 && (
              <div className="mb-4 space-y-2">
                <h4 className="text-xs font-bold text-gray-400 dark:text-app-muted uppercase tracking-wider">
                  {lang === 'uz' ? 'Restoranlar' : 'Рестораны'}
                </h4>
                {filteredBranches.map(b => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => { setIsSearchOpen(false); setActiveBranchModal(b); }}
                    className="w-full text-left p-3 rounded-2xl bg-gray-50 dark:bg-app-raised border border-gray-100 dark:border-app-border flex items-start space-x-2.5"
                  >
                    <MapPin className="w-4 h-4 mt-0.5 text-brand-700 dark:text-brand-400 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold truncate">{lang === 'uz' ? b.nameUz : b.nameRu}</span>
                      <span className="block text-xs text-gray-500 dark:text-app-muted truncate">{lang === 'uz' ? b.addressUz : b.addressRu}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            {filteredProducts.length > 0 && (<>
            <p className="text-xs text-gray-500 dark:text-app-muted mb-3 font-medium">
              {lang === 'uz' 
                ? `${filteredProducts.length} ta taom topildi`
                : `Найдено блюд: ${filteredProducts.length}`}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {filteredProducts.map(product => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            </>)}
          </div>
        ) : (
          <div className="text-center py-16">
            <div className="w-16 h-16 mx-auto rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-400 dark:text-app-muted mb-3 text-2xl">
              🔍
            </div>
            <h3 className="font-bold text-base text-gray-800 dark:text-white">
              {lang === 'uz' ? 'Hech narsa topilmadi' : 'Ничего не найдено'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-app-muted mt-1 max-w-xs mx-auto">
              {lang === 'uz' 
                ? 'Boshqa so\'z yoki taom nomini kiritib ko\'ring' 
                : 'Попробуйте изменить поисковый запрос'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
