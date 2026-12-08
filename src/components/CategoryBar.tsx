import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Category, CategoryId } from '../types';
import { Plus, Edit2, Trash2, X, Check, Layers } from 'lucide-react';

export const CategoryBar: React.FC = () => {
  const { 
    lang, 
    categories, 
    selectedCategory, 
    setSelectedCategory,
    isAdminLoggedIn,
    updateCategory,
    deleteCategory,
    addCategory
  } = useApp();

  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [draftNameUz, setDraftNameUz] = useState('');
  const [draftNameRu, setDraftNameRu] = useState('');
  const [draftIcon, setDraftIcon] = useState('');
  const [draftBadge, setDraftBadge] = useState('');

  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCatId, setNewCatId] = useState('');
  const [newNameUz, setNewNameUz] = useState('');
  const [newNameRu, setNewNameRu] = useState('');
  const [newIcon, setNewIcon] = useState('🍔');

  const handleSelect = (catId: CategoryId) => {
    setSelectedCategory(catId);
    const element = document.getElementById(`section-${catId}`);
    if (element) {
      const headerOffset = 130;
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  };

  const openEdit = (cat: Category, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingCategory(cat);
    setDraftNameUz(cat.nameUz);
    setDraftNameRu(cat.nameRu);
    setDraftIcon(cat.icon);
    setDraftBadge(cat.badge || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    updateCategory({
      ...editingCategory,
      nameUz: draftNameUz,
      nameRu: draftNameRu,
      icon: draftIcon,
      badge: draftBadge || undefined
    });
    setEditingCategory(null);
  };

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatId || !newNameUz) return;
    addCategory({
      id: newCatId.toLowerCase().trim() as any,
      nameUz: newNameUz,
      nameRu: newNameRu || newNameUz,
      icon: newIcon || '🍔'
    });
    setIsAddingCategory(false);
    setNewCatId('');
    setNewNameUz('');
    setNewNameRu('');
  };

  return (
    <>
      <div className="sticky top-[108px] z-20 bg-white/95 dark:bg-[#18191A]/95 backdrop-blur-md border-b border-gray-100 dark:border-[#3A3B3C] py-2.5 px-4 shadow-2xs transition-colors">
        <div className="flex space-x-2.5 overflow-x-auto no-scrollbar scroll-smooth items-center">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <div key={cat.id} className="relative group shrink-0">
                <button
                  onClick={() => handleSelect(cat.id)}
                  className={`flex flex-col items-center justify-between min-w-[78px] px-2 py-2 h-[82px] rounded-2xl border transition-all active:scale-95 ${
                    isSelected
                      ? 'bg-gradient-to-b from-emerald-50 to-emerald-100/60 dark:from-emerald-950/60 dark:to-emerald-900/40 border-[#7AC943] shadow-sm shadow-[#7AC943]/20 ring-1 ring-[#7AC943]'
                      : 'bg-white dark:bg-[#242526] border-gray-200/90 dark:border-[#3A3B3C] hover:bg-gray-50 dark:hover:bg-[#2c2d2e]'
                  }`}
                >
                  {/* Category Icon / Badge */}
                  <div className="relative w-9 h-9 flex items-center justify-center text-2xl transition-transform group-hover:scale-110">
                    <span>{cat.icon}</span>
                    {cat.badge && (
                      <span className={`absolute -top-1 -right-2 text-[9px] font-black px-1.5 py-0.2 rounded-full leading-tight text-white shadow-xs ${
                        cat.id === 'aksiyalar' ? 'bg-red-500' :
                        cat.id === 'yangiliklar' ? 'bg-emerald-500' :
                        'bg-amber-500'
                      }`}>
                        {cat.badge}
                      </span>
                    )}
                  </div>

                  {/* Category Name */}
                  <span className={`text-[11px] font-extrabold text-center leading-tight line-clamp-2 max-w-[80px] break-words ${
                    isSelected ? 'text-emerald-800 dark:text-[#7AC943]' : 'text-gray-700 dark:text-[#E4E6EA]'
                  }`}>
                    {lang === 'uz' ? cat.nameUz : cat.nameRu}
                  </span>
                </button>

                {/* Admin Quick Edit Trigger */}
                {isAdminLoggedIn && (
                  <button
                    type="button"
                    onClick={(e) => openEdit(cat, e)}
                    className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center shadow-md text-[10px] z-10 active:scale-90 transition-transform"
                    title="Kategoriyani tahrirlash / o'chirish"
                  >
                    <Edit2 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Admin Add Category Button */}
          {isAdminLoggedIn && (
            <button
              type="button"
              onClick={() => setIsAddingCategory(true)}
              className="shrink-0 flex flex-col items-center justify-center min-w-[78px] px-2 py-2 h-[82px] rounded-2xl border-2 border-dashed border-purple-400 dark:border-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/40 text-purple-600 dark:text-purple-300 transition-all active:scale-95 space-y-1"
              title="Yangi kategoriya qo'shish"
            >
              <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center">
                <Plus className="w-4 h-4 text-purple-600 dark:text-purple-300" />
              </div>
              <span className="text-[10px] font-black text-center">+ Kategoriya</span>
            </button>
          )}
        </div>
      </div>

      {/* Edit Category Modal */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-4 h-4 text-purple-600" />
                <h3 className="font-black text-sm">🏷️ Kategoriyani Tahrirlash</h3>
              </div>
              <button 
                type="button"
                onClick={() => setEditingCategory(null)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Nomi (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={draftNameUz}
                  onChange={(e) => setDraftNameUz(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Nomi (Ruscha):
                </label>
                <input
                  type="text"
                  value={draftNameRu}
                  onChange={(e) => setDraftNameRu(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Ikonka / Emoji:
                  </label>
                  <input
                    type="text"
                    value={draftIcon}
                    onChange={(e) => setDraftIcon(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold text-center text-lg"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Badge (Aksiya):
                  </label>
                  <input
                    type="text"
                    value={draftBadge}
                    onChange={(e) => setDraftBadge(e.target.value)}
                    placeholder="Masalan: %"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Haqiqatan ham "${editingCategory.nameUz}" kategoriyasini butunlay o'chirmoqchimisiz?`)) {
                      deleteCategory(editingCategory.id);
                      setEditingCategory(null);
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
                    onClick={() => setEditingCategory(null)}
                    className="px-3 py-2 bg-gray-100 dark:bg-slate-800 rounded-xl font-bold text-xs"
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-black text-xs rounded-xl shadow-md active:scale-95 flex items-center space-x-1"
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

      {/* Add Category Modal */}
      {isAddingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Plus className="w-4 h-4 text-purple-600" />
                <h3 className="font-black text-sm">➕ Yangi Kategoriya Qo'shish</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsAddingCategory(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNew} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Kategoriya ID (lotincha kichik harflarda):
                </label>
                <input
                  type="text"
                  value={newCatId}
                  onChange={(e) => setNewCatId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                  placeholder="masalan: somsa"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Nomi (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={newNameUz}
                  onChange={(e) => setNewNameUz(e.target.value)}
                  placeholder="Masalan: Tandir Somsa"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Nomi (Ruscha):
                  </label>
                  <input
                    type="text"
                    value={newNameRu}
                    onChange={(e) => setNewNameRu(e.target.value)}
                    placeholder="Самса"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Ikonka / Emoji:
                  </label>
                  <input
                    type="text"
                    value={newIcon}
                    onChange={(e) => setNewIcon(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold text-center text-lg"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddingCategory(false)}
                  className="px-3.5 py-2 bg-gray-100 dark:bg-slate-800 rounded-xl font-bold text-xs"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-black text-xs rounded-xl shadow-md active:scale-95 flex items-center space-x-1"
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
