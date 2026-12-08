import React from 'react';
import { ShoppingBag, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const FloatingCartBar: React.FC = () => {
  const { cartCount, cartTotal, activeTab, setActiveTab, lang } = useApp();

  if (cartCount === 0 || activeTab === 'cart') return null;

  return (
    <div className="fixed bottom-[62px] left-0 right-0 z-20 px-4 max-w-lg mx-auto pointer-events-none">
      <div 
        onClick={() => setActiveTab('cart')}
        className="pointer-events-auto bg-emerald-600 hover:bg-emerald-700 active:scale-98 transition-all p-3.5 rounded-2xl shadow-xl shadow-emerald-900/20 text-white flex items-center justify-between cursor-pointer"
      >
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
            <ShoppingBag className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-xs font-bold leading-tight">
              {lang === 'uz' ? `Savatda ${cartCount} ta taom` : `В корзине ${cartCount} блюд`}
            </div>
            <div className="text-[11px] text-emerald-100 font-semibold leading-tight">
              {cartTotal.toLocaleString()} {lang === 'uz' ? 'so\'m' : 'сум'}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-1 text-xs font-black uppercase tracking-wider bg-white/20 px-3 py-1.5 rounded-xl">
          <span>{lang === 'uz' ? 'Savatga' : 'Корзина'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  );
};
