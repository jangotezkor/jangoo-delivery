import React, { useState } from 'react';
import { Plus, Minus, Edit3, Trash2, X, Check, Heart } from 'lucide-react';
import { Product } from '../types';
import { useApp } from '../context/AppContext';

interface ProductCardProps {
  product: Product;
}

const ProductCardComponent: React.FC<ProductCardProps> = ({ product }) => {
  const { 
    lang, 
    addToCart, 
    cart, 
    updateQuantity, 
    setActiveProductModal,
    isAdminLoggedIn,
    isLiveEditMode,
    updateProduct,
    deleteProduct,
    favoriteProductIds,
    toggleFavoriteProduct
  } = useApp();

  const isFavorite = favoriteProductIds.includes(product.id);

  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(product.titleUz);
  const [draftPrice, setDraftPrice] = useState(product.price);
  const [draftOldPrice, setDraftOldPrice] = useState(product.oldPrice || 0);
  const [draftDesc, setDraftDesc] = useState(product.descriptionUz);
  const [draftImage, setDraftImage] = useState(product.image);
  const [draftInStock, setDraftInStock] = useState(product.inStock !== false);

  // Find total count of this product in cart
  const itemsInCart = cart.filter(i => i.product.id === product.id);
  const totalCount = itemsInCart.reduce((sum, i) => sum + i.quantity, 0);

  const isOutOfStock = product.inStock === false;

  const handleCardClick = () => {
    setActiveProductModal(product);
  };

  const handlePlus = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    if (product.sizes || product.addons) {
      setActiveProductModal(product);
    } else {
      addToCart(product);
    }
  };

  const handleMinus = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (itemsInCart.length > 0) {
      const lastItem = itemsInCart[itemsInCart.length - 1];
      updateQuantity(lastItem.cartItemId, -1);
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    updateProduct({
      ...product,
      titleUz: draftTitle,
      price: Number(draftPrice),
      oldPrice: draftOldPrice ? Number(draftOldPrice) : undefined,
      descriptionUz: draftDesc,
      image: draftImage,
      inStock: draftInStock
    });
    setIsEditing(false);
  };

  return (
    <>
      <div 
        onClick={handleCardClick}
        className={`bg-white dark:bg-[#242526] rounded-3xl p-3 border transition-all duration-200 active:scale-[0.98] flex flex-col justify-between cursor-pointer group relative ${
          isAdminLoggedIn && isLiveEditMode 
            ? 'border-purple-400 dark:border-purple-600 shadow-md ring-2 ring-purple-500/20' 
            : 'border-gray-100/90 dark:border-[#3A3B3C] shadow-2xs hover:shadow-lg hover:border-[#7AC943] dark:hover:border-[#7AC943]'
        }`}
      >
        <div>
          {/* Product Image Container */}
          <div className="relative w-full aspect-4/3 rounded-2xl overflow-hidden bg-gray-50 dark:bg-[#18191A] mb-2.5">
            <img
              src={product.image}
              alt={lang === 'uz' ? product.titleUz : product.titleRu}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />

            {/* Admin Live Quick Edit & Delete Triggers or Favorite Heart */}
            {isAdminLoggedIn ? (
              <div className="absolute top-2 right-2 z-20 flex items-center space-x-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsEditing(true);
                  }}
                  className="px-2 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-lg text-[10px] font-black flex items-center space-x-1 active:scale-95 transition-all"
                  title="Taomni tahrirlash"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Tahrir</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Haqiqatan ham "${product.titleUz}" taomini butunlay o'chirmoqchimisiz?`)) {
                      deleteProduct(product.id);
                    }
                  }}
                  className="p-1 bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-lg active:scale-95 transition-all"
                  title="Taomni o'chirish"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavoriteProduct(product.id);
                }}
                className="absolute top-2 right-2 z-20 w-7 h-7 rounded-full bg-white/85 dark:bg-[#242526]/85 backdrop-blur-md shadow-sm flex items-center justify-center active:scale-90 transition-transform"
                title={isFavorite ? "Sevimlilardan o'chirish" : "Sevimlilarga qo'shish"}
              >
                <Heart className={`w-3.5 h-3.5 transition-colors ${isFavorite ? 'text-rose-500 fill-rose-500' : 'text-gray-600 dark:text-gray-300'}`} />
              </button>
            )}

            {/* Out of Stock Overlay */}
            {isOutOfStock && (
              <div className="absolute inset-0 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-2 z-10">
                <span className="px-2.5 py-1 rounded-xl bg-red-600/90 text-white text-[11px] font-black uppercase tracking-wider shadow-md">
                  Tugagan
                </span>
              </div>
            )}

            {/* Halal / Fresh indicator + Badge */}
            <div className="absolute top-2 left-2 z-10 flex items-center space-x-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#242526] shadow-sm inline-block" title="100% Halol" />
              {product.badge && (
                <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shadow-sm text-white ${
                  product.badge === 'discount' ? 'bg-gradient-to-r from-red-500 to-rose-600' :
                  product.badge === 'chizzi' ? 'bg-gradient-to-r from-amber-500 to-orange-500' :
                  product.badge === 'new' ? 'bg-gradient-to-r from-emerald-600 to-green-600' :
                  'bg-emerald-600'
                }`}>
                  {lang === 'uz' ? product.badgeTextUz : product.badgeTextRu}
                </span>
              )}
            </div>

            {/* Weight / Calories if available */}
            {product.weight && (
              <div className="absolute bottom-1.5 right-1.5">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-md">
                  {product.weight}
                </span>
              </div>
            )}
          </div>

          {/* Title & Description */}
          <h3 className="font-extrabold text-sm sm:text-base text-gray-900 dark:text-white leading-snug line-clamp-1 group-hover:text-[#7AC943] dark:group-hover:text-[#7AC943] transition-colors">
            {lang === 'uz' ? product.titleUz : product.titleRu}
          </h3>
          <p className="text-xs text-gray-500 dark:text-[#B1B3B7] line-clamp-2 mt-1 leading-relaxed">
            {lang === 'uz' ? product.descriptionUz : product.descriptionRu}
          </p>
        </div>

        {/* Bottom Price & Counter / Add Button */}
        <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-[#3A3B3C] flex items-center justify-between">
          <div>
            <div className="flex items-baseline space-x-1">
              <span className="text-sm sm:text-base font-black text-gray-900 dark:text-white">
                {product.price.toLocaleString()}
              </span>
              <span className="text-[11px] font-bold text-gray-500 dark:text-[#B1B3B7]">
                {lang === 'uz' ? "so'm" : 'сум'}
              </span>
            </div>
            {product.oldPrice && (
              <span className="text-[10px] text-gray-400 line-through block">
                {product.oldPrice.toLocaleString()} {lang === 'uz' ? "so'm" : 'сум'}
              </span>
            )}
          </div>

          {/* Action Button or Quantity Stepper */}
          {isOutOfStock ? (
            <span className="px-3 py-1.5 rounded-2xl bg-gray-100 dark:bg-[#18191A] text-gray-400 dark:text-[#B1B3B7] font-extrabold text-xs cursor-not-allowed">
              Tugagan
            </span>
          ) : totalCount > 0 ? (
            <div 
              onClick={(e) => e.stopPropagation()} 
              className="flex items-center space-x-1 bg-emerald-50 dark:bg-[#18191A] border border-emerald-300 dark:border-[#3A3B3C] rounded-2xl p-1 shadow-2xs"
            >
              <button
                onClick={handleMinus}
                className="w-7 h-7 rounded-xl bg-white dark:bg-[#242526] text-emerald-700 dark:text-[#7AC943] shadow-2xs flex items-center justify-center hover:bg-emerald-100 dark:hover:bg-[#3A3B3C] active:scale-90 transition-all font-bold"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-black text-emerald-950 dark:text-[#7AC943] w-5 text-center">
                {totalCount}
              </span>
              <button
                onClick={handlePlus}
                className="w-7 h-7 rounded-xl bg-[#7AC943] text-white shadow-2xs flex items-center justify-center hover:bg-emerald-600 active:scale-90 transition-all font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={handlePlus}
              className="px-3 py-1.5 rounded-2xl bg-[#7AC943]/15 hover:bg-[#7AC943] dark:hover:bg-[#7AC943] text-emerald-800 dark:text-[#7AC943] hover:text-white dark:hover:text-white border border-[#7AC943]/40 font-extrabold text-xs active:scale-95 transition-all shadow-2xs flex items-center space-x-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'uz' ? "Qo'shish" : 'В корзину'}</span>
            </button>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* QUICK IN-PLACE PRODUCT EDIT MODAL (ADMIN ONLY) */}
      {/* ============================================================== */}
      {isEditing && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Edit3 className="w-4 h-4 text-purple-600" />
                <h3 className="font-black text-sm">✏️ Taomni Jonli Tahrirlash</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsEditing(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Taom Nomi (Uzbek):
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Narxi (so'm):
                  </label>
                  <input
                    type="number"
                    value={draftPrice}
                    onChange={(e) => setDraftPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Eski narxi (so'm):
                  </label>
                  <input
                    type="number"
                    value={draftOldPrice}
                    onChange={(e) => setDraftOldPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Tavsifi / Masalliqlar:
                </label>
                <textarea
                  rows={2}
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Rasm URL manzili:
                </label>
                <input
                  type="text"
                  value={draftImage}
                  onChange={(e) => setDraftImage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700">
                <span className="font-bold text-gray-700 dark:text-slate-300">Sotuvda mavjudligi:</span>
                <button
                  type="button"
                  onClick={() => setDraftInStock(!draftInStock)}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition-all ${
                    draftInStock 
                      ? 'bg-emerald-600 text-white' 
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {draftInStock ? 'Sotuvda bor ✓' : 'Tugagan ✗'}
                </button>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Haqiqatan ham "${product.titleUz}" taomini o'chirmoqchimisiz?`)) {
                      deleteProduct(product.id);
                      setIsEditing(false);
                    }
                  }}
                  className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl flex items-center space-x-1"
                  title="O'chirish"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="text-[11px] font-bold">O'chirish</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-3.5 py-2 bg-gray-100 dark:bg-slate-800 rounded-xl font-bold text-xs"
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md active:scale-95 flex items-center space-x-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Saqlash</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export const ProductCard = React.memo(ProductCardComponent);
