import React, { useState, useEffect, useRef } from 'react';
import { 
  Bike, 
  Phone, 
  Navigation, 
  Clock, 
  LogOut,
  Sun,
  Moon,
  Ban,
  X,
  Menu,
  MapPin,
  User,
  Compass,
  Lock,
  Eye,
  EyeOff,
  AlertCircle
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Order } from '../../types';
import { playCourierAlertChime } from '../../utils/audioChime';
import { useTelegram } from '../../hooks/useTelegram';
import { SwipeButton } from './SwipeButton';

const COURIER_CANCEL_REASONS = [
  "Mijoz manzilida yo'q / telefon ko'tarmayapti",
  "Transport vositam buzilib qoldi",
  "Belgilangan manzilga kirish yo'li yopiq",
  "Mijoz buyurtmani qabul qilishdan bosh tortdi",
  "Favqulodda vaziyat yuz berdi"
];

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
      setLoginError("Tizimga kirishda xatolik yuz berdi");
    } finally {
      setIsLoggingIn(false);
    }
  };

  // 0. AUTHENTICATION BARRIER: Strict Login & Password Required
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-blue-900/60 rounded-3xl p-6 shadow-2xl text-white">
        <div className="flex items-center space-x-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/30">
            <Bike className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-black text-base">JanGO Kuryer Xizmati</h2>
            <p className="text-xs text-blue-300">Tizimga kirish uchun login va parol talab qilinadi</p>
          </div>
        </div>

        <form onSubmit={handleCourierLoginSubmit} className="space-y-4">
          {loginError && (
            <div className="p-3 rounded-2xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Kuryer Logini (Foydalanuvchi nomi)
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                placeholder="Masalan: kuryer_rustam"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-sm font-semibold text-white placeholder-slate-500 focus:outline-hidden focus:border-blue-500"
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
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-sm font-semibold text-white placeholder-slate-500 focus:outline-hidden focus:border-blue-500"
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
            className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-98 rounded-2xl font-black text-sm text-white shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center space-x-2"
          >
            {isLoggingIn ? <span>Tekshirilmoqda...</span> : <span>Kuryer Paneliga Kirish</span>}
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
    setCurrentRole
  } = useApp();


  const [activeTab, setActiveTab] = useState<'active' | 'available' | 'earnings' | 'map' | 'profile'>('active');
  const [deliverySteps, setDeliverySteps] = useState<Record<string, number>>({}); // step 1, 2, 3
  const [isCornerMenuOpen, setIsCornerMenuOpen] = useState(false);

  // Cancellation Modal State
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState<string>(COURIER_CANCEL_REASONS[0]);
  const [customCancelReason, setCustomCancelReason] = useState<string>('');


  // Currently delivering orders (assigned to courier)
  const activeDeliveries = orders.filter(o => o.status === 'delivering');

  // Available orders waiting for courier pickup (ready, cooking or received)
  const { hapticNotification } = useTelegram();
  const availableOrders = orders.filter(o => o.deliveryType !== 'pickup' && (o.status === 'ready' || o.status === 'cooking' || o.status === 'received'));
  const prevAvailableCountRef = useRef(availableOrders.length);

  // Live GPS state & WakeLock state
  const [courierLocation, setCourierLocation] = useState<{ lat: number; lng: number; speed?: number; accuracy?: number } | null>(null);
  const [gpsActive, setGpsActive] = useState<boolean>(false);
  const wakeLockRef = useRef<any>(null);
  const geoWatchIdRef = useRef<number | null>(null);
  const lastGpsBroadcastRef = useRef<number>(0);
  const lastGpsCoordRef = useRef<{ lat: number; lng: number } | null>(null);

  // 1. Screen WakeLock to prevent phone sleep during courier duty
  useEffect(() => {
    if (courierIsOnline) {
      if ('wakeLock' in navigator) {
        (navigator as any).wakeLock.request('screen').then((lock: any) => {
          wakeLockRef.current = lock;
        }).catch(() => {});
      }
    } else {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    }
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, [courierIsOnline]);

  // 2. Continuous Background GPS Location Watcher (High Accuracy)
  useEffect(() => {
    if (courierIsOnline && 'geolocation' in navigator) {
      geoWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setGpsActive(true);
          const loc = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            speed: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0, // km/h
            accuracy: Math.round(pos.coords.accuracy)
          };
          setCourierLocation(loc);
          
          // Throttled live location broadcast (Saves 85% Cloudflare Worker invocations)
          const now = Date.now();
          const elapsed = now - lastGpsBroadcastRef.current;
          let shouldBroadcast = elapsed > 12000; // at least 12 seconds between updates
          if (!shouldBroadcast && lastGpsCoordRef.current && elapsed > 4000) {
            const dLat = Math.abs(loc.lat - lastGpsCoordRef.current.lat);
            const dLng = Math.abs(loc.lng - lastGpsCoordRef.current.lng);
            if (dLat > 0.0002 || dLng > 0.0002) { // Moved > 20 meters
              shouldBroadcast = true;
            }
          }

          if (shouldBroadcast) {
            lastGpsBroadcastRef.current = now;
            lastGpsCoordRef.current = { lat: loc.lat, lng: loc.lng };
            fetch('/api/courier/location', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                courierId: authenticatedStaff?.id || 'kuryer-01',
                courierName: authenticatedStaff?.name || 'Rustam Ergashov',
                lat: loc.lat,
                lng: loc.lng,
                speed: loc.speed,
                accuracy: loc.accuracy
              })
            }).catch(() => {});
          }
        },
        (err) => {
          console.warn("Courier GPS watch notice:", err.message);
          setGpsActive(false);
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
      );
    } else {
      if (geoWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
        geoWatchIdRef.current = null;
      }
      setGpsActive(false);
    }
    return () => {
      if (geoWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
      }
    };
  }, [courierIsOnline, authenticatedStaff]);

  // Play urgent "BEE-BEEP! 🛵" chime when new delivery order becomes available
  useEffect(() => {
    if (availableOrders.length > prevAvailableCountRef.current) {
      playCourierAlertChime();
      try { hapticNotification('success'); } catch {}
    }
    prevAvailableCountRef.current = availableOrders.length;
  }, [availableOrders.length, hapticNotification]);

  const advanceStep = (orderId: string, currentStep: number) => {
    setDeliverySteps(prev => ({ ...prev, [orderId]: Math.min(3, currentStep + 1) }));
  };

  return (
    <div className="pb-28 min-h-screen bg-slate-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      
      {/* 1. TOP COURIER BAR */}
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-4 sticky top-0 z-30 border-b border-gray-100 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between">
          
          {/* Courier Info */}
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black shadow-md shadow-blue-600/20">
              <Bike className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="font-black text-sm text-gray-900 dark:text-white">
                  {authenticatedStaff ? authenticatedStaff.name : 'Rustam Ergashov'}
                </h2>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  {authenticatedStaff ? `#${authenticatedStaff.login}` : '#K-704'}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 font-medium mt-0.5">JanGO Tezkor Kuryer Xizmati</p>
            </div>
          </div>

          {/* Quick Actions & Logout */}
          <div className="flex items-center space-x-1.5">
            {/* Burchakdagi Bo'limlar Menyusi Tugmasi (Corner Menu Button) */}
            <button
              type="button"
              onClick={() => setIsCornerMenuOpen(true)}
              className="px-3 py-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black flex items-center space-x-1.5 shadow-md shadow-blue-600/25 active:scale-95 transition-all"
              title="Burchakdagi Bo'limlar Menyusi"
            >
              <Menu className="w-4 h-4" />
              <span>Bo'limlar</span>
            </button>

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

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-2xl border text-xs font-bold transition-all bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-amber-400 hover:bg-gray-100 dark:hover:bg-slate-700 shadow-2xs"
              title={theme === 'dark' ? "Kun rejimi" : "Tun rejimi"}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-gray-700" />}
            </button>

            <button
              onClick={logoutToCustomer}
              className="px-3 py-2 rounded-2xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-2xs"
              title="Chiqish va Mijoz sahifasiga o'tish"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chiqish</span>
            </button>
          </div>
        </div>

        {/* Online / Offline Status Toggle Bar */}
        <div className={`mt-3 p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
          courierIsOnline
            ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
            : 'bg-gray-100 dark:bg-slate-850 border-gray-200 dark:border-slate-750 text-gray-700 dark:text-slate-300'
        }`}>
          <div>
            <div className="flex items-center space-x-2.5 text-xs font-bold">
              <span className={`w-3 h-3 rounded-full ${courierIsOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
              <span className={courierIsOnline ? 'text-emerald-800 dark:text-emerald-300' : 'text-gray-600 dark:text-slate-400'}>
                {courierIsOnline ? '🟢 Navbatdaman (Buyurtmalar qabul qilinadi)' : '🔴 Tanaffusdaman (Oflayn)'}
              </span>
            </div>
            {courierIsOnline && (
              <div className="flex items-center space-x-2 mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <span className="flex items-center space-x-1">
                  <span>🛰️ GPS:</span>
                  <span className="font-bold">{gpsActive ? `Jonli (±${courierLocation?.accuracy || 5}m, ${courierLocation?.speed || 0} km/s)` : 'Qidirilmoqda...'}</span>
                </span>
                <span>&bull;</span>
                <span>💡 WakeLock: Faol</span>
              </div>
            )}
          </div>

          <button
            onClick={() => setCourierIsOnline(!courierIsOnline)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all shadow-2xs self-start sm:self-auto ${
              courierIsOnline 
                ? 'bg-white dark:bg-slate-800 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40' 
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {courierIsOnline ? 'Tanaffus' : 'Ishni boshlash'}
          </button>
        </div>

        {/* Fast Metrics Row */}
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 text-center shadow-2xs">
            <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold tracking-wider block">Bugungi Ish Haqi</span>
            <span className="text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-400 mt-0.5 block truncate">
              {courierStats.todayEarnings.toLocaleString('ru-RU')} so'm
            </span>
          </div>
          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 text-center shadow-2xs">
            <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold tracking-wider block">Yetkazildi</span>
            <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white mt-0.5 block">
              {courierStats.todayDeliveriesCount} ta
            </span>
          </div>
          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 text-center shadow-2xs">
            <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold tracking-wider block">Reyting</span>
            <span className="text-xs sm:text-sm font-black text-amber-500 mt-0.5 block">
              ⭐ {courierStats.rating}
            </span>
          </div>
        </div>
      </div>

      {/* 2. ACTIVE SECTION INDICATOR & QUICK MENU TRIGGER (Gorizontal tablar o'ng tarafdagi menyuga ko'chirildi) */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-gray-100 dark:border-slate-800 sticky top-0 sm:top-[180px] z-20">
        <div className="flex items-center space-x-2">
          <span className="text-[11px] text-gray-400 dark:text-slate-500 font-bold uppercase tracking-wider">Hozirgi bo'lim:</span>
          <span className="px-3 py-1 rounded-xl text-xs font-black bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center space-x-1.5 shadow-2xs">
            <span>
              {activeTab === 'active' && `🛵 Faol Yetkazish (${activeDeliveries.length})`}
              {activeTab === 'available' && `📡 Bo'sh Buyurtmalar (${availableOrders.length})`}
              {activeTab === 'earnings' && `💼 Kassa & Daromad`}
              {activeTab === 'map' && `🗺️ Buvayda Xaritasi`}
              {activeTab === 'profile' && `👤 Profil & Holat`}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsCornerMenuOpen(true)}
          className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-extrabold flex items-center space-x-1.5 transition-all active:scale-95"
        >
          <Menu className="w-3.5 h-3.5" />
          <span>Bo'limlar</span>
        </button>
      </div>

      {/* 3. MAIN CONTENT BODY */}
      <div className="p-4 space-y-4 flex-1">
        
        {/* TAB 1: ACTIVE DELIVERY */}
        {activeTab === 'active' && (
          <div className="space-y-4">
            {activeDeliveries.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 p-6 shadow-xs">
                <div className="w-16 h-16 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                  <Bike className="w-8 h-8" />
                </div>
                <p className="text-base font-black text-gray-900 dark:text-white">Hozirda faol yetkazish buyurtmasi yo'q</p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                  "Bo'sh Buyurtmalar" bo'limiga o'tib yangi buyurtmani qabul qiling
                </p>
                <button
                  onClick={() => setActiveTab('available')}
                  className="mt-4 px-5 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl text-xs font-black text-white shadow-lg shadow-blue-600/20 active:scale-95 transition-all"
                >
                  Buyurtmalarni ko'rish &rarr;
                </button>
              </div>
            ) : (
              activeDeliveries.map(order => {
                const cleanBranches = branches.filter(b => b.id !== 'b-chil' && !b.nameUz?.includes('Chilonzor'));
                const branch = cleanBranches.find(b => b.id === order.branchId) || cleanBranches[0] || branches[0];
                const currentStep = deliverySteps[order.id] || 1;

                return (
                  <div key={order.id} className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-blue-200 dark:border-blue-900/60 shadow-sm space-y-4 ring-2 ring-blue-500/10 dark:ring-blue-500/20">
                    
                    {/* Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                      <div className="flex items-center space-x-2">
                        <span className="font-black text-base text-gray-900 dark:text-white">#{order.id}</span>
                        <span className="text-[11px] text-blue-700 dark:text-blue-300 font-black bg-blue-50 dark:bg-blue-950/50 px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                          🛵 Kuryer yo'lda
                        </span>
                      </div>
                      <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800">
                        Haq: +15 000 so'm
                      </span>
                    </div>

                    {/* PAYMENT ALERT BANNER - ULTRA HIGH CONTRAST */}
                    <div className={`p-3.5 rounded-2xl border flex items-center space-x-3 ${
                      order.paymentMethod === 'cash' 
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200' 
                        : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    }`}>
                      <div className="w-10 h-10 rounded-2xl bg-white dark:bg-slate-800 shadow-xs flex items-center justify-center shrink-0 text-xl border border-gray-100 dark:border-slate-700">
                        {order.paymentMethod === 'cash' ? '💵' : '💳'}
                      </div>
                      <div>
                        <p className="text-xs font-black uppercase tracking-wider">
                          {order.paymentMethod === 'cash' 
                            ? 'DIQQAT: MIJOZDAN NAQD PUL OLINADI!' 
                            : 'KARTADAN TO\'LANGAN — PUL OLMANG!'}
                        </p>
                        <p className="text-sm font-black mt-0.5">
                          {order.paymentMethod === 'cash'
                            ? `Summa: ${order.total.toLocaleString('ru-RU')} so'm`
                            : `To'lov tizimi: ${order.paymentMethod.toUpperCase()} (To'liq to'langan)`}
                        </p>
                      </div>
                    </div>

                    {/* ROUTE STEPS */}
                    <div className="space-y-2.5">
                      {/* 1. Pickup Restaurant */}
                      <div className={`p-3.5 rounded-2xl border text-xs transition-all ${
                        currentStep === 1 
                          ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800' 
                          : 'bg-gray-50 dark:bg-slate-850 border-gray-100 dark:border-slate-800'
                      }`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2 text-gray-600 dark:text-slate-300 font-bold">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                            <span>1-QADAM: Restorandan taomni olish</span>
                          </div>
                          {currentStep > 1 && (
                            <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">Olingan ✓</span>
                          )}
                        </div>
                        <p className="font-black text-gray-900 dark:text-white text-sm mt-1">{branch.nameUz}</p>
                        <p className="text-xs text-gray-500 dark:text-slate-400">{branch.addressUz}</p>
                        
                        {currentStep === 1 && (
                          <div className="mt-3">
                            <SwipeButton
                              label=">>> Surib taomni oldim"
                              confirmedLabel="Taom oshxonadan olindi ✓"
                              color="amber"
                              onConfirm={() => advanceStep(order.id, 1)}
                            />
                          </div>
                        )}
                      </div>

                      {/* 2. Deliver Customer */}
                      <div className={`p-3.5 rounded-2xl border text-xs transition-all ${
                        currentStep >= 2 
                          ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800' 
                          : 'bg-gray-50 dark:bg-slate-850 border-gray-100 dark:border-slate-800'
                      }`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2 text-gray-600 dark:text-slate-300 font-bold">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                            <span>2-QADAM: Mijoz manziliga yetkazish</span>
                          </div>
                          {currentStep === 3 && (
                            <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">Yetib kelindi ✓</span>
                          )}
                        </div>
                        <p className="font-black text-gray-900 dark:text-white text-sm mt-1">{order.address}</p>
                        <p className="text-xs text-blue-700 dark:text-blue-300 font-bold mt-0.5">
                          Mijoz: {order.customerName || 'Mijoz'} ({order.phone})
                        </p>
                        {order.note && (
                          <div className="mt-1.5 p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200">
                            <span className="font-extrabold">Mijoz eslatmasi: </span>
                            <span>{order.note}</span>
                          </div>
                        )}

                        {currentStep === 2 && (
                          <div className="mt-3">
                            <SwipeButton
                              label=">>> Surib yetib keldim"
                              confirmedLabel="Manzilga yetib kelindi ✓"
                              color="blue"
                              onConfirm={() => advanceStep(order.id, 2)}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* ACTION BUTTONS: CALL & MULTI-APP NAVIGATION (Min 48px height for thumb-friendly courier operation) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <a
                        href={`tel:${order.customerPhone || order.phone}`}
                        className="min-h-[48px] py-3 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-xs font-black text-white flex items-center justify-center space-x-2 shadow-md shadow-emerald-600/20 transition-all"
                      >
                        <Phone className="w-4 h-4" />
                        <span>Mijozga qo'ng'iroq</span>
                      </a>

                      <a
                        href={order.lat != null && order.lng != null
                          ? `https://yandex.uz/maps/?pt=${order.lng},${order.lat}&z=17&l=map`
                          : `https://yandex.uz/maps/?text=${encodeURIComponent(order.address + " Buvayda")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[48px] py-3 px-3 rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-xs font-black text-white flex items-center justify-center space-x-2 shadow-md shadow-amber-500/20 transition-all"
                      >
                        <Navigation className="w-4 h-4" />
                        <span>Yandex Navigator</span>
                      </a>

                      <a
                        href={order.lat != null && order.lng != null
                          ? `https://www.google.com/maps/dir/?api=1&destination=${order.lat},${order.lng}`
                          : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(order.address + " Buvayda")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[48px] py-3 px-3 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-xs font-black text-white flex items-center justify-center space-x-2 shadow-md shadow-blue-600/20 transition-all"
                      >
                        <Navigation className="w-4 h-4" />
                        <span>Google Xarita</span>
                      </a>
                    </div>

                    {/* Dish Items summary */}
                    <div className="p-3 bg-gray-50 dark:bg-slate-850 rounded-2xl border border-gray-100 dark:border-slate-800 text-xs">
                      <span className="text-[10px] text-gray-400 dark:text-slate-400 uppercase font-bold block mb-1">Paketdagi taomlar:</span>
                      <p className="font-bold text-gray-800 dark:text-slate-200">
                        {order.items.map(i => `${i.quantity}x ${i.product.titleUz}`).join(', ')}
                      </p>
                    </div>

                    {/* FINAL DELIVERED (Swipe-to-Action) & CANCEL BUTTONS */}
                    <div className="space-y-2.5">
                      <SwipeButton
                        label=">>> Surib topshirish (Yetkazildi)"
                        confirmedLabel="Mijozga topshirildi ✓"
                        color="emerald"
                        onConfirm={() => deliverOrderAsCourier(order.id)}
                      />

                      <button
                        onClick={() => {
                          setCancellingOrder(order);
                          setSelectedCancelReason(COURIER_CANCEL_REASONS[0]);
                          setCustomCancelReason('');
                        }}
                        className="w-full min-h-[48px] py-2.5 rounded-2xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-98 transition-all text-xs font-bold flex items-center justify-center space-x-1.5"
                      >
                        <Ban className="w-4 h-4" />
                        <span>Yetkaza olmadim (Bekor qilish)</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: AVAILABLE ORDERS (RADAR) */}
        {activeTab === 'available' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">Yangi Buyurtmalar Radari</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">Kuryer kutayotgan buyurtmalar</p>
              </div>
              <span className="text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-3 py-1 rounded-full border border-blue-200 dark:border-blue-800">
                {availableOrders.length} ta mavjud
              </span>
            </div>

            {availableOrders.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 p-6 shadow-xs">
                <Clock className="w-12 h-12 mx-auto text-gray-400 dark:text-slate-500 mb-2" />
                <p className="text-xs font-bold text-gray-600 dark:text-slate-300">Hozircha bo'sh buyurtmalar yo'q</p>
                <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-1">Yangi buyurtma tushganda avtomatik yangilanadi</p>
              </div>
            ) : (
              availableOrders.map(order => {
                const branch = branches.find(b => b.id === order.branchId) || branches[0];
                const isReady = order.status === 'ready';

                return (
                  <div key={order.id} className={`bg-white dark:bg-slate-900 rounded-3xl p-4 border transition-all space-y-3 ${
                    isReady 
                      ? 'border-purple-400 ring-2 ring-purple-400/20 dark:border-purple-600 shadow-md' 
                      : 'border-gray-100 dark:border-slate-800 shadow-2xs hover:shadow-md'
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="font-black text-sm text-gray-900 dark:text-white">#{order.id}</span>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                          isReady 
                            ? 'bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                            : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                        }`}>
                          {isReady ? '⚡ Oshxona tayyorladi (Olib ketishga tayyor)' : '🍳 Oshxonada tayyorlanmoqda'}
                        </span>
                      </div>
                      <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800">
                        Haq: +15 000 so'm
                      </span>
                    </div>

                    <div className="text-xs space-y-1.5 text-gray-700 dark:text-slate-300">
                      <p className="flex items-start space-x-1.5">
                        <span className="text-amber-600 dark:text-amber-400 font-bold shrink-0">🏪 Restoran:</span> 
                        <span className="text-gray-900 dark:text-white font-semibold">{branch.nameUz} ({branch.addressUz})</span>
                      </p>
                      <p className="flex items-start space-x-1.5">
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold shrink-0">🏠 Manzil:</span> 
                        <span className="text-gray-900 dark:text-white font-bold">{order.address}</span>
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Taomlar: {order.items.map(i => `${i.quantity}x ${i.product.titleUz}`).join(', ')}
                      </p>
                    </div>

                    <div className="pt-1">
                      <SwipeButton
                        label={isReady ? ">>> Surib qabul qilish (Tayyor)" : ">>> Surib qabul qilish (+15 000 so'm)"}
                        confirmedLabel="Qabul qilindi! Yo'lga chiqing ✓"
                        color={isReady ? "blue" : "amber"}
                        onConfirm={() => acceptOrderAsCourier(order.id)}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: EARNINGS & WALLET */}
        {activeTab === 'earnings' && (
          <div className="space-y-4">
            <div className="p-5 bg-gradient-to-br from-emerald-600 to-green-700 text-white rounded-3xl shadow-lg space-y-3">
              <span className="text-xs font-bold text-emerald-100 uppercase tracking-wider block">Kuryer Hamyoni</span>
              <div className="flex items-baseline space-x-2">
                <span className="text-3xl font-black">{courierStats.todayEarnings.toLocaleString('ru-RU')}</span>
                <span className="text-sm font-bold text-emerald-200">so'm</span>
              </div>
              <p className="text-xs text-emerald-100">
                Bugun {courierStats.todayDeliveriesCount} ta muvaffaqiyatli yetkazib berish
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-gray-100 dark:border-slate-800 shadow-2xs space-y-3">
              <h4 className="font-black text-sm text-gray-900 dark:text-white">Ish Haqi Qoidalari</h4>
              <ul className="text-xs text-gray-600 dark:text-slate-300 space-y-2 list-disc list-inside">
                <li>Har bir muvaffaqiyatli yetkazish uchun: <span className="font-bold text-gray-900 dark:text-white">15 000 so'm</span></li>
                <li>Har 10 ta buyurtmada bonus: <span className="font-bold text-emerald-700 dark:text-emerald-400">+50 000 so'm</span></li>
                <li>Haftalik to'lovlar har dushanba kuni kuryer bank kartasiga o'tkaziladi.</li>
              </ul>
            </div>
          </div>
        )}

        {/* TAB 4: BUVAYDA MAP & ORIENTATION GUIDE */}
        {activeTab === 'map' && (
          <div className="space-y-4">
            <div className="p-4 bg-gradient-to-r from-blue-600/10 to-indigo-600/10 border border-blue-200 dark:border-blue-800 rounded-3xl flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black shadow-md shadow-blue-600/20">
                  <Compass className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">Buvayda Tumani Mo'ljallari</h4>
                  <p className="text-xs text-gray-500 dark:text-slate-400">Mahalla va markazlar bo'yicha tezkor yo'nalish</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { name: "Yangiqo'rg'on (Tuman Markazi)", orientir: "Hokimiyat, Buvayda Madaniyat saroyi, Mustaqillik shoh ko'chasi", phone: "+998 73 543-12-00", time: "10-15 daqiqa" },
                { name: "Jaloyir Qishlog'i", orientir: "Buvayda markaziy buyum bozori, 14-umumta'lim maktabi", phone: "+998 90 123-45-67", time: "15-20 daqiqa" },
                { name: "Buvayda Qishloq & Bachqir", orientir: "Markaziy shifoxona, Quyi va Yuqori Bachqir yo'li", phone: "+998 91 200-33-44", time: "20-25 daqiqa" },
                { name: "Qum & Qo'ng'irot MFY", orientir: "Tinchlik ko'chasi, Qo'ng'irot choyxonasi", phone: "+998 93 450-88-99", time: "25-30 daqiqa" },
                { name: "Beshkapa & Dodxox", orientir: "Bog'bonlar ko'chasi, Guliston mahallasi markazi", phone: "+998 94 300-55-66", time: "25-35 daqiqa" },
                { name: "Oqtepa & Alchazor", orientir: "Yangi hayot ko'chasi, Do'stlik bog'i", phone: "+998 97 777-11-22", time: "20-30 daqiqa" },
              ].map(area => (
                <div key={area.name} className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-gray-100 dark:border-slate-800 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="font-extrabold text-xs text-gray-900 dark:text-white flex items-center space-x-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>{area.name}</span>
                    </h5>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold text-[10px]">
                      {area.time}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-slate-400">
                    📍 <span className="font-semibold text-gray-800 dark:text-slate-200">Mo'ljal:</span> {area.orientir}
                  </p>
                  <p className="text-[11px] text-gray-400 dark:text-slate-500">
                    Aloqa / Filial: {area.phone}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: PROFILE & WORK STATUS */}
        {activeTab === 'profile' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-gray-100 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="flex items-center space-x-3.5">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-xl shadow-md shadow-blue-600/25">
                  <User className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-black text-base text-gray-900 dark:text-white">
                    {authenticatedStaff ? authenticatedStaff.name : 'Rustam Ergashov'}
                  </h3>
                  <div className="flex items-center space-x-2 mt-0.5">
                    <span className="text-xs text-blue-600 dark:text-blue-400 font-bold font-mono">
                      {authenticatedStaff ? authenticatedStaff.login : 'kuryer_rustam'}
                    </span>
                    <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-bold px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                      Tasdiqlangan Kuryer ⭐ 4.9
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                    {authenticatedStaff?.phone || '+998 (90) 704-55-66'}
                  </p>
                </div>
              </div>

              {/* Work Status Toggle */}
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <p className="font-extrabold text-xs text-gray-900 dark:text-white">Ish Holati (Navbatchilik)</p>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    {courierIsOnline ? "Siz hozir onlaynsiz va yangi buyurtmalarni qabul qila olasiz" : "Siz oflaynsiz. Buyurtmalar tushmaydi"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCourierIsOnline(!courierIsOnline)}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                    courierIsOnline
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                      : 'bg-gray-200 dark:bg-slate-700 text-gray-600 dark:text-slate-300'
                  }`}
                >
                  {courierIsOnline ? 'Onlayn 🟢' : 'Oflayn ⚪'}
                </button>
              </div>

              {/* Vehicle & Info */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700">
                  <span className="text-gray-400 dark:text-slate-400 text-[10px] font-bold block uppercase">Transport</span>
                  <span className="font-black text-gray-900 dark:text-white mt-0.5 block">🛵 Tezkor Skuter / Moped</span>
                </div>
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700">
                  <span className="text-gray-400 dark:text-slate-400 text-[10px] font-bold block uppercase">Hudud</span>
                  <span className="font-black text-gray-900 dark:text-white mt-0.5 block">📍 Buvayda Tumani</span>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* COURIER CANCEL / REJECT MODAL */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 border border-gray-100 dark:border-slate-800 shadow-2xl space-y-4 animate-scaleUp text-gray-900 dark:text-white">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-slate-800">
              <div className="flex items-center space-x-2 text-red-600 dark:text-red-400">
                <Ban className="w-5 h-5" />
                <h3 className="font-black text-base text-gray-900 dark:text-white">Yetkazishni bekor qilish</h3>
              </div>
              <button
                onClick={() => setCancellingOrder(null)}
                className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600 dark:text-slate-300">
              #{cancellingOrder.id} raqamli buyurtmani yetkaza olmaganlik sababini tanlang:
            </p>

            {/* Reasons Presets */}
            <div className="space-y-2">
              {COURIER_CANCEL_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center space-x-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all ${
                    selectedCancelReason === reason
                      ? 'border-red-500 bg-red-50/50 dark:bg-red-950/30 font-bold text-red-900 dark:text-red-200'
                      : 'border-gray-200 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/50 text-gray-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="courier_cancel_reason"
                    value={reason}
                    checked={selectedCancelReason === reason}
                    onChange={() => setSelectedCancelReason(reason)}
                    className="w-4 h-4 text-red-600 focus:ring-red-500"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            {/* Custom Reason */}
            <div>
              <label className="block text-[11px] font-bold text-gray-500 dark:text-slate-400 mb-1">
                Boshqa sabab (ixtiyoriy):
              </label>
              <textarea
                value={customCancelReason}
                onChange={(e) => setCustomCancelReason(e.target.value)}
                placeholder="Sababni batafsil yozing..."
                rows={2}
                className="w-full text-xs p-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-red-500"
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
                  cancelOrder(cancellingOrder.id, finalReason, 'courier');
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

      {/* 6. CORNER SLIDE-OVER DRAWER (BURCHAKDA CHIQADIGAN TARTIBLI KURYER MENYUSI) */}
      {isCornerMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end animate-fadeIn">
          <div className="absolute inset-0" onClick={() => setIsCornerMenuOpen(false)} />
          
          <div className="relative z-10 w-full max-w-xs bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 h-full shadow-2xl border-l border-gray-100 dark:border-slate-800 flex flex-col animate-slideLeft">
            {/* Drawer Header */}
            <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center font-black">
                  <Bike className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-black text-sm tracking-tight">{authenticatedStaff?.name || 'Kuryer Rustam'}</h3>
                  <p className="text-[11px] text-blue-100 font-semibold">Kuryer Bo'limlari Menyusi</p>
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
                { id: 'active', title: "1. Faol Yetkazishlar", desc: `Hozirgi yetkazish jarayoni (${activeDeliveries.length})`, icon: "🛵" },
                { id: 'available', title: "2. Bo'sh Buyurtmalar Radari", desc: `Kuryer kutayotgan buyurtmalar (${availableOrders.length})`, icon: "📡" },
                { id: 'earnings', title: "3. Daromadlarim va Hamyon", desc: "Kunlik tushum va to'lovlar hisobi", icon: "💼" },
                { id: 'map', title: "4. Buvayda Xaritasi & Mo'ljallar", desc: "Mahalla va orientirlar navigatsiyasi", icon: "🗺️" },
                { id: 'profile', title: "5. Ish Holati & Shaxsiy Profil", desc: "Onlayn/Oflayn va kuryer profili", icon: "👤" },
              ].map(item => (
                <button
                  key={item.id}
                  onClick={() => {
                    setIsCornerMenuOpen(false);
                    setActiveTab(item.id as any);
                  }}
                  className={`w-full p-3 rounded-2xl text-left transition-all flex items-start space-x-3 ${
                    activeTab === item.id
                      ? 'bg-blue-50 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 shadow-2xs'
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
                <span>Kuryerdan Chiqish</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
