import React, { useLayoutEffect, useRef } from 'react';
import { Utensils, ReceiptText, ShoppingCart, Store, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const BottomNavigation: React.FC = () => {
  const { activeTab, setActiveTab, cartCount, activeOrders, lang } = useApp();
  const navRef = useRef<HTMLElement | null>(null);

  // Publish the nav height so floating bars can sit exactly above it
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--bottom-nav-h', `${nav.offsetHeight}px`);
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(nav);
    return () => {
      ro?.disconnect();
      root.style.removeProperty('--bottom-nav-h');
    };
  }, []);

  const navItems = [
    {
      id: 'menu' as const,
      labelUz: 'Menyu',
      labelRu: 'Меню',
      icon: Utensils,
    },
    {
      id: 'orders' as const,
      labelUz: 'Buyurtmalar',
      labelRu: 'Заказы',
      icon: ReceiptText,
      badge: activeOrders.length > 0 ? activeOrders.length : undefined,
    },
    {
      id: 'cart' as const,
      labelUz: 'Savat',
      labelRu: 'Корзина',
      icon: ShoppingCart,
      badge: cartCount > 0 ? cartCount : undefined,
    },
    {
      id: 'kitchens' as const,
      labelUz: 'Oshxonalar',
      labelRu: 'Кухни',
      icon: Store,
    },
    {
      id: 'profile' as const,
      labelUz: 'Profil',
      labelRu: 'Профиль',
      icon: User,
    },
  ];

  return (
    <nav ref={navRef} className="fixed bottom-0 left-0 right-0 z-30 max-w-lg mx-auto p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pointer-events-none">
      <div className="bg-white/95 dark:bg-app-surface/95 backdrop-blur-xl border border-gray-200/90 dark:border-app-border rounded-3xl shadow-xl shadow-gray-900/10 dark:shadow-black/50 py-1.5 px-1 flex items-center justify-around pointer-events-auto transition-colors">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex-auto min-w-0 min-h-11 flex flex-col items-center justify-center py-1.5 relative group focus:outline-hidden active:scale-90 transition-all"
            >
              {/* Icon Container with subtle active pill glow */}
              <div className={`relative px-2.5 min-[360px]:px-3 py-1 rounded-2xl transition-all ${
                isActive 
                  ? 'bg-brand-500/15 text-brand-700 dark:text-brand-400' 
                  : 'text-gray-500 dark:text-app-muted group-hover:text-gray-700 dark:group-hover:text-white'
              }`}>
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${
                    isActive ? 'scale-110 stroke-[2.5]' : 'stroke-[1.8]'
                  }`}
                />

                {/* Cart Badge */}
                {item.badge !== undefined && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-brand-700 text-white text-xs font-bold rounded-full flex items-center justify-center px-1 shadow-sm border-2 border-white dark:border-app-border">
                    {item.badge}
                  </span>
                )}
              </div>

              {/* Label */}
              <span
                className={`max-w-full truncate px-0.5 text-[11px] min-[360px]:text-xs font-semibold mt-0.5 tracking-tight transition-colors ${
                  isActive ? 'text-brand-800 dark:text-brand-400' : 'text-gray-500 dark:text-app-muted'
                }`}
              >
                {lang === 'uz' ? item.labelUz : item.labelRu}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
