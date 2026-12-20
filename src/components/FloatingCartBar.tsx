import React, { useLayoutEffect, useRef } from 'react';
import { ShoppingBag, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const FloatingCartBar: React.FC = () => {
  const { cartCount, cartTotal, activeTab, setActiveTab, lang } = useApp();

  const barRef = useRef<HTMLDivElement>(null);
  const visible = cartCount > 0 && activeTab !== 'cart';

  useLayoutEffect(() => {
    const root = document.documentElement;
    const el = barRef.current;
    if (!visible || !el) return;
    const update = () => root.style.setProperty('--cart-bar-h', `${el.offsetHeight + 8}px`);
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.setProperty('--cart-bar-h', '0px');
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      ref={barRef}
      className="fixed left-0 right-0 z-30 px-4 max-w-lg mx-auto pointer-events-none"
      style={{ bottom: 'calc(var(--bottom-nav-h, calc(5.5rem + env(safe-area-inset-bottom))) + 0.5rem)' }}
    >
      <div 
        onClick={() => setActiveTab('cart')}
        className="pointer-events-auto bg-brand-600 hover:bg-brand-700 active:scale-98 transition-all p-3.5 rounded-2xl shadow-xl shadow-brand-900/20 text-white flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center space-x-3 min-w-0">
          <div className="w-8 h-8 shrink-0 rounded-xl bg-white/20 flex items-center justify-center">
            <ShoppingBag className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight truncate">
              {lang === 'uz' ? `Savatda ${cartCount} ta taom` : `В корзине ${cartCount} блюд`}
            </div>
            <div className="text-sm text-brand-50 font-semibold leading-tight whitespace-nowrap">
              {cartTotal.toLocaleString('ru-RU')} {lang === 'uz' ? 'so\'m' : 'сум'}
            </div>
          </div>
        </div>

        <div className="shrink-0 flex items-center space-x-1 text-xs font-bold uppercase tracking-wider bg-white/20 px-3 py-1.5 rounded-xl">
          <span className="hidden min-[360px]:inline">{lang === 'uz' ? 'Savatga' : 'Корзина'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  );
};
