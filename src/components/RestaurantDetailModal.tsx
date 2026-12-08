import React, { useState } from 'react';
import { ArrowLeft, Heart, ShoppingCart, Star, Clock, MapPin, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from './ProductCard';

const BRANCH_IMAGES: Record<string, string> = {
  'b-buv-markaz': 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=900&auto=format&fit=crop&q=80',
  'b-jaloyir': 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=900&auto=format&fit=crop&q=80',
  'b-bachqir': 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=900&auto=format&fit=crop&q=80',
  'b-qum': 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=900&auto=format&fit=crop&q=80',
};

export const RestaurantDetailModal: React.FC = () => {
  const {
    activeBranchModal,
    setActiveBranchModal,
    favoriteBranchIds,
    toggleFavoriteBranch,
    categories,
    products,
    cartCount,
    setActiveTab,
    setSelectedBranch,
    lang
  } = useApp();

  const [selectedCatId, setSelectedCatId] = useState<string>('all');

  if (!activeBranchModal) return null;

  const isFav = favoriteBranchIds.includes(activeBranchModal.id);
  const coverImage = BRANCH_IMAGES[activeBranchModal.id] || BRANCH_IMAGES['b-buv-markaz'];

  const branchDishes = products.filter(p =>
    (selectedCatId === 'all' || p.categoryId === selectedCatId) &&
    (!p.branchId || p.branchId === activeBranchModal.id)
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#EFF0F0] dark:bg-[#18191A] text-gray-900 dark:text-[#E4E6EA] flex flex-col overflow-y-auto no-scrollbar animate-in fade-in duration-150">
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
            className="w-10 h-10 rounded-full bg-white/90 dark:bg-[#242526]/90 backdrop-blur-md text-gray-900 dark:text-white flex items-center justify-center shadow-lg active:scale-90 transition-transform"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => toggleFavoriteBranch(activeBranchModal.id)}
              className="w-10 h-10 rounded-full bg-white/90 dark:bg-[#242526]/90 backdrop-blur-md flex items-center justify-center shadow-lg active:scale-90 transition-transform"
            >
              <Heart className={`w-5 h-5 ${isFav ? 'text-rose-500 fill-rose-500' : 'text-gray-700 dark:text-white'}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedBranch(activeBranchModal);
                setActiveBranchModal(null);
                setActiveTab('cart');
              }}
              className="w-10 h-10 rounded-full bg-white/90 dark:bg-[#242526]/90 backdrop-blur-md text-gray-900 dark:text-white flex items-center justify-center shadow-lg relative active:scale-90 transition-transform"
            >
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#7AC943] text-white text-[10px] font-black flex items-center justify-center border-2 border-white">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Overlapping RestDetails Floating Card */}
      <div className="px-4 -mt-10 relative z-20">
        <div className="bg-white dark:bg-[#242526] rounded-3xl p-4 shadow-xl border border-gray-100 dark:border-[#3A3B3C] text-center space-y-2">
          <div className="flex items-center justify-center space-x-2">
            <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white">
              {lang === 'uz' ? activeBranchModal.nameUz : activeBranchModal.nameRu}
            </h2>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeBranchModal.isOpen
                ? 'bg-[#7AC943]/15 text-[#7AC943]'
                : 'bg-red-500/15 text-red-500'
            }`}>
              {activeBranchModal.isOpen ? 'Ochiq' : 'Yopiq'}
            </span>
          </div>

          <p className="text-xs text-gray-500 dark:text-[#B1B3B7]">
            {lang === 'uz' ? activeBranchModal.addressUz : activeBranchModal.addressRu}
          </p>

          {/* Metrics Row (Cobalt Blue UberEatsClone highlight) */}
          <div className="flex items-center justify-center space-x-4 pt-2 border-t border-gray-100 dark:border-[#3A3B3C] text-xs font-bold text-[#2680eb]">
            <span className="flex items-center space-x-1">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>{activeBranchModal.rating}/5</span>
            </span>
            <span className="flex items-center space-x-1">
              <Clock className="w-4 h-4" />
              <span>25-35 min</span>
            </span>
            <span className="flex items-center space-x-1">
              <MapPin className="w-4 h-4" />
              <span>{activeBranchModal.distance}</span>
            </span>
          </div>

          <div className="flex items-center justify-center space-x-3 pt-1 text-[11px] text-gray-500 dark:text-[#B1B3B7]">
            <span>⏱ {activeBranchModal.workHours}</span>
            <span>&bull;</span>
            <a href={`tel:${activeBranchModal.phone}`} className="flex items-center space-x-1 text-emerald-600 dark:text-[#7AC943] font-bold">
              <Phone className="w-3 h-3" />
              <span>{activeBranchModal.phone}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Category Pill Tabs (RestTab) */}
      <div className="px-4 pt-4 pb-2 flex items-center space-x-2 overflow-x-auto no-scrollbar sticky top-0 bg-[#EFF0F0]/95 dark:bg-[#18191A]/95 backdrop-blur-md z-10">
        <button
          type="button"
          onClick={() => setSelectedCatId('all')}
          className={`px-3.5 py-1.5 rounded-2xl text-xs font-bold shrink-0 border transition-all ${
            selectedCatId === 'all'
              ? 'bg-[#7AC943] text-white border-[#7AC943] shadow-sm'
              : 'bg-white dark:bg-[#242526] text-gray-600 dark:text-[#B1B3B7] border-gray-300 dark:border-[#3A3B3C]'
          }`}
        >
          {lang === 'uz' ? 'Barchasi' : 'Все'}
        </button>
        {categories.map(cat => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCatId(cat.id)}
            className={`px-3.5 py-1.5 rounded-2xl text-xs font-bold shrink-0 border transition-all flex items-center space-x-1 ${
              selectedCatId === cat.id
                ? 'bg-[#7AC943] text-white border-[#7AC943] shadow-sm'
                : 'bg-white dark:bg-[#242526] text-gray-600 dark:text-[#B1B3B7] border-gray-300 dark:border-[#3A3B3C]'
            }`}
          >
            <span>{cat.icon}</span>
            <span>{lang === 'uz' ? cat.nameUz : cat.nameRu}</span>
          </button>
        ))}
      </div>

      {/* Menu Grid (2 cols mobile, 4 cols desktop/tablet) */}
      <div className="px-4 py-3 pb-24">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {branchDishes.map(dish => (
            <ProductCard key={dish.id} product={dish} />
          ))}
        </div>
      </div>
    </div>
  );
};
