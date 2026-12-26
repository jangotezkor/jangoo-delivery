import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Story } from '../types';
import { Plus, Edit2, Trash2, X, Check, Sparkles, Tag } from 'lucide-react';
import { useStoryPlaylist } from '../utils/promoStories';
import { formatSum } from '../utils/format';

export const StoriesCarousel: React.FC = () => {
  const { 
    lang, 
    setActiveStory, 
    promoCodes,
    isAdminLoggedIn,
    addStory,
    updateStory,
    deleteStory 
  } = useApp();

  const playlist = useStoryPlaylist();
  const [isAddingStory, setIsAddingStory] = useState(false);
  const [newTitleUz, setNewTitleUz] = useState('');
  const [newTitleRu, setNewTitleRu] = useState('');
  const [newThumbnail, setNewThumbnail] = useState('https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80');
  const [newSlideTitle, setNewSlideTitle] = useState('');
  const [newSlideSub, setNewSlideSub] = useState('');

  const [editingStory, setEditingStory] = useState<Story | null>(null);
  const [draftTitleUz, setDraftTitleUz] = useState('');
  const [draftTitleRu, setDraftTitleRu] = useState('');
  const [draftThumbnail, setDraftThumbnail] = useState('');

  const openEdit = (s: Story, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingStory(s);
    setDraftTitleUz(s.titleUz);
    setDraftTitleRu(s.titleRu);
    setDraftThumbnail(s.thumbnail);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStory) return;
    const result = await updateStory({
      ...editingStory,
      titleUz: draftTitleUz,
      titleRu: draftTitleRu || draftTitleUz,
      thumbnail: draftThumbnail
    });
    if (!result.ok) return;
    setEditingStory(null);
  };

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitleUz) return;
    const result = await addStory({
      id: `story-${Date.now()}`,
      titleUz: newTitleUz,
      titleRu: newTitleRu || newTitleUz,
      thumbnail: newThumbnail,
      slides: [
        {
          id: `slide-1`,
          image: newThumbnail,
          titleUz: newSlideTitle || newTitleUz,
          titleRu: newSlideTitle || newTitleRu || newTitleUz,
          subtitleUz: newSlideSub || "JanGO Fast Food Buvayda yangiliklari",
          subtitleRu: newSlideSub || "Новости JanGO Fast Food",
          actionTextUz: "Buyurtma berish"
        }
      ]
    });
    if (!result.ok) return;
    setIsAddingStory(false);
    setNewTitleUz('');
    setNewTitleRu('');
    setNewSlideTitle('');
    setNewSlideSub('');
  };

  // Promo tiles already show the discount: their label is the code to use
  const title = (s: Story) => {
    const promo = s.id.startsWith('promo-') ? promoCodes.find(p => `promo-${p.id}` === s.id) : undefined;
    if (promo) return promo.code;
    return lang === 'ru' ? s.titleRu || s.titleUz : s.titleUz;
  };

  // Nothing to show for customers: no empty strip
  if (playlist.length === 0 && !isAdminLoggedIn) return null;

  return (
    <>
      <div className="py-3 px-4 transition-colors">
        <div className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth py-1 items-start">
          
          {/* Admin Add Story Tile */}
          {isAdminLoggedIn && (
            <button
              onClick={() => setIsAddingStory(true)}
              className="flex flex-col items-center shrink-0 group focus:outline-hidden"
              title="Yangi Story qo'shish"
            >
              <div className="w-16 h-16 rounded-2xl p-[2px] border-2 border-dashed border-purple-500 bg-purple-50 dark:bg-purple-950/40 group-active:scale-95 transition-transform flex items-center justify-center">
                <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-md">
                  <Plus className="w-4 h-4" />
                </div>
              </div>
              <span className="text-xs font-bold text-purple-700 dark:text-purple-300 mt-1 max-w-[68px] truncate text-center">
                + Story
              </span>
            </button>
          )}

          {playlist.map((story) => {
            const isPromo = story.id.startsWith('promo-');
            const promo = isPromo ? promoCodes.find(p => `promo-${p.id}` === story.id) : undefined;
            const badge = promo ? (promo.discountType === 'percentage' ? `${promo.discountValue}%` : formatSum(promo.discountValue)) : '';
            return (
            <div key={story.id} className="relative group shrink-0">
              <button
                type="button"
                onClick={() => setActiveStory(story)}
                aria-label={title(story)}
                className="flex flex-col items-center shrink-0 focus:outline-hidden"
              >
                {/* Story tile with a brand ring */}
                <div className="w-16 h-16 rounded-2xl p-[2px] bg-gradient-to-tr from-brand-700 to-brand-400 group-active:scale-95 motion-reduce:group-active:scale-100 transition-transform shadow-xs">
                  <div className="w-full h-full rounded-[14px] overflow-hidden bg-gray-900 border-2 border-white dark:border-app-border">
                    {isPromo ? (
                      <div className="w-full h-full bg-gradient-to-br from-brand-800 to-brand-950 flex flex-col items-center justify-center text-white">
                        <Tag className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                        <span className="text-xs font-black leading-tight">{badge}</span>
                      </div>
                    ) : (
                      <img
                        src={story.thumbnail}
                        alt=""
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    )}
                  </div>
                </div>
                {/* Story title */}
                <span className="text-xs font-semibold text-gray-700 dark:text-app-muted mt-1 max-w-[72px] truncate text-center">
                  {title(story)}
                </span>
              </button>

              {/* Admin Quick Edit Trigger (not for generated promo stories) */}
              {isAdminLoggedIn && !isPromo && (
                <button
                  type="button"
                  onClick={(e) => openEdit(story, e)}
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center shadow-md text-xs z-10 active:scale-90 transition-transform"
                  title="Storyni tahrirlash / o'chirish"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            );
          })}
        </div>
      </div>

      {/* Edit Story Modal */}
      {editingStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">📱 Storyni Tahrirlash</h3>
              </div>
              <button 
                type="button"
                onClick={() => setEditingStory(null)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Story Nomi (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={draftTitleUz}
                  onChange={(e) => setDraftTitleUz(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Story Nomi (Ruscha):
                </label>
                <input
                  type="text"
                  value={draftTitleRu}
                  onChange={(e) => setDraftTitleRu(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Thumbnail / Rasm URL manzili:
                </label>
                <input
                  type="text"
                  value={draftThumbnail}
                  onChange={(e) => setDraftThumbnail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  required
                />
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Haqiqatan ham "${editingStory.titleUz}" storysini o'chirmoqchimisiz?`)) {
                      deleteStory(editingStory.id);
                      setEditingStory(null);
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
                    onClick={() => setEditingStory(null)}
                    className="px-3 py-2 bg-gray-100 dark:bg-app-raised rounded-xl font-bold text-xs"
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

      {/* Add Story Modal */}
      {isAddingStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Plus className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">➕ Yangi Story Qo'shish</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsAddingStory(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNew} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Story Nomi (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={newTitleUz}
                  onChange={(e) => setNewTitleUz(e.target.value)}
                  placeholder="Masalan: Yangi Lavash"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Rasm / Thumbnail URL:
                </label>
                <input
                  type="text"
                  value={newThumbnail}
                  onChange={(e) => setNewThumbnail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Katta Sarlavha:
                </label>
                <input
                  type="text"
                  value={newSlideTitle}
                  onChange={(e) => setNewSlideTitle(e.target.value)}
                  placeholder="Masalan: Bugun 20% Chegirma!"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Qisqa Tavsif:
                </label>
                <input
                  type="text"
                  value={newSlideSub}
                  onChange={(e) => setNewSlideSub(e.target.value)}
                  placeholder="Barcha filiallarimizda amal qiladi"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddingStory(false)}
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
    </>
  );
};
