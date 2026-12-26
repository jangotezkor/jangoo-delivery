import React, { useLayoutEffect, useRef } from 'react';
import { Bell, MapPin, Heart } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Header: React.FC = () => {
  const { 
    lang,
    selectedAddress, 
    deliveryType, 
    selectedBranch, 
    setIsAddressModalOpen,
    isNotificationsOpen,
    setIsNotificationsOpen,
    setIsFavoritesOpen,
    favoriteProductIds,
    favoriteBranchIds,
    products,
    branches,
    unreadNotificationsCount,
    appSettings
  } = useApp();

  const headerRef = useRef<HTMLElement | null>(null);

  // Publish the header height: the category bar sticks right below it
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--app-header-h', `${el.offsetHeight}px`);
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty('--app-header-h');
    };
  }, []);

  // Count only favourites that still exist (same rule as the favourites modal and profile)
  const totalFavorites =
    favoriteProductIds.filter(id => products.some(p => p.id === id)).length +
    favoriteBranchIds.filter(id => branches.some(b => b.id === id)).length;
  const showUnreadDot = !isNotificationsOpen && unreadNotificationsCount > 0;

  const displayAddress = deliveryType === 'delivery' 
    ? (selectedAddress || (lang === 'uz' ? 'Manzilini belgilang' : 'Укажите адрес'))
    : (lang === 'uz' ? selectedBranch.nameUz : selectedBranch.nameRu);

  return (
    <header ref={headerRef} className="bg-white/95 dark:bg-app-bg/95 backdrop-blur-md sticky top-0 z-30 px-4 pt-3 pb-2.5 shadow-xs border-b border-gray-100/80 dark:border-app-border transition-colors duration-200">
      {/* Top Brand & Actions Bar */}
      <div className="flex items-center justify-between gap-2">
        {/* Brand Logo - Styled as JanGO Tezkor / Delivery */}
        <div className="flex items-center space-x-2.5 cursor-pointer select-none min-w-0">
          <div className="w-[36px] h-[36px] shrink-0 rounded-2xl bg-gradient-to-tr from-brand-500 to-brand-600 text-white flex items-center justify-center font-black text-lg shadow-md shadow-brand-500/25">
            J
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center space-x-1 leading-none min-w-0 whitespace-nowrap overflow-hidden">
              <span className="text-[min(1.25rem,5.6vw)] font-black tracking-tight text-gray-900 dark:text-white transition-colors">
                JanGO
              </span>
              <span className="text-[min(1.25rem,5.6vw)] font-black tracking-tight text-brand-700 dark:text-brand-400">
                Tezkor
              </span>
            </div>
            <span className="text-[min(0.75rem,3.4vw)] font-semibold text-gray-500 dark:text-app-muted tracking-wide mt-0.5 truncate">
              Fast Food & Delivery
            </span>
          </div>
        </div>

        {/* Action icons */}
        <div className="flex items-center space-x-1 shrink-0">
          {/* Favorites Button (UberEatsClone FavoriteRestaurants) */}
          <button 
            onClick={() => setIsFavoritesOpen(true)}
            className="w-[40px] h-[40px] min-[360px]:w-[44px] min-[360px]:h-[44px] flex items-center justify-center rounded-2xl bg-gray-50 dark:bg-app-surface hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-gray-200/80 dark:border-app-border text-rose-500 relative active:scale-90 transition-all shadow-2xs"
            aria-label={lang === 'uz' ? 'Sevimlilar' : 'Избранное'}
            title={lang === 'uz' ? 'Sevimlilar' : 'Избранное'}
          >
            <Heart className={`w-5 h-5 ${totalFavorites > 0 ? 'fill-rose-500' : ''}`} />
            {totalFavorites > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center border border-white dark:border-app-border">
                {totalFavorites}
              </span>
            )}
          </button>

          {/* Notifications Bell */}
          <button 
            onClick={() => setIsNotificationsOpen(true)}
            className="w-[40px] h-[40px] min-[360px]:w-[44px] min-[360px]:h-[44px] flex items-center justify-center rounded-2xl bg-gray-50 dark:bg-app-surface hover:bg-gray-100 dark:hover:bg-app-raised border border-gray-200/80 dark:border-app-border text-gray-700 dark:text-gray-200 relative active:scale-90 transition-all shadow-2xs"
            aria-label={lang === 'uz' ? 'Bildirishnomalar' : 'Уведомления'}
          >
            <Bell className="w-5 h-5" />
            {showUnreadDot && (
              <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-white dark:ring-app-surface" aria-label="Yangi xabar"></span>
            )}
          </button>
        </div>
      </div>

      {/* Delivery Address Pill Banner (Modern EVOS & Yandex style) */}
      <div 
        onClick={() => setIsAddressModalOpen(true)}
        className="mt-2.5 flex items-center justify-between p-2.5 bg-gradient-to-r from-gray-50 to-brand-50/40 dark:from-app-surface dark:to-brand-950/20 hover:from-gray-100 dark:hover:from-app-raised active:scale-[0.99] transition-all border border-gray-200/80 dark:border-app-border rounded-2xl cursor-pointer shadow-2xs group"
      >
        <div className="flex items-center space-x-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-white dark:bg-app-bg shadow-xs border border-gray-200/80 dark:border-app-border flex items-center justify-center text-brand-700 dark:text-brand-400 shrink-0 group-hover:scale-105 transition-transform">
            <MapPin className="w-4 h-4" />
          </div>
          <div className="text-left min-w-0">
            <p className="text-sm font-semibold text-gray-900 dark:text-white leading-tight truncate">
              {displayAddress}
            </p>
            <p className="text-xs text-brand-700 dark:text-brand-400 font-bold leading-tight mt-0.5 flex items-center space-x-1 min-w-0">
              <span className="shrink-0">⏱</span>
              <span className="truncate">
                {deliveryType === 'delivery'
                  ? (lang === 'uz' ? appSettings.deliveryNoticeUz : appSettings.deliveryNoticeRu)
                  : (lang === 'uz' ? '~15 daqiqada tayyor' : 'Готов через ~15 минут')}
              </span>
            </p>
          </div>
        </div>
        <div className="w-7 h-7 rounded-xl bg-white dark:bg-app-bg flex items-center justify-center text-gray-400 dark:text-gray-300 group-hover:text-brand-700 border border-gray-200/80 dark:border-app-border text-xs shrink-0 ml-2 transition-colors">
          ❯
        </div>
      </div>
    </header>
  );
};
