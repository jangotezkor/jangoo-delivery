import React, { useState, useEffect, useRef } from 'react';
import { 
  ChefHat, 
  AlertTriangle,
  Plus,
  Search,
  Upload,
  LogOut,
  Bell,
  Clock,
  X,
  Check,
  CheckCircle2,
  TrendingUp,
  Sparkles,
  Sun,
  Moon,
  Ban,
  PackageCheck,
  Menu,
  Bike,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Product, Order } from '../../types';
import { playKitchenChime, startKitchenAlertLoop, stopKitchenAlertLoop } from '../../utils/audioChime';
import { useTelegram } from '../../hooks/useTelegram';

const RESTAURANT_CANCEL_REASONS = [
  "Zarur masalliqlar tugab qoldi",
  "Oshxonada elektr yoki gaz uzilishi",
  "Mijoz telefoniga javob bermayapti",
  "Katta navbat tufayli buyurtmani qabul qila olmaymiz",
  "Texnik nosozlik yuz berdi"
];

export const RestaurantPortal: React.FC = () => {
  const { authenticatedStaff, isAdminLoggedIn } = useApp();
  // Separate components keep the hook order stable (hooks must not run after an early return).
  if (!isAdminLoggedIn && (!authenticatedStaff || authenticatedStaff.role !== 'restaurant')) {
    return <RestaurantLogin />;
  }
  return <RestaurantDashboard />;
};

const RestaurantLogin: React.FC = () => {
  const { logoutToCustomer, loginStaff } = useApp();
  const [loginInput, setLoginInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleRestaurantLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const res = await loginStaff(loginInput, passInput);
      if (!res.success) {
        setLoginError(res.error || "Login yoki parol noto'g'ri!");
      }
    } catch {
      setLoginError("Tizimga kirishda xatolik yuz berdi");
    } finally {
      setIsLoggingIn(false);
    }
  };

  // 0. AUTHENTICATION BARRIER: Strict Login & Password Required
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-amber-900/60 rounded-3xl p-6 shadow-2xl text-white">
        <div className="flex items-center space-x-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
            <ChefHat className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-black text-base">JanGO Restoran Oshxonasi (KDS)</h2>
            <p className="text-xs text-amber-300">Tizimga kirish uchun filial logini va paroli talab qilinadi</p>
          </div>
        </div>

        <form onSubmit={handleRestaurantLoginSubmit} className="space-y-4">
          {loginError && (
            <div className="p-3 rounded-2xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Filial Logini (Oshxona hisobi)
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                placeholder="Masalan: rest_buvayda"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-sm font-semibold text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Maxfiy Parol
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type={showPass ? 'text' : 'password'}
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                placeholder="Parolni kiriting"
                required
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-sm font-semibold text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-white"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-98 rounded-2xl font-black text-sm text-white shadow-lg shadow-orange-500/25 transition-all flex items-center justify-center space-x-2"
          >
            {isLoggingIn ? <span>Tekshirilmoqda...</span> : <span>Oshxona Paneliga Kirish</span>}
          </button>

          <button
            type="button"
            onClick={logoutToCustomer}
            className="w-full py-2 text-xs font-bold text-slate-400 hover:text-white transition-colors"
          >
            ← Mijoz ilovasiga qaytish
          </button>
        </form>
      </div>
    </div>
  );
};

const RestaurantDashboard: React.FC = () => {
  const { 
    currentBranch, 
    branches, 
    activeBranchId, 
    setActiveBranchId,
    orders, 
    updateOrderStatus,
    cancelOrder,
    products, 
    toggleProductStock,
    updateProductPrice,
    updateProduct,
    addProduct,
    restaurantStats,
    logoutToCustomer,
    authenticatedStaff,
    isAdminLoggedIn,
    staffAccounts,
    categories,
    theme,
    toggleTheme,
    setCurrentRole
  } = useApp();

  const [activeTab, setActiveTab] = useState<'kds' | 'menu' | 'stats' | 'staff' | 'settings'>('kds');
  const [orderFilter, setOrderFilter] = useState<'all' | 'received' | 'cooking' | 'ready' | 'delivering' | 'completed'>('all');
  const [isCornerMenuOpen, setIsCornerMenuOpen] = useState(false);
  
  // Restaurant Cancellation State
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState<string>(RESTAURANT_CANCEL_REASONS[0]);
  const [customCancelReason, setCustomCancelReason] = useState<string>('');
  
  // Kitchen preparation checklist per order item
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  
  // Kitchen alert sound enabled toggle
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Menu Search & Filter
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');

  // Edit / Add Product Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [previewImage, setPreviewImage] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const { hapticNotification, hapticImpact } = useTelegram();

  // Branch orders
  const branchOrders = orders.filter(o => o.branchId === activeBranchId || !o.branchId);
  const pendingOrdersCount = branchOrders.filter(o => o.status === 'received' || o.status === 'cooking').length;
  const receivedOrders = branchOrders.filter(o => o.status === 'received');
  const receivedOrdersCount = receivedOrders.length;
  const prevPendingCountRef = useRef(pendingOrdersCount);

  // Play continuous "Ting! 🛎️" alarm loop while there are unaccepted new orders
  useEffect(() => {
    if (receivedOrdersCount > 0 && soundEnabled) {
      startKitchenAlertLoop();
      try { hapticNotification('warning'); } catch {}
    } else {
      stopKitchenAlertLoop();
    }
    return () => {
      stopKitchenAlertLoop();
    };
  }, [receivedOrdersCount, soundEnabled, hapticNotification]);

  // Single chime if cooking count increments
  useEffect(() => {
    if (pendingOrdersCount > prevPendingCountRef.current && soundEnabled && receivedOrdersCount === 0) {
      playKitchenChime();
    }
    prevPendingCountRef.current = pendingOrdersCount;
  }, [pendingOrdersCount, soundEnabled, receivedOrdersCount]);
  const filteredOrders = branchOrders.filter(o => {
    if (orderFilter === 'all') return true;
    return o.status === orderFilter;
  });

  const isApproved = currentBranch.status === 'active';

  // Toggle item checkbox inside a ticket
  const toggleItemCheck = (orderId: string, itemIdx: number) => {
    const key = `${orderId}_${itemIdx}`;
    setCheckedItems(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Handle image upload with FileReader
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert("Rasm hajmi 5MB dan oshmasligi kerak!");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        setPreviewImage(result);
        if (editingProduct) {
          setEditingProduct({ ...editingProduct, image: result });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Open modal for editing or adding
  const openEditProduct = (prod: Product) => {
    setEditingProduct({ ...prod });
    setPreviewImage(prod.image);
    setIsAddingNew(false);
  };

  const openAddProduct = () => {
    const newProd: Product = {
      id: `p-${Date.now()}`,
      categoryId: categories[0]?.id || 'lavash',
      titleUz: '',
      titleRu: '',
      descriptionUz: '',
      descriptionRu: '',
      price: 35000,
      image: 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=600&auto=format&fit=crop&q=80',
      inStock: true,
      branchId: activeBranchId
    };
    setEditingProduct(newProd);
    setPreviewImage(newProd.image);
    setIsAddingNew(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    if (!editingProduct.titleUz.trim()) {
      alert("Iltimos, taom nomini kiriting!");
      return;
    }

    if (isAddingNew) {
      addProduct(editingProduct);
      showNotice("Yangi taom menyuga muvaffaqiyatli qo'shildi!");
    } else {
      updateProduct(editingProduct);
      showNotice("Taom muvaffaqiyatli yangilandi!");
    }
    setEditingProduct(null);
  };

  // Filtered products for this branch
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.titleUz.toLowerCase().includes(menuSearch.toLowerCase()) ||
                          p.titleRu.toLowerCase().includes(menuSearch.toLowerCase());
    const matchesCat = selectedCat === 'all' || p.categoryId === selectedCat;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="pb-28 min-h-screen bg-slate-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      
      {/* 1. KITCHEN TOP HEADER BAR */}
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-gray-100 dark:border-slate-800 p-4 sticky top-0 z-30 shadow-xs">
        <div className="flex items-center justify-between">
          
          {/* Branch & Staff Info */}
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center font-black shadow-md shadow-orange-500/20">
              <ChefHat className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="font-black text-sm text-gray-900 dark:text-white tracking-tight">
                  {currentBranch.nameUz}
                </h2>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                  isApproved 
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' 
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                }`}>
                  {isApproved ? 'Faol ✅' : 'Kutilmoqda ⏳'}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 font-medium mt-0.5">
                {authenticatedStaff ? authenticatedStaff.name : "Oshpaz & Oshxona KDS Terminali"}
              </p>
            </div>
          </div>

          {/* Quick Actions & Logout */}
          <div className="flex items-center space-x-1.5">
            {/* Burchakdagi Bo'limlar Menyu Tugmasi (Corner Menu Button) */}
            <button
              type="button"
              onClick={() => setIsCornerMenuOpen(true)}
              className="px-3 py-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-black flex items-center space-x-1.5 shadow-md shadow-orange-500/25 active:scale-95 transition-all"
              title="Burchakdagi Bo'limlar Menyusi"
            >
              <Menu className="w-4 h-4" />
              <span>Bo'limlar</span>
            </button>

            {/* Admin Back Button (Faqat Super Admin kirganda ko'rinadi) */}
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => setCurrentRole('admin')}
                className="px-2.5 sm:px-3 py-2 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center space-x-1 transition-all active:scale-95 shadow-2xs"
                title="Admin portaliga qaytish"
              >
                <span>👑 Admin</span>
              </button>
            )}

            {/* Theme Toggle (Kun / Tun) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-2xl border text-xs font-bold transition-all bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-amber-400 hover:bg-gray-100 dark:hover:bg-slate-700 shadow-2xs"
              title={theme === 'dark' ? "Kun rejimi" : "Tun rejimi"}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-gray-700" />}
            </button>

            <button
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) {
                  playKitchenChime();
                  hapticImpact('light');
                }
              }}
              className={`p-2.5 rounded-2xl border text-xs font-bold transition-all ${
                soundEnabled 
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 shadow-2xs' 
                  : 'bg-gray-100 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-400'
              }`}
              title={soundEnabled ? "Ovoz yoqilgan (Ting! 🛎️) - Sinash uchun bosing" : "Ovoz o'chirilgan"}
            >
              <Bell className="w-4 h-4" />
            </button>

            <button
              onClick={logoutToCustomer}
              className="px-3 py-2 rounded-2xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-2xs"
              title="Chiqish va Mijoz sahifasiga o'tish"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Chiqish</span>
            </button>
          </div>
        </div>

        {/* Branch Selector Bar */}
        <div className="mt-3 flex items-center justify-between text-xs pt-2.5 border-t border-gray-100 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <span className="text-gray-500 dark:text-slate-400 font-semibold">Filial:</span>
            <select
              value={activeBranchId}
              onChange={(e) => setActiveBranchId(e.target.value)}
              className="bg-gray-50 dark:bg-slate-800 text-xs font-bold text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-1 focus:outline-hidden"
            >
              {branches.filter(b => b.id !== 'b-chil' && !b.nameUz?.includes('Chilonzor')).map(b => (
                <option key={b.id} value={b.id}>
                  {b.nameUz}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center space-x-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-xl">
            <Clock className="w-3.5 h-3.5" />
            <span>{currentBranch.workHours}</span>
          </div>
        </div>
      </div>

      {/* Floating Notice */}
      {savedNotice && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-emerald-600 text-white rounded-2xl shadow-xl text-xs font-bold flex items-center space-x-2 animate-bounce">
          <Check className="w-4 h-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Unapproved Notice */}
      {!isApproved && (
        <div className="m-4 p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-3xl flex items-start space-x-3 text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-black text-sm text-amber-900 dark:text-amber-200">Admin ruxsati (dostup) kutilmoqda!</h4>
            <p className="mt-1 leading-relaxed text-amber-800/90 dark:text-amber-300/90">
              Ushbu restoran filiali hozirda tasdiqlanmagan. Boshqaruvchi Admin ruxsat bermaguncha buyurtmalar qabul qilinmaydi.
            </p>
          </div>
        </div>
      )}

      {/* Urgent Kitchen Received Orders Alert Banner with Continuous Alarm */}
      {receivedOrdersCount > 0 && (
        <div className="mx-4 mt-3 p-4 rounded-3xl bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 text-white shadow-xl shadow-red-600/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pulse border-2 border-white/30">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-xl shrink-0">
              🛎️
            </div>
            <div>
              <h4 className="font-black text-sm uppercase tracking-wider">
                DIQQAT! {receivedOrdersCount} TA YANGI BUYURTMA KUTMOQDA!
              </h4>
              <p className="text-xs text-red-100">
                Oshxona signali uzluksiz chalinmoqda. Pishirishni boshlash uchun qabul qiling.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              receivedOrders.forEach(o => updateOrderStatus(o.id, 'cooking'));
              stopKitchenAlertLoop();
              showNotice("Barcha yangi buyurtmalar pishirishga olindi!");
            }}
            className="px-5 py-2.5 bg-white hover:bg-amber-50 text-red-700 font-black text-xs rounded-2xl shadow-lg active:scale-95 transition-all self-start sm:self-auto"
          >
            Barchasini Pishirishga Olish ✓
          </button>
        </div>
      )}

      {/* 2. ACTIVE SECTION INDICATOR & QUICK MENU TRIGGER (Gorizontal tablar o'ng tarafdagi menyuga ko'chirildi) */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-gray-100 dark:border-slate-800 sticky top-0 sm:top-[115px] z-20">
        <div className="flex items-center space-x-2">
          <span className="text-[11px] text-gray-400 dark:text-slate-500 font-bold uppercase tracking-wider">Hozirgi bo'lim:</span>
          <span className="px-3 py-1 rounded-xl text-xs font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center space-x-1.5 shadow-2xs">
            <span>
              {activeTab === 'kds' && `🍳 KDS Oshxona (${branchOrders.filter(o => o.status !== 'completed' && o.status !== 'cancelled').length})`}
              {activeTab === 'menu' && `📋 Menyu & Stop-List (${products.length})`}
              {activeTab === 'stats' && `📊 Kassa & Tushum`}
              {activeTab === 'staff' && `👨‍🍳 Xodimlar & Smena`}
              {activeTab === 'settings' && `⚙️ Filial Sozlamalari`}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsCornerMenuOpen(true)}
          className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-extrabold flex items-center space-x-1.5 transition-all active:scale-95"
        >
          <Menu className="w-3.5 h-3.5" />
          <span>Bo'limlar</span>
        </button>
      </div>

      {/* 3. TAB 1: KITCHEN DISPLAY SYSTEM (KDS) */}
      {activeTab === 'kds' && (
        <div className="p-4 space-y-4">
          
          {/* Order Status Filters */}
          <div className="flex space-x-2 overflow-x-auto no-scrollbar">
            {[
              { id: 'all' as const, label: 'Barchasi' },
              { id: 'received' as const, label: '🔔 Yangi (Kutilmoqda)' },
              { id: 'cooking' as const, label: '🍳 Pishirilmoqda' },
              { id: 'ready' as const, label: '🤝 Kuryerga tayyor' },
              { id: 'delivering' as const, label: '🛵 Kuryerda' },
              { id: 'completed' as const, label: '✅ Yetkazildi' },
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setOrderFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all ${
                  orderFilter === f.id
                    ? 'bg-gray-900 dark:bg-amber-500 text-white dark:text-gray-950 font-black shadow-xs'
                    : 'bg-white dark:bg-slate-850 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-10 text-center shadow-xs">
              <div className="w-16 h-16 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-3">
                <ChefHat className="w-8 h-8" />
              </div>
              <p className="text-base font-black text-gray-900 dark:text-white">Hozircha buyurtmalar yo'q</p>
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Yangi buyurtma tushishi bilan bu yerda aks etadi</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredOrders.map(order => {
                const isReceived = order.status === 'received';
                const isCooking = order.status === 'cooking';
                const isReady = order.status === 'ready';
                const isDelivering = order.status === 'delivering';
                const isCompleted = order.status === 'completed';
                const isCancelled = order.status === 'cancelled';

                return (
                  <div 
                    key={order.id}
                    className={`bg-white dark:bg-slate-900 rounded-3xl border transition-all p-4 flex flex-col justify-between shadow-2xs hover:shadow-md ${
                      isReceived ? 'border-amber-400 ring-2 ring-amber-400/30 dark:border-amber-500' :
                      isCooking ? 'border-blue-400 ring-2 ring-blue-400/30 dark:border-blue-500' :
                      isReady ? 'border-purple-400 ring-2 ring-purple-400/30 dark:border-purple-500' :
                      isCancelled ? 'border-red-300 dark:border-red-900 bg-red-50/20 dark:bg-red-950/20' :
                      'border-gray-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      {/* Top Order Ticket Meta */}
                      <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                        <div className="flex items-center space-x-2">
                          <span className="text-base font-black text-gray-900 dark:text-white">#{order.id}</span>
                          <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                            isReceived ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300' :
                            isCooking ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300' :
                            isReady ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300' :
                            isDelivering ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300' :
                            isCancelled ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300' :
                            'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          }`}>
                            {isReceived ? 'Yangi buyurtma' :
                             isCooking ? 'Pishirilmoqda' :
                             isReady ? 'Kuryerga tayyor' :
                             isDelivering ? "Kuryer yo'lda" : 
                             isCancelled ? 'Bekor qilingan' : 'Yetkazildi'}
                          </span>
                        </div>

                        <div className="flex items-center space-x-1 text-xs text-gray-500 dark:text-slate-400 font-semibold">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          <span>{order.date}</span>
                        </div>
                      </div>

                      {/* Customer & Delivery Type info */}
                      <div className="py-2.5 text-xs text-gray-700 dark:text-slate-300 flex items-center justify-between">
                        <div>
                          <p className="font-black text-gray-900 dark:text-white text-xs">
                            {order.customerName || 'Mijoz'}
                          </p>
                          <p className="text-[11px] text-gray-500 dark:text-slate-400">{order.customerPhone}</p>
                        </div>
                        <div className="text-right">
                          <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                            {order.deliveryType === 'delivery' ? '🛵 Yetkazib berish' : '🛍 Olib ketish'}
                          </span>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-black mt-0.5">
                            {order.paymentMethod === 'cash' ? '💵 Naqd to\'lov' : '💳 Onlayn to\'langan'}
                          </p>
                        </div>
                      </div>

                      {/* Customer Note if present */}
                      {order.note && (
                        <div className="my-1.5 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                          <span className="font-extrabold">Mijoz eslatmasi: </span>
                          <span className="font-semibold">{order.note}</span>
                        </div>
                      )}

                      {/* Cancel reason note if cancelled */}
                      {isCancelled && order.cancelReason && (
                        <div className="my-2 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
                          <span className="font-black">Bekor qilingan sababi ({order.cancelledBy === 'customer' ? 'Mijoz' : order.cancelledBy === 'restaurant' ? 'Oshxona' : 'Kuryer'}):</span>
                          <p className="mt-0.5 text-gray-800 dark:text-slate-200 font-semibold">"{order.cancelReason}"</p>
                        </div>
                      )}

                      {/* Kitchen Prep Checklist */}
                      <div className="my-2 p-3 bg-gray-50 dark:bg-slate-800/80 rounded-2xl border border-gray-100 dark:border-slate-750 space-y-2">
                        <p className="text-[10px] font-extrabold text-gray-500 dark:text-slate-400 uppercase tracking-wider">
                          Taomlar ro'yxati (Oshpaz cheklisti):
                        </p>
                        <div className="space-y-1.5">
                          {order.items.map((item, idx) => {
                            const itemKey = `${order.id}_${idx}`;
                            const isChecked = checkedItems[itemKey];

                            return (
                              <div
                                key={idx}
                                onClick={() => toggleItemCheck(order.id, idx)}
                                className={`flex items-center justify-between p-2 rounded-xl border cursor-pointer select-none transition-all ${
                                  isChecked 
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300' 
                                    : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 hover:border-gray-300 text-gray-800 dark:text-slate-200'
                                }`}
                              >
                                <div className="flex items-center space-x-2 truncate">
                                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border text-xs font-black shrink-0 ${
                                    isChecked 
                                      ? 'bg-emerald-600 border-emerald-600 text-white' 
                                      : 'border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-transparent'
                                  }`}>
                                    ✓
                                  </div>
                                  <span className={`text-xs font-bold truncate ${isChecked ? 'line-through text-gray-400 dark:text-slate-500' : ''}`}>
                                    {(item.quantity || 1)}x {item.product?.titleUz || (item as any).title || 'Taom'}
                                  </span>
                                </div>
                                <span className="text-[11px] font-black text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                  {(typeof item.totalItemPrice === 'number' ? item.totalItemPrice : ((item.product?.price ?? (item as any).price ?? 0) * (item.quantity || 1))).toLocaleString('ru-RU')} so'm
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Total */}
                      <div className="flex items-center justify-between py-1 text-xs font-bold">
                        <span className="text-gray-500 dark:text-slate-400">Jami buyurtma:</span>
                        <span className="text-sm font-black text-emerald-700 dark:text-emerald-400">
                          {(order.total || 0).toLocaleString('ru-RU')} so'm
                        </span>
                      </div>
                    </div>

                    {/* Action Workflow Buttons */}
                    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-slate-800 flex space-x-2">
                      {isReceived && (
                        <>
                          <button
                            onClick={() => updateOrderStatus(order.id, 'cooking')}
                            className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs transition-all shadow-md shadow-orange-500/20 active:scale-98 flex items-center justify-center space-x-1.5"
                          >
                            <span>🍳 Pishirishni boshlash</span>
                          </button>
                          <button
                            onClick={() => {
                              setCancellingOrder(order);
                              setSelectedCancelReason(RESTAURANT_CANCEL_REASONS[0]);
                              setCustomCancelReason('');
                            }}
                            className="px-3 py-3 rounded-2xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold transition-all active:scale-95 flex items-center space-x-1"
                            title="Bekor qilish"
                          >
                            <Ban className="w-4 h-4" />
                            <span className="hidden sm:inline">Bekor</span>
                          </button>
                        </>
                      )}

                      {isCooking && (
                        <>
                          <button
                            onClick={() => updateOrderStatus(order.id, order.deliveryType === 'pickup' ? 'completed' : 'ready')}
                            className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-black text-xs transition-all shadow-md shadow-purple-500/20 active:scale-98 flex items-center justify-center space-x-1.5"
                          >
                            <PackageCheck className="w-4 h-4" />
                            <span>{order.deliveryType === 'pickup' ? "🛍 Olib ketildi" : "🤝 Kuryerga tayyor"}</span>
                          </button>
                          <button
                            onClick={() => {
                              setCancellingOrder(order);
                              setSelectedCancelReason(RESTAURANT_CANCEL_REASONS[0]);
                              setCustomCancelReason('');
                            }}
                            className="px-3 py-3 rounded-2xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold transition-all active:scale-95 flex items-center space-x-1"
                            title="Bekor qilish"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      {isReady && (
                        <div className="flex-1 py-2.5 px-3 rounded-2xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-300 text-xs font-black flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-pulse" />
                            <span>Kuryer olishini kutmoqda...</span>
                          </div>
                          <span className="text-[11px] bg-white dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-purple-200 dark:border-purple-800">
                            Radar faol
                          </span>
                        </div>
                      )}

                      {isDelivering && (
                        <div className="flex-1 py-2.5 text-center text-xs font-black text-indigo-800 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 rounded-2xl border border-indigo-200 dark:border-indigo-800 flex items-center justify-center space-x-2">
                          <span>🛵 Kuryer mijozga olib ketmoqda</span>
                        </div>
                      )}

                      {isCompleted && (
                        <div className="flex-1 py-2.5 text-center text-xs font-black text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 rounded-2xl border border-emerald-200 dark:border-emerald-800">
                          Muvaffaqiyatli topshirildi ✨
                        </div>
                      )}

                      {isCancelled && (
                        <div className="flex-1 py-2.5 text-center text-xs font-black text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 rounded-2xl border border-red-200 dark:border-red-800">
                          Bekor qilingan ({order.cancelledBy === 'restaurant' ? 'Oshxona' : order.cancelledBy === 'customer' ? 'Mijoz' : 'Kuryer'})
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. TAB 2: MENU & STOP-LIST (WITH FILE UPLOAD) */}
      {activeTab === 'menu' && (
        <div className="p-4 space-y-4">
          
          {/* Header & Add Button */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-black text-base text-gray-900 dark:text-white">Taomlar & Stop-List</h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">Mavjudlikni boshqarish va yangi taom qo'shish</p>
            </div>
            
            <button
              onClick={openAddProduct}
              className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs flex items-center space-x-1.5 transition-all shadow-md shadow-orange-500/20 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi Taom</span>
            </button>
          </div>

          {/* Search & Category Filter */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-gray-400 dark:text-slate-400" />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Taom nomini qidirish..."
                className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-750 rounded-2xl pl-10 pr-3 py-2.5 text-xs font-bold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-400 focus:outline-hidden focus:border-amber-500"
              />
            </div>

            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-750 rounded-2xl px-3 py-2.5 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
            >
              <option value="all">Barcha kategoriyalar</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.nameUz}</option>
              ))}
            </select>
          </div>

          {/* Dish List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredProducts.map(prod => {
              const inStock = prod.inStock ?? true;

              return (
                <div 
                  key={prod.id}
                  className={`bg-white dark:bg-slate-900 border rounded-3xl p-3.5 flex space-x-3 items-center justify-between transition-all shadow-2xs hover:shadow-md ${
                    inStock ? 'border-gray-100 dark:border-slate-800' : 'border-red-200 dark:border-red-900/50 bg-red-50/20 dark:bg-red-950/20 opacity-75'
                  }`}
                >
                  <div className="flex items-center space-x-3 truncate">
                    <img
                      src={prod.image}
                      alt={prod.titleUz}
                      className="w-16 h-16 rounded-2xl object-cover border border-gray-100 dark:border-slate-800 shrink-0 bg-gray-50 dark:bg-slate-800"
                    />
                    <div className="truncate">
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white truncate">{prod.titleUz}</h4>
                      <p className="text-xs font-black text-amber-600 dark:text-amber-400 mt-0.5">
                        {prod.price.toLocaleString('ru-RU')} so'm
                      </p>
                      
                      {/* Price adjustment delta buttons */}
                      <div className="flex items-center space-x-1.5 mt-1.5">
                        <button
                          onClick={() => updateProductPrice(prod.id, Math.max(1000, prod.price - 1000))}
                          className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-[10px] font-black text-gray-700 dark:text-slate-200"
                        >
                          -1 000
                        </button>
                        <button
                          onClick={() => updateProductPrice(prod.id, prod.price + 1000)}
                          className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-[10px] font-black text-gray-700 dark:text-slate-200"
                        >
                          +1 000
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Stock Toggle & Edit */}
                  <div className="flex flex-col items-end space-y-2 shrink-0">
                    <button
                      onClick={() => toggleProductStock(prod.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                        inStock 
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/40' 
                          : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40'
                      }`}
                    >
                      {inStock ? 'Bor (Mavjud)' : 'Tugagan (Stop)'}
                    </button>

                    <button
                      onClick={() => openEditProduct(prod)}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      Tahrirlash / Rasm ✎
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. TAB 3: BRANCH STATS & CASHDESK */}
      {activeTab === 'stats' && (
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-4 shadow-2xs">
              <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-slate-400 font-bold mb-1">
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Filial Tushumi</span>
              </div>
              <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1 block">
                {restaurantStats.branchRevenue.toLocaleString('ru-RU')} so'm
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-4 shadow-2xs">
              <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-slate-400 font-bold mb-1">
                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Buyurtmalar</span>
              </div>
              <span className="text-xl font-black text-gray-900 dark:text-white mt-1 block">
                {restaurantStats.branchOrdersCount} ta
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-4 shadow-2xs">
              <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-slate-400 font-bold mb-1">
                <Clock className="w-4 h-4 text-amber-500" />
                <span>O'rtacha Vaqt</span>
              </div>
              <span className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 block">
                18 daqiqa
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-4 shadow-2xs">
              <div className="flex items-center space-x-2 text-xs text-gray-500 dark:text-slate-400 font-bold mb-1">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Filial Reytingi</span>
              </div>
              <span className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 block">
                ⭐ {restaurantStats.rating}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 6. TAB 4: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="p-4 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-3">
            <h4 className="font-black text-sm text-gray-900 dark:text-white">Filial Ma'lumotlari</h4>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-slate-800">
                <span className="text-gray-500 dark:text-slate-400">Filial nomi:</span>
                <span className="font-bold text-gray-900 dark:text-white">{currentBranch.nameUz}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-slate-800">
                <span className="text-gray-500 dark:text-slate-400">Manzil:</span>
                <span className="font-bold text-gray-900 dark:text-white">{currentBranch.addressUz}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-slate-800">
                <span className="text-gray-500 dark:text-slate-400">Telefon:</span>
                <span className="font-bold text-gray-900 dark:text-white">{currentBranch.phone}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-slate-800">
                <span className="text-gray-500 dark:text-slate-400">Ish vaqti:</span>
                <span className="font-black text-emerald-700 dark:text-emerald-400">{currentBranch.workHours}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. TAB 5: STAFF & SHIFT */}
      {activeTab === 'staff' && (
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-gray-900 dark:text-white">Oshxona Xodimlari & Smena</h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">Filialdagi oshpazlar, smena xodimlari va kuryerlar aloqasi</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Current branch kitchen staff */}
            <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center font-black">
                  <ChefHat className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">Oshxona Smenasi</h4>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">Faol oshpazlar va operatorlar</p>
                </div>
              </div>

              <div className="space-y-2">
                {staffAccounts.filter(s => s.role === 'restaurant' && (s.branchId === activeBranchId || !s.branchId)).map(s => (
                  <div key={s.id} className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-black text-gray-900 dark:text-white">{s.name}</p>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">Login: {s.login}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      Onlayn 🟢
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Couriers serving this branch */}
            <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center font-black">
                  <Bike className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">Buvayda Kuryerlari</h4>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">Yetkazib berishga tayyor kuryerlar</p>
                </div>
              </div>

              <div className="space-y-2">
                {staffAccounts.filter(s => s.role === 'courier').map(c => (
                  <div key={c.id} className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-black text-gray-900 dark:text-white">{c.name}</p>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">Tel: {c.phone || '+998 (90) 700-11-22'}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                      Yo'lda 🛵
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL: EDIT / ADD PRODUCT WITH FILE UPLOAD */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xl p-5 max-h-[90vh] overflow-y-auto animate-scaleUp">
            
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
              <h3 className="font-black text-base text-gray-900 dark:text-white">
                {isAddingNew ? "Yangi Taom Qo'shish" : "Taomni Tahrirlash"}
              </h3>
              <button
                onClick={() => setEditingProduct(null)}
                className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-400 dark:text-slate-300 hover:text-gray-700 dark:hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              
              {/* Image Preview & File Upload */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Taom Rasmi (Fayldan yuklash yoki rasmga olish)
                </label>
                
                {previewImage && (
                  <div className="relative mb-2 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 h-36 bg-gray-50 dark:bg-slate-800 flex items-center justify-center">
                    <img 
                      src={previewImage} 
                      alt="Taom rasmi" 
                      className="w-full h-full object-cover" 
                    />
                  </div>
                )}

                {/* Real File Input button */}
                <div className="flex items-center space-x-2">
                  <label className="flex-1 cursor-pointer py-2.5 px-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-2xs">
                    <Upload className="w-4 h-4" />
                    <span>Fayl tanlash (Rasm / Kamera)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="mt-2">
                  <input
                    type="text"
                    value={editingProduct.image}
                    onChange={(e) => {
                      setEditingProduct({ ...editingProduct, image: e.target.value });
                      setPreviewImage(e.target.value);
                    }}
                    placeholder="yoki rasm havolasi (URL)..."
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Title UZ */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Taom nomi (O'zbekcha)
                </label>
                <input
                  type="text"
                  value={editingProduct.titleUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, titleUz: e.target.value })}
                  placeholder="Masalan: Chizzi Lavash"
                  required
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-amber-500"
                />
              </div>

              {/* Price */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Narxi (so'mda)
                </label>
                <input
                  type="number"
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden focus:border-amber-500"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Kategoriya
                </label>
                <select
                  value={editingProduct.categoryId}
                  onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-hidden"
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.nameUz}</option>
                  ))}
                </select>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Tavsif (Tarkibi)
                </label>
                <textarea
                  value={editingProduct.descriptionUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, descriptionUz: e.target.value })}
                  rows={2}
                  placeholder="Go'sht, pomidor, pishloq..."
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-hidden"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 flex space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-black shadow-lg shadow-orange-500/20 active:scale-95 transition-all"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTAURANT CANCEL ORDER MODAL */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-slate-800 shadow-2xl space-y-4 animate-scaleUp text-gray-900 dark:text-white">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-slate-800">
              <div className="flex items-center space-x-2 text-red-600 dark:text-red-400">
                <Ban className="w-5 h-5" />
                <h3 className="font-black text-base text-gray-900 dark:text-white">Oshxona bekor qilishi</h3>
              </div>
              <button
                onClick={() => setCancellingOrder(null)}
                className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600 dark:text-slate-300">
              #{cancellingOrder.id} raqamli buyurtmani bekor qilish sababini ko'rsating (mijoz va kuryerga xabar beriladi):
            </p>

            {/* Reasons Presets */}
            <div className="space-y-2">
              {RESTAURANT_CANCEL_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center space-x-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all ${
                    selectedCancelReason === reason
                      ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30 font-bold text-amber-900 dark:text-amber-200'
                      : 'border-gray-200 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/50 text-gray-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="restaurant_cancel_reason"
                    value={reason}
                    checked={selectedCancelReason === reason}
                    onChange={() => setSelectedCancelReason(reason)}
                    className="w-4 h-4 text-amber-600 focus:ring-amber-500"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            {/* Custom Reason */}
            <div>
              <label className="block text-[11px] font-bold text-gray-500 dark:text-slate-400 mb-1">
                Batafsil izoh (ixtiyoriy):
              </label>
              <textarea
                value={customCancelReason}
                onChange={(e) => setCustomCancelReason(e.target.value)}
                placeholder="Sababni yozing..."
                rows={2}
                className="w-full text-xs p-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Modal Buttons */}
            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 font-bold text-xs hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              >
                Ortga qaytish
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!cancellingOrder) return;
                  const finalReason = customCancelReason.trim() ? customCancelReason.trim() : selectedCancelReason;
                  cancelOrder(cancellingOrder.id, finalReason, 'restaurant');
                  showNotice("Buyurtma oshxona tomonidan bekor qilindi");
                  setCancellingOrder(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs transition-colors shadow-md shadow-red-600/20 active:scale-95"
              >
                Bekor qilish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. CORNER SLIDE-OVER DRAWER (BURCHAKDA CHIQADIGAN TARTIBLI MENYU) */}
      {isCornerMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end animate-fadeIn">
          <div className="absolute inset-0" onClick={() => setIsCornerMenuOpen(false)} />
          
          <div className="relative z-10 w-full max-w-xs bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 h-full shadow-2xl border-l border-gray-100 dark:border-slate-800 flex flex-col animate-slideLeft">
            {/* Drawer Header */}
            <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-amber-500 to-orange-500 text-white">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center font-black">
                  <ChefHat className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-black text-sm tracking-tight">{currentBranch.nameUz}</h3>
                  <p className="text-[11px] text-amber-100 font-semibold">Oshxona Bo'limlari Menyusi</p>
                </div>
              </div>
              <button
                onClick={() => setIsCornerMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Menu Items */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {[
                { id: 'kds', title: "1. KDS Oshxona Navbati", desc: "Buyurtmalar chiptalari va statuslar", icon: "📋" },
                { id: 'menu', title: "2. Menyu & Stop-List", desc: "Taomlar mavjudligi va narxlari", icon: "🍔" },
                { id: 'add_dish', title: "3. Yangi Taom Qo'shish", desc: "Menyuga yangi taom kiritish", icon: "➕" },
                { id: 'stats', title: "4. Kassa va Kunlik Tushum", desc: "Tushum va savdo aylanmasi", icon: "💰" },
                { id: 'staff', title: "5. Oshxona Xodimlari", desc: "Oshpazlar va kuryerlar aloqasi", icon: "👨‍🍳" },
                { id: 'settings', title: "6. Filial Sozlamalari", desc: "Ish vaqti, holat va telefon", icon: "⚙️" },
              ].map(item => (
                <button
                  key={item.id}
                  onClick={() => {
                    setIsCornerMenuOpen(false);
                    if (item.id === 'add_dish') {
                      setActiveTab('menu');
                      openAddProduct();
                    } else {
                      setActiveTab(item.id as any);
                    }
                  }}
                  className={`w-full p-3 rounded-2xl text-left transition-all flex items-start space-x-3 ${
                    activeTab === item.id
                      ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 shadow-2xs'
                      : 'hover:bg-gray-50 dark:hover:bg-slate-800/80 border border-transparent'
                  }`}
                >
                  <span className="text-xl shrink-0 p-1.5 rounded-xl bg-gray-100 dark:bg-slate-800">{item.icon}</span>
                  <div>
                    <h4 className="font-extrabold text-xs text-gray-900 dark:text-white">{item.title}</h4>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Drawer Footer */}
            <div className="p-3 border-t border-gray-100 dark:border-slate-800 space-y-2">
              <button
                onClick={() => {
                  setIsCornerMenuOpen(false);
                  logoutToCustomer();
                }}
                className="w-full py-2.5 rounded-2xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Oshxonadan Chiqish</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
