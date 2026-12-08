import React from 'react';
import { Search, Bell, MapPin, Sun, Moon, Heart } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Header: React.FC = () => {
  const { 
    lang, 
    setLang, 
    theme,
    toggleTheme,
    selectedAddress, 
    deliveryType, 
    selectedBranch, 
    setIsAddressModalOpen,
    setIsSearchOpen,
    setIsNotificationsOpen,
    setIsFavoritesOpen,
    favoriteProductIds,
    favoriteBranchIds
  } = useApp();

  const totalFavorites = favoriteProductIds.length + favoriteBranchIds.length;

  const toggleLanguage = () => {
    setLang(lang === 'uz' ? 'ru' : 'uz');
  };

  const displayAddress = deliveryType === 'delivery' 
    ? (selectedAddress || (lang === 'uz' ? 'Manzilini belgilang' : 'Укажите адрес'))
    : (lang === 'uz' ? selectedBranch.nameUz : selectedBranch.nameRu);

  return (
    <header className="bg-white/95 dark:bg-[#18191A]/95 backdrop-blur-md sticky top-0 z-30 px-4 pt-3 pb-2.5 shadow-xs border-b border-gray-100/80 dark:border-[#3A3B3C] transition-colors duration-200">
      {/* Top Brand & Actions Bar */}
      <div className="flex items-center justify-between">
        {/* Brand Logo - Styled as Jangoo Tezkor / Delivery */}
        <div className="flex items-center space-x-2.5 cursor-pointer select-none">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#7AC943] to-emerald-600 text-white flex items-center justify-center font-black text-lg shadow-md shadow-[#7AC943]/25">
            J
          </div>
          <div className="flex flex-col">
            <div className="flex items-center space-x-1 leading-none">
              <span className="text-xl font-black tracking-tight text-gray-900 dark:text-white transition-colors">
                Jangoo
              </span>
              <span className="text-xl font-black tracking-tight text-[#7AC943]">
                Tezkor
              </span>
            </div>
            <span className="text-[10px] font-bold text-amber-500 tracking-wider uppercase mt-0.5">
              ⚡️ Fast Food & Delivery
            </span>
          </div>
        </div>

        {/* Action icons */}
        <div className="flex items-center space-x-1.5">
          {/* Day / Night Theme Toggle */}
          <button 
            onClick={toggleTheme}
            className="w-9 h-9 flex items-center justify-center rounded-2xl bg-gray-50 dark:bg-[#242526] hover:bg-gray-100 dark:hover:bg-[#3A3B3C] border border-gray-200/80 dark:border-[#3A3B3C] text-gray-700 dark:text-amber-400 active:scale-90 transition-all shadow-2xs"
            title={theme === 'dark' ? (lang === 'uz' ? "Kun rejimi" : "Светлая тема") : (lang === 'uz' ? "Tun rejimi" : "Тёмная тема")}
            aria-label="Theme toggle"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400 fill-amber-400/20" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700 fill-slate-700/20" />
            )}
          </button>

          {/* Search Button */}
          <button 
            onClick={() => setIsSearchOpen(true)}
            className="w-9 h-9 flex items-center justify-center rounded-2xl bg-gray-50 dark:bg-[#242526] hover:bg-gray-100 dark:hover:bg-[#3A3B3C] border border-gray-200/80 dark:border-[#3A3B3C] text-gray-700 dark:text-gray-200 active:scale-90 transition-all shadow-2xs"
            aria-label="Qidirish"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Favorites Button (UberEatsClone FavoriteRestaurants) */}
          <button 
            onClick={() => setIsFavoritesOpen(true)}
            className="w-9 h-9 flex items-center justify-center rounded-2xl bg-gray-50 dark:bg-[#242526] hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-gray-200/80 dark:border-[#3A3B3C] text-rose-500 relative active:scale-90 transition-all shadow-2xs"
            aria-label="Sevimlilar"
            title={lang === 'uz' ? 'Sevimlilar' : 'Избранное'}
          >
            <Heart className={`w-4 h-4 ${totalFavorites > 0 ? 'fill-rose-500' : ''}`} />
            {totalFavorites > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center border border-white dark:border-[#242526]">
                {totalFavorites}
              </span>
            )}
          </button>

          {/* Language Switcher */}
          <button 
            onClick={toggleLanguage}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-2xl bg-gray-50 dark:bg-[#242526] hover:bg-gray-100 dark:hover:bg-[#3A3B3C] border border-gray-200/80 dark:border-[#3A3B3C] text-xs font-bold text-gray-800 dark:text-gray-200 active:scale-90 transition-all shadow-2xs"
          >
            <span className="text-sm">{lang === 'uz' ? '🇺🇿' : '🇷🇺'}</span>
            <span className="uppercase text-[11px] font-extrabold">{lang}</span>
          </button>

          {/* Notifications Bell */}
          <button 
            onClick={() => setIsNotificationsOpen(true)}
            className="w-9 h-9 flex items-center justify-center rounded-2xl bg-gray-50 dark:bg-[#242526] hover:bg-gray-100 dark:hover:bg-[#3A3B3C] border border-gray-200/80 dark:border-[#3A3B3C] text-gray-700 dark:text-gray-200 relative active:scale-90 transition-all shadow-2xs"
            aria-label="Xabarlar"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-2 right-2 w-2 h-2 bg-[#7AC943] rounded-full ring-2 ring-white dark:ring-[#242526] animate-pulse"></span>
          </button>
        </div>
      </div>

      {/* Delivery Address Pill Banner (Modern EVOS & Yandex style) */}
      <div 
        onClick={() => setIsAddressModalOpen(true)}
        className="mt-2.5 flex items-center justify-between p-2.5 bg-gradient-to-r from-gray-50 to-emerald-50/40 dark:from-[#242526] dark:to-emerald-950/20 hover:from-gray-100 dark:hover:from-[#2c2d2e] active:scale-[0.99] transition-all border border-gray-200/80 dark:border-[#3A3B3C] rounded-2xl cursor-pointer shadow-2xs group"
      >
        <div className="flex items-center space-x-3 truncate">
          <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#18191A] shadow-xs border border-gray-200/80 dark:border-[#3A3B3C] flex items-center justify-center text-[#7AC943] shrink-0 group-hover:scale-105 transition-transform">
            <MapPin className="w-4 h-4" />
          </div>
          <div className="text-left truncate">
            <p className="text-xs font-black text-gray-900 dark:text-white leading-tight truncate">
              {displayAddress}
            </p>
            <p className="text-[11px] text-[#7AC943] font-bold leading-tight mt-0.5 flex items-center space-x-1">
              <span>⏱</span>
              <span>
                {deliveryType === 'delivery'
                  ? (lang === 'uz' ? 'Yarim soatda yetkazamiz' : 'Доставим за полчаса')
                  : (lang === 'uz' ? '15 daqiqada tayyor' : 'Готов через 15 минут')}
              </span>
            </p>
          </div>
        </div>
        <div className="w-7 h-7 rounded-xl bg-white dark:bg-[#18191A] flex items-center justify-center text-gray-400 dark:text-gray-300 group-hover:text-[#7AC943] border border-gray-200/80 dark:border-[#3A3B3C] text-xs shrink-0 ml-2 transition-colors">
          ❯
        </div>
      </div>
    </header>
  );
};
