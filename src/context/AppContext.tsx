import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { 
  Language, 
  Theme,
  AppRole,
  CategoryId, 
  Category,
  StaffAccount,
  Product, 
  ProductSize, 
  ProductAddon, 
  CartItem, 
  Order, 
  OrderStatus,
  Branch, 
  UserProfile, 
  Story,
  PromoBanner,
  AppSettings,
  PromoCode,
  AuditLog,
  ProfitForecast,
  AdvancedFilterState
} from '../types';
import { BRANCHES } from '../data/branches';
import { useTelegram, setClosingGuard } from '../hooks/useTelegram';
import { clearUserToken, getLocalUserToken, restoreUserTokenFromCloud, saveUserToken } from '../utils/userTokenStore';
import { AUTH_EXPIRED_EVENT, getStaffToken, setStaffToken } from '../utils/apiAuth';
import { formatSavedAddress, formatSum, showAppAlert } from '../utils/format';
import { isActiveOrder } from '../utils/orderRules';
import { staffRequest, staffErrorText, type ActionResult } from '../utils/staffApi';

/** `silent`: the caller shows the error itself (no blocking alert). */
export interface StaffActionOpts {
  silent?: boolean;
}
import { noteServerDate, serverNow } from '../utils/serverTime';

// One-time cleanup of demo data that older versions stored for every user (fake cards,
// addresses, favourites, cached demo settings/promos/logs). Runs once per device.
const LOCAL_DATA_VERSION = '2026-12-17';
(function cleanupDemoLocalData() {
  try {
    if (typeof localStorage === 'undefined' || localStorage.getItem('jangoo_data_version') === LOCAL_DATA_VERSION) return;
    const read = (k: string) => {
      try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; }
    };
    const cards = read('jangoo_saved_cards');
    if (Array.isArray(cards)) {
      const real = cards.filter((c: any) => !['8600 **** **** 4512', '9860 **** **** 8821'].includes(String(c?.number)));
      localStorage.setItem('jangoo_saved_cards', JSON.stringify(real));
    }
    const addrs = read('jangoo_saved_addresses');
    if (Array.isArray(addrs)) {
      const real = addrs.filter((a: any) => !(a?.id === 'addr_1' || a?.id === 'addr_2'));
      localStorage.setItem('jangoo_saved_addresses', JSON.stringify(real));
    }
    const favP = read('jangoo_fav_products');
    if (Array.isArray(favP)) localStorage.setItem('jangoo_fav_products', JSON.stringify(favP.filter((id: string) => id !== 'chizzi-1' && id !== 'lav-1')));
    const favB = read('jangoo_fav_branches');
    if (Array.isArray(favB)) localStorage.setItem('jangoo_fav_branches', JSON.stringify(favB.filter((id: string) => id !== 'b-buv-markaz')));
    // Cached copies of server data with outdated demo texts: reloaded from the API on start
    ['jangoo_settings', 'jangoo_promos', 'jangoo_audit_logs', 'jangoo_categories', 'jangoo_products', 'jangoo_banners', 'jangoo_stories', 'jangoo_notifications_seen'].forEach(k =>
      localStorage.removeItem(k),
    );
    localStorage.setItem('jangoo_data_version', LOCAL_DATA_VERSION);
  } catch {}
})();

/** Random id for one checkout attempt (Idempotency-Key). */
function newRequestId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {}
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export interface AppNotification {
  id: string;
  orderId: string;
  status: string;
  at: number;
}

export type PromoApplyResult = { ok: true } | { ok: false; reason: 'notfound' | 'minimum'; minOrderAmount?: number };

export type PlaceOrderResult = { ok: true; order: Order } | { ok: false; error: string; busy?: boolean; code?: string };

/** Fresh shop state read from the server (old values are kept when the network fails). */
export interface ShopState {
  appSettings: AppSettings;
  branches: Branch[];
  fresh: boolean;
}

/** The server's branch list without the old demo branches; null when nothing usable came back. */
function cleanBranches(data: unknown): Branch[] | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  const clean = data.filter((b: any) => b.id !== 'b-chil' && b.id !== 'b-amir' && b.id !== 'b-yunus' && !b.nameUz?.includes('Chilonzor'));
  return clean.length > 0 ? (clean as Branch[]) : null;
}

/** Unguessable order id, e.g. JG-7K2QX9M4PA (must match the server's format). */
function generateOrderId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return 'JG-' + Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
}

/** Strong random password for new staff accounts (shown once to the admin). */
export function generateStaffPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const body = Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
  return `${body}#${(bytes[0] % 90) + 10}`;
}

export interface PromoState {
  code: string;
  discountPercent?: number;
  discountFixed?: number;
  minOrderAmount?: number;
}

export interface CustomerData {
  id: number | string;
  name: string;
  phone: string;
  username: string;
  coins: number;
  totalSpent: number;
  ordersCount: number;
  isBlocked: boolean;
  registeredAt: string;
}

/** The delivery time text is built from the saved minutes (the server stores only the number). */
const deliveryNotice = (minutes: unknown) => {
  const m = Math.round(Number(minutes));
  return Number.isFinite(m) && m > 0
    ? { deliveryNoticeUz: `~${m} daqiqada yetkazamiz`, deliveryNoticeRu: `Доставим примерно за ${m} мин` }
    : {};
};

/** Only the fields that changed; a balance change travels as coinsDelta so it never overwrites a newer balance. */
export type CustomerPatch = { id: CustomerData['id']; name?: string; phone?: string; coinsDelta?: number };

interface AppContextType {
  // Localization & Theme & Role
  lang: Language;
  setLang: (lang: Language) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  currentRole: AppRole;
  setCurrentRole: (role: AppRole) => void;

  // Staff & Admin Auth
  isAdminLoggedIn: boolean;
  authenticatedStaff: StaffAccount | null;
  loginAdmin: (login: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  loginStaff: (login: string, pass: string) => Promise<{ success: boolean; role?: 'restaurant' | 'courier'; error?: string }>;
  logoutToCustomer: () => void;
  isStaffLoginModalOpen: boolean;
  setIsStaffLoginModalOpen: (open: boolean) => void;
  staffLoginTargetRole: AppRole | null;
  setStaffLoginTargetRole: (role: AppRole | null) => void;

  // Categories (Editable by Admin)
  categories: Category[];
  addCategory: (cat: Category) => Promise<ActionResult>;
  updateCategory: (cat: Category) => Promise<ActionResult>;
  deleteCategory: (catId: string) => Promise<ActionResult>;

  // Staff Accounts (Generated & managed by Admin)
  staffAccounts: StaffAccount[];
  addStaffAccount: (acc: Omit<StaffAccount, 'id' | 'createdAt'>) => Promise<ActionResult<StaffAccount>>;
  updateStaffAccount: (acc: StaffAccount) => Promise<ActionResult>;
  deleteStaffAccount: (id: string) => Promise<ActionResult>;
  toggleStaffAccountStatus: (id: string) => Promise<ActionResult>;

  // Active Customer Tab
  activeTab: 'menu' | 'orders' | 'cart' | 'kitchens' | 'profile';
  setActiveTab: (tab: 'menu' | 'orders' | 'cart' | 'kitchens' | 'profile') => void;
  selectedCategory: CategoryId;
  setSelectedCategory: (cat: CategoryId) => void;

  // Cart
  cart: CartItem[];
  addToCart: (product: Product, size?: ProductSize, addons?: ProductAddon[], quantity?: number, remarks?: string) => void;
  updateQuantity: (cartItemId: string, delta: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  discountAmount: number;
  deliveryFee: number;
  cartTotal: number;

  // Delivery / Branch selection
  deliveryType: 'delivery' | 'pickup';
  setDeliveryType: (type: 'delivery' | 'pickup') => void;
  selectedAddress: string;
  setSelectedAddress: (addr: string) => void;
  selectedCoords: { lat: number; lng: number } | null;
  setSelectedCoords: (c: { lat: number; lng: number } | null) => void;
  selectedBranch: Branch;
  setSelectedBranch: (branch: Branch) => void;

  // Promos
  appliedPromo: PromoState | null;
  applyPromoCode: (code: string) => PromoApplyResult;
  removePromoCode: () => void;

  // Global Products State (editable by Restaurant & Admin)
  products: Product[];
  toggleProductStock: (productId: string, opts?: StaffActionOpts) => Promise<ActionResult>;
  updateProductPrice: (productId: string, newPrice: number, opts?: StaffActionOpts) => Promise<ActionResult>;
  updateProduct: (updated: Product, opts?: StaffActionOpts) => Promise<ActionResult>;
  addProduct: (newProd: Product, opts?: StaffActionOpts) => Promise<ActionResult>;
  deleteProduct: (productId: string) => Promise<ActionResult>;

  // Hero Banners (editable by Admin)
  banners: PromoBanner[];
  updateBanner: (banner: PromoBanner) => Promise<ActionResult>;
  addBanner: (banner: PromoBanner) => Promise<ActionResult>;
  deleteBanner: (bannerId: string) => Promise<ActionResult>;

  // Stories (editable by Admin)
  stories: Story[];
  updateStory: (story: Story) => Promise<ActionResult>;
  addStory: (story: Story) => Promise<ActionResult>;
  deleteStory: (storyId: string) => Promise<ActionResult>;

  // Reads settings and branches from the server right now (cart opening, returning to the app, a rejected order)
  refreshShopState: () => Promise<ShopState>;

  // App Settings (editable by Admin)
  appSettings: AppSettings;
  updateAppSettings: (settings: Partial<AppSettings>) => Promise<ActionResult>;

  // Branches (editable by Admin & Restaurant)
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  currentBranch: Branch;
  approveBranch: (branchId: string) => Promise<ActionResult>;
  blockBranch: (branchId: string) => Promise<ActionResult>;
  addBranch: (branch: Partial<Branch>) => Promise<ActionResult>;
  updateBranch: (branch: Branch) => Promise<ActionResult>;
  deleteBranch: (branchId: string) => Promise<ActionResult>;

  // Customers (managed by Admin)
  customers: CustomerData[];
  toggleCustomerBlock: (customerId: number | string, blocked: boolean) => Promise<ActionResult>;
  addCustomer: (cust: Omit<CustomerData, 'id' | 'registeredAt'>) => Promise<ActionResult<CustomerData>>;
  updateCustomer: (cust: CustomerPatch) => Promise<ActionResult>;
  deleteCustomer: (customerId: number | string) => Promise<ActionResult>;
  bonusCustomerCoins: (customerId: number | string, bonusCoins: number) => Promise<ActionResult>;

  // Orders (live sync across Customer, Restaurant, and Admin)
  orders: Order[];
  createOrder: (paymentMethod: Order['paymentMethod'], comment?: string, customTotal?: number, coinsUsed?: number) => Promise<PlaceOrderResult>;
  isPlacingOrder: boolean;
  /** Order shown on the full-screen status page (null = closed). */
  activeOrderId: string | null;
  openOrderStatus: (id: string) => void;
  closeOrderStatus: () => void;
  /** Customer's in-progress orders, newest first (empty for staff sessions). */
  activeOrders: Order[];
  /** True once an orders sync has finished (success or not). */
  ordersSynced: boolean;
  ordersOffline: boolean;
  /** Message of the last failed orders poll (null when the last poll worked). */
  ordersSyncError: string | null;
  /** Time (ms) of the last successful orders poll. */
  lastSyncAt: number | null;
  /** Ask for an orders sync now (e.g. "Retry" on the status page). */
  refreshOrders: () => void;
  updateOrderStatus: (orderId: string, status: OrderStatus, opts?: StaffActionOpts) => Promise<ActionResult>;

  // Real notifications: status changes of the customer's own orders
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  markNotificationsRead: () => void;

  // Customer Auth (Registration & OTP)
  isUserAuthenticated: boolean;
  currentUserToken: string | null;
  isAuthModalOpen: boolean;
  isAuthResolving: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  sendOtp: (phone: string) => Promise<{ success: boolean; demoCode?: string; sentViaTelegram?: boolean; error?: string }>;
  verifyOtp: (phone: string, code: string, name?: string) => Promise<{ success: boolean; user?: any; error?: string }>;
  logoutUser: () => void;

  // Payment System Integration (Click, Payme, Paynet, Uzcard/Humo, Google Pay)
  isPaymentModalOpen: boolean;
  setIsPaymentModalOpen: (open: boolean) => void;
  activeOrderForPayment: Order | null;
  setActiveOrderForPayment: (order: Order | null) => void;
  getCheckoutUrl: (orderId: string, provider: 'click' | 'payme' | 'paynet', amount: number) => Promise<{ checkoutUrl: string; deepLink?: string } | null>;
  initiateCardPayment: (orderId: string, cardNumber: string, expireDate: string) => Promise<{ success: boolean; paymentId?: string; cardType?: string; maskedCard?: string; demoSmsCode?: string; error?: string }>;
  verifyCardPayment: (orderId: string, smsCode: string) => Promise<{ success: boolean; error?: string }>;
  processGPayPayment: (orderId: string, amount: number) => Promise<{ success: boolean; error?: string }>;
  processDirectPayment: (orderId: string, provider: 'click' | 'payme' | 'paynet' | 'card' | 'gpay', amount: number) => Promise<{ success: boolean; error?: string }>;

  // Modals & Navigation
  user: UserProfile;
  activeStory: Story | null;
  setActiveStory: (story: Story | null) => void;
  activeProductModal: Product | null;
  setActiveProductModal: (prod: Product | null) => void;
  isAddressModalOpen: boolean;
  setIsAddressModalOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  isNotificationsOpen: boolean;
  setIsNotificationsOpen: (open: boolean) => void;

  // Analytics
  adminStats: {
    totalRevenue: number;
    totalOrdersCount: number;
    activeBranchesCount: number;
    pendingBranchesCount: number;
    totalCustomersCount: number;
    todayRevenue: number;
    averageCheck: number;
  };
  restaurantStats: {
    branchRevenue: number;
    branchOrdersCount: number;
    activeOrdersCount: number;
    cookingOrdersCount: number;
  };

  /** Today's real kitchen numbers from the server (Asia/Tashkent day); null until known. */
  branchDayStats: { todayCount: number; todayRevenue: number; todayCash: number } | null;

  // Courier capabilities
  courierIsOnline: boolean;
  setCourierIsOnline: (online: boolean) => void;
  /** Today's real numbers from the server (Asia/Tashkent day); null until loaded or if unavailable. */
  courierStats: {
    todayEarnings: number;
    todayDeliveriesCount: number;
  } | null;
  acceptOrderAsCourier: (orderId: string, opts?: StaffActionOpts) => Promise<ActionResult>;
  deliverOrderAsCourier: (orderId: string, code?: string, opts?: StaffActionOpts) => Promise<ActionResult>;

  // Promos CMS & Generator
  promoCodes: PromoCode[];
  addPromoCode: (promo: PromoCode) => Promise<ActionResult>;
  deletePromoCode: (id: string) => Promise<ActionResult>;
  togglePromoCodeStatus: (id: string) => Promise<ActionResult>;
  generatePromoCode: (type: 'percentage' | 'fixed', value: number, customPrefix?: string) => PromoCode;

  // Audit Logs (All actions across Customer, Restaurant, Courier, and Admin)
  auditLogs: AuditLog[];
  logAction: (role: AuditLog['role'], actorName: string, action: string, details: string, level?: AuditLog['level']) => void;

  // Profit Forecast
  profitForecast: ProfitForecast;

  // Order management
  adminUpdateOrder: (orderId: string, updates: Partial<Order> & { reopen?: boolean }) => Promise<ActionResult>;
  cancelOrder: (orderId: string, reason?: string, cancelledBy?: 'customer' | 'restaurant' | 'courier' | 'admin', opts?: StaffActionOpts) => Promise<ActionResult>;
  cancelMyOrder: (orderId: string, reason?: string) => Promise<{ ok: boolean; error?: string; code?: string }>;

  // Staff password management
  resetStaffPassword: (id: string, customPass?: string) => Promise<ActionResult<{ pass: string }>>;

  // Live Visual Editor (for Super Admin on-screen editing)
  isLiveEditMode: boolean;
  setIsLiveEditMode: React.Dispatch<React.SetStateAction<boolean>>;

  // UberEatsClone Features: Favorites, Advanced Filter, Branch View, Saved Cards & Addresses, Ratings, Onboarding
  favoriteProductIds: string[];
  favoriteBranchIds: string[];
  toggleFavoriteProduct: (productId: string) => void;
  toggleFavoriteBranch: (branchId: string) => void;
  isFavoritesOpen: boolean;
  setIsFavoritesOpen: (open: boolean) => void;

  advancedFilter: AdvancedFilterState;
  setAdvancedFilter: React.Dispatch<React.SetStateAction<AdvancedFilterState>>;
  isFilterModalOpen: boolean;
  setIsFilterModalOpen: (open: boolean) => void;

  activeBranchModal: Branch | null;
  setActiveBranchModal: (branch: Branch | null) => void;

  isOnboardingOpen: boolean;
  setIsOnboardingOpen: (open: boolean) => void;


  addSavedAddress: (addr: { title: string; address: string; entrance?: string; floor?: string; apartment?: string; intercom?: string; landmark?: string; courierNote?: string; isDefault?: boolean; lat?: number; lng?: number }) => void;
  deleteSavedAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;

  rateOrder: (
    orderId: string,
    input: { foodStars?: number; courierStars?: number; comment?: string },
  ) => Promise<ActionResult<{ alreadyRated: boolean; rating: NonNullable<Order['rating']>; canRateCourier: boolean }>>;
  reportNotReceived: (orderId: string) => Promise<ActionResult>;
  clearOrderHistory: () => Promise<ActionResult>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user: tgUser, hapticImpact, hapticNotification } = useTelegram();
  const [lang, setLang] = useState<Language>('uz');

  // Theme State (Kun / Tun - Light / Dark Mode)
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('jangoo_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {}
    // No saved choice: index.html already applied Telegram's colour scheme
    return typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark');
      }
    }
  }, [theme]);

  const toggleTheme = () => {
    hapticImpact('light');
    setTheme(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      // Only an explicit choice is saved; otherwise the app follows Telegram's theme
      try {
        localStorage.setItem('jangoo_theme', next);
      } catch {}
      return next;
    });
  };

  // Staff & Admin Auth State
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    try {
      // UI hint only: every admin API call is authorized on the server by the session token.
      return localStorage.getItem('jangoo_admin_auth') === 'true' && Boolean(getStaffToken());
    } catch {
      return false;
    }
  });

  const [authenticatedStaff, setAuthenticatedStaff] = useState<StaffAccount | null>(() => {
    try {
      const saved = localStorage.getItem('jangoo_staff_auth');
      if (saved && getStaffToken()) {
        const parsed = JSON.parse(saved);
        if (parsed.branchId === 'b-chil' || (parsed.branchName && parsed.branchName.includes('Chilonzor'))) {
          parsed.branchId = 'b-buv-markaz';
          parsed.branchName = "JanGO - Buvayda Markaz (Yangiqo'rg'on)";
          localStorage.setItem('jangoo_staff_auth', JSON.stringify(parsed));
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  const [isStaffLoginModalOpen, setIsStaffLoginModalOpen] = useState(false);
  const [staffLoginTargetRole, setStaffLoginTargetRole] = useState<AppRole | null>(null);

  // Role State: Strictly default to 'customer' for all users
  const [currentRole, setCurrentRole] = useState<AppRole>('customer');
  const [isLiveEditMode, setIsLiveEditMode] = useState<boolean>(true);

  // Parse URL search parameters on mount for direct bot portal buttons (?portal=admin | restaurant | courier)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const portalParam = (params.get('portal') || params.get('role')) as AppRole | null;

      if (portalParam === 'admin') {
        const isAdmin = localStorage.getItem('jangoo_admin_auth') === 'true' && Boolean(getStaffToken());
        if (isAdmin) {
          setCurrentRole('admin');
        } else {
          setCurrentRole('customer');
          setStaffLoginTargetRole('admin');
          setIsStaffLoginModalOpen(true);
        }
      } else if (portalParam === 'restaurant') {
        const staffRaw = localStorage.getItem('jangoo_staff_auth');
        const staff = staffRaw ? JSON.parse(staffRaw) : null;
        if (staff && staff.role === 'restaurant' && staff.isActive && getStaffToken()) {
          setCurrentRole('restaurant');
          if (staff.branchId) setActiveBranchId(staff.branchId);
        } else {
          setCurrentRole('customer');
          setStaffLoginTargetRole('restaurant');
          setIsStaffLoginModalOpen(true);
        }
      } else if (portalParam === 'courier') {
        const staffRaw = localStorage.getItem('jangoo_staff_auth');
        const staff = staffRaw ? JSON.parse(staffRaw) : null;
        if (staff && staff.role === 'courier' && staff.isActive && getStaffToken()) {
          setCurrentRole('courier');
        } else {
          setCurrentRole('customer');
          setStaffLoginTargetRole('courier');
          setIsStaffLoginModalOpen(true);
        }
      } else {
        // Plain visit: Always Customer!
        setCurrentRole('customer');
        // Deep links from the bot: ?tab=orders[&order=JG-...]
        const tabParam = params.get('tab');
        if (tabParam === 'orders' || tabParam === 'cart' || tabParam === 'kitchens' || tabParam === 'profile') setActiveTab(tabParam);
        const orderParam = params.get('order');
        if (orderParam && /^JG-[A-Z0-9]{8,24}$/.test(orderParam)) {
          setActiveTab('orders');
          setActiveOrderId(orderParam);
        }
      }
    } catch {
      setCurrentRole('customer');
    }
  }, []);

  // Synchronize with Central Cloudflare D1 Database
  useEffect(() => {
    // 1. Fetch categories from D1
    fetch('/api/categories')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        // An empty list is valid: deleted items must not stay in the cache
        if (Array.isArray(data)) setCategories(data);
      })
      .catch(() => {});

    // 2. Fetch products from D1
    fetch('/api/products')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (Array.isArray(data)) setProducts(data);
      })
      .catch(() => {});

    // 4. Fetch branches from D1
    fetch('/api/branches')
      .then(r => r.json())
      .then(data => {
        const clean = cleanBranches(data);
        if (clean) setBranches(clean);
      })
      .catch(() => {});

    // 5. Fetch promos from D1
    fetch('/api/promos')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        // An empty list is valid: removed promos must disappear from the cache
        if (Array.isArray(data)) setPromoCodes(data);
      })
      .catch(() => {});

    // 6. Fetch app settings from D1
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (data && typeof data === 'object' && data.defaultDeliveryFee !== undefined) {
          setAppSettings(prev => ({ ...prev, ...data, loyaltyEnabled: data.loyaltyEnabled === true, phone: data.supportPhone || prev.phone, ...deliveryNotice(data.estimatedDeliveryMinutes) }));
        }
      })
      .catch(() => {});

    // 8. Fetch banners from D1
    fetch('/api/banners')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) setBanners(data);
      })
      .catch(() => {});

    // 9. Fetch stories from D1
    fetch('/api/stories')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (Array.isArray(data)) setStories(data);
      })
      .catch(() => {});

  }, []);

  // Admin-only data (staff, customers, audit logs) is loaded only with an admin session.
  useEffect(() => {
    if (!isAdminLoggedIn) return;
    fetch('/api/staff')
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (Array.isArray(data)) setStaffAccounts(data); })
      .catch(() => {});
    fetch('/api/customers')
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (Array.isArray(data)) setCustomers(data); })
      .catch(() => {});
    fetch('/api/audit-logs')
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (Array.isArray(data)) setAuditLogs(data); })
      .catch(() => {});
  }, [isAdminLoggedIn]);

  // Validate a stored staff session with the server on startup; drop it if expired.
  useEffect(() => {
    if (!getStaffToken()) return;
    // Only a real 401 ends the session; a 429/5xx or a network error must not log staff out
    fetch('/api/auth/session')
      .then(async r => {
        if (r.status === 401) {
          clearStaffSession();
          return;
        }
        if (!r.ok) return;
        const data = await r.json().catch(() => null);
        if (!data) return; // unreadable answer (connection dropped): not a reason to log out
        if (data.kind !== 'staff') {
          clearStaffSession();
          return;
        }
        if (data.role === 'admin') setIsAdminLoggedIn(true);
      })
      .catch(() => {});
    const onExpired = () => clearStaffSession();
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  // Latest order sync (set by the polling effect further below)
  const syncOrdersRef = useRef<(() => void) | null>(null);
  // Bumped by every local order change: a poll that started before it is discarded
  const ordersMutRef = useRef(0);

  // Categories CMS (stateful for Admin)
  const [categories, setCategories] = useState<Category[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_categories');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('jangoo_categories', JSON.stringify(categories));
    } catch {}
  }, [categories]);

  // Repeated press of the same action ("kind:id") is ignored while its request is in flight
  const pendingRef = useRef<Set<string>>(new Set());
  /** One staff/CMS request: no repeat while pending, an alert on failure, never throws. Local state changes only on `ok`. */
  const runStaffAction = async <T = any,>(key: string, url: string, method: string, body?: unknown, opts?: StaffActionOpts): Promise<ActionResult<T>> => {
    if (pendingRef.current.has(key)) return { ok: false, error: 'Amal bajarilmoqda, biroz kuting', status: 0 };
    pendingRef.current.add(key);
    try {
      const r = await staffRequest<T>(url, { method, body });
      if (!r.ok && !opts?.silent) showAppAlert(r.error);
      return r;
    } finally {
      pendingRef.current.delete(key);
    }
  };

  const addCategory = async (cat: Category): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`category:add:${cat.id}`, '/api/categories', 'POST', cat);
    if (r.ok) setCategories(prev => [...prev.filter(c => c.id !== cat.id), cat]);
    return r;
  };

  const updateCategory = async (cat: Category): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`category:update:${cat.id}`, `/api/categories/${encodeURIComponent(cat.id)}`, 'PUT', cat);
    if (r.ok) setCategories(prev => prev.map(c => (c.id === cat.id ? cat : c)));
    return r;
  };

  const deleteCategory = async (catId: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`category:delete:${catId}`, `/api/categories/${encodeURIComponent(catId)}`, 'DELETE');
    if (r.ok) setCategories(prev => prev.filter(c => c.id !== catId));
    return r;
  };

  // Staff Accounts (loaded from the server for admins; passwords are never sent back)
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);

  useEffect(() => {
    // Older versions cached staff passwords in localStorage: remove them.
    try { localStorage.removeItem('jangoo_staff_accounts'); } catch {}
  }, []);

  const addStaffAccount = async (acc: Omit<StaffAccount, 'id' | 'createdAt'>): Promise<ActionResult<StaffAccount>> => {
    hapticImpact('medium');
    const draft: StaffAccount = {
      ...acc,
      id: `staff-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    const r = await runStaffAction<any>(`staff:add:${acc.login}`, '/api/staff', 'POST', draft);
    if (!r.ok) return r;
    // The server's id wins; the password stays in memory only so the admin can copy it
    const saved: StaffAccount = { ...draft, id: String(r.data?.staff?.id || draft.id) };
    setStaffAccounts(prev => [saved, ...prev]);
    return { ok: true, data: saved };
  };

  const updateStaffAccount = async (updated: StaffAccount): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`staff:update:${updated.id}`, `/api/staff/${encodeURIComponent(updated.id)}`, 'PUT', updated);
    if (r.ok) setStaffAccounts(prev => prev.map(s => (s.id === updated.id ? updated : s)));
    return r;
  };

  const deleteStaffAccount = async (id: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`staff:delete:${id}`, `/api/staff/${encodeURIComponent(id)}`, 'DELETE');
    if (r.ok) setStaffAccounts(prev => prev.filter(s => s.id !== id));
    return r;
  };

  const toggleStaffAccountStatus = async (id: string): Promise<ActionResult> => {
    hapticImpact('light');
    const current = staffAccounts.find(s => s.id === id);
    const nextActive = !(current?.isActive ?? true);
    const r = await runStaffAction(`staff:toggle:${id}`, `/api/staff/${encodeURIComponent(id)}`, 'PATCH', { isActive: nextActive });
    if (r.ok) setStaffAccounts(prev => prev.map(s => (s.id === id ? { ...s, isActive: nextActive } : s)));
    return r;
  };

  // Login & Logout. The server decides the role; the client only stores the session token.
  const clearStaffSession = () => {
    setStaffToken(null);
    setIsAdminLoggedIn(false);
    setAuthenticatedStaff(null);
    try {
      localStorage.removeItem('jangoo_admin_auth');
      localStorage.removeItem('jangoo_admin_login');
      localStorage.removeItem('jangoo_staff_auth');
    } catch {}
    // Staff polls loaded other customers' orders: none of them may reach the customer screens
    ordersMutRef.current++;
    ordersRef.current = []; // the sync below runs before the re-render
    setOrders([]);
    setActiveOrderId(null);
    etagsRef.current.clear();
    knownStatusesRef.current = null;
    try { localStorage.removeItem('jangoo_my_orders'); } catch {}
    setCurrentRole('customer');
    // Polling deps may not change (already a customer): reload the customer's own orders
    syncOrdersRef.current?.();
  };

  const staffLoginRequest = async (
    login: string,
    pass: string
  ): Promise<{ success: boolean; role?: AppRole; staff?: StaffAccount; error?: string }> => {
    try {
      const res = await fetch('/api/auth/staff-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: login.trim(), pass })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.token) {
        // The server's own text wins (429 "Juda ko'p urinish...", 401 wrong password, ...)
        return { success: false, error: data.error || (res.ok ? "Login yoki parol noto'g'ri!" : staffErrorText(res.status)) };
      }
      setStaffToken(data.token);
      return { success: true, role: data.role, staff: data.staff };
    } catch {
      return { success: false, error: "Internet yo'q. Aloqani tekshirib, qayta urinib ko'ring." };
    }
  };

  const applyStaffLogin = (role: AppRole, staff?: StaffAccount) => {
    hapticImpact('heavy');
    if (role === 'admin') {
      setIsAdminLoggedIn(true);
      setAuthenticatedStaff(null);
      try {
        localStorage.setItem('jangoo_admin_auth', 'true');
        localStorage.removeItem('jangoo_staff_auth');
      } catch {}
    } else if (staff) {
      setIsAdminLoggedIn(false);
      setAuthenticatedStaff(staff);
      try {
        localStorage.setItem('jangoo_staff_auth', JSON.stringify({ ...staff, pass: '' }));
        localStorage.removeItem('jangoo_admin_auth');
      } catch {}
      if (staff.role === 'restaurant' && staff.branchId) {
        setActiveBranchId(staff.branchId);
      }
    }
    setCurrentRole(role);
    setIsStaffLoginModalOpen(false);
  };

  const loginAdmin = async (login: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    const res = await staffLoginRequest(login, pass);
    if (!res.success) return { success: false, error: res.error };
    if (res.role !== 'admin') {
      // Valid staff credentials but not an admin: do not keep the session.
      setStaffToken(null);
      return { success: false, error: "Bu hisobda admin huquqi yo'q" };
    }
    applyStaffLogin('admin');
    return { success: true };
  };

  const loginStaff = async (login: string, pass: string): Promise<{ success: boolean; role?: 'restaurant' | 'courier'; error?: string }> => {
    const res = await staffLoginRequest(login, pass);
    if (!res.success || !res.role) return { success: false, error: res.error };
    applyStaffLogin(res.role, res.staff);
    return { success: true, role: res.role as 'restaurant' | 'courier' };
  };

  const logoutToCustomer = () => {
    hapticImpact('light');
    if (getStaffToken()) {
      fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    clearStaffSession();
    if (window.history && window.history.replaceState) {
      // Keep history.state: it marks the back-stack sentinel entry
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  };

  // Active tab for Customer
  const [activeTab, setActiveTab] = useState<'menu' | 'orders' | 'cart' | 'kitchens' | 'profile'>('menu');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('chizzi');

  // Products (stateful for live updates)
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_products');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Hero Banners (stateful for Admin CMS)
  const [banners, setBanners] = useState<PromoBanner[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_banners');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Stories (stateful for Admin CMS)
  const [stories, setStories] = useState<Story[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_stories');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

const DEFAULT_APP_SETTINGS: AppSettings = {
  brandName: 'JanGO',
  brandSubName: 'Tezkor Delivery',
  deliveryNoticeUz: '~30 daqiqada yetkazamiz',
  deliveryNoticeRu: 'Доставка ~30 минут',
  phone: '+998 (71) 200-88-00',
  defaultDeliveryFee: 15000,
  freeDeliveryThreshold: 120000,
  cashbackPercent: 5,
  loyaltyEnabled: false,
  platformCommissionRate: 15,
  courierPayoutPerOrder: 15000,
  estimatedDeliveryMinutes: 30,
  maintenanceMode: false,
  telegramNotificationsEnabled: true,
  accentColor: 'emerald',
  fontFamily: 'jakarta',
  fontSize: 'normal',
  supportPhone: '+998 (71) 200-88-00',
  supportTelegram: '@Jangoo_Tezkor_bot',
  supportAddressUz: "Buvayda tumani, Yangiqo'rg'on shaharchasi, Mustaqillik shoh ko'chasi, 1-uy",
  supportAddressRu: 'Бувайдинский район, п. Янгикурган, проспект Мустакиллик, 1',
  supportWorkingHours: 'Har kuni 09:00–02:00',
  welcomeTitleUz: 'Salom! ✨',
  welcomeTitleRu: 'Привет! ✨',
  welcomeSubtitleUz: "J-coins to'plang va har bir buyurtmadan 5% keshbek oling!",
  welcomeSubtitleRu: 'Копите J-coins и получайте 5% кэшбэка с каждого заказа!',
  restaurantSloganUz: 'Sersuv lavashlar, qarsildoq tovuq va nozik burgerlar',
  restaurantSloganRu: 'Сочные лаваши, хрустящая курочка и аппетитные бургеры'
};

// Promo codes and audit logs always come from the server (no demo data on devices).
const INITIAL_PROMOS: PromoCode[] = [];
const INITIAL_LOGS: AuditLog[] = [];

  // App Settings (stateful for Admin CMS)
  const [appSettings, setAppSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('jangoo_settings');
      // loyaltyEnabled only comes from the server, never from the saved copy
      return saved ? { ...DEFAULT_APP_SETTINGS, ...JSON.parse(saved), loyaltyEnabled: false } : DEFAULT_APP_SETTINGS;
    } catch {
      return DEFAULT_APP_SETTINGS;
    }
  });

  // Promo Codes CMS (stateful for Admin & Customer)
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_promos');
      return saved ? JSON.parse(saved) : INITIAL_PROMOS;
    } catch {
      return INITIAL_PROMOS;
    }
  });

  // Audit Logs (stateful tracking across all roles)
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_audit_logs');
      return saved ? JSON.parse(saved) : INITIAL_LOGS;
    } catch {
      return INITIAL_LOGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('jangoo_promos', JSON.stringify(promoCodes));
    } catch {}
  }, [promoCodes]);

  useEffect(() => {
    try {
      localStorage.setItem('jangoo_audit_logs', JSON.stringify(auditLogs));
    } catch {}
  }, [auditLogs]);

  // Persist CMS updates
  useEffect(() => {
    try {
      localStorage.setItem('jangoo_products', JSON.stringify(products));
    } catch {}
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem('jangoo_banners', JSON.stringify(banners));
    } catch {}
  }, [banners]);

  useEffect(() => {
    try {
      localStorage.setItem('jangoo_stories', JSON.stringify(stories));
    } catch {}
  }, [stories]);

  useEffect(() => {
    try {
      localStorage.setItem('jangoo_settings', JSON.stringify(appSettings));
    } catch {}
  }, [appSettings]);

  // Branches (stateful)
  const [branches, setBranches] = useState<Branch[]>(BRANCHES);
  const [activeBranchIdRaw, setActiveBranchIdRaw] = useState<string>('b-buv-markaz');
  // Kitchen staff always work in their own branch (the server only returns that one anyway)
  const staffBranchLock = authenticatedStaff?.role === 'restaurant' ? authenticatedStaff.branchId || null : null;
  const activeBranchId = staffBranchLock || activeBranchIdRaw;
  const setActiveBranchId = (id: string) => {
    if (!staffBranchLock) setActiveBranchIdRaw(id);
  };

  // Customers
  const [customers, setCustomers] = useState<CustomerData[]>([]);

  // Cart
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');
  // The customer's own default address (no demo address for new users)
  const [selectedAddress, setSelectedAddress] = useState<string>(() => {
    try {
      const list = JSON.parse(localStorage.getItem('jangoo_saved_addresses') || '[]');
      const def = Array.isArray(list) ? list.find((a: any) => a?.isDefault) || list[0] : null;
      return typeof def?.address === 'string' ? formatSavedAddress(def) : '';
    } catch {
      return '';
    }
  });
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | null>(() => {
    try {
      const list = JSON.parse(localStorage.getItem('jangoo_saved_addresses') || '[]');
      const def = Array.isArray(list) ? list.find((a: any) => a?.isDefault) || list[0] : null;
      return Number.isFinite(def?.lat) && Number.isFinite(def?.lng) ? { lat: def.lat, lng: def.lng } : null;
    } catch {
      return null;
    }
  });
  const [selectedBranch, setSelectedBranch] = useState<Branch>(BRANCHES[0]);
  // Keep the selected branch fresh when /api/branches answers (hours, open flag)
  useEffect(() => {
    setSelectedBranch(prev => branches.find(b => b.id === prev.id) ?? prev);
  }, [branches]);
  const [appliedPromo, setAppliedPromo] = useState<PromoState | null>(null);

  const shopStateRef = useRef({ branches, appSettings });
  shopStateRef.current = { branches, appSettings };
  const refreshShopState = async (): Promise<ShopState> => {
    const cur = shopStateRef.current;
    try {
      const [rs, rb] = await Promise.all([fetch('/api/settings', { cache: 'no-store' }), fetch('/api/branches', { cache: 'no-store' })]);
      let nextSettings = cur.appSettings;
      let nextBranches = cur.branches;
      let fresh = true;
      if (rs.ok) {
        const d = await rs.json().catch(() => null);
        if (d && typeof d === 'object' && d.defaultDeliveryFee !== undefined) {
          nextSettings = { ...cur.appSettings, ...d, loyaltyEnabled: d.loyaltyEnabled === true, phone: d.supportPhone || cur.appSettings.phone, ...deliveryNotice(d.estimatedDeliveryMinutes) };
          setAppSettings(nextSettings);
        } else fresh = false;
      } else fresh = false;
      if (rb.ok) {
        const clean = cleanBranches(await rb.json().catch(() => null));
        if (clean) {
          nextBranches = clean;
          setBranches(clean);
        } else fresh = false;
      } else fresh = false;
      return { appSettings: nextSettings, branches: nextBranches, fresh };
    } catch {
      return { appSettings: cur.appSettings, branches: cur.branches, fresh: false };
    }
  };

  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [activeProductModal, setActiveProductModal] = useState<Product | null>(null);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);

  // UberEatsClone States: Favorites, Filter, Branch Detail View, Cards, Onboarding
  const [favoriteProductIds, setFavoriteProductIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_fav_products');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [favoriteBranchIds, setFavoriteBranchIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('jangoo_fav_branches');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isFavoritesOpen, setIsFavoritesOpen] = useState<boolean>(false);

  const [advancedFilter, setAdvancedFilter] = useState<AdvancedFilterState>({
    categories: [],
    sortBy: 'default',
  });
  const [isFilterModalOpen, setIsFilterModalOpen] = useState<boolean>(false);
  const [activeBranchModal, setActiveBranchModal] = useState<Branch | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);


  useEffect(() => {
    try { localStorage.setItem('jangoo_fav_products', JSON.stringify(favoriteProductIds)); } catch {}
  }, [favoriteProductIds]);

  useEffect(() => {
    try { localStorage.setItem('jangoo_fav_branches', JSON.stringify(favoriteBranchIds)); } catch {}
  }, [favoriteBranchIds]);


  const toggleFavoriteProduct = (productId: string) => {
    hapticImpact('light');
    setFavoriteProductIds(prev =>
      prev.includes(productId) ? prev.filter(id => id !== productId) : [...prev, productId]
    );
  };

  const toggleFavoriteBranch = (branchId: string) => {
    hapticImpact('light');
    setFavoriteBranchIds(prev =>
      prev.includes(branchId) ? prev.filter(id => id !== branchId) : [...prev, branchId]
    );
  };


  const [user, setUser] = useState<UserProfile>(() => {
    let savedAddrs: UserProfile['savedAddresses'] = [];
    try {
      const stored = localStorage.getItem('jangoo_saved_addresses');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) savedAddrs = parsed;
      }
    } catch {}
    // Real data only: Telegram name if known, no phone and no coins until the user signs in.
    return {
      id: tgUser?.id || 0,
      firstName: tgUser?.first_name || '',
      lastName: tgUser?.last_name || '',
      username: tgUser?.username || '',
      phone: '',
      coins: 0,
      cashbackPercent: 5,
      role: 'customer',
      savedAddresses: savedAddrs
    };
  });

  useEffect(() => {
    try { localStorage.setItem('jangoo_saved_addresses', JSON.stringify(user.savedAddresses)); } catch {}
  }, [user.savedAddresses]);

  const addSavedAddress = (addr: { title: string; address: string; entrance?: string; floor?: string; apartment?: string; intercom?: string; landmark?: string; courierNote?: string; isDefault?: boolean; lat?: number; lng?: number }) => {
    hapticImpact('medium');
    const newId = `addr_${Date.now()}`;
    setUser(prev => {
      const existing = prev.savedAddresses.find(a => a.address === addr.address && a.title === addr.title);
      const base = addr.isDefault
        ? prev.savedAddresses.map(a => ({ ...a, isDefault: false }))
        : prev.savedAddresses;
      if (existing) {
        return {
          ...prev,
          savedAddresses: base.map(a => (a.id === existing.id ? { ...a, ...addr, lat: addr.lat, lng: addr.lng, id: existing.id } : a))
        };
      }
      return {
        ...prev,
        savedAddresses: [...base, { ...addr, id: newId }]
      };
    });
    if (addr.isDefault) {
      setSelectedAddress(formatSavedAddress(addr));
      setSelectedCoords(addr.lat != null && addr.lng != null ? { lat: addr.lat, lng: addr.lng } : null);
    }
  };

  const deleteSavedAddress = (id: string) => {
    hapticImpact('light');
    setUser(prev => ({
      ...prev,
      savedAddresses: prev.savedAddresses.filter(a => a.id !== id)
    }));
  };

  const setDefaultAddress = (id: string) => {
    hapticImpact('light');
    setUser(prev => ({
      ...prev,
      savedAddresses: prev.savedAddresses.map(a => ({ ...a, isDefault: a.id === id }))
    }));
    const target = user.savedAddresses.find(a => a.id === id);
    if (target) {
      setSelectedAddress(formatSavedAddress(target));
      setSelectedCoords(target.lat != null && target.lng != null ? { lat: target.lat, lng: target.lng } : null);
    }
  };

  // Customer Authentication & Session State
  const [currentUserToken, setCurrentUserToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem('jangoo_user_token');
    } catch {
      return null;
    }
  });

  const [isUserAuthenticated, setIsUserAuthenticated] = useState<boolean>(() => {
    try {
      return !!localStorage.getItem('jangoo_user_token');
    } catch {
      return false;
    }
  });

  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // Payment Modal State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<boolean>(false);
  const [activeOrderForPayment, setActiveOrderForPayment] = useState<Order | null>(null);

  // Silent login for Telegram Mini App users who already linked their account (kept in a ref: effects call the latest copy)
  const silentTelegramLogin = async () => {
    try {
      if (sessionStorage.getItem('jangoo_logged_out')) return;
    } catch {}
    let initData = '';
    try { initData = window.Telegram?.WebApp?.initData || ''; } catch {}
    if (!initData) return;
    const r = await fetch('/api/auth/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData }),
    });
    const data = r.ok ? await r.json() : null;
    if (!data || !data.success || !data.user?.token) return;
    applyUserSession(data.user);
  };
  const silentLoginRef = useRef(silentTelegramLogin);
  silentLoginRef.current = silentTelegramLogin;
  const silentRetryRef = useRef(false);

  // Sync user profile on mount if token exists
  useEffect(() => {
    if (currentUserToken) {
      fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${currentUserToken}` }
      })
        .then(async r => {
          if (r.status === 401) return { unauthorized: true as const };
          // 5xx / 429 / other failures: keep the session as is
          if (!r.ok) return null;
          return r.json();
        })
        .then(data => {
          if (!data) return;
          if ('unauthorized' in data) {
            // Token expired or invalid: back to guest (no phone, no coins)
            clearUserToken(currentUserToken);
            setCurrentUserToken(prev => (prev === currentUserToken ? null : prev));
            if (getLocalUserToken() === null) {
              setIsUserAuthenticated(false);
              setUser(prev => ({ ...prev, phone: '', coins: 0, isBlocked: false }));
              if (!silentRetryRef.current) {
                silentRetryRef.current = true;
                silentLoginRef.current().catch(() => {});
              }
            }
            return;
          }
          if (data && data.success && data.user) {
            setUser(prev => ({
              ...prev,
              phone: data.user.phone || prev.phone,
              firstName: data.user.name || prev.firstName,
              coins: data.user.coins ?? prev.coins,
              isBlocked: Boolean(data.user.isBlocked),
            }));
            setIsUserAuthenticated(true);
            saveUserToken(currentUserToken);
          }
        })
        .catch(() => {});
    }
  }, [currentUserToken]);

  // Store a freshly issued customer session (OTP or Telegram silent login)
  const applyUserSession = (receivedUser: { token: string; phone?: string; name?: string; coins?: number }) => {
    setCurrentUserToken(receivedUser.token);
    setIsUserAuthenticated(true);
    saveUserToken(receivedUser.token);
    try { sessionStorage.removeItem('jangoo_logged_out'); } catch {}
    setUser(prev => ({
      ...prev,
      phone: receivedUser.phone || prev.phone,
      firstName: receivedUser.name || prev.firstName,
      coins: receivedUser.coins ?? prev.coins,
      isBlocked: false,
    }));
  };

  // Boot: restore token from CloudStorage, else silent Telegram login
  const [isAuthResolving, setIsAuthResolving] = useState<boolean>(() => !getLocalUserToken());
  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      try {
        if (currentUserToken) return;
        try {
          if (sessionStorage.getItem('jangoo_logged_out')) return;
        } catch {}
        const restored = await restoreUserTokenFromCloud();
        if (cancelled) return;
        if (restored) {
          setCurrentUserToken(restored);
          setIsUserAuthenticated(true);
          return;
        }
        await silentLoginRef.current();
      } catch {
        // ignore
      } finally {
        if (!cancelled) setIsAuthResolving(false);
      }
    };
    boot();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auth Operations
  const sendOtp = async (phone: string): Promise<{ success: boolean; demoCode?: string; sentViaTelegram?: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok || data.error) {
        return { success: false, error: data.error || staffErrorText(res.status, 'SMS kod yuborishda xatolik yuz berdi') };
      }
      return { 
        success: true, 
        demoCode: data.demoCode, 
        sentViaTelegram: data.sentViaTelegram 
      };
    } catch {
      return { success: false, error: "Internet yo'q. Aloqani tekshirib, qayta urinib ko'ring." };
    }
  };

  const verifyOtp = async (phone: string, code: string, name?: string): Promise<{ success: boolean; user?: any; error?: string }> => {
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          code,
          name: name || user.firstName,
          ...(window.Telegram?.WebApp?.initData ? { initData: window.Telegram.WebApp.initData } : {}),
        }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok || data.error) {
        return { success: false, error: data.error || (res.ok ? "Kod noto'g'ri" : staffErrorText(res.status, "Kod noto'g'ri")) };
      }

      const receivedUser = data.user;
      applyUserSession(receivedUser);

      hapticImpact('heavy');
      return { success: true, user: receivedUser };
    } catch {
      return { success: false, error: "Internet yo'q. Aloqani tekshirib, qayta urinib ko'ring." };
    }
  };

  const logoutUser = () => {
    hapticImpact('light');
    if (currentUserToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${currentUserToken}` }
      }).catch(() => {});
    }
    clearUserToken();
    try { sessionStorage.setItem('jangoo_logged_out', '1'); } catch {}
    setCurrentUserToken(null);
    setIsUserAuthenticated(false);
    setUser(prev => ({ ...prev, phone: '', coins: 0, isBlocked: false }));
    // Orders (with addresses) must not stay for the next user of this device
    ordersMutRef.current++;
    setActiveOrderId(null);
    setOrders([]);
    knownStatusesRef.current = null;
    setNotifications([]);
    try {
      localStorage.removeItem('jangoo_my_orders');
      localStorage.removeItem('jangoo_notifications');
    } catch {}
  };

  // Payment Operations
  const getCheckoutUrl = async (orderId: string, provider: 'click' | 'payme' | 'paynet', amount: number): Promise<{ checkoutUrl: string; deepLink?: string } | null> => {
    try {
      const res = await fetch('/api/payment/checkout-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, provider, amount }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { checkoutUrl: data.checkoutUrl, deepLink: data.deepLink };
      }
      return null;
    } catch {
      return null;
    }
  };

  const initiateCardPayment = async (orderId: string, cardNumber: string, expireDate: string) => {
    try {
      const res = await fetch('/api/payment/card/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, cardNumber, expireDate }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'Karta bilan to\'lashda xatolik' };
      }
      return {
        success: true,
        paymentId: data.paymentId,
        cardType: data.cardType,
        maskedCard: data.maskedCard,
        demoSmsCode: data.demoSmsCode,
      };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Tarmoq xatosi' };
    }
  };

  const verifyCardPayment = async (orderId: string, smsCode: string) => {
    try {
      const res = await fetch('/api/payment/card/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, smsCode }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'SMS kod noto\'g\'ri' };
      }
      // The server already moved the order to 'cooking'; mirror it locally.
      ordersMutRef.current++;
      setOrders(prev => prev.map(o => o.id === orderId && o.status === 'received' ? { ...o, status: 'cooking' } : o));
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Tarmoq xatosi' };
    }
  };

  const processDirectPayment = async (orderId: string, provider: 'click' | 'payme' | 'paynet' | 'card' | 'gpay', amount: number) => {
    try {
      const res = await fetch('/api/payment/direct-process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, provider, amount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        // Never pretend a payment succeeded.
        return { success: false, error: data.error || "To'lovni amalga oshirib bo'lmadi" };
      }
      ordersMutRef.current++;
      setOrders(prev => prev.map(o => o.id === orderId && o.status === 'received' ? { ...o, status: 'cooking' } : o));
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Tarmoq xatosi' };
    }
  };

  const processGPayPayment = async (orderId: string, amount: number) => {
    try {
      const res = await fetch('/api/payment/gpay/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, amount }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'Google Pay to\'lovida xatolik' };
      }
      ordersMutRef.current++;
      setOrders(prev => prev.map(o => o.id === orderId && o.status === 'received' ? { ...o, status: 'cooking' } : o));
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Tarmoq xatosi' };
    }
  };

  // Orders: staff load them from the server; a customer keeps their own recent
  // orders locally so they can be tracked after a reload.
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      if (getStaffToken()) return [];
      const saved = localStorage.getItem('jangoo_my_orders');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const ordersRef = useRef<Order[]>(orders);

  useEffect(() => {
    ordersRef.current = orders;
    try {
      // Never cache other people's orders on a staff device.
      // Owner-only fields are never cached: after a reload a stored code could be out of date
      const cached = orders.slice(0, 30).map(({ deliveryCode: _code, canReportNotReceived: _report, ...o }) => o);
      if (!getStaffToken()) localStorage.setItem('jangoo_my_orders', JSON.stringify(cached));
      else localStorage.removeItem('jangoo_my_orders');
    } catch {}
  }, [orders]);


  // ---- Customer order tracking state ----
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [ordersSynced, setOrdersSynced] = useState(false);
  const [ordersOffline, setOrdersOffline] = useState(false);
  const [ordersSyncError, setOrdersSyncError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const openOrderStatus = (id: string) => setActiveOrderId(id);
  const closeOrderStatus = () => setActiveOrderId(null);

  // The customer's in-progress orders, newest first. Staff polls return other people's orders, so none there.
  const activeOrders = useMemo(() => {
    if (currentRole !== 'customer' || isAdminLoggedIn || getStaffToken()) return [];
    return orders
      .filter(isActiveOrder)
      .sort((a, b) => (b.createdAt ?? b.placedAt ?? 0) - (a.createdAt ?? a.placedAt ?? 0));
  }, [orders, currentRole, isAdminLoggedIn]);
  const hasActiveOrder = activeOrders.length > 0;
  const trackedId = activeOrderId && activeOrders.some(o => o.id === activeOrderId) ? activeOrderId : null;

  // One ETag per URL; reset whenever the identity changes
  const etagsRef = useRef(new Map<string, string>());
  useEffect(() => {
    etagsRef.current.clear();
    setOrdersSynced(false);
  }, [currentRole, isAdminLoggedIn, currentUserToken]);

  // Orders polling. Staff: all orders every 8 s. Customers: only while an order is in progress
  // (10 s for the order open on the status page, 30 s otherwise), plus one sync on load, login
  // and return to the app. Paused while the page is hidden.
  useEffect(() => {
    const isStaffRole = currentRole === 'admin' || currentRole === 'restaurant' || currentRole === 'courier';
    let stopped = false;
    let inFlight = false;
    let pending = false; // a sync was requested while one was running
    let errors = 0;
    let abort: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const sync = async () => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (inFlight) {
        pending = true;
        return;
      }
      const hasStaffToken = Boolean(getStaffToken());
      const userToken = hasStaffToken ? null : localStorage.getItem('jangoo_user_token');

      let url = '/api/orders';
      if (!hasStaffToken) {
        if (trackedId) {
          url += `?ids=${encodeURIComponent(trackedId)}`;
        } else if (!userToken) {
          const ids = ordersRef.current.map(o => o.id).filter(id => /^JG-[A-Z0-9]{8,24}$/.test(id)).slice(0, 20);
          if (ids.length === 0) {
            // A guest with nothing to look up; only "not found" once the Telegram sign-in attempt is over
            if (!isAuthResolving) setOrdersSynced(true);
            return;
          }
          url += `?ids=${encodeURIComponent(ids.join(','))}`;
        }
      }
      const isFullCustomerList = !hasStaffToken && Boolean(userToken) && !trackedId;

      inFlight = true;
      const startedAt = ordersMutRef.current;
      abort = new AbortController();
      const ctl = abort;
      // A request that never answers must not freeze polling
      const timeout = setTimeout(() => ctl.abort(), 15000);
      try {
        const headers: Record<string, string> = {};
        if (userToken) headers['Authorization'] = `Bearer ${userToken}`;
        const knownTag = etagsRef.current.get(url);
        if (knownTag) headers['If-None-Match'] = knownTag;

        const r = await fetch(url, { headers, signal: ctl.signal });
        noteServerDate(r);
        if (r.status === 304) {
          errors = 0;
          setOrdersSyncError(null);
          setLastSyncAt(Date.now());
          setOrdersOffline(false);
          setOrdersSynced(true);
          return;
        }
        if (r.status === 401) {
          // Stale token: keep local orders; /api/auth/me clears the session
          setOrdersOffline(false);
          setOrdersSynced(true);
          return;
        }
        if (!r.ok) {
          errors++;
          setOrdersOffline(true);
          setOrdersSyncError(r.status >= 500 ? 'Server xatosi' : "Aloqa yo'q");
          return;
        }
        errors = 0;
        setOrdersSyncError(null);
        setLastSyncAt(Date.now());
        setOrdersOffline(false);
        const etag = r.headers.get('ETag');
        const fromCustomerSession = r.headers.get('X-Orders-Scope') === 'customer';
        const data = await r.json();
        // A local change (cancel, payment) happened while this request was in flight: its answer is stale
        if (stopped || startedAt !== ordersMutRef.current) return;
        if (!Array.isArray(data)) return;
        setOrdersSynced(true);
        const serverIds = new Set<string>(data.map((o: any) => o.id));
        // Missing-but-young active orders are kept: do not cache this answer, so the next poll re-checks them
        const keepsYoung =
          isFullCustomerList &&
          fromCustomerSession &&
          ordersRef.current.some(o => isActiveOrder(o) && !serverIds.has(o.id));
        if (etag && !keepsYoung) etagsRef.current.set(url, etag);

        const sanitized: Order[] = data.map((o: any) => {
          let addr = o.address;
          let bId = o.branchId;
          if (addr && (addr.includes('Chilonzor') || addr.includes('Novza') || addr.includes('Amir Temur'))) {
            addr = "Buvayda tumani, Yangiqo'rg'on shaharchasi, Mustaqillik shoh ko'chasi, 24-uy";
          }
          if (bId === 'b-chil' || bId === 'b-amir' || bId === 'b-yunus' || !bId) {
            bId = 'b-buv-markaz';
          }
          return { ...o, address: addr, branchId: bId };
        });
        if (isStaffRole || hasStaffToken) {
          setOrders(sanitized);
        } else {
          // Merge server state into the customer's own orders (keeps not-yet-synced ones)
          setOrders(prev => {
            const byId = new Map(sanitized.map(o => [o.id, o]));
            let base = prev;
            if (isFullCustomerList && fromCustomerSession) {
              // Missing finished orders were cleared from the history (or are past the newest 50): drop them.
              // Missing active ones are dropped only if deleted on the server: short list and not brand new.
              base = prev.filter(o => {
                if (byId.has(o.id)) return true;
                if (!isActiveOrder(o)) return false;
                if (sanitized.length >= 50) return true;
                const age = o.createdAt ? serverNow() - o.createdAt : o.placedAt ? Date.now() - o.placedAt : Infinity;
                return age < 120_000;
              });
            }
            // Spread-merge: anonymous polls return status only, so keep the local address/phone
            // Owner-only fields come from this answer or not at all: a guest answer has no such keys
            const merged = base.map(o => (byId.has(o.id) ? { ...o, deliveryCode: null, canReportNotReceived: false, ...(byId.get(o.id) as Order) } : o));
            const known = new Set(base.map(o => o.id));
            return [...sanitized.filter(o => !known.has(o.id)), ...merged];
          });
        }
      } catch {
        // Aborted by cleanup: not a connection problem
        if (!stopped) {
          errors++;
          setOrdersOffline(true);
          setOrdersSyncError("Aloqa yo'q");
        }
      } finally {
        clearTimeout(timeout);
        inFlight = false;
        if (pending && !stopped) {
          pending = false;
          sync();
        }
      }
    };

    const nextDelay = (): number | null => {
      if (isStaffRole) return 8000;
      if (!hasActiveOrder) return null;
      if (errors >= 3) return 30000;
      return trackedId ? 10000 : 30000;
    };
    const loop = () => {
      const d = nextDelay();
      if (d === null || stopped) return;
      timer = setTimeout(async () => {
        await sync();
        loop();
      }, d);
    };

    syncOrdersRef.current = sync;
    sync();
    loop();
    const handleVisibilityChange = () => {
      if (!document.hidden) sync();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      stopped = true;
      abort?.abort();
      syncOrdersRef.current = null;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentRole, isAdminLoggedIn, currentUserToken, trackedId, hasActiveOrder, isAuthResolving]);

  // Persist cart
  useEffect(() => {
    try {
      localStorage.setItem('jangoo_cart', JSON.stringify(cart));
    } catch {}
  }, [cart]);

  // Current managed restaurant
  const currentBranch = useMemo(() => {
    return branches.find(b => b.id === activeBranchId) || branches[0];
  }, [branches, activeBranchId]);

  // Product Management (Restaurant & Admin)
  const toggleProductStock = async (productId: string, opts?: StaffActionOpts): Promise<ActionResult> => {
    hapticImpact('light');
    const current = products.find(p => p.id === productId);
    const nextStock = !(current?.inStock ?? true);
    const r = await runStaffAction(`product:stock:${productId}`, `/api/products/${encodeURIComponent(productId)}`, 'PATCH', { inStock: nextStock }, opts);
    if (r.ok) setProducts(prev => prev.map(p => (p.id === productId ? { ...p, inStock: nextStock } : p)));
    return r;
  };

  const updateProductPrice = async (productId: string, newPrice: number, opts?: StaffActionOpts): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`product:price:${productId}`, `/api/products/${encodeURIComponent(productId)}`, 'PATCH', { price: newPrice }, opts);
    if (r.ok) setProducts(prev => prev.map(p => (p.id === productId ? { ...p, price: newPrice } : p)));
    return r;
  };

  const addProduct = async (newProd: Product, opts?: StaffActionOpts): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`product:add:${newProd.id}`, '/api/products', 'POST', newProd, opts);
    if (r.ok) setProducts(prev => [newProd, ...prev.filter(p => p.id !== newProd.id)]);
    return r;
  };

  const deleteProduct = async (productId: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`product:delete:${productId}`, `/api/products/${encodeURIComponent(productId)}`, 'DELETE');
    if (r.ok) setProducts(prev => prev.filter(p => p.id !== productId));
    return r;
  };

  const updateProduct = async (updated: Product, opts?: StaffActionOpts): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`product:update:${updated.id}`, `/api/products/${encodeURIComponent(updated.id)}`, 'PUT', updated, opts);
    if (r.ok) setProducts(prev => prev.map(p => (p.id === updated.id ? updated : p)));
    return r;
  };

  const updateBanner = async (updated: PromoBanner): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`banner:update:${updated.id}`, `/api/banners/${encodeURIComponent(updated.id)}`, 'PUT', updated);
    if (r.ok) setBanners(prev => prev.map(b => (b.id === updated.id ? updated : b)));
    return r;
  };

  const addBanner = async (newBanner: PromoBanner): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`banner:add:${newBanner.id}`, '/api/banners', 'POST', newBanner);
    if (r.ok) setBanners(prev => [newBanner, ...prev.filter(b => b.id !== newBanner.id)]);
    return r;
  };

  const deleteBanner = async (bannerId: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`banner:delete:${bannerId}`, `/api/banners/${encodeURIComponent(bannerId)}`, 'DELETE');
    if (r.ok) setBanners(prev => prev.filter(b => b.id !== bannerId));
    return r;
  };

  const updateStory = async (updated: Story): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`story:update:${updated.id}`, `/api/stories/${encodeURIComponent(updated.id)}`, 'PUT', updated);
    if (r.ok) setStories(prev => prev.map(s => (s.id === updated.id ? updated : s)));
    return r;
  };

  const addStory = async (newStory: Story): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`story:add:${newStory.id}`, '/api/stories', 'POST', newStory);
    if (r.ok) setStories(prev => [newStory, ...prev.filter(s => s.id !== newStory.id)]);
    return r;
  };

  const deleteStory = async (storyId: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`story:delete:${storyId}`, `/api/stories/${encodeURIComponent(storyId)}`, 'DELETE');
    if (r.ok) setStories(prev => prev.filter(s => s.id !== storyId));
    return r;
  };

  // Settings are edited live (a field at a time), so the screen updates at once and only the keys of THIS
  // change are rolled back if the server refuses. No "pending" guard: dropping a request would lose the last edit.
  const updateAppSettings = async (settings: Partial<AppSettings>): Promise<ActionResult> => {
    hapticImpact('medium');
    const before = appSettings;
    setAppSettings(prev => ({ ...prev, ...settings, ...(settings.estimatedDeliveryMinutes !== undefined ? deliveryNotice(settings.estimatedDeliveryMinutes) : {}) }));
    // only the changed keys travel: the server fills the rest from the database
    const r = await staffRequest('/api/settings', { method: 'POST', body: settings });
    if (!r.ok) {
      // Roll back only keys still holding THIS change's value (a newer edit of the same key stays)
      setAppSettings(prev => {
        const next: any = { ...prev };
        for (const k of Object.keys(settings)) {
          if ((prev as any)[k] === (settings as any)[k]) next[k] = (before as any)[k];
        }
        // the delivery texts follow the minutes: they go back together
        if (settings.estimatedDeliveryMinutes !== undefined && prev.estimatedDeliveryMinutes === settings.estimatedDeliveryMinutes) {
          next.deliveryNoticeUz = before.deliveryNoticeUz;
          next.deliveryNoticeRu = before.deliveryNoticeRu;
        }
        return next as AppSettings;
      });
      showAppAlert(r.error);
    }
    return r;
  };

  // Branch Access Management (Admin only)
  const approveBranch = async (branchId: string): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`branch:approve:${branchId}`, `/api/branches/${encodeURIComponent(branchId)}`, 'PATCH', { status: 'active', isOpen: true });
    if (r.ok) setBranches(prev => prev.map(b => (b.id === branchId ? { ...b, status: 'active', isOpen: true } : b)));
    return r;
  };

  const blockBranch = async (branchId: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`branch:block:${branchId}`, `/api/branches/${encodeURIComponent(branchId)}`, 'PATCH', { status: 'blocked', isOpen: false });
    if (r.ok) setBranches(prev => prev.map(b => (b.id === branchId ? { ...b, status: 'blocked', isOpen: false } : b)));
    return r;
  };

  const addBranch = async (newBranchData: Partial<Branch>): Promise<ActionResult> => {
    hapticImpact('medium');
    const branchId = newBranchData.id || `b-${Date.now()}`;
    const newBranch: Branch = {
      id: branchId,
      nameUz: newBranchData.nameUz || 'Yangi Filial',
      nameRu: newBranchData.nameRu || newBranchData.nameUz || 'Новый филиал',
      addressUz: newBranchData.addressUz || "Buvayda tumani, Yangiqo'rg'on",
      addressRu: newBranchData.addressRu || newBranchData.addressUz || 'Бувайдинский район',
      distance: newBranchData.distance || '1.5 km',
      workHours: newBranchData.workHours || '09:00 - 02:00',
      isOpen: newBranchData.isOpen !== undefined ? newBranchData.isOpen : true,
      status: newBranchData.status || 'active',
      phone: newBranchData.phone || '+998 (71) 200-88-00',
      managerName: newBranchData.managerName || 'Filial Boshqaruvchisi',
      totalRevenue: newBranchData.totalRevenue || 0,
      totalOrders: newBranchData.totalOrders || 0,
      rating: newBranchData.rating || 4.9,
    };
    const r = await runStaffAction(`branch:add:${branchId}`, '/api/branches', 'POST', newBranch);
    if (r.ok) setBranches(prev => [newBranch, ...prev.filter(b => b.id !== branchId)]);
    return r;
  };

  const updateBranch = async (updated: Branch): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`branch:update:${updated.id}`, `/api/branches/${encodeURIComponent(updated.id)}`, 'PUT', updated);
    if (r.ok) setBranches(prev => prev.map(b => (b.id === updated.id ? updated : b)));
    return r;
  };

  const deleteBranch = async (branchId: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`branch:delete:${branchId}`, `/api/branches/${encodeURIComponent(branchId)}`, 'DELETE');
    if (r.ok) setBranches(prev => prev.filter(b => b.id !== branchId));
    return r;
  };

  // Customer Management (Admin only)
  // The server records the block and writes the audit row itself, so the log is re-read instead of logged here.
  const toggleCustomerBlock = async (customerId: number | string, blocked: boolean): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`customer:block:${customerId}`, `/api/customers/${encodeURIComponent(String(customerId))}`, 'PATCH', { isBlocked: blocked });
    if (r.ok) {
      setCustomers(prev => prev.map(c => (c.id === customerId ? { ...c, isBlocked: blocked } : c)));
      fetch('/api/audit-logs')
        .then(x => (x.ok ? x.json() : null))
        .then(data => { if (Array.isArray(data)) setAuditLogs(data); })
        .catch(() => {});
    }
    return r;
  };

  const addCustomer = async (newCustData: Omit<CustomerData, 'id' | 'registeredAt'>): Promise<ActionResult<CustomerData>> => {
    hapticImpact('medium');
    const draft = {
      ...newCustData,
      totalSpent: newCustData.totalSpent || 0,
      ordersCount: newCustData.ordersCount || 0,
      coins: newCustData.coins !== undefined ? newCustData.coins : appSettings.loyaltyEnabled ? 10000 : 0,
      isBlocked: false,
    };
    const r = await runStaffAction<any>(`customer:add:${newCustData.phone}`, '/api/customers', 'POST', draft);
    if (!r.ok) return r;
    // The id comes from the server: later edits and deletes address this very id
    const fromServer = r.data?.customer;
    const saved: CustomerData = {
      ...draft,
      ...(fromServer || {}),
      id: fromServer?.id ?? Date.now(),
      registeredAt: fromServer?.registeredAt || new Date().toISOString().split('T')[0],
    } as CustomerData;
    setCustomers(prev => [saved, ...prev]);
    return { ok: true, data: saved };
  };

  const updateCustomer = async (updated: CustomerPatch): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`customer:update:${updated.id}`, `/api/customers/${encodeURIComponent(String(updated.id))}`, 'PUT', updated);
    if (r.ok) {
      setCustomers(prev =>
        prev.map(c =>
          c.id === updated.id
            ? {
                ...c,
                ...(updated.name !== undefined ? { name: updated.name } : {}),
                ...(updated.phone !== undefined ? { phone: updated.phone } : {}),
                ...(updated.coinsDelta ? { coins: Math.max(0, c.coins + updated.coinsDelta) } : {}),
              }
            : c,
        ),
      );
    }
    return r;
  };

  const deleteCustomer = async (customerId: number | string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await runStaffAction(`customer:delete:${customerId}`, `/api/customers/${encodeURIComponent(String(customerId))}`, 'DELETE');
    if (r.ok) setCustomers(prev => prev.filter(c => c.id !== customerId));
    return r;
  };

  // A relative change: the server adds it to the CURRENT balance atomically (never overwrites a newer one)
  const bonusCustomerCoins = async (customerId: number | string, bonusCoins: number): Promise<ActionResult> => {
    hapticImpact('medium');
    const delta = Math.trunc(bonusCoins);
    const r = await runStaffAction(`customer:coins:${customerId}`, `/api/customers/${encodeURIComponent(String(customerId))}`, 'PATCH', { coinsDelta: delta });
    if (r.ok) setCustomers(prev => prev.map(c => (c.id === customerId ? { ...c, coins: Math.max(0, (c.coins || 0) + delta) } : c)));
    return r;
  };

  // Staff order PATCH. Returns the real result; on failure the list is re-read (ETags cleared, otherwise the
  // next poll gets a 304 and a stale screen stays).
  const patchStaffOrder = async (orderId: string, body: unknown, opts?: StaffActionOpts): Promise<ActionResult<any>> => {
    ordersMutRef.current++; // a poll that started before this change is stale
    const r = await runStaffAction<any>(`order:${orderId}`, `/api/orders/${encodeURIComponent(orderId)}`, 'PATCH', body, opts);
    ordersMutRef.current++;
    if (!r.ok) {
      etagsRef.current.clear();
      syncOrdersRef.current?.();
    }
    return r;
  };

  const refreshOrdersNow = () => {
    etagsRef.current.clear();
    syncOrdersRef.current?.();
  };

  // Order Status update (Restaurant & Admin)
  const updateOrderStatus = async (orderId: string, status: OrderStatus, opts?: StaffActionOpts): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await patchStaffOrder(orderId, { status }, opts);
    if (r.ok) {
      setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, status } : o)));
      refreshOrdersNow();
    }
    return r;
  };

  /** Customer rating: local state changes only from the server's answer. */
  const rateOrder: AppContextType['rateOrder'] = async (orderId, input) => {
    const signIn = lang === 'ru' ? 'Войдите снова' : 'Qayta kiring';
    const token = (() => { try { return localStorage.getItem('jangoo_user_token'); } catch { return null; } })();
    if (!token) {
      setIsAuthModalOpen(true);
      return { ok: false, error: signIn, status: 401 };
    }
    ordersMutRef.current++;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/rating`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(input),
        signal: ctl.signal,
      });
      const data = await res.json().catch(() => ({} as any));
      ordersMutRef.current++;
      if (!res.ok || !data.success || !data.rating) {
        if (res.status === 401) setIsAuthModalOpen(true);
        if (res.status === 403 || res.status === 409) syncOrdersRef.current?.();
        const serverText = lang === 'ru' ? data.errorRu || data.error : data.error;
        const fallback = lang === 'ru' ? 'Не удалось сохранить оценку' : "Bahoni saqlab bo'lmadi";
        return { ok: false, error: serverText || (res.status === 401 ? signIn : fallback), status: res.status };
      }
      const canRateCourier = Boolean(data.canRateCourier);
      setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, rating: data.rating, canRateCourier } : o)));
      hapticNotification('success');
      return { ok: true, data: { alreadyRated: Boolean(data.alreadyRated), rating: data.rating, canRateCourier } };
    } catch {
      ordersMutRef.current++;
      return {
        ok: false,
        error: lang === 'ru' ? 'Нет связи с сервером. Попробуйте ещё раз.' : "Internet aloqasi yo'q. Qayta urinib ko'ring.",
      };
    } finally {
      clearTimeout(timer);
    }
  };

  /** "I did not get my order": local state changes only from the server's answer. */
  const reportNotReceived: AppContextType['reportNotReceived'] = async orderId => {
    const signIn = lang === 'ru' ? 'Войдите снова' : 'Qayta kiring';
    const token = (() => { try { return localStorage.getItem('jangoo_user_token'); } catch { return null; } })();
    if (!token) {
      setIsAuthModalOpen(true);
      return { ok: false, error: signIn, status: 401 };
    }
    ordersMutRef.current++;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/not-received`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: ctl.signal,
      });
      const data = await res.json().catch(() => ({} as any));
      ordersMutRef.current++;
      if (!res.ok || !data.success) {
        if (res.status === 401) setIsAuthModalOpen(true);
        if (res.status === 403 || res.status === 409) refreshOrdersNow();
        const serverText = lang === 'ru' ? data.errorRu || data.error : data.error;
        const fallback = lang === 'ru' ? 'Не удалось отправить сообщение' : "Xabarni yuborib bo'lmadi";
        return { ok: false, error: serverText || (res.status === 401 ? signIn : fallback), status: res.status };
      }
      setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, notReceivedAt: Date.now(), canReportNotReceived: false } : o)));
      hapticNotification('success');
      return { ok: true };
    } catch {
      ordersMutRef.current++;
      return {
        ok: false,
        error: lang === 'ru' ? 'Нет связи с сервером. Попробуйте ещё раз.' : "Internet aloqasi yo'q. Qayta urinib ko'ring.",
      };
    } finally {
      clearTimeout(timer);
    }
  };

  /** Removes finished orders from this customer's own list; active ones stay. */
  const clearOrderHistory: AppContextType['clearOrderHistory'] = async () => {
    const signIn = lang === 'ru' ? 'Войдите снова' : 'Qayta kiring';
    const token = (() => { try { return localStorage.getItem('jangoo_user_token'); } catch { return null; } })();
    if (!token) {
      setIsAuthModalOpen(true);
      return { ok: false, error: signIn, status: 401 };
    }
    // Shown as active here but maybe already finished on the server: the clear must not hide these
    const keepIds = ordersRef.current.filter(isActiveOrder).map(o => o.id).slice(0, 50);
    ordersMutRef.current++;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch('/api/orders/clear-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ keepIds }),
        signal: ctl.signal,
      });
      const data = await res.json().catch(() => ({} as any));
      ordersMutRef.current++;
      if (!res.ok || !data.success) {
        if (res.status === 401) setIsAuthModalOpen(true);
        else refreshOrdersNow();
        const serverText = lang === 'ru' ? data.errorRu || data.error : data.error;
        const fallback = lang === 'ru' ? 'Не удалось очистить историю' : "Tarixni tozalab bo'lmadi";
        return { ok: false, error: serverText || (res.status === 401 ? signIn : fallback), status: res.status };
      }
      setOrders(prev => prev.filter(o => isActiveOrder(o) || keepIds.includes(o.id)));
      refreshOrdersNow();
      hapticNotification('success');
      return { ok: true };
    } catch {
      ordersMutRef.current++;
      // The server may have applied the clear before the connection dropped
      refreshOrdersNow();
      return {
        ok: false,
        error: lang === 'ru' ? 'Нет связи с сервером. Попробуйте ещё раз.' : "Internet aloqasi yo'q. Qayta urinib ko'ring.",
      };
    } finally {
      clearTimeout(timer);
    }
  };

  // Cart operations
  const addToCart = (product: Product, size?: ProductSize, addons: ProductAddon[] = [], quantity: number = 1, remarks?: string) => {
    hapticImpact('medium');
    const addonIds = addons.map(a => a.id).sort().join('_');
    const sizeId = size ? size.id : 'default';
    const cleanRemark = (remarks || '').trim();
    const cartItemId = cleanRemark ? `${product.id}_${sizeId}_${addonIds}_${cleanRemark.slice(0, 12)}` : `${product.id}_${sizeId}_${addonIds}`;
    const unitPrice = product.price + (size ? size.priceDelta : 0) + addons.reduce((sum, a) => sum + a.price, 0);

    setCart(prev => {
      const existing = prev.find(i => i.cartItemId === cartItemId);
      if (existing) {
        return prev.map(item => 
          item.cartItemId === cartItemId 
            ? { ...item, quantity: item.quantity + quantity, totalItemPrice: (item.quantity + quantity) * unitPrice }
            : item
        );
      }
      return [
        ...prev, 
        {
          cartItemId,
          product,
          quantity: quantity,
          selectedSize: size,
          selectedAddons: addons,
          totalItemPrice: unitPrice * quantity,
          remarks: cleanRemark || undefined
        }
      ];
    });
  };

  const updateQuantity = (cartItemId: string, delta: number) => {
    hapticImpact('light');
    setCart(prev => {
      return prev.map(item => {
        if (item.cartItemId === cartItemId) {
          const newQty = item.quantity + delta;
          if (newQty <= 0) return null;
          const unitPrice = item.totalItemPrice / item.quantity;
          return {
            ...item,
            quantity: newQty,
            totalItemPrice: newQty * unitPrice
          };
        }
        return item;
      }).filter(Boolean) as CartItem[];
    });
  };

  const removeFromCart = (cartItemId: string) => {
    hapticImpact('light');
    setCart(prev => prev.filter(i => i.cartItemId !== cartItemId));
  };

  const clearCart = () => {
    setCart([]);
    setAppliedPromo(null);
  };


  const cartCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.totalItemPrice, 0);
  }, [cart]);

  const discountAmount = useMemo(() => {
    if (!appliedPromo) return 0;
    // Below the promo's minimum the server gives no discount either
    if (appliedPromo.minOrderAmount && cartSubtotal < appliedPromo.minOrderAmount) return 0;
    if (appliedPromo.discountPercent) {
      return Math.round((cartSubtotal * appliedPromo.discountPercent) / 100);
    }
    if (appliedPromo.discountFixed) {
      return Math.min(cartSubtotal, appliedPromo.discountFixed);
    }
    return 0;
  }, [cartSubtotal, appliedPromo]);

  const deliveryFee = useMemo(() => {
    if (deliveryType === 'pickup') return 0;
    const threshold = appSettings.freeDeliveryThreshold ?? 120000;
    const fee = appSettings.defaultDeliveryFee ?? 15000;
    if (cartSubtotal >= threshold || cartSubtotal === 0) return 0;
    return fee;
  }, [deliveryType, cartSubtotal, appSettings.freeDeliveryThreshold, appSettings.defaultDeliveryFee]);

  const cartTotal = useMemo(() => {
    if (cartSubtotal === 0) return 0;
    return Math.max(0, cartSubtotal - discountAmount + deliveryFee);
  }, [cartSubtotal, discountAmount, deliveryFee]);

  const applyPromoCode = (code: string): PromoApplyResult => {
    const clean = code.trim().toUpperCase();
    const found = promoCodes.find(p => p.code.toUpperCase() === clean && p.isActive);
    if (!found) return { ok: false, reason: 'notfound' };
    if (found.maxUses && found.usedCount >= found.maxUses) return { ok: false, reason: 'notfound' };
    if (cartSubtotal < found.minOrderAmount) return { ok: false, reason: 'minimum', minOrderAmount: found.minOrderAmount };
    if (found.discountType === 'percentage') {
      setAppliedPromo({ code: found.code, discountPercent: found.discountValue, minOrderAmount: found.minOrderAmount });
    } else {
      setAppliedPromo({ code: found.code, discountFixed: found.discountValue, minOrderAmount: found.minOrderAmount });
    }
    return { ok: true };
  };

  const removePromoCode = () => {
    setAppliedPromo(null);
  };

  const addPromoCode = async (promo: PromoCode): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await runStaffAction(`promo:add:${promo.id}`, '/api/promos', 'POST', promo);
    if (r.ok) {
      setPromoCodes(prev => [promo, ...prev.filter(p => p.id !== promo.id)]);
      logAction('admin', 'Super Admin', "Promokod qo'shildi", `Yangi ${promo.code} promokodi yaratildi`, 'success');
    }
    return r;
  };

  const deletePromoCode = async (id: string): Promise<ActionResult> => {
    hapticImpact('heavy');
    const target = promoCodes.find(p => p.id === id);
    const r = await runStaffAction(`promo:delete:${id}`, `/api/promos/${encodeURIComponent(id)}`, 'DELETE');
    if (r.ok) {
      setPromoCodes(prev => prev.filter(p => p.id !== id));
      logAction('admin', 'Super Admin', "Promokod o'chirildi", `${target?.code || id} promokodi o'chirildi`, 'warning');
    }
    return r;
  };

  const togglePromoCodeStatus = async (id: string): Promise<ActionResult> => {
    hapticImpact('light');
    const target = promoCodes.find(p => p.id === id);
    const nextStatus = !(target?.isActive ?? true);
    const r = await runStaffAction(`promo:toggle:${id}`, `/api/promos/${encodeURIComponent(id)}`, 'PATCH', { isActive: nextStatus });
    if (r.ok) {
      setPromoCodes(prev => prev.map(p => (p.id === id ? { ...p, isActive: nextStatus } : p)));
      logAction('admin', 'Super Admin', "Promokod holati o'zgartirildi", `${target?.code || id} ${nextStatus ? 'faollashtirildi' : "to'xtatildi"}`, 'info');
    }
    return r;
  };

  const generatePromoCode = (type: 'percentage' | 'fixed', value: number, customPrefix: string = 'JANGOO'): PromoCode => {
    hapticImpact('medium');
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const code = `${customPrefix.trim().toUpperCase()}${type === 'percentage' ? value : ''}_${randomSuffix}`;
    const newPromo: PromoCode = {
      id: `pr-${Date.now()}`,
      code,
      discountType: type,
      discountValue: value,
      minOrderAmount: type === 'percentage' ? 40000 : value * 2,
      maxUses: 500,
      usedCount: 0,
      isActive: true,
      descriptionUz: `${type === 'percentage' ? `${value}% chegirma` : `${value.toLocaleString('ru-RU')} so'm chegirma vaucheri`}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    void addPromoCode(newPromo);
    return newPromo;
  };

  const logAction = (
    role: AuditLog['role'], 
    actorName: string, 
    action: string, 
    details: string, 
    level: AuditLog['level'] = 'info'
  ) => {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const newLog: AuditLog = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: timeStr,
      role,
      actorName,
      action,
      details,
      level
    };
    setAuditLogs(prev => [newLog, ...prev.slice(0, 99)]);
    if (!getStaffToken()) return;
    fetch('/api/audit-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newLog)
    }).catch(console.error);
  };

  const adminUpdateOrder = async (orderId: string, updates: Partial<Order> & { reopen?: boolean }): Promise<ActionResult> => {
    hapticImpact('medium');
    const r = await patchStaffOrder(orderId, updates);
    if (r.ok) {
      const { reopen: _reopen, ...localUpdates } = updates; // `reopen` is only a request flag
      setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, ...localUpdates } : o)));
      logAction('admin', 'Super Admin', 'Buyurtma tahrirlandi', `Buyurtma #${orderId} o'zgartirildi (${Object.keys(updates).join(', ')})`, 'warning');
      refreshOrdersNow();
    }
    return r;
  };

  const cancelOrder = async (
    orderId: string,
    reason: string = 'Buyurtma bekor qilindi',
    cancelledBy: 'customer' | 'restaurant' | 'courier' | 'admin' = 'admin',
    opts?: StaffActionOpts
  ): Promise<ActionResult> => {
    hapticImpact('heavy');
    // Customers cancel through cancelMyOrder (the server enforces the 30 s window); this one is for staff
    if (cancelledBy === 'customer') {
      return { ok: false, error: "Bekor qilish vaqti tugadi yoki oshxona qabul qilgan. Oshxonaga qo'ng'iroq qiling." };
    }
    const r = await patchStaffOrder(orderId, { status: 'cancelled', cancelReason: reason, cancelledBy }, opts);
    if (!r.ok) return r;
    setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, status: 'cancelled', cancelReason: reason, cancelledBy } : o)));
    const actorName = cancelledBy === 'restaurant'
      ? (authenticatedStaff?.name || 'Oshxona')
      : cancelledBy === 'courier'
      ? (authenticatedStaff?.name || 'Kuryer')
      : 'Super Admin';
    logAction(cancelledBy, actorName, 'Buyurtma bekor qilindi', `Buyurtma #${orderId} bekor qilindi (${actorName}). Sabab: ${reason}`, 'alert');
    refreshOrdersNow();
    hapticImpact('medium');
    return r;
  };

  // The server refunds J-Coins on cancel: re-read the balance
  const refreshCoins = () => {
    const token = (() => { try { return localStorage.getItem('jangoo_user_token'); } catch { return null; } })();
    if (!token) return;
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.success && typeof d.user?.coins === 'number') setUser(prev => ({ ...prev, coins: d.user.coins }));
      })
      .catch(() => {});
  };

  /** Customer cancel: the server decides (30 s window, kitchen not yet accepted); local state changes only on success. */
  const cancelMyOrder = async (
    orderId: string,
    reason: string = 'Buyurtma bekor qilindi',
  ): Promise<{ ok: boolean; error?: string; code?: string }> => {
    hapticImpact('heavy');
    const token = (() => { try { return localStorage.getItem('jangoo_user_token'); } catch { return null; } })();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    ordersMutRef.current++;
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: 'cancelled', cancelReason: reason, cancelledBy: 'customer' }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok) {
        ordersMutRef.current++;
        if (res.status === 401) {
          // Session expired: sign in again, then retry
          setIsAuthModalOpen(true);
          return { ok: false, error: data.error || 'Qayta kiring', code: 'AUTH' };
        }
        syncOrdersRef.current?.();
        return { ok: false, error: data.error || "Buyurtmani bekor qilib bo'lmadi", code: data.code };
      }
      // Any poll that started before this answer is stale now
      ordersMutRef.current++;
      if (data.alreadyApplied) {
        // Someone else already cancelled it: keep who/why from the server
        setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, status: 'cancelled' } : o)));
        syncOrdersRef.current?.();
      } else {
        setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, status: 'cancelled', cancelReason: reason, cancelledBy: 'customer' } : o)));
      }
      refreshCoins();
      logAction('customer', user.firstName || 'Mijoz', 'Buyurtma bekor qilindi', `Buyurtma #${orderId} bekor qilindi. Sabab: ${reason}`, 'alert');
      hapticImpact('medium');
      return { ok: true };
    } catch {
      return { ok: false, error: "Internet aloqasi yo'q. Qayta urinib ko'ring.", code: 'NETWORK' };
    }
  };

  const resetStaffPassword = async (id: string, customPass?: string): Promise<ActionResult<{ pass: string }>> => {
    hapticImpact('heavy');
    const newPass = customPass || generateStaffPassword();
    const r = await runStaffAction(`staff:pass:${id}`, `/api/staff/${encodeURIComponent(id)}`, 'PATCH', { pass: newPass });
    if (!r.ok) return r;
    setStaffAccounts(prev => prev.map(s => (s.id === id ? { ...s, pass: newPass } : s)));
    const target = staffAccounts.find(s => s.id === id);
    // Never write passwords into audit logs.
    logAction('admin', 'Super Admin', 'Xodim paroli yangilandi', `"${target?.name || id}" uchun yangi parol o'rnatildi`, 'warning');
    return { ok: true, data: { pass: newPass } };
  };

  // One checkout attempt = one Idempotency-Key (+ order id). Kept (also across a reload) until the
  // server confirms, so a double tap, a second MainButton press or a retry after a network error
  // returns the same order instead of creating another one. Changing the cart starts a new attempt.
  const placingRef = useRef(false);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  useEffect(() => {
    setClosingGuard('checkout', isPlacingOrder || isPaymentModalOpen);
    return () => setClosingGuard('checkout', false);
  }, [isPlacingOrder, isPaymentModalOpen]);

  const createOrder = async (
    paymentMethod: Order['paymentMethod'],
    comment?: string,
    customTotal?: number,
    coinsUsed?: number
  ): Promise<PlaceOrderResult> => {
    if (placingRef.current) return { ok: false, error: '', busy: true };
    if (cart.length === 0) return { ok: false, error: lang === 'uz' ? "Savat bo'sh" : 'Корзина пуста' };
    placingRef.current = true;
    setIsPlacingOrder(true);
    try {
      const finalTotal = customTotal !== undefined ? customTotal : cartTotal;
      const itemRemarks = cart
        .filter(i => i.remarks)
        .map(i => `${i.product.titleUz}: "${i.remarks}"`)
        .join('; ');
      const combinedNote = [comment?.trim(), itemRemarks ? `Taom izohi: ${itemRemarks}` : ''].filter(Boolean).join(' | ');
      const address = deliveryType === 'delivery' ? selectedAddress : selectedBranch.nameUz;
      const signature = JSON.stringify([
        cart.map(i => [i.cartItemId, i.quantity, i.totalItemPrice, i.remarks || '']),
        paymentMethod, deliveryType, address, selectedBranch.id, appliedPromo?.code || '', coinsUsed || 0, finalTotal, combinedNote,
        deliveryType === 'delivery' && selectedCoords ? [selectedCoords.lat, selectedCoords.lng] : null,
      ]);
      let attempt: { sig: string; key: string; orderId: string } | null = null;
      try { attempt = JSON.parse(localStorage.getItem('jangoo_checkout_attempt') || 'null'); } catch {}
      if (!attempt || attempt.sig !== signature) {
        attempt = { sig: signature, key: newRequestId(), orderId: generateOrderId() };
        try { localStorage.setItem('jangoo_checkout_attempt', JSON.stringify(attempt)); } catch {}
      }

      const draft: Order = {
        id: attempt.orderId,
        date: 'Hozir',
        items: [...cart],
        subtotal: cartSubtotal,
        deliveryFee,
        discount: discountAmount + (coinsUsed || 0),
        total: finalTotal,
        status: 'received',
        deliveryType,
        address,
        customerName: `${user.firstName} ${user.lastName || ''}`.trim(),
        customerPhone: user.phone,
        branchId: selectedBranch.id || 'b-buv-markaz',
        paymentMethod,
        phone: user.phone,
        eta: deliveryType === 'delivery' ? `~${appSettings.estimatedDeliveryMinutes || 30} daqiqa` : '10-15 daqiqa',
        note: combinedNote || undefined,
        ...(deliveryType === 'delivery' && selectedCoords ? selectedCoords : {}),
      };

      // Send the customer token explicitly so a stale staff token can't be attached by the interceptor
      const sentUserToken = currentUserToken || (() => { try { return localStorage.getItem('jangoo_user_token'); } catch { return null; } })();
      const orderHeaders: Record<string, string> = { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key };
      if (sentUserToken) orderHeaders['Authorization'] = `Bearer ${sentUserToken}`;

      let res: Response;
      try {
        res = await fetch('/api/orders', {
          method: 'POST',
          headers: orderHeaders,
          body: JSON.stringify({ ...draft, items: draft.items.map(it => ({ ...it, product: { ...it.product, image: '' } })), clientRequestId: attempt.key, promoCode: appliedPromo?.code, coinsUsed: coinsUsed || 0 }),
        });
      } catch {
        // The request may or may not have reached the server: the same key is reused on retry.
        return { ok: false, error: lang === 'uz' ? "Internet aloqasi yo'q. Savat saqlandi, qayta urinib ko'ring." : 'Нет интернета. Корзина сохранена, попробуйте ещё раз.' };
      }
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok || !data.order) {
        if (res.status === 401) {
          // Only drop the session if the customer token was the one that was rejected
          if (sentUserToken) {
            clearUserToken(sentUserToken);
            setCurrentUserToken(prev => (prev === sentUserToken ? null : prev));
            if (getLocalUserToken() === null) setIsUserAuthenticated(false);
          }
          setIsAuthModalOpen(true);
          return { ok: false, error: lang === 'uz' ? "Sessiya muddati tugadi. Iltimos, qayta kiring." : 'Сессия истекла. Войдите снова.' };
        }
        const code: string | undefined = typeof data.code === 'string' ? data.code : undefined;
        if (code === 'CUSTOMER_BLOCKED') setUser(prev => ({ ...prev, isBlocked: true }));
        if (code === 'MAINTENANCE' || code === 'BRANCH_CLOSED' || code === 'CUSTOMER_BLOCKED' || code === 'LOYALTY_DISABLED') {
          // The screen may be out of date: read the real state (the saved checkout attempt is kept for a retry)
          void refreshShopState();
        }
        const text = lang === 'ru' && data.errorRu ? data.errorRu : data.error;
        return { ok: false, error: text || (lang === 'uz' ? "Buyurtmani yuborib bo'lmadi. Qayta urinib ko'ring." : 'Не удалось отправить заказ. Попробуйте ещё раз.'), ...(code ? { code } : {}) };
      }

      noteServerDate(res);
      const createdAt: number = data.order.createdAt ?? serverNow();
      const saved: Order = {
        ...draft,
        ...data.order,
        id: data.orderId || data.order.id,
        // Device time of the server's creation moment, so a slow response doesn't extend the 30 s window
        placedAt: Date.now() - Math.max(0, serverNow() - createdAt),
        createdAt,
      };
      ordersMutRef.current++;
      if (Number.isFinite(Number(saved.total)) && Number(saved.total) !== finalTotal) {
        showAppAlert(lang === 'uz' ? `Buyurtma summasi yangilandi: ${formatSum(saved.total)} so'm` : `Сумма заказа обновлена: ${formatSum(saved.total)} сум`);
      }
      setOrders(prev => [saved, ...prev.filter(o => o.id !== saved.id)]);
      if (typeof data.coins === 'number') {
        setUser(prev => ({ ...prev, coins: data.coins }));
      } else if (coinsUsed) {
        setUser(prev => ({ ...prev, coins: Math.max(0, prev.coins - coinsUsed) }));
      }
      try { localStorage.removeItem('jangoo_checkout_attempt'); } catch {}
      setUser(prev => (prev.isBlocked ? { ...prev, isBlocked: false } : prev));
      clearCart();
      hapticNotification('success');
      return { ok: true, order: saved };
    } finally {
      placingRef.current = false;
      setIsPlacingOrder(false);
    }
  };

  // ---- Notifications: real status changes of this customer's orders (no demo messages) ----
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('jangoo_notifications') || '[]');
      return Array.isArray(saved) ? saved.slice(0, 30) : [];
    } catch {
      return [];
    }
  });
  const [notificationsSeenAt, setNotificationsSeenAt] = useState<number>(() => {
    try { return Number(localStorage.getItem('jangoo_notifications_seen_at')) || 0; } catch { return 0; }
  });
  const knownStatusesRef = useRef<Map<string, string> | null>(null);

  useEffect(() => {
    if (currentRole !== 'customer' || getStaffToken()) return;
    const prev = knownStatusesRef.current;
    const next = new Map(orders.map(o => [o.id, String(o.status)]));
    knownStatusesRef.current = next;
    if (!prev) return; // first render: the current state is not "news"
    const fresh: AppNotification[] = [];
    for (const o of orders) {
      const before = prev.get(o.id);
      // An order we have never seen is news only if it was just placed (not old history after a login)
      const brandNew = before === undefined && o.status === 'received' && !!o.createdAt && serverNow() - o.createdAt < 120_000;
      if (before === undefined ? brandNew : before !== String(o.status)) {
        fresh.push({ id: `${o.id}:${o.status}`, orderId: o.id, status: String(o.status), at: Date.now() });
      }
    }
    if (fresh.length === 0) return;
    setNotifications(list => {
      const ids = new Set(list.map(n => n.id));
      const merged = [...fresh.filter(n => !ids.has(n.id)), ...list].slice(0, 30);
      try { localStorage.setItem('jangoo_notifications', JSON.stringify(merged)); } catch {}
      return merged;
    });
  }, [orders, currentRole]);

  const unreadNotificationsCount = notifications.filter(n => n.at > notificationsSeenAt).length;
  const markNotificationsRead = () => {
    const now = Date.now();
    setNotificationsSeenAt(now);
    try { localStorage.setItem('jangoo_notifications_seen_at', String(now)); } catch {}
  };

  // Analytics Calculation
  const adminStats = useMemo(() => {
    // Real numbers only (previously inflated with hard-coded constants).
    const validOrders = orders.filter(o => o.status !== 'cancelled');
    const totalRev = validOrders.reduce((sum, o) => sum + o.total, 0);
    const activeBr = branches.filter(b => b.status === 'active').length;
    const pendingBr = branches.filter(b => b.status === 'pending').length;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayRev = validOrders
      .filter(o => {
        const created = Number((o as any).createdAt);
        return created ? created >= startOfToday.getTime() : (o.date.includes('Bugun') || o.date === 'Hozir');
      })
      .reduce((sum, o) => sum + o.total, 0);

    return {
      totalRevenue: totalRev,
      totalOrdersCount: orders.length,
      activeBranchesCount: activeBr,
      pendingBranchesCount: pendingBr,
      totalCustomersCount: customers.length,
      todayRevenue: todayRev,
      averageCheck: validOrders.length ? Math.round(totalRev / validOrders.length) : 0
    };
  }, [orders, branches, customers]);

  const restaurantStats = useMemo(() => {
    // Cancelled orders are not sales
    const branchOrders = orders.filter(o => (o.branchId === activeBranchId || !o.branchId) && o.status !== 'cancelled');
    const active = branchOrders.filter(o => o.status !== 'completed');
    const cooking = branchOrders.filter(o => o.status === 'cooking');
    const rev = branchOrders.reduce((sum, o) => sum + o.total, 0);

    return {
      branchRevenue: rev,
      branchOrdersCount: branchOrders.length,
      activeOrdersCount: active.length,
      cookingOrdersCount: cooking.length,
    };
  }, [orders, activeBranchId, currentBranch]);

  // Kitchen day numbers come from the server (completed today in this branch), not from the 200 loaded orders
  const [branchDayStats, setBranchDayStats] = useState<{ todayCount: number; todayRevenue: number; todayCash: number } | null>(null);
  const completedLoaded = orders.filter(o => o.status === 'completed').length;
  useEffect(() => {
    if (currentRole !== 'restaurant' || !getStaffToken()) {
      setBranchDayStats(null);
      return;
    }
    let off = false;
    const load = async () => {
      const q = isAdminLoggedIn ? `?branchId=${encodeURIComponent(activeBranchId)}` : '';
      const r = await staffRequest<any>(`/api/restaurant/stats${q}`);
      if (off) return;
      if (r.ok && r.data && typeof r.data.todayCount === 'number') {
        setBranchDayStats({ todayCount: r.data.todayCount, todayRevenue: Number(r.data.todayRevenue) || 0, todayCash: Number(r.data.todayCash) || 0 });
      } else {
        setBranchDayStats(null);
      }
    };
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [currentRole, isAdminLoggedIn, activeBranchId, completedLoaded]);

  // Courier State
  const [courierIsOnline, setCourierIsOnline] = useState<boolean>(true);
  // Real numbers from the server (Asia/Tashkent day, payout frozen per order); null until known
  const [courierStatsData, setCourierStatsData] = useState<{ todayEarnings: number; todayDeliveriesCount: number } | null>(null);

  const refreshCourierStats = async () => {
    if (!getStaffToken()) return;
    const r = await staffRequest<any>('/api/courier/stats');
    if (r.ok && r.data && typeof r.data.todayCount === 'number') {
      setCourierStatsData({ todayEarnings: Number(r.data.todayEarnings) || 0, todayDeliveriesCount: r.data.todayCount });
    }
  };

  useEffect(() => {
    if (currentRole !== 'courier') {
      setCourierStatsData(null);
      return;
    }
    void refreshCourierStats();
    const t = setInterval(() => void refreshCourierStats(), 60_000);
    return () => clearInterval(t);
  }, [currentRole]);

  const acceptOrderAsCourier = async (orderId: string, opts?: StaffActionOpts): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await patchStaffOrder(orderId, { status: 'delivering' }, opts);
    if (r.ok) {
      setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, status: 'delivering' } : o)));
      refreshOrdersNow();
    }
    return r;
  };

  const deliverOrderAsCourier = async (orderId: string, code?: string, opts?: StaffActionOpts): Promise<ActionResult> => {
    hapticImpact('heavy');
    const r = await patchStaffOrder(orderId, { status: 'completed', ...(code ? { deliveryCode: code } : {}) }, opts);
    if (r.ok) {
      setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, status: 'completed' } : o)));
      void refreshCourierStats();
      refreshOrdersNow();
    }
    return r;
  };

  const courierStats = courierStatsData;

  // Real totals of the orders loaded so far (no estimates, no made-up margins)
  const profitForecast = useMemo<ProfitForecast>(() => {
    const valid = orders.filter(o => o.status !== 'cancelled');
    const totalGmv = valid.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const commissionRate = appSettings.platformCommissionRate || 0;
    const commissionIncome = Math.round(totalGmv * (commissionRate / 100));
    const deliveryIncome = valid.filter(o => o.deliveryType === 'delivery').reduce((sum, o) => sum + (Number(o.deliveryFee) || 0), 0);

    const delivered = orders.filter(o => o.status === 'completed' && o.deliveryType === 'delivery');
    const defaultPayout = appSettings.courierPayoutPerOrder || 0;
    const totalEarningsPool = delivered.reduce((sum, o) => sum + (typeof o.courierPayout === 'number' ? o.courierPayout : defaultPayout), 0);
    const activeCouriersCount = staffAccounts.filter(s => s.role === 'courier' && s.isActive).length;

    const sold = new Map<string, number>();
    for (const o of valid) {
      for (const item of o.items || []) {
        const title = item.product?.titleUz;
        if (title) sold.set(title, (sold.get(title) || 0) + (Number(item.quantity) || 1));
      }
    }
    const topDishName = [...sold.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

    return {
      projectedGmv: totalGmv,
      platformProfit: {
        commissionRate,
        commissionIncome,
        deliveryIncome,
        operatingCosts: 0,
        netProfit: commissionIncome,
        growthRate: 0
      },
      restaurantForecast: {
        projectedRevenue: totalGmv - commissionIncome,
        foodCostMargin: 0,
        laborMargin: 0,
        netKitchenProfit: totalGmv - commissionIncome,
        topDishName
      },
      courierForecast: {
        totalDeliveries: delivered.length,
        averagePayoutPerOrder: delivered.length ? Math.round(totalEarningsPool / delivered.length) : defaultPayout,
        totalEarningsPool,
        avgCourierMonthlyPayout: Math.round(totalEarningsPool / Math.max(1, activeCouriersCount)),
        activeCouriersCount
      }
    };
  }, [orders, appSettings, staffAccounts]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        theme,
        setTheme,
        toggleTheme,
        currentRole,
        setCurrentRole,
        isAdminLoggedIn,
        isLiveEditMode,
        setIsLiveEditMode,
        authenticatedStaff,
        loginAdmin,
        loginStaff,
        logoutToCustomer,
        isStaffLoginModalOpen,
        setIsStaffLoginModalOpen,
        staffLoginTargetRole,
        setStaffLoginTargetRole,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        staffAccounts,
        addStaffAccount,
        updateStaffAccount,
        deleteStaffAccount,
        toggleStaffAccountStatus,
        activeTab,
        setActiveTab,
        selectedCategory,
        setSelectedCategory,
        cart,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        cartCount,
        cartSubtotal,
        discountAmount,
        deliveryFee,
        cartTotal,
        deliveryType,
        setDeliveryType,
        selectedAddress,
        setSelectedAddress,
        selectedCoords,
        setSelectedCoords,
        selectedBranch,
        setSelectedBranch,
        appliedPromo,
        applyPromoCode,
        removePromoCode,
        products,
        toggleProductStock,
        updateProductPrice,
        updateProduct,
        addProduct,
        deleteProduct,
        banners,
        updateBanner,
        addBanner,
        deleteBanner,
        stories,
        updateStory,
        addStory,
        deleteStory,
        appSettings,
        refreshShopState,
        updateAppSettings,
        branches,
        activeBranchId,
        setActiveBranchId,
        currentBranch,
        approveBranch,
        blockBranch,
        addBranch,
        updateBranch,
        deleteBranch,
        customers,
        toggleCustomerBlock,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        bonusCustomerCoins,
        orders,
        createOrder,
        isPlacingOrder,
        activeOrderId,
        openOrderStatus,
        closeOrderStatus,
        activeOrders,
        ordersSynced,
        ordersOffline,
        ordersSyncError,
        lastSyncAt,
        refreshOrders: () => syncOrdersRef.current?.(),
        notifications,
        unreadNotificationsCount,
        markNotificationsRead,
        updateOrderStatus,
        isUserAuthenticated,
        currentUserToken,
        isAuthModalOpen,
        isAuthResolving,
        setIsAuthModalOpen,
        sendOtp,
        verifyOtp,
        logoutUser,
        isPaymentModalOpen,
        setIsPaymentModalOpen,
        activeOrderForPayment,
        setActiveOrderForPayment,
        getCheckoutUrl,
        initiateCardPayment,
        verifyCardPayment,
        processGPayPayment,
        processDirectPayment,
        user,
        activeStory,
        setActiveStory,
        activeProductModal,
        setActiveProductModal,
        isAddressModalOpen,
        setIsAddressModalOpen,
        isSearchOpen,
        setIsSearchOpen,
        isNotificationsOpen,
        setIsNotificationsOpen,
        adminStats,
        restaurantStats,
        branchDayStats,
        courierIsOnline,
        setCourierIsOnline,
        courierStats,
        acceptOrderAsCourier,
        deliverOrderAsCourier,
        promoCodes,
        addPromoCode,
        deletePromoCode,
        togglePromoCodeStatus,
        generatePromoCode,
        auditLogs,
        logAction,
        profitForecast,
        adminUpdateOrder,
        cancelOrder,
        cancelMyOrder,
        resetStaffPassword,
        favoriteProductIds,
        favoriteBranchIds,
        toggleFavoriteProduct,
        toggleFavoriteBranch,
        isFavoritesOpen,
        setIsFavoritesOpen,
        advancedFilter,
        setAdvancedFilter,
        isFilterModalOpen,
        setIsFilterModalOpen,
        activeBranchModal,
        setActiveBranchModal,
        isOnboardingOpen,
        setIsOnboardingOpen,
        addSavedAddress,
        deleteSavedAddress,
        setDefaultAddress,
        rateOrder,
        reportNotReceived,
        clearOrderHistory
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
