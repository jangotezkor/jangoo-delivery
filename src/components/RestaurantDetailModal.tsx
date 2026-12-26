import React, { useState } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { ArrowLeft, Heart, ShoppingCart, Clock, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from './ProductCard';
import { categoryIcon } from '../utils/categoryIcons';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useNow } from '../hooks/useNow';
import { branchImage } from '../data/branchImages';
import { branchStateText, getBranchState } from '../utils/branchHours';
import { productBelongsToBranch, visibleBranchIdSet } from '../utils/branchProducts';

export const RestaurantDetailModal: React.FC = () => {
  const {
    activeBranchModal,
    setActiveBranchModal,
    favoriteBranchIds,
    toggleFavoriteBranch,
    categories,
    products,
    branches,
    cartCount,
    setActiveTab,
    setSelectedBranch,
    appSettings,
    lang
  } = useApp();
  const ru = lang === 'ru';
  const now = useNow(60000, !!activeBranchModal);

  const [selectedCatId, setSelectedCatId] = useState<string>('all');

  useBodyScrollLock(!!activeBranchModal);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(!!activeBranchModal, () => setActiveBranchModal(null));

  if (!activeBranchModal) return null;

  const isFav = favoriteBranchIds.includes(activeBranchModal.id);
  const coverImage = branchImage(activeBranchModal.id, 900);
  const state = getBranchState(activeBranchModal, now);
  const minutes = appSettings.estimatedDeliveryMinutes || 30;
  const orderFromHere = () => {
    setSelectedBranch(activeBranchModal);
    setActiveBranchModal(null);
    setActiveTab('cart');
  };

  // Dishes of this branch (plus shared ones), then the chosen category; empty categories get no chip
  const visibleIds = visibleBranchIdSet(branches);
  const branchProducts = products.filter(p => productBelongsToBranch(p, activeBranchModal.id, visibleIds));
  const branchCategories = categories.filter(cat => branchProducts.some(p => p.categoryId === cat.id));
  const activeCatId = selectedCatId === 'all' || branchCategories.some(c => c.id === selectedCatId) ? selectedCatId : 'all';
  const branchDishes = branchProducts.filter(p => activeCatId === 'all' || p.categoryId === activeCatId);

  return (
    <div className="fixed inset-0 z-50 bg-[#EFF0F0] dark:bg-app-bg text-gray-900 dark:text-app-text flex flex-col overflow-y-auto overscroll-contain no-scrollbar animate-in fade-in duration-150">
      {/* Layered Cover Header (UberEatsClone RestaurantView style) */}
      <div className="relative h-56 sm:h-64 shrink-0">
        <img
          src={coverImage}
          alt={activeBranchModal.nameUz}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/40" />

        {/* Top Bar Actions */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
          <button
            type="button"
            onClick={() => setActiveBranchModal(null)}
            aria-label={ru ? 'Назад' : 'Orqaga'}
            className="w-11 h-11 rounded-full bg-white/90 dark:bg-app-surface/90 backdrop-blur-md text-gray-900 dark:text-white flex items-center justify-center shadow-lg active:scale-90 transition-transform"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => toggleFavoriteBranch(activeBranchModal.id)}
              aria-label={ru ? 'В избранное' : 'Sevimlilarga'}
              aria-pressed={isFav}
              className="w-11 h-11 rounded-full bg-white/90 dark:bg-app-surface/90 backdrop-blur-md flex items-center justify-center shadow-lg active:scale-90 transition-transform"
            >
              <Heart className={`w-5 h-5 ${isFav ? 'text-rose-500 fill-rose-500' : 'text-gray-700 dark:text-white'}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                // A closed kitchen can't become the order's branch from here
                if (state.open && cartCount > 0) orderFromHere();
                else {
                  setActiveBranchModal(null);
                  setActiveTab('cart');
                }
              }}
              aria-label={ru ? 'Корзина' : 'Savat'}
              className="w-11 h-11 rounded-full bg-white/90 dark:bg-app-surface/90 backdrop-blur-md text-gray-900 dark:text-white flex items-center justify-center shadow-lg relative active:scale-90 transition-transform"
            >
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-brand-700 text-white text-xs font-bold flex items-center justify-center border-2 border-white">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Overlapping RestDetails Floating Card */}
      <div className="px-4 -mt-10 relative z-20 shrink-0">
        <div className="bg-white dark:bg-app-surface rounded-3xl p-4 shadow-xl border border-gray-100 dark:border-app-border text-left space-y-2">
          <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white break-words">
            {lang === 'uz' ? activeBranchModal.nameUz : activeBranchModal.nameRu}
          </h2>
          <div>
            <span className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-bold ${
              state.open
                ? 'bg-brand-500/15 text-brand-800 dark:text-brand-400'
                : 'bg-red-500/15 text-red-700 dark:text-red-400'
            }`}>
              {branchStateText(state, lang)}
            </span>
          </div>

          <p className="text-xs text-gray-500 dark:text-app-muted">
            {lang === 'uz' ? activeBranchModal.addressUz : activeBranchModal.addressRu}
          </p>

          {/* Metrics row (no rating: the stored values are seed data, not customer reviews) */}
          <div className="flex items-center justify-start space-x-4 pt-2 border-t border-gray-100 dark:border-app-border text-xs font-bold text-brand-800 dark:text-brand-400">
            <span className="flex items-center space-x-1">
              <Clock className="w-4 h-4" />
              <span>{ru ? `~${minutes} мин` : `~${minutes} daq`}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-start gap-x-3 gap-y-1 pt-1 text-xs text-gray-600 dark:text-app-muted">
            <span>⏱ {activeBranchModal.workHours}</span>
            <span>&bull;</span>
            <a href={`tel:${activeBranchModal.phone}`} className="flex items-center space-x-1 text-brand-700 dark:text-brand-400 font-bold">
              <Phone className="w-3 h-3" />
              <span>{activeBranchModal.phone}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Category Pill Tabs (RestTab) */}
      <div className="px-4 pt-4 pb-2 mt-3 shrink-0 flex items-center space-x-2 overflow-x-auto no-scrollbar sticky top-0 bg-[#EFF0F0]/95 dark:bg-app-bg/95 backdrop-blur-md z-10">
        <button
          type="button"
          onClick={() => setSelectedCatId('all')}
          className="min-h-11 shrink-0 inline-flex items-center active:scale-95 transition-transform"
        >
          <span className={`h-9 inline-flex items-center px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap border transition-colors ${
            activeCatId === 'all'
              ? 'bg-brand-700 text-white border-brand-700 shadow-sm'
              : 'bg-white dark:bg-app-surface text-gray-600 dark:text-app-muted border-gray-300 dark:border-app-border'
          }`}>
            {lang === 'uz' ? 'Barchasi' : 'Все'}
          </span>
        </button>
        {branchCategories.map(cat => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCatId(cat.id)}
            className="min-h-11 shrink-0 inline-flex items-center active:scale-95 transition-transform"
          >
            <span className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap border transition-colors ${
              activeCatId === cat.id
                ? 'bg-brand-700 text-white border-brand-700 shadow-sm'
                : 'bg-white dark:bg-app-surface text-gray-600 dark:text-app-muted border-gray-300 dark:border-app-border'
            }`}>
              {(() => { const Icon = categoryIcon(cat.id); return <Icon className="w-3.5 h-3.5" strokeWidth={2} />; })()}
              <span>{lang === 'uz' ? cat.nameUz : cat.nameRu}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Menu Grid (2 cols mobile, 4 cols desktop/tablet) */}
      <div className="px-4 py-3 pb-24 shrink-0">
        {branchDishes.length === 0 ? (
          <p className="py-12 text-center text-sm font-semibold text-gray-600 dark:text-app-muted">
            {ru ? 'В этом разделе пока нет блюд' : "Bu bo'limda hozircha taom yo'q"}
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {branchDishes.map(dish => (
              <ProductCard key={dish.id} product={dish} />
            ))}
          </div>
        )}
      </div>

      {/* Order from this kitchen: makes it the branch of the order */}
      {cartCount > 0 && (
        <div className="sticky bottom-0 mt-auto z-20 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-[#EFF0F0]/95 dark:bg-app-bg/95 backdrop-blur-md border-t border-gray-200 dark:border-app-border">
          <button
            type="button"
            onClick={orderFromHere}
            disabled={!state.open}
            className="w-full min-h-12 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-extrabold text-sm shadow-md active:scale-98 motion-reduce:active:scale-100 transition-all disabled:bg-gray-300 disabled:text-gray-700 dark:disabled:bg-app-raised dark:disabled:text-app-muted"
          >
            {state.open
              ? ru ? 'Заказать из этой кухни' : "Shu oshxonadan buyurtma berish"
              : ru ? 'Сейчас закрыто' : 'Hozir yopiq'}
          </button>
        </div>
      )}
    </div>
  );
};
