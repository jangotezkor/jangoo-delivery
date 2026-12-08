import React, { useState, useMemo, useEffect } from 'react';
import { X, Search as SearchIcon, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from './ProductCard';

export const SearchModal: React.FC = () => {
  const { isSearchOpen, setIsSearchOpen, lang, products } = useApp();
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
      p.categoryId.toLowerCase().includes(q)
    );
  }, [debouncedQuery, products]);

  const popularTags = ['Lavash', 'Chizzi', 'Burger', 'Shaurma', 'Fri', 'Magic Box', 'Coca-Cola'];

  if (!isSearchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Top Search Input Bar */}
      <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center space-x-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-10">
        <button
          onClick={() => setIsSearchOpen(false)}
          className="w-9 h-9 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-700 dark:text-slate-200 active:scale-95 transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex-1 relative">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'uz' ? 'Taom yoki mahsulot qidirish...' : 'Поиск блюда или продукта...'}
            className="w-full py-2.5 pl-10 pr-9 rounded-2xl bg-gray-100 dark:bg-slate-800 text-sm font-semibold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
          />
          <SearchIcon className="w-4 h-4 text-gray-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="w-5 h-5 rounded-full bg-gray-300 dark:bg-slate-700 text-gray-600 dark:text-slate-300 flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2"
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
            <h4 className="text-xs font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider mb-2.5">
              {lang === 'uz' ? 'Ommabop qidiruvlar' : 'Популярные запросы'}
            </h4>
            <div className="flex flex-wrap gap-2">
              {popularTags.map(tag => (
                <button
                  key={tag}
                  onClick={() => setQuery(tag)}
                  className="px-3.5 py-1.5 rounded-full bg-gray-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-700 dark:hover:text-emerald-300 text-xs font-semibold text-gray-700 dark:text-slate-200 transition-colors"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        ) : filteredProducts.length > 0 ? (
          <div>
            <p className="text-xs text-gray-500 dark:text-slate-400 mb-3 font-medium">
              {lang === 'uz' 
                ? `${filteredProducts.length} ta natija topildi` 
                : `Найдено ${filteredProducts.length} результатов`}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {filteredProducts.map(product => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center py-16">
            <div className="w-16 h-16 mx-auto rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-400 dark:text-slate-400 mb-3 text-2xl">
              🔍
            </div>
            <h3 className="font-bold text-base text-gray-800 dark:text-white">
              {lang === 'uz' ? 'Hech narsa topilmadi' : 'Ничего не найдено'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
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
