import React, { useState, useEffect } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, Plus, Minus, Check, Flame, Weight, Heart, MessageSquare, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductSize, ProductAddon } from '../types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export const ProductDetailModal: React.FC = () => {
  const { 
    activeProductModal, 
    setActiveProductModal, 
    lang, 
    addToCart, 
    favoriteProductIds, 
    toggleFavoriteProduct,
    isAdminLoggedIn,
    deleteProduct
  } = useApp();
  
  const [selectedSize, setSelectedSize] = useState<ProductSize | undefined>(undefined);
  const [selectedAddons, setSelectedAddons] = useState<ProductAddon[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (activeProductModal) {
      setSelectedSize(activeProductModal.sizes ? activeProductModal.sizes[0] : undefined);
      setSelectedAddons([]);
      setQuantity(1);
      setRemarks('');
    }
  }, [activeProductModal]);

  useBodyScrollLock(!!activeProductModal);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(!!activeProductModal, () => setActiveProductModal(null));

  if (!activeProductModal) return null;

  const isFav = favoriteProductIds.includes(activeProductModal.id);

  const toggleAddon = (addon: ProductAddon) => {
    setSelectedAddons(prev => {
      const exists = prev.some(a => a.id === addon.id);
      if (exists) {
        return prev.filter(a => a.id !== addon.id);
      } else {
        return [...prev, addon];
      }
    });
  };

  const unitPrice = activeProductModal.price + 
    (selectedSize ? selectedSize.priceDelta : 0) + 
    selectedAddons.reduce((sum, a) => sum + a.price, 0);

  const totalPrice = unitPrice * quantity;

  const handleAddToCart = () => {
    addToCart(activeProductModal, selectedSize, selectedAddons, quantity, remarks);
    setActiveProductModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      {/* Click outside backdrop */}
      <div 
        className="absolute inset-0" 
        onClick={() => setActiveProductModal(null)} 
      />

      {/* Modal Card / Bottom Sheet */}
      <div className="relative z-10 w-full max-w-lg max-h-[90dvh] bg-white dark:bg-app-surface rounded-t-3xl sm:rounded-3xl border-t sm:border border-gray-100 dark:border-app-border shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200">
        
        {/* Top Action Buttons: Delete (Admin) + Favorite + Close */}
        <div className="absolute top-4 right-4 z-20 flex items-center space-x-2">
          {isAdminLoggedIn && (
            <button
              type="button"
              onClick={() => {
                if (confirm(`Haqiqatan ham "${activeProductModal.titleUz}" taomini butunlay o'chirmoqchimisiz?`)) {
                  deleteProduct(activeProductModal.id);
                  setActiveProductModal(null);
                }
              }}
              className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white shadow-md flex items-center space-x-1 text-xs font-bold active:scale-90 transition-transform"
              title="Taomni o'chirish"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>O'chirish</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleFavoriteProduct(activeProductModal.id)}
            className="w-9 h-9 rounded-full bg-white/85 dark:bg-app-surface/85 backdrop-blur-md shadow-md flex items-center justify-center active:scale-90 transition-transform"
          >
            <Heart className={`w-4 h-4 ${isFav ? 'text-rose-500 fill-rose-500' : 'text-gray-700 dark:text-app-text'}`} />
          </button>
          <button
            onClick={() => setActiveProductModal(null)}
            className="w-9 h-9 rounded-full bg-white/85 dark:bg-app-surface/85 backdrop-blur-md shadow-md flex items-center justify-center text-gray-700 dark:text-app-text hover:bg-white dark:hover:bg-app-hover active:scale-90 transition-transform"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto overscroll-contain no-scrollbar pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
          {/* Header Image */}
          <div className="relative w-full aspect-[4/3] max-h-[42dvh] sm:max-h-80 shrink-0 overflow-hidden bg-gray-100 dark:bg-app-raised">
            <img
              src={activeProductModal.image}
              alt={activeProductModal.titleUz}
              className="block w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
          </div>

          <div className="p-5">
            {/* Title & Metadata */}
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white leading-tight">
                  {lang === 'uz' ? activeProductModal.titleUz : activeProductModal.titleRu}
                </h2>
                <div className="flex items-center space-x-3 text-xs text-gray-500 dark:text-app-muted mt-1.5">
                  {activeProductModal.weight && (
                    <span className="flex items-center space-x-1">
                      <Weight className="w-3.5 h-3.5 text-gray-400 dark:text-gray-400" />
                      <span>{activeProductModal.weight}</span>
                    </span>
                  )}
                  {activeProductModal.calories && (
                    <span className="flex items-center space-x-1 text-amber-600 dark:text-amber-400 font-semibold">
                      <Flame className="w-3.5 h-3.5" />
                      <span>{activeProductModal.calories} kcal</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Description */}
            <p className="text-sm text-gray-600 dark:text-app-muted mt-3 leading-relaxed">
              {lang === 'uz' ? activeProductModal.descriptionUz : activeProductModal.descriptionRu}
            </p>

            {/* Size Options (if available) */}
            {activeProductModal.sizes && activeProductModal.sizes.length > 0 && (
              <div className="mt-5">
                <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-2">
                  {lang === 'uz' ? "O'lchamni tanlang" : 'Выберите размер'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {activeProductModal.sizes.map((size) => {
                    const isSelected = selectedSize?.id === size.id;
                    return (
                      <button
                        key={size.id}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        className={`p-2.5 rounded-xl border text-center transition-all ${
                          isSelected
                            ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:border-brand-500 text-brand-800 dark:text-brand-300 font-bold shadow-xs'
                            : 'border-gray-200 dark:border-app-border bg-gray-50 dark:bg-app-raised/80 text-gray-700 dark:text-app-muted font-medium hover:bg-gray-100 dark:hover:bg-app-raised'
                        }`}
                      >
                        <div className="text-xs">{lang === 'uz' ? size.nameUz : size.nameRu}</div>
                        {size.priceDelta > 0 && (
                          <div className="text-xs text-brand-700 dark:text-brand-400 font-bold mt-0.5">
                            +{size.priceDelta.toLocaleString('ru-RU')} so'm
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Addons / Toppings (if available) */}
            {activeProductModal.addons && activeProductModal.addons.length > 0 && (
              <div className="mt-5">
                <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-2">
                  {lang === 'uz' ? "Qo'shimchalar va souslar" : 'Добавки и соусы'}
                </label>
                <div className="space-y-2">
                  {activeProductModal.addons.map((addon) => {
                    const isChecked = selectedAddons.some(a => a.id === addon.id);
                    return (
                      <div
                        key={addon.id}
                        onClick={() => toggleAddon(addon)}
                        className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                          isChecked
                            ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/40 dark:border-brand-500'
                            : 'border-gray-200 dark:border-app-border bg-gray-50/50 dark:bg-app-raised/50 hover:bg-gray-100/50 dark:hover:bg-app-raised/80'
                        }`}
                      >
                        <div className="flex items-center space-x-3">
                          <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                            isChecked
                              ? 'bg-brand-600 border-brand-600 text-white'
                              : 'bg-white dark:bg-app-raised border-gray-300 dark:border-app-border'
                          }`}>
                            {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                          <span className="text-xs font-semibold text-gray-800 dark:text-app-text">
                            {lang === 'uz' ? addon.nameUz : addon.nameRu}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-brand-700 dark:text-brand-400">
                          +{addon.price.toLocaleString('ru-RU')} so'm
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dish Remarks / Izoh (UberEatsClone DishView feature) */}
            <div className="mt-5">
              <label className="flex items-center space-x-1.5 text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-2">
                <MessageSquare className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
                <span>{lang === 'uz' ? 'Oshxona uchun izoh (ixtiyoriy)' : 'Примечание для кухни (необязательно)'}</span>
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={lang === 'uz' ? "Masalan: Piyozsiz, achchiq sous ko'proq soling..." : 'Например: без лука, больше соуса...'}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-50 dark:bg-app-bg border border-gray-200 dark:border-app-border text-xs font-semibold text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-hidden focus:border-brand-500"
              />
            </div>
          </div>
        </div>

        {/* Sticky Bottom Actions Bar */}
        <div className="absolute bottom-0 left-0 right-0 p-3 min-[360px]:p-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white dark:bg-app-surface border-t border-gray-100 dark:border-app-border flex flex-wrap items-center gap-2 min-[360px]:gap-3">
          {activeProductModal.inStock === false ? (
            <div className="w-full py-3.5 px-4 bg-gray-100 dark:bg-app-raised text-gray-500 dark:text-app-muted font-extrabold text-sm rounded-2xl text-center border border-gray-200 dark:border-app-border">
              {lang === 'uz' ? "Ushbu taom vaqtincha tugagan (Stop-list)" : "Блюдо временно недоступно (Стоп-лист)"}
            </div>
          ) : (
            <>
              {/* Quantity Stepper */}
              <div className="flex items-center space-x-1 min-[360px]:space-x-2 bg-gray-100 dark:bg-app-raised rounded-2xl p-1 min-[360px]:p-1.5 shrink-0">
                <button
                  onClick={() => setQuantity(q => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  className="w-8 h-8 rounded-xl bg-white dark:bg-app-hover disabled:opacity-40 text-gray-800 dark:text-app-text shadow-xs flex items-center justify-center active:scale-90 transition-transform"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-extrabold text-sm w-5 text-center text-gray-900 dark:text-white">
                  {quantity}
                </span>
                <button
                  onClick={() => setQuantity(q => q + 1)}
                  className="w-8 h-8 rounded-xl bg-white dark:bg-app-hover text-gray-800 dark:text-app-text shadow-xs flex items-center justify-center active:scale-90 transition-transform"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Add to Cart Submit Button */}
              <button
                onClick={handleAddToCart}
                className="grow basis-[11rem] min-w-0 py-3.5 px-4 bg-brand-600 hover:bg-brand-700 active:scale-98 transition-all text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-brand-700/20 flex items-center justify-between gap-2"
              >
                <span className="min-w-0 truncate text-left">{lang === 'uz' ? "Savatga qo'shish" : 'Добавить в корзину'}</span>
                <span className="whitespace-nowrap">{totalPrice.toLocaleString('ru-RU')} {lang === 'uz' ? "so'm" : 'сум'}</span>
              </button>
            </>
          )}
        </div>

      </div>
    </div>
  );
};
