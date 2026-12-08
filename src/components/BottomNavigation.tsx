import React from 'react';
import { Utensils, ReceiptText, ShoppingCart, Zap, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const BottomNavigation: React.FC = () => {
  const { activeTab, setActiveTab, cartCount, lang } = useApp();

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
    },
    {
      id: 'cart' as const,
      labelUz: 'Savat',
      labelRu: 'Корзина',
      icon: ShoppingCart,
      badge: cartCount > 0 ? cartCount : undefined,
    },
    {
      id: 'promos' as const,
      labelUz: 'Aksiyalar',
      labelRu: 'Акции',
      icon: Zap,
    },
    {
      id: 'profile' as const,
      labelUz: 'Profil',
      labelRu: 'Профиль',
      icon: User,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 max-w-lg mx-auto p-2 pointer-events-none">
      <div className="bg-white/95 dark:bg-[#242526]/95 backdrop-blur-xl border border-gray-200/90 dark:border-[#3A3B3C] rounded-3xl shadow-xl shadow-gray-900/10 dark:shadow-black/50 py-1.5 px-2 flex items-center justify-around pointer-events-auto transition-colors">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className="flex-1 flex flex-col items-center justify-center py-1.5 relative group focus:outline-hidden active:scale-90 transition-all"
            >
              {/* Icon Container with subtle active pill glow */}
              <div className={`relative px-3 py-1 rounded-2xl transition-all ${
                isActive 
                  ? 'bg-[#7AC943]/15 text-[#7AC943]' 
                  : 'text-gray-400 dark:text-[#B1B3B7] group-hover:text-gray-600 dark:group-hover:text-white'
              }`}>
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${
                    isActive ? 'scale-110 stroke-[2.5]' : 'stroke-[1.8]'
                  }`}
                />

                {/* Cart Badge */}
                {item.badge !== undefined && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center px-1 shadow-sm border-2 border-white dark:border-[#242526] animate-pulse">
                    {item.badge}
                  </span>
                )}
              </div>

              {/* Label */}
              <span
                className={`text-[10px] font-extrabold mt-0.5 tracking-tight transition-colors ${
                  isActive ? 'text-emerald-800 dark:text-[#7AC943]' : 'text-gray-400 dark:text-[#B1B3B7]'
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
