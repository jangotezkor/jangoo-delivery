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
import { Product, PromoBanner } from '../../types';

interface LiveVisualEditorProps {
  onOpenProductEdit?: (product: Product) => void;
  onOpenBannerEdit?: (banner: PromoBanner) => void;
}

export const LiveVisualEditor: React.FC<LiveVisualEditorProps> = () => {
  const {
    isAdminLoggedIn,
    isLiveEditMode,
    setIsLiveEditMode,
    setCurrentRole,
    addProduct,
    addBanner,
    categories,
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
    price: 35000,
    oldPrice: 42000,
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
    categoryId: categories[0]?.id || 'lavash',
    badge: 'new',
    badgeTextUz: 'Yangi',
    badgeTextRu: 'Новинка',
    inStock: true
  });

  // New Banner Draft
  const [newBanner, setNewBanner] = useState<Partial<PromoBanner>>({
    titleUz: '',
    titleRu: '',
    subtitleUz: '',
    subtitleRu: '',
    badgeUz: 'AKSIYA',
    badgeRu: 'АКЦИЯ',
    image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&auto=format&fit=crop&q=80',
    buttonTextUz: 'Buyurtma berish',
    buttonTextRu: 'Заказать',
    tagColor: '#10b981'
  });

  // Toast / feedback message
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Only render if Super Admin is logged in!
  if (!isAdminLoggedIn) return null;

  return (
    <>
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-emerald-600 text-white rounded-2xl shadow-2xl text-xs font-black flex items-center space-x-2 animate-bounce">
          <Check className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Floating Bottom Admin Controller Bar */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-2xl w-[94%] pointer-events-none transition-all">
        <div className="pointer-events-auto bg-slate-950/95 text-white backdrop-blur-xl border border-purple-500/40 rounded-3xl p-3 shadow-2xl shadow-purple-950/50 flex flex-wrap items-center justify-between gap-2">
          
          {/* Status badge & toggle */}
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <div className="flex flex-col">
              <span className="text-[11px] font-black text-purple-200 uppercase tracking-wider">
                👑 Super Admin
              </span>
              <span className="text-[10px] text-purple-300">
                {isLiveEditMode ? '🟢 Tahrirlash Faol' : '⚪ Ko\'rish Rejimi'}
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
              onClick={() => setActiveModal('design')}
              className="px-2.5 py-1.5 rounded-xl bg-purple-900/60 hover:bg-purple-800 text-purple-200 border border-purple-600/40 text-xs font-bold flex items-center space-x-1 active:scale-95 transition-all"
              title="Dizayn va ranglarni o'zgartirish"
            >
              <Palette className="w-3.5 h-3.5 text-purple-300" />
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
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-black flex items-center space-x-1 active:scale-95 transition-all shadow-md"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-purple-200 dark:border-purple-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Palette className="w-5 h-5 text-purple-600" />
                <h3 className="font-black text-base">🎨 Dizayn, Ranglar & Yozuvlar Sozlamasi</h3>
              </div>
              <button 
                onClick={() => setActiveModal('none')}
                className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* Brand Name */}
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Brend Nomi (Brand Title):
                </label>
                <input
                  type="text"
                  value={appSettings.brandName || ''}
                  onChange={(e) => updateAppSettings({ brandName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* Slogan */}
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Restoran Shiori (Slogan):
                </label>
                <input
                  type="text"
                  value={appSettings.restaurantSloganUz || ''}
                  onChange={(e) => updateAppSettings({ restaurantSloganUz: e.target.value })}
                  placeholder="Sersuv lavashlar, qarsildoq tovuq va nozik burgerlar"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* Greeting Title */}
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Mijozga Salomlashish Matni (Greeting):
                </label>
                <input
                  type="text"
                  value={appSettings.welcomeTitleUz || ''}
                  onChange={(e) => updateAppSettings({ welcomeTitleUz: e.target.value })}
                  placeholder="Salom, Mijoz! ✨"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* Greeting Subtitle */}
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Keshbek Taklifi Matni:
                </label>
                <input
                  type="text"
                  value={appSettings.welcomeSubtitleUz || ''}
                  onChange={(e) => updateAppSettings({ welcomeSubtitleUz: e.target.value })}
                  placeholder="J-coins to'plang va har bir buyurtmadan 5% keshbek oling!"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* Delivery ETA & Notice */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Yetkazish Vaqti:
                  </label>
                  <input
                    type="text"
                    value={appSettings.deliveryNoticeUz || '25-35 daqiqa'}
                    onChange={(e) => updateAppSettings({ deliveryNoticeUz: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Keshbek Foizi (%):
                  </label>
                  <input
                    type="number"
                    value={appSettings.cashbackPercent || 5}
                    onChange={(e) => updateAppSettings({ cashbackPercent: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              {/* Delivery Fees */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Standart Yetkazish (so'm):
                  </label>
                  <input
                    type="number"
                    value={appSettings.defaultDeliveryFee || 15000}
                    onChange={(e) => updateAppSettings({ defaultDeliveryFee: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Bepul Yetkazish Chegarasi:
                  </label>
                  <input
                    type="number"
                    value={appSettings.freeDeliveryThreshold || 120000}
                    onChange={(e) => updateAppSettings({ freeDeliveryThreshold: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => {
                  setActiveModal('none');
                  showToast("Dizayn va yozuvlar muvaffaqiyatli saqlandi! ✓");
                }}
                className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-black text-xs rounded-xl shadow-lg shadow-purple-600/20 active:scale-95"
              >
                Saqlash va Yopish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: ADD NEW PRODUCT */}
      {/* ============================================================== */}
      {activeModal === 'add_product' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-emerald-200 dark:border-emerald-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                <h3 className="font-black text-base">🍔 Yangi Taom Qo'shish</h3>
              </div>
              <button 
                onClick={() => setActiveModal('none')}
                className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Taom Nomi (Uzbek):
                </label>
                <input
                  type="text"
                  value={newProduct.titleUz}
                  onChange={(e) => setNewProduct({ ...newProduct, titleUz: e.target.value })}
                  placeholder="Masalan: Maxsus JanGO Lavash"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Narxi (so'm):
                  </label>
                  <input
                    type="number"
                    value={newProduct.price}
                    onChange={(e) => setNewProduct({ ...newProduct, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Eski narxi (chegirma):
                  </label>
                  <input
                    type="number"
                    value={newProduct.oldPrice || ''}
                    onChange={(e) => setNewProduct({ ...newProduct, oldPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Kategoriya:
                </label>
                <select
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
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Taom Tavsifi (Masalliqlar):
                </label>
                <textarea
                  rows={2}
                  value={newProduct.descriptionUz}
                  onChange={(e) => setNewProduct({ ...newProduct, descriptionUz: e.target.value })}
                  placeholder="Yangi mol go'shti, pishloq, pomidor va maxsus sous..."
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Rasm URL manzili:
                </label>
                <input
                  type="text"
                  value={newProduct.image}
                  onChange={(e) => setNewProduct({ ...newProduct, image: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end space-x-2">
              <button
                onClick={() => setActiveModal('none')}
                className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-xl font-bold text-xs"
              >
                Bekor qilish
              </button>
              <button
                onClick={async () => {
                  if (!newProduct.titleUz || !newProduct.price) {
                    alert("Nom va narxni kiriting!");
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
                    image: newProduct.image || 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
                    badge: newProduct.badge,
                    badgeTextUz: newProduct.badgeTextUz,
                    inStock: true
                  };
                  const result = await addProduct(created);
                  if (!result.ok) return;
                  setActiveModal('none');
                  showToast("Yangi taom muvaffaqiyatli qo'shildi! ✓");
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md active:scale-95"
              >
                Qo'shish va Saqlash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: ADD NEW BANNER */}
      {/* ============================================================== */}
      {activeModal === 'add_banner' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-amber-200 dark:border-amber-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <h3 className="font-black text-base">🎨 Yangi Aksiya Banneri Qo'shish</h3>
              </div>
              <button 
                onClick={() => setActiveModal('none')}
                className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Banner Bosh Sarlavhasi (Uzbek):
                </label>
                <input
                  type="text"
                  value={newBanner.titleUz}
                  onChange={(e) => setNewBanner({ ...newBanner, titleUz: e.target.value })}
                  placeholder="Masalan: Yangi Chizzi Burger 25% Chegirma"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Qo'shimcha Qisqa Tavsif:
                </label>
                <input
                  type="text"
                  value={newBanner.subtitleUz}
                  onChange={(e) => setNewBanner({ ...newBanner, subtitleUz: e.target.value })}
                  placeholder="2 dona burger olganga bepul Coca-Cola"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Belgi (Badge):
                  </label>
                  <input
                    type="text"
                    value={newBanner.badgeUz}
                    onChange={(e) => setNewBanner({ ...newBanner, badgeUz: e.target.value })}
                    placeholder="AKSIYA / XIT"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                    Tugma Matni:
                  </label>
                  <input
                    type="text"
                    value={newBanner.buttonTextUz}
                    onChange={(e) => setNewBanner({ ...newBanner, buttonTextUz: e.target.value })}
                    placeholder="Buyurtma berish"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-600 dark:text-slate-400 block mb-1">
                  Rasm URL manzili:
                </label>
                <input
                  type="text"
                  value={newBanner.image}
                  onChange={(e) => setNewBanner({ ...newBanner, image: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-bold"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end space-x-2">
              <button
                onClick={() => setActiveModal('none')}
                className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-xl font-bold text-xs"
              >
                Bekor qilish
              </button>
              <button
                onClick={async () => {
                  if (!newBanner.titleUz) {
                    alert("Banner sarlavhasini kiriting!");
                    return;
                  }
                  const created: PromoBanner = {
                    id: `b-${Date.now()}`,
                    titleUz: newBanner.titleUz,
                    titleRu: newBanner.titleRu || newBanner.titleUz,
                    subtitleUz: newBanner.subtitleUz || '',
                    subtitleRu: newBanner.subtitleRu || newBanner.subtitleUz || '',
                    badgeUz: newBanner.badgeUz || 'AKSIYA',
                    badgeRu: newBanner.badgeRu || 'АКЦИЯ',
                    tagColor: newBanner.tagColor || '#10b981',
                    buttonTextUz: newBanner.buttonTextUz || 'Buyurtma berish',
                    buttonTextRu: newBanner.buttonTextRu || 'Заказать',
                    image: newBanner.image || 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&auto=format&fit=crop&q=80'
                  };
                  const result = await addBanner(created);
                  if (!result.ok) return;
                  setActiveModal('none');
                  showToast("Yangi banner muvaffaqiyatli saqlandi! ✓");
                }}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs rounded-xl shadow-md active:scale-95"
              >
                Qo'shish va Saqlash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: CATEGORIES MANAGER */}
      {/* ============================================================== */}
      {activeModal === 'categories' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-blue-200 dark:border-blue-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-gray-900 dark:text-white">
            
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-5 h-5 text-blue-600" />
                <h3 className="font-black text-base">🏷️ Kategoriyalar Boshqaruvi</h3>
              </div>
              <button 
                onClick={() => setActiveModal('none')}
                className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto p-1">
              {categories.map(cat => (
                <div key={cat.id} className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <input
                      type="text"
                      defaultValue={cat.icon}
                      onBlur={(e) => updateCategory({ ...cat, icon: e.target.value })}
                      className="w-10 text-center py-1 rounded-lg bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 text-sm"
                      title="Emoji belgisi"
                    />
                    <input
                      type="text"
                      defaultValue={cat.nameUz}
                      onBlur={(e) => updateCategory({ ...cat, nameUz: e.target.value })}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 font-bold text-xs"
                      title="Kategoriya nomi"
                    />
                  </div>
                  <button
                    onClick={async () => {
                      if (confirm(`Haqiqatan ham "${cat.nameUz}" kategoriyasini o'chirmoqchimisiz?`)) {
                        const result = await deleteCategory(cat.id);
                        if (!result.ok) return;
                        showToast(`"${cat.nameUz}" o'chirildi`);
                      }
                    }}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                    title="O'chirish"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setActiveModal('none')}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-lg active:scale-95"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
