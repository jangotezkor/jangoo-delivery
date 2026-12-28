import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChefHat,
  AlertTriangle,
  Plus,
  Search,
  Upload,
  LogOut,
  Bell,
  BellOff,
  Clock,
  X,
  CheckCircle2,
  TrendingUp,
  Sun,
  Moon,
  Ban,
  PackageCheck,
  UtensilsCrossed,
  Wallet,
  Settings as SettingsIcon,
  Ellipsis,
  Users,
  Bike,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  Crown,
  Check,
  Timer,
  Banknote,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { visibleNote } from '../../utils/loyalty';
import { Product, Order, OrderStatus } from '../../types';
import { playKitchenChime, startKitchenAlertLoop, stopKitchenAlertLoop } from '../../utils/audioChime';
import { useTelegram } from '../../hooks/useTelegram';
import { useNow } from '../../hooks/useNow';
import { useBackLayer } from '../../hooks/useBackStack';
import {
  StaffButton,
  StaffCard,
  StaffToast,
  ConfirmDialog,
  EmptyState,
  LoadingState,
  ErrorState,
  OfflineBanner,
  clockTime,
  formatElapsed,
  useStaffToast,
} from '../staff/StaffUi';

const RESTAURANT_CANCEL_REASONS = [
  'Zarur masalliqlar tugab qoldi',
  'Oshxonada elektr yoki gaz uzilishi',
  'Mijoz telefoniga javob bermayapti',
  'Katta navbat tufayli buyurtmani qabul qila olmaymiz',
  'Texnik nosozlik yuz berdi',
];

const ORDER_LIST_LIMIT = 200;
const ACTIVE_STATUSES: OrderStatus[] = ['received', 'cooking', 'ready', 'delivering'];
const money = (n: number) => `${n.toLocaleString('ru-RU')} so'm`;

/** Online payment that is not confirmed. An unknown value is NOT treated as paid. */
const isUnpaidOnline = (o: Order) => o.paymentMethod !== 'cash' && o.isPaid !== true;

type OrderFilter = 'active' | 'received' | 'cooking' | 'ready' | 'finished';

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const res = await loginStaff(loginInput, passInput);
      if (!res.success) {
        setLoginError(res.error || "Login yoki parol noto'g'ri!");
      }
    } catch {
      setLoginError('Tizimga kirishda xatolik yuz berdi');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-slate-800 border border-slate-600 text-sm font-semibold text-white placeholder-slate-400 focus:outline-hidden focus:border-brand-500';

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl text-white">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 shrink-0 rounded-xl bg-brand-700 text-white flex items-center justify-center">
            <ChefHat className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-lg">JanGO Oshxona</h2>
            <p className="text-sm text-slate-300">Filial logini va paroli kerak</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {loginError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-950 border border-red-700 text-red-200 text-sm font-semibold flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="min-w-0 break-words">{loginError}</span>
            </div>
          )}

          <div>
            <label htmlFor="rest-login" className="block text-sm font-semibold text-slate-200 mb-1">
              Login
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <User className="w-4 h-4" aria-hidden="true" />
              </span>
              <input
                id="rest-login"
                type="text"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                required
                autoComplete="username"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="rest-pass" className="block text-sm font-semibold text-slate-200 mb-1">
              Parol
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </span>
              <input
                id="rest-pass"
                type={showPass ? 'text' : 'password'}
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                required
                autoComplete="current-password"
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                aria-label={showPass ? 'Parolni yashirish' : "Parolni ko'rsatish"}
                className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-300 hover:text-white"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <StaffButton type="submit" loading={isLoggingIn} className="w-full">
            Kirish
          </StaffButton>
          <StaffButton
            variant="secondary"
            onClick={logoutToCustomer}
            className="w-full !bg-transparent !text-slate-200 !border-slate-600 hover:!bg-slate-800"
          >
            Mijoz ilovasiga qaytish
          </StaffButton>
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
      logoutToCustomer,
    authenticatedStaff,
    isAdminLoggedIn,
    staffAccounts,
    categories,
    theme,
    toggleTheme,
    setCurrentRole,
    ordersSyncError,
    lastSyncAt,
    refreshOrders,
    branchDayStats,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'kds' | 'menu' | 'stats' | 'staff' | 'settings'>('kds');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('active');
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [soundEnabled, setSoundEnabled] = useState(true);
  const { toast, show } = useStaffToast();
  const now = useNow(30_000);
  const { hapticNotification, hapticImpact } = useTelegram();

  useBackLayer(isMoreOpen, () => setIsMoreOpen(false));

  // ---- Orders of this branch ----
  const branchOrders = useMemo(
    () => orders.filter((o) => o.branchId === activeBranchId || !o.branchId),
    [orders, activeBranchId],
  );
  const receivedOrders = useMemo(() => branchOrders.filter((o) => o.status === 'received'), [branchOrders]);
  const cookingCount = branchOrders.filter((o) => o.status === 'cooking').length;
  const readyCount = branchOrders.filter((o) => o.status === 'ready').length;
  const activeCount = branchOrders.filter((o) => ACTIVE_STATUSES.includes(o.status)).length;
  const finishedCount = branchOrders.length - activeCount;
  const receivedCount = receivedOrders.length;
  const pendingCount = receivedCount + cookingCount;
  const prevPendingRef = useRef(pendingCount);

  // useTelegram returns new functions every render: keep the latest in a ref so the alarm effect does not re-fire
  const hapticRef = useRef(hapticNotification);
  hapticRef.current = hapticNotification;

  // Repeating "ting" while a new order waits (kept as it was)
  useEffect(() => {
    if (receivedCount > 0 && soundEnabled) {
      startKitchenAlertLoop();
      try {
        hapticRef.current('warning');
      } catch {
        /* not in Telegram */
      }
    } else {
      stopKitchenAlertLoop();
    }
    return () => {
      stopKitchenAlertLoop();
    };
  }, [receivedCount, soundEnabled]);

  useEffect(() => {
    if (pendingCount > prevPendingRef.current && soundEnabled && receivedCount === 0) {
      playKitchenChime();
    }
    prevPendingRef.current = pendingCount;
  }, [pendingCount, soundEnabled, receivedCount]);

  const visibleOrders = useMemo(() => {
    const rank: Record<string, number> = { received: 0, cooking: 1, ready: 2, delivering: 3 };
    const since = (o: Order) => o.createdAt ?? o.statusTimes?.received ?? 0;
    const list = branchOrders.filter((o) => {
      if (orderFilter === 'active') return ACTIVE_STATUSES.includes(o.status);
      if (orderFilter === 'finished') return o.status === 'completed' || o.status === 'cancelled';
      return o.status === orderFilter;
    });
    return [...list].sort((a, b) =>
      orderFilter === 'finished'
        ? since(b) - since(a)
        : (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || since(a) - since(b),
    );
  }, [branchOrders, orderFilter]);

  // Average preparation time: cooking -> ready, only from real timestamps
  const avgPrepMinutes = useMemo(() => {
    const spans: number[] = [];
    for (const o of branchOrders) {
      const c = o.statusTimes?.cooking;
      const r = o.statusTimes?.ready;
      if (c && r && r > c) spans.push(r - c);
    }
    if (spans.length === 0) return null;
    return { minutes: Math.max(1, Math.round(spans.reduce((s, x) => s + x, 0) / spans.length / 60_000)), n: spans.length };
  }, [branchOrders]);

  const loading = orders.length === 0 && lastSyncAt === null && !ordersSyncError;
  const hardError = orders.length === 0 && !!ordersSyncError;
  const isApproved = currentBranch.status === 'active';
  // "JanGO - Buvayda" would be cut off on a narrow screen: show the branch name only
  const branchTitle = currentBranch.nameUz.replace(/^\s*JanGO\s*[-\u2013\u2014]\s*/i, '');

  // ---- Order actions: each card has its own loading state ----
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const busyRef = useRef<Record<string, boolean>>({});
  const setBusy = (id: string, on: boolean) => {
    busyRef.current = { ...busyRef.current, [id]: on };
    setBusyIds(busyRef.current);
  };

  const changeStatus = async (order: Order, status: OrderStatus, okMsg: string): Promise<boolean> => {
    if (busyRef.current[order.id]) return false;
    setBusy(order.id, true);
    try {
      const r = await updateOrderStatus(order.id, status, { silent: true });
      if (r.ok) {
        show(okMsg);
        return true;
      }
      show(r.error, 'error');
      return false;
    } finally {
      setBusy(order.id, false);
    }
  };

  const [confirmAction, setConfirmAction] = useState<{ kind: 'accept-unpaid' | 'handover'; order: Order } | null>(null);
  const [acceptingAll, setAcceptingAll] = useState(false);

  const acceptOrder = (order: Order) => {
    if (isUnpaidOnline(order)) {
      setConfirmAction({ kind: 'accept-unpaid', order });
      return;
    }
    void changeStatus(order, 'cooking', `#${order.id} qabul qilindi`);
  };

  const acceptAll = async () => {
    if (acceptingAll) return;
    const payable = receivedOrders.filter((o) => !isUnpaidOnline(o));
    const skipped = receivedOrders.length - payable.length;
    setAcceptingAll(true);
    try {
      const results = await Promise.all(
        payable.map(async (o) => {
          if (busyRef.current[o.id]) return { ok: false as const, error: 'Boshqa amal bajarilmoqda' };
          setBusy(o.id, true);
          try {
            return await updateOrderStatus(o.id, 'cooking', { silent: true });
          } finally {
            setBusy(o.id, false);
          }
        }),
      );
      const done = results.filter((r) => r.ok).length;
      const failed = results.flatMap((r) => (r.ok ? [] : [r.error]));
      const parts: string[] = [];
      if (payable.length > 0) {
        parts.push(
          failed.length === 0
            ? `${done} ta buyurtma qabul qilindi`
            : `${payable.length} tadan ${done} tasi olindi, ${failed.length} tasi: ${[...new Set(failed)].join('; ')}`,
        );
      }
      if (skipped > 0) parts.push(`${skipped} tasi to'lanmagani uchun o'tkazib yuborildi`);
      show(parts.join('. '), failed.length > 0 || done === 0 ? 'error' : 'success');
    } finally {
      setAcceptingAll(false);
    }
  };

  // Cancel
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState(RESTAURANT_CANCEL_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  // ---- Menu ----
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [previewImage, setPreviewImage] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [productBusy, setProductBusy] = useState<Record<string, boolean>>({});

  useBackLayer(editingProduct !== null, () => {
    if (savingProduct) return false;
    setEditingProduct(null);
    return true;
  });

  const runProduct = async (id: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    if (productBusy[id]) return;
    setProductBusy((p) => ({ ...p, [id]: true }));
    try {
      const r = await fn();
      if (!r.ok) show(r.error || "Bajarib bo'lmadi", 'error');
    } finally {
      setProductBusy((p) => ({ ...p, [id]: false }));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      show('Rasm hajmi 5MB dan oshmasligi kerak', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setPreviewImage(result);
      setEditingProduct((p) => (p ? { ...p, image: result } : p));
    };
    reader.readAsDataURL(file);
  };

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
      branchId: activeBranchId,
    };
    setEditingProduct(newProd);
    setPreviewImage(newProd.image);
    setIsAddingNew(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || savingProduct) return;
    if (!editingProduct.titleUz.trim()) {
      show('Taom nomini kiriting', 'error');
      return;
    }
    setSavingProduct(true);
    try {
      const result = isAddingNew ? await addProduct(editingProduct, { silent: true }) : await updateProduct(editingProduct, { silent: true });
      if (!result.ok) {
        show(result.error, 'error');
        return;
      }
      show(isAddingNew ? "Yangi taom qo'shildi" : 'Taom yangilandi');
      setEditingProduct(null);
    } finally {
      setSavingProduct(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = menuSearch.toLowerCase();
    const matchesSearch = p.titleUz.toLowerCase().includes(q) || p.titleRu.toLowerCase().includes(q);
    const matchesCat = selectedCat === 'all' || p.categoryId === selectedCat;
    return matchesSearch && matchesCat;
  });

  const filters: { id: OrderFilter; label: string; count: number }[] = [
    { id: 'active', label: 'Faol', count: activeCount },
    { id: 'received', label: 'Yangi', count: receivedCount },
    { id: 'cooking', label: 'Pishmoqda', count: cookingCount },
    { id: 'ready', label: 'Tayyor', count: readyCount },
    { id: 'finished', label: 'Yakunlangan', count: finishedCount },
  ];

  const inputClass =
    'w-full min-h-[44px] bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 text-sm text-gray-900 dark:text-white focus:outline-hidden focus:border-brand-700';

  const iconBtn =
    'shrink-0 w-11 h-11 rounded-xl border border-gray-300 dark:border-slate-600 flex items-center justify-center text-gray-900 dark:text-slate-100';

  return (
    <div className="pb-[calc(5rem+env(safe-area-inset-bottom))] min-h-screen bg-slate-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col font-sans">
      <StaffToast message={toast?.message ?? null} kind={toast?.kind} />

      {/* Header: row 1 branch + theme + sound + logout, row 2 working hours */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 sticky top-0 z-30 border-b border-gray-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-brand-700 text-white flex items-center justify-center">
            <ChefHat className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{branchTitle}</h1>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Kun rejimi' : 'Tun rejimi'}
            className={iconBtn}
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) {
                playKitchenChime();
                hapticImpact('light');
              }
            }}
            aria-label={soundEnabled ? "Ovozni o'chirish" : 'Ovozni yoqish'}
            aria-pressed={soundEnabled}
            className={iconBtn}
          >
            {soundEnabled ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={logoutToCustomer}
            aria-label="Chiqish"
            className="shrink-0 w-11 h-11 rounded-xl border border-red-300 dark:border-red-900 flex items-center justify-center text-red-700 dark:text-red-400"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-300">
          <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{currentBranch.workHours}</span>
          {isAdminLoggedIn && (
            <select
              value={activeBranchId}
              onChange={(e) => setActiveBranchId(e.target.value)}
              aria-label="Filial"
              className="ml-auto min-w-0 max-w-[55%] min-h-[44px] truncate bg-white dark:bg-slate-800 text-sm font-semibold border border-gray-300 dark:border-slate-600 rounded-xl px-3"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nameUz}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>

      {ordersSyncError && orders.length > 0 && <OfflineBanner lastSyncAt={lastSyncAt} />}

      {!isApproved && (
        <div className="mx-4 mt-3 p-4 bg-amber-100 dark:bg-amber-950 border border-amber-400 dark:border-amber-800 rounded-2xl flex items-start gap-3 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 text-sm">
            <h2 className="font-bold text-base">Filial faol emas</h2>
            <p className="mt-1">Admin bilan bog'laning.</p>
          </div>
        </div>
      )}

      {/* New orders signal (the only pulsing element) */}
      {activeTab === 'kds' && receivedCount > 0 && (
        <div
          role="alert"
          className="mx-4 mt-3 p-4 rounded-2xl bg-red-700 text-white flex flex-col min-[400px]:flex-row min-[400px]:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Bell className="w-6 h-6 shrink-0 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
            <p className="min-w-0 text-base font-bold">{receivedCount} ta yangi buyurtma kutmoqda</p>
          </div>
          <StaffButton
            variant="secondary"
            loading={acceptingAll}
            onClick={acceptAll}
            className="shrink-0 !bg-white !text-red-800 !border-white hover:!bg-red-50"
          >
            Barchasini olish
          </StaffButton>
        </div>
      )}

      {/* KDS */}
      {activeTab === 'kds' && (
        <main className="p-4 space-y-4">
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4" role="tablist" aria-label="Buyurtma holati">
            {filters.map((f) => {
              const on = orderFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setOrderFilter(f.id)}
                  className={`min-h-[44px] px-4 rounded-full text-sm font-bold shrink-0 border whitespace-nowrap ${
                    on
                      ? 'bg-brand-700 border-brand-700 text-white'
                      : 'bg-white dark:bg-slate-900 border-gray-300 dark:border-slate-600 text-gray-900 dark:text-slate-100'
                  }`}
                >
                  {f.label} {f.count}
                </button>
              );
            })}
          </div>

          {orders.length >= ORDER_LIST_LIMIT && (
            <p className="text-sm text-gray-600 dark:text-slate-400">Oxirgi {ORDER_LIST_LIMIT} buyurtma</p>
          )}

          {loading && <LoadingState />}
          {hardError && (
            <ErrorState
              message={`Aloqa yo'q, oxirgi yangilanish ${clockTime(lastSyncAt)}`}
              onRetry={refreshOrders}
            />
          )}
          {!loading && !hardError && visibleOrders.length === 0 && (
            <EmptyState
              icon={<ChefHat className="w-7 h-7" aria-hidden="true" />}
              title={orderFilter === 'finished' ? "Yakunlangan buyurtma yo'q" : "Hozircha buyurtma yo'q"}
              text="Yangi buyurtma tushishi bilan shu yerda paydo bo'ladi"
            />
          )}
          {!loading && !hardError && visibleOrders.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleOrders.map((order) => (
                <KitchenCard
                  key={order.id}
                  order={order}
                  now={now}
                  busy={!!busyIds[order.id]}
                  checked={checkedItems}
                  onToggleItem={(key) => setCheckedItems((p) => ({ ...p, [key]: !p[key] }))}
                  onAccept={() => acceptOrder(order)}
                  onReady={() => void changeStatus(order, 'ready', `#${order.id} tayyor`)}
                  onHandover={() => setConfirmAction({ kind: 'handover', order })}
                  onCancel={() => {
                    setCancelTarget(order);
                    setCancelReason(RESTAURANT_CANCEL_REASONS[0]);
                    setCustomReason('');
                    setCancelError(null);
                  }}
                />
              ))}
            </div>
          )}
        </main>
      )}

      {/* Menu */}
      {activeTab === 'menu' && (
        <main className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold min-w-0">{isAdminLoggedIn ? 'Menyu' : 'Stop-list'}</h2>
            {isAdminLoggedIn && (
              <StaffButton icon={<Plus className="w-4 h-4" aria-hidden="true" />} onClick={openAddProduct}>
                Yangi taom
              </StaffButton>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Taom nomini qidirish"
                aria-label="Taom qidirish"
                className={`${inputClass} pl-10`}
              />
            </div>
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              aria-label="Kategoriya"
              className={inputClass}
            >
              <option value="all">Barcha kategoriyalar</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameUz}
                </option>
              ))}
            </select>
          </div>

          {filteredProducts.length === 0 ? (
            <EmptyState title="Taom topilmadi" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredProducts.map((prod) => {
                const inStock = prod.inStock ?? true;
                const busy = !!productBusy[prod.id];
                return (
                  <StaffCard key={prod.id} className={`space-y-3 ${inStock ? '' : 'opacity-80'}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={prod.image}
                        alt=""
                        className="w-16 h-16 rounded-xl object-cover shrink-0 bg-gray-100 dark:bg-slate-800"
                      />
                      <div className="min-w-0">
                        <h3 className="text-base font-bold break-words">{prod.titleUz}</h3>
                        {isAdminLoggedIn && (
                          <p className="text-sm text-gray-700 dark:text-slate-300">{money(prod.price)}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StaffButton
                        variant={inStock ? 'secondary' : 'danger'}
                        loading={busy}
                        aria-pressed={inStock}
                        onClick={() => runProduct(prod.id, () => toggleProductStock(prod.id, { silent: true }))}
                        className="flex-1"
                      >
                        {inStock ? 'Bor' : 'Tugagan'}
                      </StaffButton>
                      {isAdminLoggedIn && (
                        <>
                          <StaffButton
                            variant="secondary"
                            disabled={busy}
                            aria-label="Narxni 1 000 ga kamaytirish"
                            onClick={() =>
                              runProduct(prod.id, () => updateProductPrice(prod.id, Math.max(1000, prod.price - 1000), { silent: true }))
                            }
                          >
                            -1 000
                          </StaffButton>
                          <StaffButton
                            variant="secondary"
                            disabled={busy}
                            aria-label="Narxni 1 000 ga oshirish"
                            onClick={() => runProduct(prod.id, () => updateProductPrice(prod.id, prod.price + 1000, { silent: true }))}
                          >
                            +1 000
                          </StaffButton>
                          <StaffButton variant="secondary" disabled={busy} onClick={() => openEditProduct(prod)}>
                            Tahrirlash
                          </StaffButton>
                        </>
                      )}
                    </div>
                  </StaffCard>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* Kassa: real numbers from the loaded orders */}
      {activeTab === 'stats' && (
        <main className="p-4 space-y-4">
          <h2 className="text-lg font-bold">Bugun</h2>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
            <StaffCard>
              <p className="text-sm text-gray-600 dark:text-slate-400 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                Bugungi tushum
              </p>
              <p className="text-lg font-bold mt-1 break-words">{branchDayStats ? money(branchDayStats.todayRevenue) : '—'}</p>
            </StaffCard>
            <StaffCard>
              <p className="text-sm text-gray-600 dark:text-slate-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                Yakunlangan
              </p>
              <p className="text-lg font-bold mt-1">{branchDayStats ? `${branchDayStats.todayCount} ta` : '—'}</p>
            </StaffCard>
            <StaffCard>
              <p className="text-sm text-gray-600 dark:text-slate-400 flex items-center gap-2">
                <Banknote className="w-4 h-4 shrink-0" aria-hidden="true" />
                Naqd
              </p>
              <p className="text-lg font-bold mt-1 break-words">{branchDayStats ? money(branchDayStats.todayCash) : '—'}</p>
            </StaffCard>
            {avgPrepMinutes && (
              <StaffCard>
                <p className="text-sm text-gray-600 dark:text-slate-400 flex items-center gap-2">
                  <Timer className="w-4 h-4 shrink-0" aria-hidden="true" />
                  O'rtacha tayyorlash
                </p>
                <p className="text-lg font-bold mt-1">{formatElapsed(avgPrepMinutes.minutes)}</p>
                <p className="text-sm text-gray-600 dark:text-slate-400">oxirgi {avgPrepMinutes.n} ta buyurtma bo'yicha</p>
              </StaffCard>
            )}
          </div>
          {!branchDayStats && <p className="text-sm text-gray-600 dark:text-slate-400">Ma'lumot yuklanmadi</p>}
        </main>
      )}

      {/* Settings */}
      {activeTab === 'settings' && (
        <main className="p-4 space-y-4">
          <h2 className="text-lg font-bold">Filial ma'lumotlari</h2>
          <StaffCard className="divide-y divide-gray-200 dark:divide-slate-800 !py-2">
            {[
              ['Filial', currentBranch.nameUz],
              ['Manzil', currentBranch.addressUz],
              ['Telefon', currentBranch.phone],
              ['Ish vaqti', currentBranch.workHours],
              ...(authenticatedStaff ? [['Xodim', authenticatedStaff.name]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 text-sm">
                <span className="text-gray-600 dark:text-slate-400 shrink-0">{k}</span>
                <span className="font-semibold text-right min-w-0 break-words">{v || '—'}</span>
              </div>
            ))}
          </StaffCard>
        </main>
      )}

      {/* Staff: only what the system knows */}
      {activeTab === 'staff' && isAdminLoggedIn && (
        <main className="p-4 space-y-4">
          <h2 className="text-lg font-bold">Xodimlar</h2>
          <StaffCard className="space-y-3">
            <h3 className="text-base font-bold flex items-center gap-2">
              <ChefHat className="w-5 h-5" aria-hidden="true" />
              Oshxona
            </h3>
            {staffAccounts.filter((s) => s.role === 'restaurant' && (s.branchId === activeBranchId || !s.branchId))
              .length === 0 ? (
              <p className="text-sm text-gray-600 dark:text-slate-400">Ma'lumot yo'q</p>
            ) : (
              staffAccounts
                .filter((s) => s.role === 'restaurant' && (s.branchId === activeBranchId || !s.branchId))
                .map((s) => (
                  <div key={s.id} className="text-sm">
                    <p className="font-semibold break-words">{s.name}</p>
                    <p className="text-gray-600 dark:text-slate-400 break-words">Login: {s.login}</p>
                  </div>
                ))
            )}
          </StaffCard>
          <StaffCard className="space-y-3">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Bike className="w-5 h-5" aria-hidden="true" />
              Kuryerlar
            </h3>
            {staffAccounts.filter((s) => s.role === 'courier').length === 0 ? (
              <p className="text-sm text-gray-600 dark:text-slate-400">Ma'lumot yo'q</p>
            ) : (
              staffAccounts
                .filter((s) => s.role === 'courier')
                .map((c) => (
                  <div key={c.id} className="text-sm">
                    <p className="font-semibold break-words">{c.name}</p>
                    {c.phone && <p className="text-gray-600 dark:text-slate-400 break-words">Tel: {c.phone}</p>}
                  </div>
                ))
            )}
          </StaffCard>
        </main>
      )}

      {/* Confirm: unpaid accept / pickup handover */}
      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction?.kind === 'handover' ? 'Mijozga topshirildimi?' : "To'lov kutilmoqda"}
        message={
          confirmAction?.kind === 'handover'
            ? confirmAction.order.paymentMethod === 'cash'
              ? `#${confirmAction.order.id}: mijozdan ${money(confirmAction.order.total)} oling va topshiring.`
              : isUnpaidOnline(confirmAction.order)
                ? `#${confirmAction.order.id}: onlayn to'lov tasdiqlanmagan. Pul kelganini tekshirdingizmi?`
                : `#${confirmAction.order.id} mijozga topshirilganini tasdiqlang.`
            : confirmAction
              ? `#${confirmAction.order.id} uchun onlayn to'lov hali tasdiqlanmagan. Baribir qabul qilasizmi?`
              : undefined
        }
        confirmLabel={confirmAction?.kind === 'handover' ? 'Topshirildi' : 'Baribir qabul qilish'}
        onConfirm={() => {
          if (!confirmAction) return false;
          return confirmAction.kind === 'handover'
            ? changeStatus(confirmAction.order, 'completed', `#${confirmAction.order.id} topshirildi`)
            : changeStatus(confirmAction.order, 'cooking', `#${confirmAction.order.id} qabul qilindi`);
        }}
        onClose={() => setConfirmAction(null)}
      />

      {/* Cancel: stays open on error */}
      <ConfirmDialog
        open={cancelTarget !== null}
        title="Buyurtmani bekor qilish"
        message={cancelTarget ? `#${cancelTarget.id}: sababni tanlang. Mijozga xabar beriladi.` : undefined}
        confirmLabel="Bekor qilish"
        cancelLabel="Ortga"
        danger
        onConfirm={async () => {
          if (!cancelTarget) return false;
          setCancelError(null);
          const r = await cancelOrder(cancelTarget.id, customReason.trim() || cancelReason, 'restaurant', { silent: true });
          if (!r.ok) {
            setCancelError(r.error);
            return false;
          }
          show(`#${cancelTarget.id} bekor qilindi`);
          return true;
        }}
        onClose={() => setCancelTarget(null)}
      >
        <div className="space-y-2">
          {cancelError && (
            <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400 break-words">
              {cancelError}
            </p>
          )}
          {RESTAURANT_CANCEL_REASONS.map((reason) => (
            <label
              key={reason}
              className={`flex items-center gap-3 min-h-[44px] px-3 py-2 rounded-xl border cursor-pointer text-sm ${
                cancelReason === reason
                  ? 'border-red-700 bg-red-50 dark:bg-red-950 font-semibold'
                  : 'border-gray-300 dark:border-slate-700'
              }`}
            >
              <input
                type="radio"
                name="restaurant_cancel_reason"
                checked={cancelReason === reason}
                onChange={() => setCancelReason(reason)}
                className="w-4 h-4 shrink-0 accent-red-700"
              />
              <span className="min-w-0">{reason}</span>
            </label>
          ))}
          <label className="block text-sm font-semibold" htmlFor="rest-custom-reason">
            Izoh (ixtiyoriy)
          </label>
          <textarea
            id="rest-custom-reason"
            value={customReason}
            onChange={(e) => setCustomReason(e.target.value)}
            rows={2}
            className="w-full text-sm p-3 rounded-xl border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
          />
        </div>
      </ConfirmDialog>

      {/* Product edit / add (admin) */}
      {editingProduct && isAdminLoggedIn && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isAddingNew ? "Yangi taom qo'shish" : 'Taomni tahrirlash'}
            className="relative w-full max-w-md bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-2xl p-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-200 dark:border-slate-800">
              <h3 className="text-lg font-bold min-w-0">{isAddingNew ? "Yangi taom qo'shish" : 'Taomni tahrirlash'}</h3>
              <button
                type="button"
                onClick={() => !savingProduct && setEditingProduct(null)}
                aria-label="Yopish"
                className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-gray-700 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="space-y-2">
                <span className="block text-sm font-semibold">Rasm</span>
                {previewImage && (
                  <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-slate-700 h-36 bg-gray-100 dark:bg-slate-800">
                    <img src={previewImage} alt="Taom rasmi" className="w-full h-full object-cover" />
                  </div>
                )}
                <label className="min-h-[44px] cursor-pointer px-4 rounded-xl border border-gray-300 dark:border-slate-600 text-sm font-bold flex items-center justify-center gap-2">
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Fayl tanlash</span>
                  <input type="file" accept="image/*" onChange={handleFileUpload} className="sr-only" />
                </label>
                <input
                  type="text"
                  value={editingProduct.image}
                  onChange={(e) => {
                    setEditingProduct({ ...editingProduct, image: e.target.value });
                    setPreviewImage(e.target.value);
                  }}
                  placeholder="yoki rasm havolasi (URL)"
                  aria-label="Rasm havolasi"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="p-title" className="block text-sm font-semibold mb-1">
                  Taom nomi
                </label>
                <input
                  id="p-title"
                  type="text"
                  value={editingProduct.titleUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, titleUz: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="p-price" className="block text-sm font-semibold mb-1">
                  Narxi (so'm)
                </label>
                <input
                  id="p-price"
                  type="number"
                  inputMode="numeric"
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="p-cat" className="block text-sm font-semibold mb-1">
                  Kategoriya
                </label>
                <select
                  id="p-cat"
                  value={editingProduct.categoryId}
                  onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })}
                  className={inputClass}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameUz}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="p-desc" className="block text-sm font-semibold mb-1">
                  Tavsif
                </label>
                <textarea
                  id="p-desc"
                  value={editingProduct.descriptionUz}
                  onChange={(e) => setEditingProduct({ ...editingProduct, descriptionUz: e.target.value })}
                  rows={2}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <StaffButton variant="secondary" disabled={savingProduct} onClick={() => setEditingProduct(null)}>
                  Bekor
                </StaffButton>
                <StaffButton type="submit" loading={savingProduct}>
                  Saqlash
                </StaffButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* "Yana" sheet */}
      {isAdminLoggedIn && isMoreOpen && (
        <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setIsMoreOpen(false)}>
          <div
            role="dialog"
            aria-label="Yana"
            className="absolute inset-x-0 mx-auto max-w-2xl rounded-t-2xl bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-800 shadow-2xl p-3 space-y-1"
            style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  setActiveTab('menu');
                  openAddProduct();
                }}
                className="w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-left hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-base font-semibold">Yangi taom qo'shish</span>
              </button>
            )}
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  setActiveTab('staff');
                }}
                className="w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-left hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <Users className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-base font-semibold">Xodimlar</span>
              </button>
            )}
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  setCurrentRole('admin');
                }}
                className="w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-left hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <Crown className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-base font-semibold">Admin paneli</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom tabs */}
      <nav
        aria-label="Bo'limlar"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-gray-200 dark:border-slate-800"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className={`grid ${isAdminLoggedIn ? 'grid-cols-5' : 'grid-cols-4'} max-w-2xl mx-auto`}>
          {(
            [
              { id: 'kds', label: 'Buyurtma', Icon: ChefHat },
              { id: 'menu', label: isAdminLoggedIn ? 'Menyu' : 'Stop-list', Icon: UtensilsCrossed },
              { id: 'stats', label: 'Kassa', Icon: Wallet },
              { id: 'settings', label: 'Sozlama', Icon: SettingsIcon },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id && !isMoreOpen;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(id);
                  setIsMoreOpen(false);
                  hapticImpact('light');
                }}
                className={`h-16 min-w-0 flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'text-brand-700 dark:text-brand-400' : 'text-gray-600 dark:text-slate-400'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {id === 'kds' && receivedCount > 0 && (
                    <span
                      className={`absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full text-white text-xs font-bold flex items-center justify-center ${
                        'bg-red-700 animate-bounce motion-reduce:animate-none'
                      }`}
                    >
                      {receivedCount > 99 ? '99+' : receivedCount}
                    </span>
                  )}
                </span>
                <span className="max-w-full px-1 truncate text-xs font-bold">{label}</span>
              </button>
            );
          })}
          {isAdminLoggedIn && (() => {
            const active = isMoreOpen || activeTab === 'staff';
            return (
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-expanded={isMoreOpen}
                onClick={() => {
                  setIsMoreOpen(!isMoreOpen);
                  hapticImpact('light');
                }}
                className={`h-16 min-w-0 flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'text-brand-700 dark:text-brand-400' : 'text-gray-600 dark:text-slate-400'
                }`}
              >
                <Ellipsis className="w-5 h-5" aria-hidden="true" />
                <span className="max-w-full px-1 truncate text-xs font-bold">Yana</span>
              </button>
            );
          })()}
        </div>
      </nav>
    </div>
  );
};

interface KitchenCardProps {
  order: Order;
  now: number;
  busy: boolean;
  checked: Record<string, boolean>;
  onToggleItem: (key: string) => void;
  onAccept: () => void;
  onReady: () => void;
  onHandover: () => void;
  onCancel: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  received: 'Yangi',
  cooking: 'Pishmoqda',
  ready: 'Tayyor',
  delivering: "Kuryerda",
  completed: 'Topshirildi',
  cancelled: 'Bekor qilingan',
};

const STATUS_CLASS: Record<string, string> = {
  received: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  cooking: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200',
  ready: 'bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-200',
  delivering: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  completed: 'bg-gray-200 text-gray-900 dark:bg-slate-800 dark:text-slate-200',
  cancelled: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
};

const KitchenCard: React.FC<KitchenCardProps> = ({
  order,
  now,
  busy,
  checked,
  onToggleItem,
  onAccept,
  onReady,
  onHandover,
  onCancel,
}) => {
  const loyalty = useLoyaltyEnabled();
  const pickup = order.deliveryType === 'pickup';
  const unpaid = isUnpaidOnline(order);
  const itemCount = order.items.reduce((s, i) => s + (i.quantity || 1), 0);
  const since = order.createdAt ?? order.statusTimes?.received;
  const active = ACTIVE_STATUSES.includes(order.status);
  const minutes = since && active ? Math.max(0, Math.floor((now - since) / 60_000)) : null;
  const canCancel = order.status === 'received' || order.status === 'cooking' || (pickup && order.status === 'ready');

  return (
    <StaffCard
      className={`flex flex-col justify-between gap-3 ${
        order.status === 'received' ? 'border-amber-500 border-2' : order.status === 'cancelled' ? 'opacity-90' : ''
      }`}
    >
      <div className="space-y-3 min-w-0">
        {/* First look: number, elapsed time, item count */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-lg font-bold whitespace-nowrap break-all">#{order.id}</span>
          <span className="text-sm text-gray-700 dark:text-slate-300 whitespace-nowrap">
            {minutes !== null ? `${formatElapsed(minutes)}, ` : ''}
            {itemCount} ta
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${STATUS_CLASS[order.status]}`}>
            {STATUS_LABEL[order.status]}
          </span>
          {pickup && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-900 dark:bg-purple-950 dark:text-purple-200">
              Olib ketish
            </span>
          )}
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
              order.paymentMethod === 'cash'
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                : unpaid
                  ? 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200'
                  : 'bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-200'
            }`}
          >
            {order.paymentMethod === 'cash' ? "Naqd to'lov" : unpaid ? "To'lov kutilmoqda" : "Onlayn to'langan"}
          </span>
        </div>

        {since && <p className="text-sm text-gray-600 dark:text-slate-400">Qabul: {clockTime(since)}</p>}

        <div className="text-sm min-w-0">
          <p className="font-semibold break-words">{order.customerName || 'Mijoz'}</p>
          {(order.customerPhone || order.phone) && (
            <p className="text-gray-700 dark:text-slate-300 break-words">{order.customerPhone || order.phone}</p>
          )}
        </div>

        {visibleNote(order.note, loyalty) && (
          <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950 border border-amber-400 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200 break-words">
            <span className="font-bold">Eslatma: </span>
            {visibleNote(order.note, loyalty)}
          </div>
        )}

        {order.status === 'cancelled' && order.cancelReason && (
          <div className="p-3 rounded-xl bg-red-100 dark:bg-red-950 border border-red-400 dark:border-red-800 text-sm text-red-900 dark:text-red-200 break-words">
            <span className="font-bold">
              Bekor qildi (
              {order.cancelledBy === 'customer'
                ? 'Mijoz'
                : order.cancelledBy === 'restaurant'
                  ? 'Oshxona'
                  : order.cancelledBy === 'admin'
                    ? 'Admin'
                    : 'Kuryer'}
              ):{' '}
            </span>
            {order.cancelReason}
          </div>
        )}

        {/* Checklist: the whole row is the tap target */}
        <ul className="space-y-1">
          {order.items.map((item, idx) => {
            const key = `${order.id}_${idx}`;
            const on = !!checked[key];
            const title = item.product?.titleUz || (item as { title?: string }).title || 'Taom';
            return (
              <li key={key}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggleItem(key)}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl border flex items-center gap-3 text-left text-sm ${
                    on
                      ? 'bg-brand-50 dark:bg-brand-950 border-brand-700 text-brand-900 dark:text-brand-200'
                      : 'bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-600'
                  }`}
                >
                  <span
                    className={`w-5 h-5 shrink-0 rounded-md border flex items-center justify-center ${
                      on ? 'bg-brand-700 border-brand-700 text-white' : 'border-gray-400 dark:border-slate-500'
                    }`}
                    aria-hidden="true"
                  >
                    {on && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className={`min-w-0 break-words font-semibold ${on ? 'line-through opacity-70' : ''}`}>
                    {item.quantity || 1}x {title}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className="text-sm flex justify-between gap-2">
          <span className="text-gray-600 dark:text-slate-400">Jami</span>
          <span className="font-bold">{money(order.total || 0)}</span>
        </p>
      </div>

      {/* Actions: only this card shows loading */}
      <div className="pt-3 border-t border-gray-200 dark:border-slate-800 flex flex-wrap gap-2">
        {order.status === 'received' && (
          <StaffButton loading={busy} onClick={onAccept} className="flex-1 min-w-[140px]">
            Qabul qilish
          </StaffButton>
        )}
        {order.status === 'cooking' && (
          <StaffButton
            loading={busy}
            onClick={onReady}
            icon={<PackageCheck className="w-4 h-4" aria-hidden="true" />}
            className="flex-1 min-w-[140px]"
          >
            Tayyor
          </StaffButton>
        )}
        {order.status === 'ready' && pickup && (
          <StaffButton loading={busy} onClick={onHandover} className="flex-1 min-w-[140px]">
            Mijozga topshirildi
          </StaffButton>
        )}
        {order.status === 'ready' && !pickup && (
          <p className="flex-1 text-sm font-semibold text-gray-800 dark:text-slate-200 py-2">Kuryer kutilmoqda</p>
        )}
        {order.status === 'delivering' && (
          <p className="flex-1 text-sm font-semibold text-gray-800 dark:text-slate-200 py-2">
            Kuryer olib ketdi
            {order.courierName ? `: ${order.courierName}` : ''}
          </p>
        )}
        {canCancel && (
          <StaffButton
            variant="secondary"
            disabled={busy}
            onClick={onCancel}
            icon={<Ban className="w-4 h-4" aria-hidden="true" />}
            aria-label={`#${order.id} ni bekor qilish`}
          >
            Bekor
          </StaffButton>
        )}
      </div>
    </StaffCard>
  );
};
