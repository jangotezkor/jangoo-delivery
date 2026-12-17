import React, { useState, useMemo, useRef } from 'react';
import { 
  Star, 
  Clock, 
  ShieldCheck, 
  Sparkles, 
  Flame, 
  Percent, 
  Zap, 
  Layers, 
  Coffee, 
  Edit3, 
  X, 
  Check, 
  Search, 
  SlidersHorizontal, 
  Heart, 
  MapPin, 
  ArrowUp, 
  ChevronRight, 
  Sunrise, 
  Sun, 
  Moon,
  Plus
} from 'lucide-react';
import { StoriesCarousel } from '../StoriesCarousel';
import { HeroBanners } from '../HeroBanners';
import { LoyaltyCard } from '../LoyaltyCard';
import { CategoryBar } from '../CategoryBar';
import { ProductCard } from '../ProductCard';
import { useApp } from '../../context/AppContext';

const BRANCH_COVERS: Record<string, string> = {
  'b-buv-markaz': 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=700&auto=format&fit=crop&q=80',
  'b-jaloyir': 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=700&auto=format&fit=crop&q=80',
  'b-bachqir': 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=700&auto=format&fit=crop&q=80',
  'b-qum': 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=700&auto=format&fit=crop&q=80',
};

export const MenuTab: React.FC = () => {
  const { 
    lang, 
    products, 
    categories, 
    branches,
    selectedBranch, 
    appSettings, 
    updateAppSettings,
    isAdminLoggedIn, 
    isLiveEditMode,
    user,
    setIsSearchOpen,
    setIsFilterModalOpen,
    advancedFilter,
    setAdvancedFilter,
    setActiveBranchModal,
    favoriteBranchIds,
    toggleFavoriteBranch,
    setIsAddressModalOpen,
    selectedAddress,
    addProduct
  } = useApp();
  const [quickFilter, setQuickFilter] = useState<'all' | 'popular' | 'discount' | 'fast' | 'combos' | 'drinks'>('all');
  const topAnchorRef = useRef<HTMLDivElement | null>(null);

  // Quick Add Product state for admin
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [newTitleUz, setNewTitleUz] = useState('');
  const [newTitleRu, setNewTitleRu] = useState('');
  const [newPrice, setNewPrice] = useState(30000);
  const [newOldPrice, setNewOldPrice] = useState(0);
  const [newCategoryId, setNewCategoryId] = useState(categories[0]?.id || 'lavash');
  const [newDescUz, setNewDescUz] = useState('');
  const [newImage, setNewImage] = useState('https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80');

  // Dynamic Time-of-Day Greeting (UberEatsClone HomeView.java)
  const hour = new Date().getHours();
  const timeOfDay = hour >= 5 && hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const greetingText = timeOfDay === 'morning'
    ? (lang === 'uz' ? 'Xayrli tong' : 'Доброе утро')
    : timeOfDay === 'afternoon'
    ? (lang === 'uz' ? 'Xayrli kun' : 'Добрый день')
    : (lang === 'uz' ? 'Xayrli kech' : 'Добрый вечер');

  // In-place restaurant header edit state
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [draftSlogan, setDraftSlogan] = useState(appSettings.restaurantSloganUz || "Sersuv lavashlar, qarsildoq tovuq va nozik burgerlar");
  const [draftNotice, setDraftNotice] = useState(appSettings.deliveryNoticeUz || "30 daqiqa");
  const [draftThreshold, setDraftThreshold] = useState(appSettings.freeDeliveryThreshold || 120000);
  const [draftFee, setDraftFee] = useState(appSettings.defaultDeliveryFee || 15000);

  // Quick filter presets (Yandex Eats & Uzum Tezkor pattern)
  const filterChips = [
    { id: 'all' as const, labelUz: 'Barchasi', labelRu: 'Все', icon: Sparkles },
    { id: 'popular' as const, labelUz: '🔥 Eng xaridorgir', labelRu: '🔥 Популярное', icon: Flame },
    { id: 'discount' as const, labelUz: '🏷️ Chegirmalar %', labelRu: '🏷️ Скидки', icon: Percent },
    { id: 'fast' as const, labelUz: '⚡ 20 daqiqada', labelRu: '⚡ Быстро', icon: Zap },
    { id: 'combos' as const, labelUz: '🍔 Kombo setlar', labelRu: '🍔 Комбо', icon: Layers },
    { id: 'drinks' as const, labelUz: '🥤 Ichimliklar', labelRu: '🥤 Напитки', icon: Coffee },
  ];

  const hasAdvancedFilter = advancedFilter.categories.length > 0 || advancedFilter.sortBy !== 'default';

  // Apply quick filter + UberEatsClone advancedFilter logic
  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (hasAdvancedFilter) {
      if (advancedFilter.categories.length > 0) {
        list = list.filter(p => advancedFilter.categories.includes(p.categoryId));
      }
      if (advancedFilter.sortBy === 'popular') {
        list.sort((a, b) => (b.badge === 'chizzi' || b.badge === 'hit' ? 1 : 0) - (a.badge === 'chizzi' || a.badge === 'hit' ? 1 : 0));
      } else if (advancedFilter.sortBy === 'trending') {
        list.sort((a, b) => (b.badge === 'new' ? 1 : 0) - (a.badge === 'new' ? 1 : 0));
      } else if (advancedFilter.sortBy === 'fast_delivery') {
        list.sort((a, b) => a.price - b.price);
      }
      return list;
    }

    if (quickFilter === 'all') return list;
    if (quickFilter === 'popular') {
      return list.filter(p => p.badge === 'chizzi' || p.badge === 'new' || p.categoryId === 'lavash' || p.categoryId === 'burger');
    }
    if (quickFilter === 'discount') {
      return list.filter(p => p.badge === 'discount' || (p.oldPrice && p.oldPrice > p.price));
    }
    if (quickFilter === 'fast') {
      return list.filter(p => p.categoryId === 'lavash' || p.categoryId === 'shaurma' || p.categoryId === 'gazaklar');
    }
    if (quickFilter === 'combos') {
      return list.filter(p => p.categoryId === 'kombo' || p.categoryId === 'chizzi');
    }
    if (quickFilter === 'drinks') {
      return list.filter(p => p.categoryId === 'ichimliklar');
    }
    return list;
  }, [products, quickFilter, hasAdvancedFilter, advancedFilter]);

  const handleSaveHeader = (e: React.FormEvent) => {
    e.preventDefault();
    updateAppSettings({
      restaurantSloganUz: draftSlogan,
      deliveryNoticeUz: draftNotice,
      freeDeliveryThreshold: Number(draftThreshold),
      defaultDeliveryFee: Number(draftFee)
    });
    setIsEditingHeader(false);
  };

  const sloganText = appSettings.restaurantSloganUz || (
    lang === 'uz' 
      ? "Sersuv lavashlar, qarsildoq tovuq va nozik burgerlar"
      : 'Сочные лаваши, хрустящая курочка и аппетитные бургеры'
  );

  const activeBranches = useMemo(() => {
    const valid = branches.filter(b => b.status === 'active' || b.isOpen);
    return valid.length > 0 ? valid : branches;
  }, [branches]);

  return (
    <div ref={topAnchorRef} className="pb-36 bg-[#EFF0F0] dark:bg-app-bg text-gray-900 dark:text-app-text transition-colors w-full">

      {/* 0. UberEatsClone Time-of-Day Dynamic Hero + Floating Search & Filter */}
      <div className="relative overflow-hidden">
        <div className={`px-4 pt-5 pb-10 text-white relative ${
          timeOfDay === 'morning'
            ? 'bg-gradient-to-br from-brand-600 via-brand-500 to-teal-700'
            : timeOfDay === 'afternoon'
            ? 'bg-gradient-to-br from-brand-700 via-green-600 to-brand-500'
            : 'bg-gradient-to-br from-slate-900 via-brand-950 to-[#18191A]'
        }`}>
          <div className="flex items-start justify-between relative z-10">
            <div className="space-y-1">
              <div
                onClick={() => setIsAddressModalOpen(true)}
                className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-white/25 transition-colors"
              >
                <MapPin className="w-3 h-3 text-amber-300" />
                <span className="truncate max-w-[230px]">
                  {selectedAddress
                    ? selectedAddress.replace('Buvayda tumani, ', '')
                    : (lang === 'uz' ? 'Manzilni tanlang' : 'Выберите адрес')}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center space-x-2 pt-1">
                <span>{user.firstName ? `${greetingText}, ${user.firstName}!` : `${greetingText}!`}</span>
                {timeOfDay === 'morning' && <Sunrise className="w-6 h-6 text-amber-300" />}
                {timeOfDay === 'afternoon' && <Sun className="w-6 h-6 text-amber-300" />}
                {timeOfDay === 'evening' && <Moon className="w-6 h-6 text-amber-300" />}
              </h2>
              <p className="text-xs text-white/85 font-semibold">
                {lang === 'uz' ? "Bugun nima buyurtma qilamiz?" : 'Что закажем сегодня?'}
              </p>
            </div>
          </div>
          {/* Soft ambient blur glow */}
          <div className="absolute -right-8 -top-8 w-36 h-36 bg-white/15 rounded-full blur-2xl pointer-events-none" />
        </div>

        {/* Overlapping Search Bar + Filter Button (UberEatsClone HomeSearchField + HomeFilterButton) */}
        <div className="px-4 -mt-5 relative z-20 flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="flex-1 bg-white dark:bg-app-surface border border-gray-200/80 dark:border-app-border min-w-0 rounded-2xl px-4 py-3 shadow-md flex items-center space-x-2.5 text-left text-xs font-semibold text-gray-500 dark:text-app-muted hover:border-brand-500 transition-colors"
          >
            <Search className="w-4 h-4 shrink-0 text-brand-700 dark:text-brand-400" />
            <span className="truncate">{lang === 'uz' ? 'Taom yoki filial qidirish...' : 'Поиск блюд или филиала...'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFilterModalOpen(true)}
            className={`w-11 h-11 shrink-0 rounded-2xl border shadow-md flex items-center justify-center relative transition-all active:scale-95 ${
              hasAdvancedFilter
                ? 'bg-brand-500 border-brand-500 text-white'
                : 'bg-white dark:bg-app-surface border-gray-200/80 dark:border-app-border text-gray-700 dark:text-app-text hover:border-brand-500'
            }`}
            title={lang === 'uz' ? 'Filtrni sozlash' : 'Настроить фильтр'}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {hasAdvancedFilter && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                {advancedFilter.categories.length || '✓'}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 2. Stories Row */}
      <StoriesCarousel />

      {/* 3. Hero Promotional Carousel */}
      <HeroBanners />

      {/* 5. Sticky Category Bar */}
      <CategoryBar />

      {/* Admin Quick Add Product Button */}
      {isAdminLoggedIn && (
        <div className="px-4 pt-2">
          <button
            type="button"
            onClick={() => setIsAddingProduct(true)}
            className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-brand-600 via-teal-600 to-green-700 hover:from-brand-700 hover:to-green-800 text-white font-bold text-xs shadow-md active:scale-98 transition-all flex items-center justify-center space-x-2 border border-brand-400/40"
          >
            <Plus className="w-4 h-4" />
            <span>➕ Yangi Taom Qo'shish (Admin)</span>
          </button>
        </div>
      )}

      {/* 6. Uzum Tezkor / Yandex Eats Style Quick Filter Chips */}
      <div className="px-4 py-2 flex items-center space-x-2 overflow-x-auto no-scrollbar">
        {filterChips.map(chip => {
          const isSelected = quickFilter === chip.id && !hasAdvancedFilter;
          return (
            <button
              key={chip.id}
              onClick={() => {
                setAdvancedFilter({ categories: [], sortBy: 'default' });
                setQuickFilter(chip.id);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 whitespace-nowrap transition-all active:scale-95 flex items-center space-x-1.5 ${
                isSelected
                  ? 'bg-brand-500 text-white shadow-md shadow-brand-500/25'
                  : 'bg-white dark:bg-app-surface text-gray-700 dark:text-app-text border border-gray-200/80 dark:border-app-border hover:bg-gray-100 dark:hover:bg-app-raised'
              }`}
            >
              <span>{lang === 'uz' ? chip.labelUz : chip.labelRu}</span>
            </button>
          );
        })}
      </div>

      {/* 7. Product Sections with Fully Responsive Grid (Mobile 2, Tablet 3, Laptop 4, Desktop 5-6 cols) */}
      <div className="px-4 py-2 space-y-6 sm:space-y-8">
        {(quickFilter !== 'all' || hasAdvancedFilter) ? (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center space-x-2">
                <span>
                  {hasAdvancedFilter
                    ? (lang === 'uz' ? '🎯 Filtrlangan taomlar' : '🎯 Отфильтрованные блюда')
                    : filterChips.find(c => c.id === quickFilter)?.[lang === 'uz' ? 'labelUz' : 'labelRu']}
                </span>
                <span className="text-xs font-bold text-gray-400">({filteredProducts.length}{lang === 'uz' ? ' ta' : ''})</span>
              </h2>
              <button 
                onClick={() => {
                  setQuickFilter('all');
                  setAdvancedFilter({ categories: [], sortBy: 'default' });
                }}
                className="text-xs font-bold text-brand-700 dark:text-brand-400 hover:underline"
              >
                {lang === 'uz' ? 'Barchasini ko\'rish' : 'Сбросить'}
              </button>
            </div>
            
            {/* Responsive grid: phone 2, tablet 3, laptop 4, large screen 5-6 */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-4 lg:gap-5">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        ) : products.length === 0 ? (
          // First visit: the menu is still loading from the server
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-4 lg:gap-5" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="rounded-2xl bg-white dark:bg-app-surface border border-gray-100 dark:border-app-border overflow-hidden animate-pulse">
                <div className="aspect-square bg-gray-200 dark:bg-app-raised" />
                <div className="p-3 space-y-2">
                  <div className="h-3 rounded bg-gray-200 dark:bg-app-raised w-3/4" />
                  <div className="h-3 rounded bg-gray-200 dark:bg-app-raised w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          categories.map((category) => {
            const categoryProducts = products.filter((p) => p.categoryId === category.id);
            if (categoryProducts.length === 0) return null;

            return (
              <div
                key={category.id}
                id={`section-${category.id}`}
                className="scroll-mt-44"
              >
                {/* Category Title */}
                <div className="flex items-center space-x-2 mb-3">
                  <span className="text-xl sm:text-2xl">{category.icon}</span>
                  <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white tracking-tight">
                    {lang === 'uz' ? category.nameUz : category.nameRu}
                  </h2>
                  <span className="text-xs sm:text-sm font-semibold text-gray-400">
                    ({categoryProducts.length})
                  </span>
                </div>

                {/* Fully Responsive Product Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-4 lg:gap-5">
                  {categoryProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </div>
            );
          })
        )}

        {/* UberEatsClone Back To Top Button */}
        <div className="pt-4 flex justify-center">
          <button
            type="button"
            onClick={() => topAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })}
            className="px-6 py-2.5 rounded-full bg-white dark:bg-app-surface border border-gray-200 dark:border-app-border text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-app-text shadow-sm hover:border-brand-500 hover:text-brand-700 flex items-center space-x-2 active:scale-95 transition-all"
          >
            <ArrowUp className="w-4 h-4" />
            <span>{lang === 'uz' ? 'Tepaga qaytish' : 'Наверх'}</span>
          </button>
        </div>
      </div>

      {/* Secondary blocks, kept below the products so food is reached first */}
      {/* 4.6. UberEatsClone Restaurant / Branch Cards Carousel ("Buvayda Filiallari — Ommabop") */}
      <div className="px-4 pt-4 pb-2 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-black text-gray-900 dark:text-white tracking-tight">
            🔥 {lang === 'uz' ? 'Buvayda Filiallari (Yaqiningizda)' : 'Филиалы Бувайды (Рядом)'}
          </h2>
          <button
            type="button"
            onClick={() => setActiveBranchModal(activeBranches[0])}
            className="text-xs font-bold text-[#2680eb] dark:text-blue-400 uppercase flex items-center space-x-0.5 hover:underline"
          >
            <span>{lang === 'uz' ? 'Barchasi' : 'Все'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex space-x-3 overflow-x-auto no-scrollbar pb-1">
          {activeBranches.map(branch => {
            const isFav = favoriteBranchIds.includes(branch.id);
            const cover = BRANCH_COVERS[branch.id] || BRANCH_COVERS['b-buv-markaz'];
            return (
              <div
                key={branch.id}
                onClick={() => setActiveBranchModal(branch)}
                className="w-64 sm:w-72 shrink-0 bg-white dark:bg-app-surface rounded-3xl overflow-hidden border border-gray-200/70 dark:border-app-border shadow-xs hover:shadow-lg transition-all cursor-pointer group"
              >
                <div className="relative h-32">
                  <img
                    src={cover}
                    alt={branch.nameUz}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavoriteBranch(branch.id);
                    }}
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/85 dark:bg-app-surface/85 backdrop-blur-md flex items-center justify-center shadow-sm active:scale-90 transition-transform"
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'text-rose-500 fill-rose-500' : 'text-gray-700 dark:text-white'}`} />
                  </button>
                  <div className="absolute bottom-2.5 left-3 right-3 text-white">
                    <h3 className="font-bold text-sm truncate">
                      {lang === 'uz' ? branch.nameUz : branch.nameRu}
                    </h3>
                    <p className="text-xs text-gray-200 truncate">
                      {lang === 'uz' ? branch.addressUz : branch.addressRu}
                    </p>
                  </div>
                </div>

                {/* Cobalt-Blue Metric Strip (UberEatsClone RestaurantPreview style) */}
                <div className="px-3 py-2 flex items-center justify-between text-xs font-bold text-[#2680eb] dark:text-blue-400">
                  <span className="flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{lang === 'uz' ? '~30 daq' : '~30 мин'}</span>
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
            );
          })}
        </div>
      </div>

      {/* 4. Loyalty / E-Coins Bar */}
      <LoyaltyCard />

      {/* 1. Yandex Eats & Uzum Tezkor Restaurant Brand Profile Banner */}
      <div className="px-4 pt-3 pb-1">
        <div className={`p-4 rounded-3xl bg-white dark:bg-app-surface border shadow-xs space-y-2.5 relative transition-all ${
          isAdminLoggedIn && isLiveEditMode ? 'border-purple-400 dark:border-purple-600 ring-2 ring-purple-500/20' : 'border-gray-100 dark:border-app-border'
        }`}>
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <h1 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white tracking-tight">
                  JanGO{selectedBranch ? ` • ${lang === 'uz' ? selectedBranch.nameUz : selectedBranch.nameRu}` : ''}
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-800 dark:text-brand-400 text-xs font-bold border border-brand-500/40">
                  {appSettings.supportWorkingHours || (lang === 'uz' ? 'Har kuni 09:00–02:00' : 'Ежедневно 09:00–02:00')}
                </span>

                {/* Admin Live In-Place Edit Trigger */}
                {isAdminLoggedIn && isLiveEditMode && (
                  <button
                    type="button"
                    onClick={() => setIsEditingHeader(true)}
                    className="px-2 py-0.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all shadow-xs"
                    title="Shior va yetkazish ma'lumotlarini tahrirlash"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Tahrirlash</span>
                  </button>
                )}
              </div>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-app-muted">
                {sloganText}
              </p>
            </div>
            
          </div>

          {/* Quick Metrics Bar */}
          <div className="pt-2.5 border-t border-gray-100 dark:border-app-border flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-gray-600 dark:text-app-muted">
            <div className="flex items-center space-x-1.5 font-bold text-[#2680eb] dark:text-blue-400">
              <Clock className="w-3.5 h-3.5" />
              <span>{(lang === 'uz' ? appSettings.deliveryNoticeUz : appSettings.deliveryNoticeRu) || (lang === 'uz' ? '~30 daqiqa' : '~30 минут')}</span>
            </div>
            <span className="text-gray-300 dark:text-gray-500">&bull;</span>
            <div className="flex items-center space-x-1 font-semibold text-gray-700 dark:text-app-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
              <span>{lang === 'uz' ? '100% halol' : '100% халяль'}</span>
            </div>
            <span className="text-gray-300 dark:text-gray-500">&bull;</span>
            <div className="font-semibold text-gray-700 dark:text-app-muted">
              <span>
                {appSettings.freeDeliveryThreshold
                  ? (lang === 'uz'
                    ? `${(appSettings.freeDeliveryThreshold / 1000)} ming so'mdan bepul`
                    : `Бесплатно от ${(appSettings.freeDeliveryThreshold / 1000)} тыс.`)
                  : `${(appSettings.defaultDeliveryFee ?? 15000).toLocaleString('ru-RU')} so'm`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4.5. UberEatsClone Style 2x4 (Mobile) / 1x8 (Desktop) Category Tiles */}
      <div className="px-4 pt-3 pb-1">
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {categories.filter(c => products.some(p => p.categoryId === c.id)).slice(0, 8).map(cat => {
            const isActive = advancedFilter.categories.includes(cat.id);
            return (
              <button
                key={`tile_${cat.id}`}
                type="button"
                onClick={() => {
                  const el = document.getElementById(`section-${cat.id}`);
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                  } else {
                    setAdvancedFilter(prev => ({ ...prev, categories: [cat.id] }));
                  }
                }}
                className="flex flex-col items-center space-y-1 group active:scale-95 transition-transform"
              >
                <div className={`w-full aspect-square max-w-[56px] rounded-2xl flex items-center justify-center text-2xl shadow-2xs border transition-colors ${
                  isActive
                    ? 'bg-brand-500 border-brand-500 text-white'
                    : 'bg-white dark:bg-app-surface border-gray-200/70 dark:border-app-border group-hover:border-brand-500'
                }`}>
                  <span>{cat.icon}</span>
                </div>
                <span className="text-xs font-extrabold text-gray-700 dark:text-app-text truncate w-full text-center">
                  {lang === 'uz' ? cat.nameUz : cat.nameRu}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick In-Place Header Edit Modal */}
      {isEditingHeader && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Edit3 className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">✏️ Restoran & Shiorni Tahrirlash</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsEditingHeader(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHeader} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Restoran Shiori (Slogan):
                </label>
                <textarea
                  rows={2}
                  value={draftSlogan}
                  onChange={(e) => setDraftSlogan(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Yetkazish Vaqti (Notice / ETA):
                </label>
                <input
                  type="text"
                  value={draftNotice}
                  onChange={(e) => setDraftNotice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Standart yetkazish (so'm):
                  </label>
                  <input
                    type="number"
                    value={draftFee}
                    onChange={(e) => setDraftFee(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Bepul yetkazish chegarasi:
                  </label>
                  <input
                    type="number"
                    value={draftThreshold}
                    onChange={(e) => setDraftThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsEditingHeader(false)}
                  className="px-3.5 py-2 bg-gray-100 dark:bg-app-raised rounded-xl font-bold text-xs"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md active:scale-95 flex items-center space-x-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Saqlash</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Add Product Modal */}
      {isAddingProduct && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-brand-300 dark:border-brand-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Plus className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                <h3 className="font-bold text-sm">➕ Yangi Taom Qo'shish</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsAddingProduct(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form 
              onSubmit={(e) => {
                e.preventDefault();
                addProduct({
                  id: `prod-${Date.now()}`,
                  titleUz: newTitleUz,
                  titleRu: newTitleRu || newTitleUz,
                  price: Number(newPrice),
                  oldPrice: newOldPrice ? Number(newOldPrice) : undefined,
                  categoryId: newCategoryId as any,
                  descriptionUz: newDescUz,
                  descriptionRu: newDescUz,
                  image: newImage,
                  inStock: true,
                  badge: 'new',
                  badgeTextUz: 'Yangi'
                });
                setIsAddingProduct(false);
                setNewTitleUz('');
                setNewTitleRu('');
                setNewDescUz('');
              }} 
              className="space-y-3 text-xs"
            >
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Taom Nomi (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={newTitleUz}
                  onChange={(e) => setNewTitleUz(e.target.value)}
                  placeholder="Masalan: Maxsus Shaurma"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-brand-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Narxi (so'm):
                  </label>
                  <input
                    type="number"
                    value={newPrice}
                    onChange={(e) => setNewPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Eski narxi (so'm):
                  </label>
                  <input
                    type="number"
                    value={newOldPrice}
                    onChange={(e) => setNewOldPrice(Number(e.target.value))}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Kategoriya:
                </label>
                <select
                  value={newCategoryId}
                  onChange={(e) => setNewCategoryId(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.icon} {c.nameUz}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Tavsifi / Tarkibi:
                </label>
                <textarea
                  rows={2}
                  value={newDescUz}
                  onChange={(e) => setNewDescUz(e.target.value)}
                  placeholder="Tovuq go'shti, pomidor, bodring, sous..."
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Rasm URL manzili:
                </label>
                <input
                  type="text"
                  value={newImage}
                  onChange={(e) => setNewImage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  required
                />
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddingProduct(false)}
                  className="px-3.5 py-2 bg-gray-100 dark:bg-app-raised rounded-xl font-bold text-xs"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl shadow-md active:scale-95 flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Qo'shish</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
