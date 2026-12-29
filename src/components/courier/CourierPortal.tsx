import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Bike,
  Phone,
  Navigation,
  Clock,
  LogOut,
  Sun,
  Moon,
  Ban,
  MapPin,
  User,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Store,
  Wallet,
  PackageCheck,
  CookingPot,
  Crown,
  Banknote,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLoyaltyEnabled } from '../../hooks/useLoyalty';
import { visibleNote } from '../../utils/loyalty';
import { Order } from '../../types';
import { playCourierAlertChime } from '../../utils/audioChime';
import { useTelegram } from '../../hooks/useTelegram';
import { useNow } from '../../hooks/useNow';
import { SwipeButton } from './SwipeButton';
import {
  StaffButton,
  StaffCard,
  StaffToast,
  ConfirmDialog,
  EmptyState,
  formatElapsed,
  LoadingState,
  ErrorState,
  OfflineBanner,
  useStaffToast,
} from '../staff/StaffUi';

const COURIER_CANCEL_REASONS = [
  "Mijoz manzilida yo'q / telefon ko'tarmayapti",
  'Transport vositam buzilib qoldi',
  "Belgilangan manzilga kirish yo'li yopiq",
  'Mijoz buyurtmani qabul qilishdan bosh tortdi',
  'Favqulodda vaziyat yuz berdi',
];

type Tab = 'ready' | 'mine' | 'cooking' | 'earnings';

const money = (n: number) => `${n.toLocaleString('ru-RU')} so'm`;

export const CourierPortal: React.FC = () => {
  const { authenticatedStaff, isAdminLoggedIn } = useApp();
  // Separate components keep the hook order stable (hooks must not run after an early return).
  if (!isAdminLoggedIn && (!authenticatedStaff || authenticatedStaff.role !== 'courier')) {
    return <CourierLogin />;
  }
  return <CourierDashboard />;
};

const CourierLogin: React.FC = () => {
  const { logoutToCustomer, loginStaff } = useApp();
  const [loginInput, setLoginInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleCourierLoginSubmit = async (e: React.FormEvent) => {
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
            <Bike className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-lg">JanGO Kuryer</h2>
            <p className="text-sm text-slate-300">Kirish uchun login va parol kerak</p>
          </div>
        </div>

        <form onSubmit={handleCourierLoginSubmit} className="space-y-4">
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
            <label htmlFor="courier-login" className="block text-sm font-semibold text-slate-200 mb-1">
              Login
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <User className="w-4 h-4" aria-hidden="true" />
              </span>
              <input
                id="courier-login"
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
            <label htmlFor="courier-pass" className="block text-sm font-semibold text-slate-200 mb-1">
              Parol
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </span>
              <input
                id="courier-pass"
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

const CourierDashboard: React.FC = () => {
  const {
    orders,
    courierIsOnline,
    setCourierIsOnline,
    courierStats,
    acceptOrderAsCourier,
    deliverOrderAsCourier,
    cancelOrder,
    logoutToCustomer,
    authenticatedStaff,
    isAdminLoggedIn,
    branches,
    theme,
    toggleTheme,
    setCurrentRole,
    ordersSyncError,
    lastSyncAt,
    refreshOrders,
  } = useApp();
  const { hapticNotification } = useTelegram();
  const { toast, show } = useStaffToast();
  const now = useNow(30_000);

  const [activeTab, setActiveTab] = useState<Tab>('ready');

  // Orders by list. The server already limits what a courier sees.
  const readyOrders = useMemo(() => orders.filter((o) => o.deliveryType !== 'pickup' && o.status === 'ready'), [orders]);
  const cookingOrders = useMemo(
    () => orders.filter((o) => o.deliveryType !== 'pickup' && o.status === 'cooking'),
    [orders],
  );
  const myOrders = useMemo(() => orders.filter((o) => o.status === 'delivering'), [orders]);

  // A new ready order is detected by id, so one leaving and another arriving in the same poll still rings
  const readyKey = readyOrders.map((o) => o.id).join('|');
  const prevReadyIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(readyKey ? readyKey.split('|') : []);
    const prev = prevReadyIdsRef.current;
    const hasNew = prev !== null && [...ids].some((id) => !prev.has(id));
    prevReadyIdsRef.current = ids;
    if (courierIsOnline && hasNew) {
      playCourierAlertChime();
      try {
        hapticNotification('success');
      } catch {
        /* not in Telegram */
      }
    }
  }, [readyKey, courierIsOnline]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Live location (real couriers only) and screen wake lock ----
  const isCourier = authenticatedStaff?.role === 'courier';
  const [gpsSpeed, setGpsSpeed] = useState<number | null>(null);
  const [gpsState, setGpsState] = useState<'off' | 'searching' | 'live' | 'denied'>('off');
  const [wakeWarn, setWakeWarn] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const lastLocRef = useRef<{ lat: number; lng: number; speed: number; accuracy: number } | null>(null);
  const lastBroadcastRef = useRef(0);
  const lastCoordRef = useRef<{ lat: number; lng: number } | null>(null);
  const hasActiveRef = useRef(false);
  hasActiveRef.current = myOrders.length > 0;

  const sendLocation = (status: 'available' | 'delivering' | 'offline') => {
    if (status === 'offline') {
      // No coordinates needed: the server only flips the status
      fetch('/api/courier/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'offline' }),
      }).catch(() => {});
      return;
    }
    const loc = lastLocRef.current;
    if (!loc) return; // the server needs coordinates; without a fix there is nothing to send
    fetch('/api/courier/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: loc.lat, lng: loc.lng, speed: loc.speed, accuracy: loc.accuracy, status }),
    }).catch(() => {});
  };

  useEffect(() => {
    if (!courierIsOnline) return;
    let cancelled = false;
    const acquire = async () => {
      if (!('wakeLock' in navigator)) {
        setWakeWarn(true);
        return;
      }
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          lock.release().catch(() => {});
          return;
        }
        wakeLockRef.current = lock;
        lock.addEventListener('release', () => {
          if (wakeLockRef.current === lock) wakeLockRef.current = null;
        });
        setWakeWarn(false);
      } catch {
        if (!cancelled) setWakeWarn(true);
      }
    };
    void acquire();
    // The browser drops the lock when the tab is hidden: take it again when we are visible
    const onVisible = () => {
      const cur = wakeLockRef.current;
      if (document.visibilityState === 'visible' && (!cur || cur.released)) void acquire();
    };
    document.addEventListener('visibilitychange', onVisible);
    const lock = () => wakeLockRef.current;
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      lock()?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [courierIsOnline]);

  useEffect(() => {
    if (!isCourier || !courierIsOnline || !('geolocation' in navigator)) {
      setGpsState('off');
      return;
    }
    setGpsState('searching');
    lastBroadcastRef.current = 0; // the first fix after going online is sent at once
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsState('live');
        const speed = pos.coords.speed != null && pos.coords.speed >= 0 ? Math.round(pos.coords.speed * 3.6) : 0;
        const accuracy = pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : 0;
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, speed, accuracy };
        lastLocRef.current = loc;
        setGpsSpeed(pos.coords.speed != null ? speed : null);

        // Throttle: at least 12 s apart, or 4 s when moved more than ~20 m
        const t = Date.now();
        const elapsed = t - lastBroadcastRef.current;
        let go = elapsed > 12_000;
        if (!go && lastCoordRef.current && elapsed > 4_000) {
          go =
            Math.abs(loc.lat - lastCoordRef.current.lat) > 0.0002 ||
            Math.abs(loc.lng - lastCoordRef.current.lng) > 0.0002;
        }
        if (go) {
          lastBroadcastRef.current = t;
          lastCoordRef.current = { lat: loc.lat, lng: loc.lng };
          sendLocation(hasActiveRef.current ? 'delivering' : 'available');
        }
      },
      (err) => setGpsState(err.code === 1 ? 'denied' : 'searching'),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      // Tell the server the courier is offline (the dispatcher must not see a stale "available" dot)
      sendLocation('offline');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courierIsOnline, isCourier]);

  // ---- Actions ----
  const takeOrder = async (order: Order): Promise<boolean> => {
    const r = await acceptOrderAsCourier(order.id, { silent: true });
    if (r.ok) {
      show(`#${order.id} olindi. Yo'lga chiqing`);
      return true;
    }
    if (r.status === 409) show('Boshqa kuryer oldi', 'error');
    else show(r.error, 'error');
    refreshOrders();
    return false;
  };

  // Cash or unconfirmed online payment: after the swipe the courier must confirm before handing over
  const [cashOrder, setCashOrder] = useState<Order | null>(null);
  const cashResolveRef = useRef<((ok: boolean) => void) | null>(null);
  const settleCash = (ok: boolean) => {
    const resolve = cashResolveRef.current;
    cashResolveRef.current = null;
    resolve?.(ok);
  };
  // A courier needs the customer's code; an admin using this portal does not
  const needsCode = !isAdminLoggedIn;
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const paidOnline = cashOrder !== null && cashOrder.paymentMethod !== 'cash' && cashOrder.isPaid === true;
  const completeOrder = async (order: Order, code?: string): Promise<boolean> => {
    const r = await deliverOrderAsCourier(order.id, code, { silent: true });
    if (r.ok) {
      show(`#${order.id} topshirildi`);
      return true;
    }
    // With a code the dialog is open: the reason is shown next to the field
    if (needsCode) setCodeError(r.error);
    else show(r.error, 'error');
    refreshOrders();
    return false;
  };
  const requestComplete = (order: Order): Promise<boolean> => {
    setCodeInput('');
    setCodeError('');
    if (!needsCode && order.paymentMethod !== 'cash' && order.isPaid === true) return completeOrder(order);
    return new Promise<boolean>((resolve) => {
      cashResolveRef.current = resolve;
      setCashOrder(order);
    });
  };

  // Cancel (own delivering order only)
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState(COURIER_CANCEL_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  const loading = orders.length === 0 && lastSyncAt === null && !ordersSyncError;
  const hardError = orders.length === 0 && !!ordersSyncError;

  const tabs: { id: Tab; label: string; Icon: typeof Bike; count?: number }[] = [
    { id: 'ready', label: 'Tayyor', Icon: PackageCheck, count: readyOrders.length },
    { id: 'mine', label: 'Mening', Icon: Bike, count: myOrders.length },
    { id: 'cooking', label: 'Pishmoqda', Icon: CookingPot, count: cookingOrders.length },
    { id: 'earnings', label: 'Daromad', Icon: Wallet },
  ];

  return (
    <div className="pb-[calc(5rem+env(safe-area-inset-bottom))] min-h-screen bg-slate-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col font-sans">
      <StaffToast message={toast?.message ?? null} kind={toast?.kind} />

      {/* Header: one sticky block */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 sticky top-0 z-30 border-b border-gray-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-brand-700 text-white flex items-center justify-center">
            <Bike className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{authenticatedStaff?.name || 'Kuryer'}</h1>
          {isAdminLoggedIn && (
            <button
              type="button"
              onClick={() => setCurrentRole('admin')}
              aria-label="Admin portaliga qaytish"
              className="shrink-0 w-11 h-11 rounded-xl border border-gray-300 dark:border-slate-600 flex items-center justify-center text-gray-900 dark:text-slate-100"
            >
              <Crown className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Kun rejimi' : 'Tun rejimi'}
            className="shrink-0 w-11 h-11 rounded-xl border border-gray-300 dark:border-slate-600 flex items-center justify-center text-gray-900 dark:text-slate-100"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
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

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${courierIsOnline ? 'bg-brand-700' : 'bg-gray-500'}`}
                aria-hidden="true"
              />
              <span className="truncate">{courierIsOnline ? 'Navbatdaman' : 'Tanaffusdaman'}</span>
            </p>
            {courierIsOnline && isCourier && (
              <p className="text-xs text-gray-600 dark:text-slate-400 truncate">
                {gpsState === 'live' && (gpsSpeed != null ? `GPS: ${gpsSpeed} km/soat` : 'GPS ishlayapti')}
                {gpsState === 'searching' && 'GPS qidirilmoqda...'}
                {gpsState === 'denied' && 'GPS ruxsati berilmagan'}
              </p>
            )}
            {courierIsOnline && wakeWarn && (
              <p className="text-xs text-amber-800 dark:text-amber-300">Ekran o'chib qolishi mumkin</p>
            )}
          </div>
          <StaffButton
            variant={courierIsOnline ? 'secondary' : 'primary'}
            onClick={() => setCourierIsOnline(!courierIsOnline)}
            className="shrink-0"
          >
            {courierIsOnline ? 'Tanaffus' : 'Ishni boshlash'}
          </StaffButton>
        </div>
      </header>

      {ordersSyncError && orders.length > 0 && <OfflineBanner lastSyncAt={lastSyncAt} />}

      <main className="p-4 space-y-3 flex-1">
        {activeTab !== 'earnings' && loading && <LoadingState />}
        {activeTab !== 'earnings' && hardError && (
          <ErrorState
            message={`Aloqa yo'q, oxirgi yangilanish ${lastSyncAt ? new Date(lastSyncAt).toTimeString().slice(0, 5) : '--:--'}`}
            onRetry={refreshOrders}
          />
        )}

        {/* Ready: can be taken */}
        {activeTab === 'ready' && !loading && !hardError && (
          <>
            <h2 className="text-lg font-bold">Tayyor buyurtmalar</h2>
            {readyOrders.length === 0 ? (
              <EmptyState
                icon={<Clock className="w-7 h-7" aria-hidden="true" />}
                title="Hozircha tayyor buyurtma yo'q"
                text="Oshxona tayyorlaganda shu yerda paydo bo'ladi"
              />
            ) : (
              readyOrders.map((order) => (
                <OrderCard key={order.id} order={order} now={now} branchName={branchOf(branches, order)}>
                  <SwipeButton
                    label="Surib taomni oling"
                    confirmedLabel="Olindi"
                    onConfirm={() => takeOrder(order)}
                  />
                </OrderCard>
              ))
            )}
          </>
        )}

        {/* Cooking: no buttons */}
        {activeTab === 'cooking' && !loading && !hardError && (
          <>
            <h2 className="text-lg font-bold">Tayyorlanmoqda</h2>
            {cookingOrders.length === 0 ? (
              <EmptyState
                icon={<CookingPot className="w-7 h-7" aria-hidden="true" />}
                title="Tayyorlanayotgan buyurtma yo'q"
              />
            ) : (
              cookingOrders.map((order) => (
                <OrderCard key={order.id} order={order} now={now} branchName={branchOf(branches, order)} />
              ))
            )}
          </>
        )}

        {/* Mine */}
        {activeTab === 'mine' && !loading && !hardError && (
          <>
            <h2 className="text-lg font-bold">Mening buyurtmam</h2>
            {myOrders.length === 0 ? (
              <EmptyState
                icon={<Bike className="w-7 h-7" aria-hidden="true" />}
                title="Sizda faol yetkazish yo'q"
                text="Tayyor buyurtmalardan birini oling"
                action={
                  <StaffButton onClick={() => setActiveTab('ready')}>Tayyor buyurtmalarni ko'rish</StaffButton>
                }
              />
            ) : (
              myOrders.map((order) => (
                <OrderCard key={order.id} order={order} now={now} branchName={branchOf(branches, order)} mine>
                  <SwipeButton
                    label="Surib topshiring"
                    confirmedLabel="Topshirildi"
                    onConfirm={() => requestComplete(order)}
                  />
                  <StaffButton
                    variant="danger"
                    icon={<Ban className="w-4 h-4" aria-hidden="true" />}
                    className="w-full"
                    onClick={() => {
                      setCancelTarget(order);
                      setCancelReason(COURIER_CANCEL_REASONS[0]);
                      setCustomReason('');
                    }}
                  >
                    Yetkaza olmadim
                  </StaffButton>
                </OrderCard>
              ))
            )}
          </>
        )}

        {/* Earnings: real numbers only */}
        {activeTab === 'earnings' && (
          <>
            <h2 className="text-lg font-bold">Bugungi natija</h2>
            <div className="grid grid-cols-2 gap-3">
              <StaffCard>
                <p className="text-sm text-gray-600 dark:text-slate-400">Ish haqi</p>
                <p className="text-lg font-bold mt-1 break-words">
                  {courierStats ? money(courierStats.todayEarnings) : '—'}
                </p>
              </StaffCard>
              <StaffCard>
                <p className="text-sm text-gray-600 dark:text-slate-400">Yetkazildi</p>
                <p className="text-lg font-bold mt-1">{courierStats ? `${courierStats.todayDeliveriesCount} ta` : '—'}</p>
              </StaffCard>
            </div>
            {!courierStats && <p className="text-sm text-gray-600 dark:text-slate-400">Ma'lumot yuklanmadi</p>}
          </>
        )}
      </main>

      {/* Payment confirmation before handing over */}
      <ConfirmDialog
        open={cashOrder !== null}
        title={paidOnline ? 'Buyurtmani topshirish' : cashOrder?.paymentMethod === 'cash' ? "Naqd to'lov" : "To'lov tasdiqlanmagan"}
        message={
          cashOrder &&
          (paidOnline ? (
            <span className="text-base font-bold">To'langan, pul olmang</span>
          ) : cashOrder.paymentMethod === 'cash' ? (
            <span className="text-base font-bold">Mijozdan {money(cashOrder.total)} oling</span>
          ) : (
            <span className="space-y-2 block">
              <span className="block">Onlayn to'lov tasdiqlanmagan. Operator bilan gaplashdingizmi?</span>
              {branchPhone(branches, cashOrder) && (
                <a
                  href={`tel:${branchPhone(branches, cashOrder)}`}
                  className="min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-slate-600 font-bold flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  {branchPhone(branches, cashOrder)}
                </a>
              )}
            </span>
          ))
        }
        confirmLabel={paidOnline ? 'Topshirdim' : cashOrder?.paymentMethod === 'cash' ? 'Oldim, topshirdim' : 'Ha, topshirdim'}
        confirmDisabled={needsCode && !/^\d{4}$/.test(codeInput)}
        onConfirm={async () => {
          if (!cashOrder) return false;
          setCodeError('');
          const ok = await completeOrder(cashOrder, needsCode ? codeInput : undefined);
          if (ok) settleCash(true);
          return ok;
        }}
        onClose={() => {
          settleCash(false);
          setCashOrder(null);
        }}
      >
        {needsCode && (
          <div className="space-y-1">
            <label className="block text-sm font-semibold" htmlFor="courier-delivery-code">
              Mijozdagi 4 xonali kod
            </label>
            <input
              id="courier-delivery-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={4}
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value.replace(/\D/g, ''));
                setCodeError('');
              }}
              className="w-full min-h-[48px] text-center text-2xl font-mono font-bold tracking-[0.5em] rounded-xl border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
            />
            <p className="text-xs text-gray-600 dark:text-slate-400">Kod mijozning Telegram xabarida va ilovasidagi buyurtma sahifasida</p>
            {codeError && (
              <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">
                {codeError}
              </p>
            )}
          </div>
        )}
      </ConfirmDialog>

      {/* Cancel dialog: stays open on error */}
      <ConfirmDialog
        open={cancelTarget !== null}
        title="Yetkazishni bekor qilish"
        message={cancelTarget ? `#${cancelTarget.id} ni yetkaza olmaganingiz sababini tanlang` : undefined}
        confirmLabel="Bekor qilish"
        danger
        onConfirm={async () => {
          if (!cancelTarget) return false;
          const reason = customReason.trim() || cancelReason;
          const r = await cancelOrder(cancelTarget.id, reason, 'courier', { silent: true });
          if (!r.ok) {
            show(r.error, 'error');
            return false;
          }
          show(`#${cancelTarget.id} bekor qilindi`);
          return true;
        }}
        onClose={() => setCancelTarget(null)}
      >
        <div className="space-y-2">
          {COURIER_CANCEL_REASONS.map((reason) => (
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
                name="courier_cancel_reason"
                checked={cancelReason === reason}
                onChange={() => setCancelReason(reason)}
                className="w-4 h-4 shrink-0 accent-red-700"
              />
              <span className="min-w-0">{reason}</span>
            </label>
          ))}
          <label className="block text-sm font-semibold" htmlFor="courier-custom-reason">
            Boshqa sabab (ixtiyoriy)
          </label>
          <textarea
            id="courier-custom-reason"
            value={customReason}
            onChange={(e) => setCustomReason(e.target.value)}
            rows={2}
            className="w-full text-sm p-3 rounded-xl border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
          />
        </div>
      </ConfirmDialog>

      {/* Bottom tabs */}
      <nav
        aria-label="Bo'limlar"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-gray-200 dark:border-slate-800"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-4 max-w-2xl mx-auto">
          {tabs.map(({ id, label, Icon, count }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(id)}
                className={`h-16 min-w-0 flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'text-brand-700 dark:text-brand-400' : 'text-gray-600 dark:text-slate-400'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {count !== undefined && count > 0 && (
                    <span
                      className={`absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full text-white text-xs font-bold flex items-center justify-center ${
                        id === 'ready' ? 'bg-brand-700 animate-bounce motion-reduce:animate-none' : 'bg-gray-700'
                      }`}
                    >
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </span>
                <span className="max-w-full px-1 truncate text-xs font-bold">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

function branchPhone(branches: ReturnType<typeof useApp>['branches'], order: Order) {
  return branches.find((b) => b.id === order.branchId)?.phone || '';
}

function branchOf(branches: ReturnType<typeof useApp>['branches'], order: Order) {
  return branches.find((b) => b.id === order.branchId);
}

interface OrderCardProps {
  order: Order;
  now: number;
  branchName?: { nameUz: string; addressUz: string };
  mine?: boolean;
  children?: React.ReactNode;
}

const OrderCard: React.FC<OrderCardProps> = ({ order, now, branchName, mine = false, children }) => {
  const loyalty = useLoyaltyEnabled();
  const isCash = order.paymentMethod === 'cash';
  const unpaidOnline = !isCash && order.isPaid !== true; // unknown is NOT treated as paid
  const itemCount = order.items.reduce((s, i) => s + (i.quantity || 1), 0);
  const since = order.createdAt ?? order.statusTimes?.received;
  const minutes = since ? Math.max(0, Math.floor((now - since) / 60_000)) : null;
  const ready = order.status === 'ready';

  const mapLinks =
    order.lat != null && order.lng != null
      ? {
          yandex: `https://yandex.uz/maps/?pt=${order.lng},${order.lat}&z=17&l=map`,
          google: `https://www.google.com/maps/dir/?api=1&destination=${order.lat},${order.lng}`,
        }
      : {
          yandex: `https://yandex.uz/maps/?text=${encodeURIComponent(order.address)}`,
          google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(order.address)}`,
        };
  const phone = order.customerPhone || order.phone;

  return (
    <StaffCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base font-bold whitespace-nowrap">#{order.id}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-bold ${
            mine
              ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200'
              : ready
                ? 'bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-200'
                : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
          }`}
        >
          {mine ? "Yo'lda" : ready ? 'Tayyor' : 'Tayyorlanmoqda'}
        </span>
        <span className="ml-auto text-sm text-gray-600 dark:text-slate-400 whitespace-nowrap">
          {itemCount} ta{minutes !== null ? `, ${formatElapsed(minutes)}` : ''}
        </span>
      </div>

      {branchName && (
        <p className="text-sm flex items-start gap-2">
          <Store className="w-4 h-4 mt-0.5 shrink-0 text-gray-600 dark:text-slate-400" aria-hidden="true" />
          <span className="min-w-0 break-words">
            <span className="font-semibold">{branchName.nameUz}</span>
            {branchName.addressUz ? `, ${branchName.addressUz}` : ''}
          </span>
        </p>
      )}
      <p className="text-sm flex items-start gap-2">
        <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-gray-600 dark:text-slate-400" aria-hidden="true" />
        <span className="min-w-0 break-words font-semibold">{order.address}</span>
      </p>

      {/* Payment: what the courier must do */}
      <div
        className={`p-3 rounded-xl border text-sm font-bold flex items-start gap-2 ${
          isCash
            ? 'bg-amber-100 border-amber-400 text-amber-900 dark:bg-amber-950 dark:border-amber-800 dark:text-amber-200'
            : unpaidOnline
              ? 'bg-red-100 border-red-400 text-red-900 dark:bg-red-950 dark:border-red-800 dark:text-red-200'
              : 'bg-brand-100 border-brand-300 text-brand-900 dark:bg-brand-950 dark:border-brand-800 dark:text-brand-200'
        }`}
      >
        <Banknote className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">
          {isCash
            ? `Mijozdan ${money(order.total)} oling`
            : unpaidOnline
              ? "To'lov tasdiqlanmagan, operatorga qo'ng'iroq qiling"
              : "To'langan, pul olmang"}
        </span>
      </div>

      <p className="text-sm text-gray-700 dark:text-slate-300 break-words">
        {order.items.map((i) => `${i.quantity}x ${i.product.titleUz}`).join(', ')}
      </p>

      {visibleNote(order.note, loyalty) && (
        <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950 border border-amber-400 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200 break-words">
          <span className="font-bold">Eslatma: </span>
          {visibleNote(order.note, loyalty)}
        </div>
      )}

      {mine && (
        <>
          <p className="text-sm break-words">
            <span className="font-semibold">{order.customerName || 'Mijoz'}</span>
            {phone ? `, ${phone}` : ''}
          </p>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-3 gap-2">
            {phone && (
              <a
                href={`tel:${phone}`}
                className="min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-slate-600 text-sm font-bold flex items-center justify-center gap-2 text-gray-900 dark:text-slate-100"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                Qo'ng'iroq
              </a>
            )}
            <a
              href={mapLinks.yandex}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-slate-600 text-sm font-bold flex items-center justify-center gap-2 text-gray-900 dark:text-slate-100"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              Yandex
            </a>
            <a
              href={mapLinks.google}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-slate-600 text-sm font-bold flex items-center justify-center gap-2 text-gray-900 dark:text-slate-100"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              Google
            </a>
          </div>
        </>
      )}

      {children && <div className="space-y-2 pt-1">{children}</div>}
    </StaffCard>
  );
};
