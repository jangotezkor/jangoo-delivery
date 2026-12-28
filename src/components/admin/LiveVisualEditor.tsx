import React, { useState } from 'react';
import { 
  Palette, 
  Plus, 
  ArrowLeft, 
  X, 
  Trash2, 
  Check, 
  Sparkles,
  Layers,
  Eye,
  EyeOff,
  LogOut
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { Category, Product, PromoBanner } from '../../types';
import { ModalLayer } from './ModalLayer';
import { ConfirmDialog } from '../staff/StaffUi';

interface LiveVisualEditorProps {
  onOpenProductEdit?: (product: Product) => void;
  onOpenBannerEdit?: (banner: PromoBanner) => void;
}

export const LiveVisualEditor: React.FC<LiveVisualEditorProps> = () => {
  const loyalty = useLoyaltyEnabled();
  const {
    isAdminLoggedIn,
    isLiveEditMode,
    setIsLiveEditMode,
    setCurrentRole,
    addProduct,
    addBanner,
    categories,
    products,
    updateCategory,
    deleteCategory,
    appSettings,
    updateAppSettings,
    logoutToCustomer
  } = useApp();

  const [activeModal, setActiveModal] = useState<
    'none' | 'design' | 'add_product' | 'add_banner' | 'edit_branch' | 'edit_loyalty' | 'categories'
  >('none');

  // New Product Draft
  const [newProduct, setNewProduct] = useState<Partial<Product>>({
    titleUz: '',
    titleRu: '',
    descriptionUz: '',
    descriptionRu: '',
    price: 0,
    oldPrice: undefined,
    image: '',
    categoryId: categories[0]?.id || 'lavash',
    inStock: true
  });

  // New Banner Draft
  const [newBanner, setNewBanner] = useState<Partial<PromoBanner>>({
    titleUz: '',
    titleRu: '',
    subtitleUz: '',
    subtitleRu: '',
    badgeUz: '',
    badgeRu: '',
    image: '',
    buttonTextUz: '',
    buttonTextRu: '',
    tagColor: '#10b981'
  });

  // Delivery and cashback numbers are edited as a draft and sent only on "Saqlash"
  type SettingsDraft = { cashbackPercent: string; defaultDeliveryFee: string; freeDeliveryThreshold: string };
  const [draft, setDraft] = useState<SettingsDraft>({ cashbackPercent: '', defaultDeliveryFee: '', freeDeliveryThreshold: '' });
  const [draftError, setDraftError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const openDesign = () => {
    setDraft({
            cashbackPercent: String(appSettings.cashbackPercent ?? ''),
      defaultDeliveryFee: String(appSettings.defaultDeliveryFee ?? ''),
      freeDeliveryThreshold: String(appSettings.freeDeliveryThreshold ?? ''),
    });
    setDraftError(null);
    setActiveModal('design');
  };
  const saveDraft = async () => {
    if (savingDraft) return;
    // while loyalty is off the percent is not sent at all
    const nums: Record<string, string> = { ...(loyalty ? { cashbackPercent: draft.cashbackPercent } : {}), defaultDeliveryFee: draft.defaultDeliveryFee, freeDeliveryThreshold: draft.freeDeliveryThreshold };
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(nums)) {
      const n = Number(v);
      if (v.trim() === '' || !Number.isFinite(n) || n < 0 || (k === 'cashbackPercent' && n > 100)) {
        setDraftError(loyalty
          ? "Raqamlarni to'g'ri kiriting (bo'sh qoldirib bo'lmaydi, keshbek 0 dan 100 gacha)"
          : "Raqamlarni to'g'ri kiriting (bo'sh qoldirib bo'lmaydi)");
        return;
      }
      out[k] = n;
    }
    setSavingDraft(true);
    const r = await updateAppSettings(out);
    setSavingDraft(false);
    if (!r.ok) {
      setDraftError(r.error || "Saqlab bo'lmadi");
      return;
    }
    setActiveModal('none');
    showToast('Saqlandi');
  };

  const [creating, setCreating] = useState(false);
  const [delCat, setDelCat] = useState<{ id: string; name: string } | null>(null);

  // Toast / feedback message
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  /** Saves on blur, only when the value changed; a refused or empty value goes back to the saved one. */
  const saveCategoryField = async (cat: Category, patch: { icon?: string; nameUz?: string }, input: HTMLInputElement) => {
    const saved = patch.icon !== undefined ? cat.icon : cat.nameUz;
    const next = patch.icon ?? patch.nameUz ?? '';
    if (next === saved) return;
    if (!next) {
      input.value = saved;
      return;
    }
    const result = await updateCategory({ ...cat, ...patch });
    if (!result.ok) input.value = saved;
    showToast(result.ok ? 'Saqlandi' : result.error || "Saqlab bo'lmadi");
  };

  // Only render if Super Admin is logged in!
  if (!isAdminLoggedIn) return null;

  return (
    <>
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-emerald-600 text-white rounded-2xl shadow-2xl text-xs font-black flex items-center space-x-2 animate-bounce motion-reduce:animate-none">
          <Check className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Floating Bottom Admin Controller Bar */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-2xl w-[94%] pointer-events-none transition-all">
        <div className="pointer-events-auto bg-slate-950/95 text-white backdrop-blur-xl border border-brand-500/40 rounded-2xl p-3 shadow-2xl shadow-brand-950/50 flex flex-wrap items-center justify-between gap-2">
          
          {/* Status badge & toggle */}
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse motion-reduce:animate-none" />
            <div className="flex flex-col">
              <span className="text-xs font-black text-brand-200 uppercase tracking-wider">
                Super Admin
              </span>
              <span className="text-xs text-brand-300">
                {isLiveEditMode ? 'Tahrirlash Faol' : 'Ko\'rish Rejimi'}
              </span>
            </div>
            
            <button
              onClick={() => {
                setIsLiveEditMode(prev => !prev);
                showToast(!isLiveEditMode ? "Jonli tahrirlash rejimi YOQILDI! Tugmalarni bosing." : "Oddiy ko'rish rejimi.");
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center space-x-1 transition-all ${
                isLiveEditMode 
                  ? 'bg-emerald-600 text-white shadow-xs' 
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {isLiveEditMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{isLiveEditMode ? 'Tahrirlash: ON' : 'Tahrirlash: OFF'}</span>
            </button>
          </div>

          {/* Quick CMS Action Buttons */}
          <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => openDesign()}
              className="px-2.5 py-1.5 rounded-xl bg-brand-900/60 hover:bg-brand-800 text-brand-200 border border-brand-600/40 text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
              title="Dizayn va ranglarni o'zgartirish"
            >
              <Palette className="w-3.5 h-3.5 text-brand-300" />
              <span className="hidden sm:inline">Dizayn</span>
            </button>

            <button
              onClick={() => setActiveModal('add_product')}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 border border-emerald-600/40 text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
              title="Yangi taom qo'shish"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-300" />
              <span>Taom</span>
            </button>

            <button
              onClick={() => setActiveModal('add_banner')}
              className="px-2.5 py-1.5 rounded-xl bg-amber-900/60 hover:bg-amber-800 text-amber-200 border border-amber-600/40 text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
              title="Yangi aksiya banneri qo'shish"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Banner</span>
            </button>

            <button
              onClick={() => setActiveModal('categories')}
              className="px-2.5 py-1.5 rounded-xl bg-blue-900/60 hover:bg-blue-800 text-blue-200 border border-blue-600/40 text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
              title="Kategoriyalarni tahrirlash"
            >
              <Layers className="w-3.5 h-3.5 text-blue-300" />
              <span className="hidden sm:inline">Kategoriya</span>
            </button>

            {/* Return to Admin Portal Button */}
            <button
              onClick={() => setCurrentRole('admin')}
              className="px-3 py-1.5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-black flex items-center space-x-1 active:scale-95 transition-all shadow-md"
              title="Super Admin boshqaruv portaliga qaytish"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>

            {/* Chiqish (Faqat mijoz bo'lib qolish) */}
            <button
              onClick={logoutToCustomer}
              className="px-2.5 py-1.5 rounded-xl bg-red-950/70 hover:bg-red-900 text-red-200 border border-red-700/50 text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
              title="Admin vakolatini yakunlash va oddiy mijoz bo'lish"
            >
              <LogOut className="w-3.5 h-3.5 text-red-300" />
              <span>Chiqish</span>
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODAL 1: DESIGN, BRAND & THEME COLOR CUSTOMIZER */}
      {/* ============================================================== */}
      {activeModal === 'design' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" role="dialog" aria-modal="true" aria-label={loyalty ? 'Yetkazish va keshbek' : 'Yetkazish narxi'}>
          <ModalLayer onClose={() => setActiveModal('none')} busy={savingDraft} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-brand-200 dark:border-brand-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Palette className="w-5 h-5 text-brand-700" />
                <h3 className="font-black text-base">{loyalty ? 'Yetkazish va keshbek' : 'Yetkazish narxi'}</h3>
              </div>
              <button 
                disabled={savingDraft}
                onClick={() => setActiveModal('none')}
                className="w-11 h-11 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-sm">
              {/* Delivery ETA & Notice */}
              {loyalty && <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="lve-2" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Keshbek (%)
                  </label>
                  <input id="lve-2"
                    type="number"
                    value={draft.cashbackPercent}
                    onChange={(e) => setDraft({ ...draft, cashbackPercent: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>}

              {/* Delivery Fees */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="lve-3" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Yetkazish narxi (so'm)
                  </label>
                  <input id="lve-3"
                    type="number"
                    value={draft.defaultDeliveryFee}
                    onChange={(e) => setDraft({ ...draft, defaultDeliveryFee: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="lve-4" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Bepul yetkazish chegarasi
                  </label>
                  <input id="lve-4"
                    type="number"
                    value={draft.freeDeliveryThreshold}
                    onChange={(e) => setDraft({ ...draft, freeDeliveryThreshold: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>
            </div>

            {draftError && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">{draftError}</p>
            )}
            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => void saveDraft()}
                disabled={savingDraft}
                className="px-5 py-2.5 bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl"
              >
                {savingDraft ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: ADD NEW PRODUCT */}
      {/* ============================================================== */}
      {activeModal === 'add_product' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" role="dialog" aria-modal="true" aria-label="Yangi taom">
          <ModalLayer onClose={() => setActiveModal('none')} busy={creating} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-emerald-200 dark:border-emerald-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                <h3 className="font-black text-base">Yangi taom</h3>
              </div>
              <button 
                disabled={creating}
                onClick={() => setActiveModal('none')}
                className="w-11 h-11 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label htmlFor="lve-5" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Nomi
                </label>
                <input id="lve-5"
                  type="text"
                  value={newProduct.titleUz}
                  onChange={(e) => setNewProduct({ ...newProduct, titleUz: e.target.value })}
                  placeholder="Masalan: Lavash"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="lve-6" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Narxi (so'm):
                  </label>
                  <input id="lve-6"
                    type="number"
                    value={newProduct.price}
                    onChange={(e) => setNewProduct({ ...newProduct, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="lve-7" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Eski narxi (chegirma):
                  </label>
                  <input id="lve-7"
                    type="number"
                    value={newProduct.oldPrice || ''}
                    onChange={(e) => setNewProduct({ ...newProduct, oldPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lve-8" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Kategoriya:
                </label>
                <select id="lve-8"
                  value={newProduct.categoryId}
                  onChange={(e) => setNewProduct({ ...newProduct, categoryId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                >
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>
                      {cat.icon} {cat.nameUz}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lve-9" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Tavsif
                </label>
                <textarea id="lve-9"
                  rows={2}
                  value={newProduct.descriptionUz}
                  onChange={(e) => setNewProduct({ ...newProduct, descriptionUz: e.target.value })}
                  placeholder="Yangi mol go'shti, pishloq, pomidor va maxsus sous..."
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div>
                <label htmlFor="lve-10" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Rasm havolasi
                </label>
                <input id="lve-10"
                  type="text"
                  value={newProduct.image}
                  onChange={(e) => setNewProduct({ ...newProduct, image: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end space-x-2">
              <button
                disabled={creating}
                onClick={() => setActiveModal('none')}
                className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-xl font-bold text-xs"
              >
                Bekor qilish
              </button>
              <button
                onClick={async () => {
                  if (!newProduct.titleUz?.trim()) {
                    showToast('Taom nomini kiriting');
                    return;
                  }
                  if (!Number(newProduct.price) || Number(newProduct.price) <= 0) {
                    showToast("Narx 0 dan katta bo'lishi kerak");
                    return;
                  }
                  if (!newProduct.image?.trim()) {
                    showToast('Rasm havolasini kiriting');
                    return;
                  }
                  const created: Product = {
                    id: `p-${Date.now()}`,
                    categoryId: newProduct.categoryId || 'lavash',
                    titleUz: newProduct.titleUz,
                    titleRu: newProduct.titleRu || newProduct.titleUz,
                    descriptionUz: newProduct.descriptionUz || '',
                    descriptionRu: newProduct.descriptionRu || newProduct.descriptionUz || '',
                    price: Number(newProduct.price),
                    oldPrice: newProduct.oldPrice ? Number(newProduct.oldPrice) : undefined,
                    image: newProduct.image.trim(),
                    badge: newProduct.badge,
                    badgeTextUz: newProduct.badgeTextUz,
                    inStock: true
                  };
                  if (creating) return;
                  setCreating(true);
                  const result = await addProduct(created);
                  setCreating(false);
                  if (!result.ok) return;
                  setActiveModal('none');
                  showToast("Yangi taom muvaffaqiyatli qo'shildi! ");
                }}
                className="px-5 py-2 bg-brand-700 hover:bg-brand-800 text-white font-black text-xs rounded-xl shadow-md active:scale-95"
              >
                Qo'shish va saqlash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: ADD NEW BANNER */}
      {/* ============================================================== */}
      {activeModal === 'add_banner' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" role="dialog" aria-modal="true" aria-label="Yangi banner">
          <ModalLayer onClose={() => setActiveModal('none')} busy={creating} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-amber-200 dark:border-amber-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <h3 className="font-black text-base">Yangi banner</h3>
              </div>
              <button 
                disabled={creating}
                onClick={() => setActiveModal('none')}
                className="w-11 h-11 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label htmlFor="lve-11" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Sarlavha
                </label>
                <input id="lve-11"
                  type="text"
                  value={newBanner.titleUz}
                  onChange={(e) => setNewBanner({ ...newBanner, titleUz: e.target.value })}
                  placeholder="Masalan: Burger 25% chegirma"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div>
                <label htmlFor="lve-12" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Qisqa tavsif
                </label>
                <input id="lve-12"
                  type="text"
                  value={newBanner.subtitleUz}
                  onChange={(e) => setNewBanner({ ...newBanner, subtitleUz: e.target.value })}
                  placeholder="2 dona burger olganga bepul Coca-Cola"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="lve-13" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Belgi
                  </label>
                  <input id="lve-13"
                    type="text"
                    value={newBanner.badgeUz}
                    onChange={(e) => setNewBanner({ ...newBanner, badgeUz: e.target.value })}
                    placeholder="AKSIYA / XIT"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="lve-14" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Tugma matni
                  </label>
                  <input id="lve-14"
                    type="text"
                    value={newBanner.buttonTextUz}
                    onChange={(e) => setNewBanner({ ...newBanner, buttonTextUz: e.target.value })}
                    placeholder="Buyurtma berish"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lve-15" className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Rasm havolasi
                </label>
                <input id="lve-15"
                  type="text"
                  value={newBanner.image}
                  onChange={(e) => setNewBanner({ ...newBanner, image: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end space-x-2">
              <button
                disabled={creating}
                onClick={() => setActiveModal('none')}
                className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-xl font-bold text-xs"
              >
                Bekor qilish
              </button>
              <button
                onClick={async () => {
                  if (!newBanner.titleUz?.trim()) {
                    showToast('Banner sarlavhasini kiriting');
                    return;
                  }
                  if (!newBanner.image?.trim()) {
                    showToast('Rasm havolasini kiriting');
                    return;
                  }
                  const created: PromoBanner = {
                    id: `b-${Date.now()}`,
                    titleUz: newBanner.titleUz,
                    titleRu: newBanner.titleRu || newBanner.titleUz,
                    subtitleUz: newBanner.subtitleUz || '',
                    subtitleRu: newBanner.subtitleRu || newBanner.subtitleUz || '',
                    badgeUz: newBanner.badgeUz || '',
                    badgeRu: newBanner.badgeRu || '',
                    tagColor: newBanner.tagColor || '#10b981',
                    buttonTextUz: newBanner.buttonTextUz || '',
                    buttonTextRu: newBanner.buttonTextRu || '',
                    image: newBanner.image.trim()
                  };
                  if (creating) return;
                  setCreating(true);
                  const result = await addBanner(created);
                  setCreating(false);
                  if (!result.ok) return;
                  setActiveModal('none');
                  showToast("Yangi banner muvaffaqiyatli saqlandi! ");
                }}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs rounded-xl shadow-md active:scale-95"
              >
                Qo'shish va saqlash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: CATEGORIES MANAGER */}
      {/* ============================================================== */}
      {activeModal === 'categories' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" role="dialog" aria-modal="true" aria-label="Kategoriyalar">
          <ModalLayer onClose={() => setActiveModal('none')} busy={false} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-blue-200 dark:border-blue-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-5 h-5 text-blue-600" />
                <h3 className="font-black text-base">Kategoriyalar</h3>
              </div>
              <button 
                onClick={() => setActiveModal('none')}
                className="w-11 h-11 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto p-1">
              {categories.map(cat => (
                <div key={cat.id} className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 min-w-0 flex-1">
                    <input
                      type="text"
                      defaultValue={cat.icon}
                      onBlur={(e) => void saveCategoryField(cat, { icon: e.target.value.trim() }, e.target)}
                      className="w-11 h-11 shrink-0 text-center rounded-lg bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 text-sm"
                      title="Emoji belgisi"
                    />
                    <input
                      type="text"
                      defaultValue={cat.nameUz}
                      onBlur={(e) => void saveCategoryField(cat, { nameUz: e.target.value.trim() }, e.target)}
                      className="min-w-0 flex-1 h-11 px-2.5 rounded-lg bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 font-bold text-sm"
                      title="Kategoriya nomi"
                    />
                  </div>
                  <button
                    onClick={async () => {
                      if (products.some(pr => pr.categoryId === cat.id)) {
                        showToast("Bu kategoriyada taomlar bor, o'chirib bo'lmaydi");
                      } else {
                        setDelCat({ id: cat.id, name: cat.nameUz });
                      }
                    }}
                    className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    aria-label={`${cat.nameUz}: o'chirish`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setActiveModal('none')}
                className="px-5 py-2.5 bg-brand-700 hover:bg-brand-800 text-white font-black text-xs rounded-xl shadow-lg active:scale-95"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Last, so it opens above the category window (same z-index) */}
      <ConfirmDialog
        open={delCat !== null}
        title="Kategoriya o'chirilsinmi?"
        message={delCat ? `"${delCat.name}" o'chadi.` : ''}
        confirmLabel="O'chirish"
        danger
        onConfirm={async () => {
          if (!delCat) return true;
          const result = await deleteCategory(delCat.id);
          if (!result.ok) {
            showToast(result.error || "O'chirib bo'lmadi");
            return false;
          }
          showToast(`"${delCat.name}" o'chirildi`);
          return true;
        }}
        onClose={() => setDelCat(null)}
      />
    </>
  );
};
