import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Category, CategoryId } from '../types';
import { Plus, Edit2, Trash2, X, Check, Layers } from 'lucide-react';
import { categoryIcon } from '../utils/categoryIcons';

export const CategoryBar: React.FC<{ spyEnabled?: boolean; onResetFilter?: () => void }> = ({ spyEnabled = false, onResetFilter }) => {
  const { 
    lang, 
    categories,
    products,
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

  const barRef = useRef<HTMLDivElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const suppressSpyUntil = useRef(0);

  // Publish the bar height so section anchors can clear header + bar exactly
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--cat-bar-h', `${el.offsetHeight}px`);
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty('--cat-bar-h');
    };
  }, []);

  const visibleCategories = categories.filter(cat => isAdminLoggedIn || products.some(p => p.categoryId === cat.id));

  // Keep the active chip in view by scrolling only the chip row (never the page)
  const centerChip = (catId: string) => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>(`[data-cat="${catId}"]`);
    if (!row || !chip) return;
    row.scrollTo({ left: chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
  };

  const scrollToSection = (catId: CategoryId) => {
    const element = document.getElementById(`section-${catId}`);
    if (element) {
      suppressSpyUntil.current = Date.now() + 1500;
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelect = (catId: CategoryId) => {
    setSelectedCategory(catId);
    centerChip(catId);
    if (!spyEnabled && onResetFilter) {
      // A quick filter hides the category sections: clear it, then scroll once they are rendered
      onResetFilter();
      requestAnimationFrame(() => requestAnimationFrame(() => scrollToSection(catId)));
      return;
    }
    scrollToSection(catId);
  };

  // Scroll-spy: the topmost section under the sticky bars decides the active chip
  useEffect(() => {
    if (!spyEnabled || typeof IntersectionObserver === 'undefined') return;
    let io: IntersectionObserver | null = null;
    const visible = new Set<Element>();
    const build = () => {
      io?.disconnect();
      visible.clear();
      const cs = getComputedStyle(document.documentElement);
      const hdr = parseFloat(cs.getPropertyValue('--app-header-h')) || 0;
      const bar = parseFloat(cs.getPropertyValue('--cat-bar-h')) || 0;
      io = new IntersectionObserver(
        entries => {
          for (const e of entries) {
            if (e.isIntersecting) visible.add(e.target);
            else visible.delete(e.target);
          }
          if (Date.now() < suppressSpyUntil.current || visible.size === 0) return;
          if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) return;
          let top: Element | null = null;
          let topY = Infinity;
          visible.forEach(el => {
            const y = el.getBoundingClientRect().top;
            if (y < topY) {
              topY = y;
              top = el;
            }
          });
          const id = (top as Element | null)?.id.replace(/^section-/, '');
          if (id) {
            setSelectedCategory(id as CategoryId);
            centerChip(id);
          }
        },
        { rootMargin: `-${Math.round(hdr + bar + 1)}px 0px -60% 0px` },
      );
      document.querySelectorAll('[id^="section-"]').forEach(el => io!.observe(el));
    };
    // While a programmatic smooth scroll is running, keep the spy quiet
    const onScroll = () => {
      if (Date.now() < suppressSpyUntil.current) suppressSpyUntil.current = Date.now() + 150;
    };
    build();
    window.addEventListener('resize', build);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('resize', build);
      window.removeEventListener('scroll', onScroll);
      io?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spyEnabled, visibleCategories.length, products.length]);

  const openEdit = (cat: Category, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingCategory(cat);
    setDraftNameUz(cat.nameUz);
    setDraftNameRu(cat.nameRu);
    setDraftIcon(cat.icon);
    setDraftBadge(cat.badge || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const result = await updateCategory({
      ...editingCategory,
      nameUz: draftNameUz,
      nameRu: draftNameRu,
      icon: draftIcon,
      badge: draftBadge || undefined
    });
    if (!result.ok) return;
    setEditingCategory(null);
  };

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatId || !newNameUz) return;
    const result = await addCategory({
      id: newCatId.toLowerCase().trim() as any,
      nameUz: newNameUz,
      nameRu: newNameRu || newNameUz,
      icon: newIcon || '🍔'
    });
    if (!result.ok) return;
    setIsAddingCategory(false);
    setNewCatId('');
    setNewNameUz('');
    setNewNameRu('');
  };

  return (
    <>
      <div
        ref={barRef}
        className="sticky z-20 bg-white dark:bg-app-bg border-b border-gray-100 dark:border-app-border transition-colors"
        style={{ top: 'var(--app-header-h, 0px)' }}
      >
        <div ref={rowRef} role="tablist" className="flex gap-2 overflow-x-auto no-scrollbar px-4 py-0.5 items-center">
          {visibleCategories.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const Icon = categoryIcon(cat.id);
            return (
              <div key={cat.id} className="relative shrink-0" data-cat={cat.id}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(cat.id)}
                  className="min-h-11 shrink-0 inline-flex items-center active:scale-95 transition-transform"
                >
                  {/* 36px visible chip inside a 44px tap area */}
                  <span className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap border transition-colors ${
                    isSelected
                      ? 'bg-brand-700 text-white border-transparent shadow-sm'
                      : 'bg-gray-100 dark:bg-app-surface text-gray-700 dark:text-app-text border-transparent hover:bg-gray-200 dark:hover:bg-app-raised'
                  }`}>
                    <Icon className="w-4 h-4" strokeWidth={2.2} />
                    <span>{lang === 'uz' ? cat.nameUz : cat.nameRu}</span>
                    {cat.badge && (
                      <span className={`ml-0.5 text-xs font-black px-1.5 rounded-full text-white ${
                        cat.id === 'aksiyalar' ? 'bg-red-700' : cat.id === 'yangiliklar' ? 'bg-brand-800' : 'bg-amber-700'
                      }`}>
                        {cat.badge}
                      </span>
                    )}
                  </span>
                </button>

                {/* Admin Quick Edit Trigger */}
                {isAdminLoggedIn && (
                  <button
                    type="button"
                    onClick={(e) => openEdit(cat, e)}
                    className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center shadow-md text-xs z-10 active:scale-90 transition-transform"
                    title="Kategoriyani tahrirlash / o'chirish"
                    aria-label="Kategoriyani tahrirlash"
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
              className="h-9 shrink-0 inline-flex items-center gap-1.5 px-3.5 rounded-full border-2 border-dashed border-purple-400 dark:border-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/40 text-purple-600 dark:text-purple-300 text-[13px] font-semibold whitespace-nowrap transition-colors active:scale-95"
              title="Yangi kategoriya qo'shish"
            >
              <Plus className="w-4 h-4" />
              <span>Kategoriya</span>
            </button>
          )}
        </div>
      </div>

      {/* Edit Category Modal */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">🏷️ Kategoriyani Tahrirlash</h3>
              </div>
              <button 
                type="button"
                onClick={() => setEditingCategory(null)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Nomi (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={draftNameUz}
                  onChange={(e) => setDraftNameUz(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Nomi (Ruscha):
                </label>
                <input
                  type="text"
                  value={draftNameRu}
                  onChange={(e) => setDraftNameRu(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Ikonka / Emoji:
                  </label>
                  <input
                    type="text"
                    value={draftIcon}
                    onChange={(e) => setDraftIcon(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold text-center text-lg"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Badge (Aksiya):
                  </label>
                  <input
                    type="text"
                    value={draftBadge}
                    onChange={(e) => setDraftBadge(e.target.value)}
                    placeholder="Masalan: %"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex items-center justify-between">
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

      {/* Add Category Modal */}
      {isAddingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm bg-white dark:bg-app-surface rounded-3xl shadow-2xl border border-purple-300 dark:border-purple-800 p-5 space-y-4 text-gray-900 dark:text-white">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-app-border pb-3">
              <div className="flex items-center space-x-2">
                <Plus className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm">➕ Yangi Kategoriya Qo'shish</h3>
              </div>
              <button 
                type="button"
                onClick={() => setIsAddingCategory(false)}
                className="w-7 h-7 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNew} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Kategoriya ID (lotincha kichik harflarda):
                </label>
                <input
                  type="text"
                  value={newCatId}
                  onChange={(e) => setNewCatId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                  placeholder="masalan: somsa"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                  Nomi (O'zbekcha):
                </label>
                <input
                  type="text"
                  value={newNameUz}
                  onChange={(e) => setNewNameUz(e.target.value)}
                  placeholder="Masalan: Tandir Somsa"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Nomi (Ruscha):
                  </label>
                  <input
                    type="text"
                    value={newNameRu}
                    onChange={(e) => setNewNameRu(e.target.value)}
                    placeholder="Самса"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-app-muted block mb-1">
                    Ikonka / Emoji:
                  </label>
                  <input
                    type="text"
                    value={newIcon}
                    onChange={(e) => setNewIcon(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-app-raised border border-gray-200 dark:border-app-border font-bold text-center text-lg"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-app-border flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddingCategory(false)}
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
