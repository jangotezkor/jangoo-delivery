import React, { useState, useEffect } from 'react';
import { Edit3, Check, X, Sparkles, Trash2, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PromoBanner } from '../types';
import { useLoyaltyEnabled } from '../hooks/useLoyalty';
import { isLoyaltyBanner } from '../utils/loyalty';

export const HeroBanners: React.FC = () => {
  const { 
    lang, 
    setSelectedCategory, 
    banners, 
    isAdminLoggedIn, 
    isLiveEditMode, 
    updateBanner,
    deleteBanner,
    addBanner
  } = useApp();
  const [activeIndex, setActiveIndex] = useState(0);
  const loyalty = useLoyaltyEnabled();
  const visible = loyalty ? banners : banners.filter(b => !isLoyaltyBanner(b));
  // the list can get shorter (settings arrive after the banners)
  const shownIndex = activeIndex < visible.length ? activeIndex : 0;

  // Editing banner state
  const [editingBanner, setEditingBanner] = useState<PromoBanner | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftBadge, setDraftBadge] = useState('');
  const [draftImage, setDraftImage] = useState('');
  const [draftBtnText, setDraftBtnText] = useState('');

  // Adding banner state
  const [isAddingBanner, setIsAddingBanner] = useState(false);
  const [newTitleUz, setNewTitleUz] = useState('');
  const [newTitleRu, setNewTitleRu] = useState('');
  const [newSubtitleUz, setNewSubtitleUz] = useState('');
  const [newBadgeUz, setNewBadgeUz] = useState('AKSIYA');
  const [newImage, setNewImage] = useState('https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&auto=format&fit=crop&q=80');
  const [newBtnTextUz, setNewBtnTextUz] = useState('Buyurtma berish');

  // Auto-slide every 5s when not editing
  useEffect(() => {
    if (visible.length === 0 || editingBanner) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % visible.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [visible.length, editingBanner]);

  const handleBannerClick = (banner: PromoBanner) => {
    if (editingBanner) return;
    if (banner.targetCategoryId) {
      setSelectedCategory(banner.targetCategoryId);
      const el = document.getElementById(`section-${banner.targetCategoryId}`);
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const openEdit = (b: PromoBanner, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingBanner(b);
    setDraftTitle(b.titleUz);
    setDraftSubtitle(b.subtitleUz);
    setDraftBadge(b.badgeUz);
    setDraftImage(b.image);
    setDraftBtnText(b.buttonTextUz);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;
    const result = await updateBanner({
      ...editingBanner,
      titleUz: draftTitle,
      subtitleUz: draftSubtitle,
      badgeUz: draftBadge,
      image: draftImage,
      buttonTextUz: draftBtnText
    });
    if (!result.ok) return; // keep the form: the typed values are not lost
    setEditingBanner(null);
  };

  if (visible.length === 0) return null;

  return (
    <div className="pb-2.5 px-4 transition-colors">
      {/* Banner Card Container */}
      <div className={`relative isolate overflow-hidden rounded-3xl shadow-sm transition-all ${
        isAdminLoggedIn && isLiveEditMode ? 'ring-2 ring-purple-500/40' : ''
      }`}>
        <div 
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${shownIndex * 100}%)` }}
        >
          {visible.map((banner) => (
            <div
              key={banner.id}
              onClick={() => handleBannerClick(banner)}
              className="w-full shrink-0 relative min-h-44 sm:min-h-52 md:min-h-64 bg-brand-950 cursor-pointer overflow-hidden flex items-center"
            >
              {/* Full-bleed image with one overlay gradient for the text */}
              <img
                src={banner.image}
                alt=""
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-brand-950/95 via-brand-950/70 to-brand-950/10" />

              {/* Text content on left */}
              <div className="relative z-10 w-4/5 sm:w-3/5 min-w-0 px-4 py-5 sm:p-6 text-white flex flex-col justify-center">
                <span className="inline-block max-w-full truncate px-2.5 py-1 mb-2 text-xs font-bold uppercase tracking-wide rounded-md bg-white/20 text-white backdrop-blur-sm self-start shadow-xs">
                  {lang === 'uz' ? banner.badgeUz : banner.badgeRu}
                </span>
                <h3 className="text-lg sm:text-xl md:text-2xl font-black leading-tight line-clamp-2">
                  {lang === 'uz' ? banner.titleUz : banner.titleRu}
                </h3>
                <p className="text-xs sm:text-sm text-white/90 mt-1 line-clamp-1">
                  {lang === 'uz' ? banner.subtitleUz : banner.subtitleRu}
                </p>
                <div className="mt-3 sm:mt-4">
                  <span className="inline-flex items-center min-h-10 text-xs sm:text-sm font-bold text-white bg-brand-700 px-4 rounded-full shadow-xs">
                    {(lang === 'uz' ? banner.buttonTextUz : banner.buttonTextRu || banner.buttonTextUz) || (lang === 'uz' ? 'Buyurtma berish' : 'Заказать')}
                  </span>
                </div>
              </div>

              {/* Admin In-Place Quick Edit Trigger */}
              {isAdminLoggedIn && (
                <div className="absolute top-3 right-3 z-20 flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={(e) => openEdit(banner, e)}
                    className="px-2.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-xl text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
                    title="Bannerni tahrirlash / o'chirish"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Tahrirlash</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsAddingBanner(true);
                    }}
                    className="px-2.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl shadow-xl text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
                    title="Yangi banner qo'shish"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Yangi</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Pagination Dots */}
      <div className="flex items-center justify-center space-x-1.5 mt-2.5">
        {visible.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setActiveIndex(idx)}
            className={`transition-all duration-300 rounded-full h-1.5 ${
              idx === shownIndex 
                ? 'w-6 bg-brand-600' 
                : 'w-1.5 bg-gray-200 dark:bg-app-hover hover:bg-gray-300'
            }`}
            aria-label={`Slide ${idx + 1}`}
          />
        ))}
      </div>

      {/* Quick In-Place Banner Edit Modal */}
      {editingBanner && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">✏️ Aksiya Bannerini Tahrirlash</h3>
              </div>
              <button 
                type="button"
                onClick={() => setEditingBanner(null)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Bosh Sarlavha:
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Qisqa Tavsif:
                </label>
                <input
                  type="text"
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Belgi (Badge):
                  </label>
                  <input
                    type="text"
                    value={draftBadge}
                    onChange={(e) => setDraftBadge(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Tugma matni:
                  </label>
                  <input
                    type="text"
                    value={draftBtnText}
                    onChange={(e) => setDraftBtnText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Rasm URL manzili:
                </label>
                <input
                  type="text"
                  value={draftImage}
                  onChange={(e) => setDraftImage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Haqiqatan ham ushbu "${editingBanner.titleUz}" bannerini o'chirmoqchimisiz?`)) {
                      deleteBanner(editingBanner.id);
                      setEditingBanner(null);
                    }
                  }}
                  className="px-3 py-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl flex items-center space-x-1 font-bold text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>O'chirish</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setEditingBanner(null)}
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
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Add Banner Modal */}
      {isAddingBanner && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Plus className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">➕ Yangi Aksiya Banneri Qo'shish</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsAddingBanner(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form 
              onSubmit={async (e) => {
                e.preventDefault();
                const result = await addBanner({
                  id: `banner-${Date.now()}`,
                  titleUz: newTitleUz,
                  titleRu: newTitleRu || newTitleUz,
                  subtitleUz: newSubtitleUz,
                  subtitleRu: newSubtitleUz,
                  badgeUz: newBadgeUz,
                  badgeRu: newBadgeUz,
                  image: newImage,
                  buttonTextUz: newBtnTextUz,
                  buttonTextRu: newBtnTextUz,
                  tagColor: '#10b981'
                });
                if (!result.ok) return;
                setIsAddingBanner(false);
                setNewTitleUz('');
                setNewTitleRu('');
                setNewSubtitleUz('');
              }} 
              className="space-y-3 text-xs"
            >
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Bosh Sarlavha (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={newTitleUz}
                  onChange={(e) => setNewTitleUz(e.target.value)}
                  placeholder="Masalan: JanGO Kombo Set"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Qisqa Tavsif:
                </label>
                <input
                  type="text"
                  value={newSubtitleUz}
                  onChange={(e) => setNewSubtitleUz(e.target.value)}
                  placeholder="Masalan: 2 ta lavash + Coca Cola 1L sovga"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Belgi (Badge):
                  </label>
                  <input
                    type="text"
                    value={newBadgeUz}
                    onChange={(e) => setNewBadgeUz(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Tugma matni:
                  </label>
                  <input
                    type="text"
                    value={newBtnTextUz}
                    onChange={(e) => setNewBtnTextUz(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  />
                </div>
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
                  onClick={() => setIsAddingBanner(false)}
                  className="px-3.5 py-2 bg-gray-100 dark:bg-app-raised rounded-xl font-bold text-xs"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md active:scale-95 flex items-center space-x-1"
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
