import React, { useState } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, Heart, Star, Clock, MapPin, ShoppingBag, Building } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export const FavoritesModal: React.FC = () => {
  const {
    isFavoritesOpen,
    setIsFavoritesOpen,
    favoriteProductIds,
    favoriteBranchIds,
    toggleFavoriteProduct,
    toggleFavoriteBranch,
    products,
    branches,
    addToCart,
    setActiveProductModal,
    setActiveBranchModal,
    lang
  } = useApp();

  const [subTab, setSubTab] = useState<'dishes' | 'branches'>('dishes');

  useBodyScrollLock(isFavoritesOpen);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(isFavoritesOpen, () => setIsFavoritesOpen(false));

  if (!isFavoritesOpen) return null;

  const favProducts = products.filter(p => favoriteProductIds.includes(p.id));
  const favBranches = branches.filter(b => favoriteBranchIds.includes(b.id));

  return (
    <div className="fixed inset-0 z-50 bg-[#EFF0F0] dark:bg-app-bg text-gray-900 dark:text-app-text flex flex-col animate-in fade-in duration-150">
      {/* Header */}
      <div className="bg-white dark:bg-app-surface px-4 py-3.5 border-b border-gray-200/80 dark:border-app-border flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center space-x-2">
          <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
          <h2 className="text-base font-black tracking-wide uppercase">
            {lang === 'uz' ? 'Sevimlilar' : 'Избранное'}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setIsFavoritesOpen(false)}
          className="w-8 h-8 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-600 dark:text-white active:scale-90 transition-transform"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="px-4 pt-3">
        <div className="p-1 bg-white dark:bg-app-surface rounded-2xl border border-gray-200/70 dark:border-app-border flex space-x-1">
          <button
            type="button"
            onClick={() => setSubTab('dishes')}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition-all ${
              subTab === 'dishes'
                ? 'bg-brand-500 text-white shadow-xs'
                : 'text-gray-500 dark:text-app-muted'
            }`}
          >
            🍔 {lang === 'uz' ? `Taomlar (${favProducts.length})` : `Блюда (${favProducts.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('branches')}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition-all ${
              subTab === 'branches'
                ? 'bg-brand-500 text-white shadow-xs'
                : 'text-gray-500 dark:text-app-muted'
            }`}
          >
            🏪 {lang === 'uz' ? `Restoranlar (${favBranches.length})` : `Рестораны (${favBranches.length})`}
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3 no-scrollbar">
        {subTab === 'dishes' ? (
          favProducts.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-white dark:bg-app-surface flex items-center justify-center text-2xl shadow-xs">
                🤍
              </div>
              <p className="text-sm font-bold">
                {lang === 'uz' ? "Sevimli taomlar hozircha bo'sh" : 'Список избранных блюд пуст'}
              </p>
              <p className="text-xs text-gray-500 dark:text-app-muted">
                {lang === 'uz' ? "Menyudagi yurakcha belgisini bosib saqlab qo'ying" : 'Нажмите на сердечко на карточке блюда'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {favProducts.map(prod => (
                <div
                  key={prod.id}
                  onClick={() => {
                    setIsFavoritesOpen(false);
                    setActiveProductModal(prod);
                  }}
                  className="bg-white dark:bg-app-surface rounded-3xl p-3 border border-gray-200/70 dark:border-app-border flex items-center space-x-3 shadow-2xs cursor-pointer hover:border-brand-500 transition-all"
                >
                  <img
                    src={prod.image}
                    alt={prod.titleUz}
                    className="w-20 h-20 rounded-2xl object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-sm truncate">
                      {lang === 'uz' ? prod.titleUz : prod.titleRu}
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-app-muted line-clamp-1 mt-0.5">
                      {lang === 'uz' ? prod.descriptionUz : prod.descriptionRu}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 mt-2">
                      <span className="text-xs font-bold text-brand-700 dark:text-brand-400 whitespace-nowrap">
                        {prod.price.toLocaleString('ru-RU')} so'm
                      </span>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteProduct(prod.id);
                          }}
                          className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-500"
                          title="O'chirish"
                        >
                          <Heart className="w-3.5 h-3.5 fill-rose-500" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCart(prod);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-brand-500 text-white text-xs font-bold flex items-center space-x-1 active:scale-95"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          <span>+</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          favBranches.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-white dark:bg-app-surface flex items-center justify-center text-2xl shadow-xs">
                🏪
              </div>
              <p className="text-sm font-bold">
                {lang === 'uz' ? "Sevimli restoranlar yo'q" : 'Нет избранных ресторанов'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {favBranches.map(branch => (
                <div
                  key={branch.id}
                  onClick={() => {
                    setIsFavoritesOpen(false);
                    setActiveBranchModal(branch);
                  }}
                  className="bg-white dark:bg-app-surface rounded-3xl p-4 border border-gray-200/70 dark:border-app-border shadow-2xs space-y-2.5 cursor-pointer hover:border-brand-500 transition-all"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-brand-500/15 text-brand-700 dark:text-brand-400 flex items-center justify-center">
                        <Building className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm">
                          {lang === 'uz' ? branch.nameUz : branch.nameRu}
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-app-muted line-clamp-1">
                          {lang === 'uz' ? branch.addressUz : branch.addressRu}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavoriteBranch(branch.id);
                      }}
                      className="p-2 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-500"
                    >
                      <Heart className="w-4 h-4 fill-rose-500" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-100 dark:border-app-border text-[#2680eb] font-bold">
                    <span className="flex items-center space-x-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>30 daq</span>
                    </span>
                    <span className="flex items-center space-x-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-700 dark:text-amber-400" />
                      <span>{branch.rating}/5</span>
                    </span>
                    <span className="flex items-center space-x-1">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{branch.distance}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
};
