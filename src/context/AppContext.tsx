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
import { cancelMsLeft, isActiveOrder } from '../utils/orderRules';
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

export type PlaceOrderResult = { ok: true; order: Order } | { ok: false; error: string; busy?: boolean };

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
  loginAdmin: (login: string, pass: string) => Promise<boolean> | boolean;
  loginStaff: (login: string, pass: string) => Promise<{ success: boolean; role?: 'restaurant' | 'courier'; error?: string }>;
  logoutToCustomer: () => void;
  isStaffLoginModalOpen: boolean;
  setIsStaffLoginModalOpen: (open: boolean) => void;
  staffLoginTargetRole: AppRole | null;
  setStaffLoginTargetRole: (role: AppRole | null) => void;

  // Categories (Editable by Admin)
  categories: Category[];
  addCategory: (cat: Category) => void;
  updateCategory: (cat: Category) => void;
  deleteCategory: (catId: string) => void;

  // Staff Accounts (Generated & managed by Admin)
  staffAccounts: StaffAccount[];
  addStaffAccount: (acc: Omit<StaffAccount, 'id' | 'createdAt'>) => StaffAccount;
  updateStaffAccount: (acc: StaffAccount) => void;
  deleteStaffAccount: (id: string) => void;
  toggleStaffAccountStatus: (id: string) => void;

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
  toggleProductStock: (productId: string) => void;
  updateProductPrice: (productId: string, newPrice: number) => void;
  updateProduct: (updated: Product) => void;
  addProduct: (newProd: Product) => void;
  deleteProduct: (productId: string) => void;

  // Hero Banners (editable by Admin)
  banners: PromoBanner[];
  updateBanner: (banner: PromoBanner) => void;
  addBanner: (banner: PromoBanner) => void;
  deleteBanner: (bannerId: string) => void;

  // Stories (editable by Admin)
  stories: Story[];
  updateStory: (story: Story) => void;
  addStory: (story: Story) => void;
  deleteStory: (storyId: string) => void;

  // App Settings (editable by Admin)
  appSettings: AppSettings;
  updateAppSettings: (settings: Partial<AppSettings>) => void;

  // Branches (editable by Admin & Restaurant)
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  currentBranch: Branch;
  approveBranch: (branchId: string) => void;
  blockBranch: (branchId: string) => void;
  addBranch: (branch: Partial<Branch>) => void;
  updateBranch: (branch: Branch) => void;
  deleteBranch: (branchId: string) => void;

  // Customers (managed by Admin)
  customers: CustomerData[];
  toggleCustomerBlock: (customerId: number | string) => void;
  addCustomer: (cust: Omit<CustomerData, 'id' | 'registeredAt'>) => void;
  updateCustomer: (cust: CustomerData) => void;
  deleteCustomer: (customerId: number | string) => void;
  bonusCustomerCoins: (customerId: number | string, bonusCoins: number) => void;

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
  /** Ask for an orders sync now (e.g. "Retry" on the status page). */
  refreshOrders: () => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;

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
    rating: number;
  };

  // Courier capabilities
  courierIsOnline: boolean;
  setCourierIsOnline: (online: boolean) => void;
  courierStats: {
    todayEarnings: number;
    todayDeliveriesCount: number;
    rating: number;
    totalDeliveries: number;
  };
  acceptOrderAsCourier: (orderId: string) => void;
  deliverOrderAsCourier: (orderId: string) => void;

  // Promos CMS & Generator
  promoCodes: PromoCode[];
  addPromoCode: (promo: PromoCode) => void;
  deletePromoCode: (id: string) => void;
  togglePromoCodeStatus: (id: string) => void;
  generatePromoCode: (type: 'percentage' | 'fixed', value: number, customPrefix?: string) => PromoCode;

  // Audit Logs (All actions across Customer, Restaurant, Courier, and Admin)
  auditLogs: AuditLog[];
  logAction: (role: AuditLog['role'], actorName: string, action: string, details: string, level?: AuditLog['level']) => void;
  clearAuditLogs: () => void;

  // Profit Forecast
  profitForecast: ProfitForecast;

  // Order management
  adminUpdateOrder: (orderId: string, updates: Partial<Order>) => void;
  cancelOrder: (orderId: string, reason?: string, cancelledBy?: 'customer' | 'restaurant' | 'courier' | 'admin') => { success: boolean; error?: string };
  cancelMyOrder: (orderId: string, reason?: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  deleteOrder: (orderId: string) => void;

  // Staff password management
  resetStaffPassword: (id: string, customPass?: string) => string;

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

  rateOrder: (orderId: string, rating: number, comment?: string) => void;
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
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setCategories(data);
        }
      })
      .catch(() => {});

    // 2. Fetch products from D1
    fetch('/api/products')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setProducts(data);
        }
      })
      .catch(() => {});

    // 4. Fetch branches from D1
    fetch('/api/branches')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          const clean = data.filter((b: any) => 
            b.id !== 'b-chil' && 
            b.id !== 'b-amir' && 
            b.id !== 'b-yunus' && 
            !b.nameUz?.includes('Chilonzor')
          );
          if (clean.length > 0) setBranches(clean);
        }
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
          setAppSettings(prev => ({ ...prev, ...data, phone: data.supportPhone || prev.phone }));
        }
      })
      .catch(() => {});

    // 8. Fetch banners from D1
    fetch('/api/banners')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setBanners(data);
        }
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
      .then(data => { if (Array.isArray(data) && data.length > 0) setAuditLogs(data); })
      .catch(() => {});
  }, [isAdminLoggedIn]);

  // Validate a stored staff session with the server on startup; drop it if expired.
  useEffect(() => {
    if (!getStaffToken()) return;
    fetch('/api/auth/session')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data || data.kind !== 'staff') {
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

  const addCategory = (cat: Category) => {
    hapticImpact('medium');
    setCategories(prev => [...prev, cat]);
    fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cat),
    }).catch(console.error);
  };

  const updateCategory = (cat: Category) => {
    hapticImpact('medium');
    setCategories(prev => prev.map(c => c.id === cat.id ? cat : c));
    fetch(`/api/categories/${cat.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cat),
    }).catch(console.error);
  };

  const deleteCategory = (catId: string) => {
    hapticImpact('heavy');
    setCategories(prev => prev.filter(c => c.id !== catId));
    fetch(`/api/categories/${catId}`, {
      method: 'DELETE',
    }).catch(console.error);
  };

  // Staff Accounts (loaded from the server for admins; passwords are never sent back)
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);

  useEffect(() => {
    // Older versions cached staff passwords in localStorage: remove them.
    try { localStorage.removeItem('jangoo_staff_accounts'); } catch {}
  }, []);

  const addStaffAccount = (acc: Omit<StaffAccount, 'id' | 'createdAt'>): StaffAccount => {
    hapticImpact('medium');
    const newStaff: StaffAccount = {
      ...acc,
      id: `staff-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setStaffAccounts(prev => [newStaff, ...prev]);
    fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newStaff),
    })
      .then(async r => {
        if (!r.ok) {
          const data = await r.json().catch(() => ({}));
          setStaffAccounts(prev => prev.filter(s => s.id !== newStaff.id));
          alert(data.error || "Xodimni saqlab bo'lmadi");
        }
      })
      .catch(console.error);
    return newStaff;
  };

  const updateStaffAccount = (updated: StaffAccount) => {
    hapticImpact('medium');
    setStaffAccounts(prev => prev.map(s => s.id === updated.id ? updated : s));
    fetch(`/api/staff/${encodeURIComponent(updated.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    })
      .then(async r => {
        if (!r.ok) {
          const data = await r.json().catch(() => ({}));
          alert(data.error || "Xodim ma'lumotlarini saqlab bo'lmadi");
        }
      })
      .catch(console.error);
  };

  const deleteStaffAccount = (id: string) => {
    hapticImpact('heavy');
    setStaffAccounts(prev => prev.filter(s => s.id !== id));
    fetch(`/api/staff/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).catch(console.error);
  };

  const toggleStaffAccountStatus = (id: string) => {
    hapticImpact('light');
    const current = staffAccounts.find(s => s.id === id);
    const nextActive = !(current?.isActive ?? true);
    setStaffAccounts(prev => prev.map(s => s.id === id ? { ...s, isActive: !s.isActive } : s));
    fetch(`/api/staff/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: nextActive }),
    }).catch(console.error);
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
        return { success: false, error: data.error || "Login yoki parol noto'g'ri!" };
      }
      setStaffToken(data.token);
      return { success: true, role: data.role, staff: data.staff };
    } catch {
      return { success: false, error: "Server bilan aloqa yo'q. Internetni tekshiring." };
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

  const loginAdmin = async (login: string, pass: string): Promise<boolean> => {
    const res = await staffLoginRequest(login, pass);
    if (!res.success) return false;
    if (res.role !== 'admin') {
      // Valid staff credentials but not an admin: do not keep the session.
      setStaffToken(null);
      return false;
    }
    applyStaffLogin('admin');
    return true;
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
  minOrderAmount: 25000,
  cashbackPercent: 5,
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
      return saved ? { ...DEFAULT_APP_SETTINGS, ...JSON.parse(saved) } : DEFAULT_APP_SETTINGS;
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
  const [activeBranchId, setActiveBranchId] = useState<string>('b-buv-markaz');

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
              setUser(prev => ({ ...prev, phone: '', coins: 0 }));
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
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'SMS kod yuborishda xatolik yuz berdi' };
      }
      return { 
        success: true, 
        demoCode: data.demoCode, 
        sentViaTelegram: data.sentViaTelegram 
      };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Tarmoq xatosi' };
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
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'Kod noto\'g\'ri' };
      }

      const receivedUser = data.user;
      applyUserSession(receivedUser);

      hapticImpact('heavy');
      return { success: true, user: receivedUser };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Tarmoq xatosi' };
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
    setUser(prev => ({ ...prev, phone: '', coins: 0 }));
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
      if (!getStaffToken()) localStorage.setItem('jangoo_my_orders', JSON.stringify(orders.slice(0, 30)));
      else localStorage.removeItem('jangoo_my_orders');
    } catch {}
  }, [orders]);


  // ---- Customer order tracking state ----
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [ordersSynced, setOrdersSynced] = useState(false);
  const [ordersOffline, setOrdersOffline] = useState(false);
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
          return;
        }
        errors = 0;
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
            if (isFullCustomerList && fromCustomerSession && sanitized.length < 50) {
              // Orders deleted on the server: drop local active ones that are missing (and not brand new)
              base = prev.filter(o => {
                if (byId.has(o.id) || !isActiveOrder(o)) return true;
                const age = o.createdAt ? serverNow() - o.createdAt : o.placedAt ? Date.now() - o.placedAt : Infinity;
                return age < 120_000;
              });
            }
            // Spread-merge: anonymous polls return status only, so keep the local address/phone
            const merged = base.map(o => (byId.has(o.id) ? { ...o, ...(byId.get(o.id) as Order) } : o));
            const known = new Set(base.map(o => o.id));
            return [...sanitized.filter(o => !known.has(o.id)), ...merged];
          });
        }
      } catch {
        // Aborted by cleanup: not a connection problem
        if (!stopped) {
          errors++;
          setOrdersOffline(true);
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
  const toggleProductStock = (productId: string) => {
    hapticImpact('light');
    const current = products.find(p => p.id === productId);
    const nextStock = !(current?.inStock ?? true);
    setProducts(prev => prev.map(p => 
      p.id === productId ? { ...p, inStock: nextStock } : p
    ));
    fetch(`/api/products/${productId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inStock: nextStock }),
    }).catch(console.error);
  };

  const updateProductPrice = (productId: string, newPrice: number) => {
    hapticImpact('medium');
    setProducts(prev => prev.map(p => 
      p.id === productId ? { ...p, price: newPrice } : p
    ));
    fetch(`/api/products/${productId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ price: newPrice }),
    }).catch(console.error);
  };

  const addProduct = (newProd: Product) => {
    hapticImpact('medium');
    setProducts(prev => [newProd, ...prev]);
    fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newProd),
    }).catch(console.error);
  };

  const deleteProduct = (productId: string) => {
    hapticImpact('heavy');
    setProducts(prev => prev.filter(p => p.id !== productId));
    fetch(`/api/products/${productId}`, {
      method: 'DELETE',
    }).catch(console.error);
  };

  const updateProduct = (updated: Product) => {
    hapticImpact('medium');
    setProducts(prev => prev.map(p => p.id === updated.id ? updated : p));
    fetch(`/api/products/${updated.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    }).catch(console.error);
  };

  const updateBanner = (updated: PromoBanner) => {
    hapticImpact('medium');
    setBanners(prev => prev.map(b => b.id === updated.id ? updated : b));
    fetch(`/api/banners/${updated.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated)
    }).catch(console.error);
  };

  const addBanner = (newBanner: PromoBanner) => {
    hapticImpact('medium');
    setBanners(prev => [newBanner, ...prev]);
    fetch('/api/banners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newBanner)
    }).catch(console.error);
  };

  const deleteBanner = (bannerId: string) => {
    hapticImpact('heavy');
    setBanners(prev => prev.filter(b => b.id !== bannerId));
    fetch(`/api/banners/${bannerId}`, {
      method: 'DELETE'
    }).catch(console.error);
  };

  const updateStory = (updated: Story) => {
    hapticImpact('medium');
    setStories(prev => prev.map(s => s.id === updated.id ? updated : s));
    fetch(`/api/stories/${updated.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated)
    }).catch(console.error);
  };

  const addStory = (newStory: Story) => {
    hapticImpact('medium');
    setStories(prev => [newStory, ...prev]);
    fetch('/api/stories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newStory)
    }).catch(console.error);
  };

  const deleteStory = (storyId: string) => {
    hapticImpact('heavy');
    setStories(prev => prev.filter(s => s.id !== storyId));
    fetch(`/api/stories/${storyId}`, {
      method: 'DELETE'
    }).catch(console.error);
  };

  const updateAppSettings = (settings: Partial<AppSettings>) => {
    hapticImpact('medium');
    setAppSettings(prev => {
      const merged = { ...prev, ...settings };
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(merged)
      }).catch(console.error);
      return merged;
    });
  };

  // Branch Access Management (Admin only)
  const approveBranch = (branchId: string) => {
    hapticImpact('medium');
    setBranches(prev => prev.map(b => 
      b.id === branchId ? { ...b, status: 'active', isOpen: true } : b
    ));
    fetch(`/api/branches/${branchId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'active', isOpen: true }),
    }).catch(console.error);
  };

  const blockBranch = (branchId: string) => {
    hapticImpact('heavy');
    setBranches(prev => prev.map(b => 
      b.id === branchId ? { ...b, status: 'blocked', isOpen: false } : b
    ));
    fetch(`/api/branches/${branchId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'blocked', isOpen: false }),
    }).catch(console.error);
  };


  const addBranch = (newBranchData: Partial<Branch>) => {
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
    setBranches(prev => [newBranch, ...prev]);
    fetch('/api/branches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newBranch),
    }).catch(console.error);
  };

  const updateBranch = (updated: Branch) => {
    hapticImpact('medium');
    setBranches(prev => prev.map(b => b.id === updated.id ? updated : b));
    fetch(`/api/branches/${updated.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    }).catch(console.error);
  };

  const deleteBranch = (branchId: string) => {
    hapticImpact('heavy');
    setBranches(prev => prev.filter(b => b.id !== branchId));
    fetch(`/api/branches/${branchId}`, {
      method: 'DELETE',
    }).catch(console.error);
  };

  // Customer Management (Admin only)
  const toggleCustomerBlock = (customerId: number | string) => {
    hapticImpact('light');
    const target = customers.find(c => c.id === customerId);
    const nextBlocked = !(target?.isBlocked ?? false);
    setCustomers(prev => prev.map(c => 
      c.id === customerId ? { ...c, isBlocked: nextBlocked } : c
    ));
    fetch(`/api/customers/${customerId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isBlocked: nextBlocked }),
    }).catch(console.error);
  };

  const addCustomer = (newCustData: Omit<CustomerData, 'id' | 'registeredAt'>) => {
    hapticImpact('medium');
    const custId = Date.now();
    const newCust: CustomerData = {
      ...newCustData,
      id: custId,
      registeredAt: new Date().toISOString().split('T')[0],
      totalSpent: newCustData.totalSpent || 0,
      ordersCount: newCustData.ordersCount || 0,
      coins: newCustData.coins !== undefined ? newCustData.coins : 10000,
      isBlocked: Boolean(newCustData.isBlocked),
    };
    setCustomers(prev => [newCust, ...prev]);
    fetch('/api/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newCust),
    }).catch(console.error);
  };

  const updateCustomer = (updated: CustomerData) => {
    hapticImpact('medium');
    setCustomers(prev => prev.map(c => c.id === updated.id ? updated : c));
    fetch(`/api/customers/${updated.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    }).catch(console.error);
  };

  const deleteCustomer = (customerId: number | string) => {
    hapticImpact('heavy');
    setCustomers(prev => prev.filter(c => c.id !== customerId));
    fetch(`/api/customers/${customerId}`, {
      method: 'DELETE',
    }).catch(console.error);
  };

  const bonusCustomerCoins = (customerId: number | string, bonusCoins: number) => {
    hapticImpact('medium');
    setCustomers(prev => prev.map(c => {
      if (c.id === customerId) {
        const nextCoins = (c.coins || 0) + bonusCoins;
        fetch(`/api/customers/${customerId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ coins: nextCoins }),
        }).catch(console.error);
        return { ...c, coins: nextCoins };
      }
      return c;
    }));
  };

  // Staff PATCH. On failure the optimistic local state is rolled back by a forced resync
  // (ETags cleared, otherwise the next poll gets a 304 and the fake state stays).
  const patchStaffOrder = async (orderId: string, body: unknown): Promise<boolean> => {
    const failed = async (res?: Response) => {
      let msg = '';
      if (res) {
        try { msg = String((await res.json())?.error || ''); } catch { /* not JSON */ }
      }
      etagsRef.current.clear();
      syncOrdersRef.current?.();
      showAppAlert(msg || (lang === 'uz' ? "Buyurtmani o'zgartirib bo'lmadi. Qayta urinib ko'ring." : 'Не удалось изменить заказ. Попробуйте ещё раз.'));
      return false;
    };
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) return await failed(res);
      return true;
    } catch (err) {
      console.error(err);
      return await failed();
    }
  };

  // Order Status update (Restaurant & Admin)
  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    hapticImpact('medium');
    setOrders(prev => prev.map(o => 
      o.id === orderId ? { ...o, status } : o
    ));
    void patchStaffOrder(orderId, { status });
  };

  const rateOrder = (orderId: string, rating: number, comment?: string) => {
    hapticNotification('success');
    setOrders(prev => prev.map(o =>
      o.id === orderId ? { ...o, customerRating: rating, customerReview: comment } : o
    ));
    logAction('customer', user.firstName || 'Mijoz', 'Buyurtma baholandi', `#${orderId} uchun ${rating}/5 yulduz qo'yildi${comment ? `: "${comment}"` : ''}`, 'success');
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

  const addPromoCode = (promo: PromoCode) => {
    hapticImpact('medium');
    setPromoCodes(prev => [promo, ...prev]);
    logAction('admin', 'Super Admin', 'Promokod qo\'shildi', `Yangi ${promo.code} promokodi yaratildi`, 'success');
    fetch('/api/promos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(promo),
    }).catch(console.error);
  };


  const deletePromoCode = (id: string) => {
    hapticImpact('heavy');
    const target = promoCodes.find(p => p.id === id);
    setPromoCodes(prev => prev.filter(p => p.id !== id));
    logAction('admin', 'Super Admin', 'Promokod o\'chirildi', `${target?.code || id} promokodi o'chirildi`, 'warning');
    fetch(`/api/promos/${id}`, {
      method: 'DELETE',
    }).catch(console.error);
  };

  const togglePromoCodeStatus = (id: string) => {
    hapticImpact('light');
    const target = promoCodes.find(p => p.id === id);
    const nextStatus = !(target?.isActive ?? true);
    setPromoCodes(prev => prev.map(p => p.id === id ? { ...p, isActive: nextStatus } : p));
    logAction('admin', 'Super Admin', 'Promokod holati o\'zgartirildi', `${target?.code || id} ${nextStatus ? 'faollashtirildi' : 'to\'xtatildi'}`, 'info');
    fetch(`/api/promos/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: nextStatus }),
    }).catch(console.error);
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
    addPromoCode(newPromo);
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

  const clearAuditLogs = () => {
    hapticImpact('heavy');
    setAuditLogs([]);
    fetch('/api/audit-logs', {
      method: 'DELETE'
    }).catch(console.error);
  };

  const adminUpdateOrder = (orderId: string, updates: Partial<Order>) => {
    hapticImpact('medium');
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...updates } : o));
    logAction('admin', 'Super Admin', 'Buyurtma tahrirlandi', `Buyurtma #${orderId} o'zgartirildi (${Object.keys(updates).join(', ')})`, 'warning');
    void patchStaffOrder(orderId, updates);
  };

  const deleteOrder = (orderId: string) => {
    hapticImpact('heavy');
    setOrders(prev => prev.filter(o => o.id !== orderId));
    logAction('admin', 'Super Admin', 'Buyurtma o\'chirildi', `Buyurtma #${orderId} butunlay o'chirildi`, 'alert');
    fetch(`/api/orders/${orderId}`, {
      method: 'DELETE',
    }).catch(console.error);
  };

  const cancelOrder = (
    orderId: string, 
    reason: string = 'Buyurtma bekor qilindi', 
    cancelledBy: 'customer' | 'restaurant' | 'courier' | 'admin' = 'admin'
  ): { success: boolean; error?: string } => {
    hapticImpact('heavy');
    const existing = orders.find(o => o.id === orderId);

    // Business rule: the customer can cancel only in the first 30 seconds, before the kitchen accepts.
    if (cancelledBy === 'customer') {
      if (existing && cancelMsLeft(existing, Date.now()) <= 0) {
        hapticImpact('heavy');
        return {
          success: false,
          error: "Bekor qilish vaqti tugadi yoki oshxona qabul qilgan. Oshxonaga qo'ng'iroq qiling.",
        };
      }
    }

    setOrders(prev => prev.map(o => 
      o.id === orderId ? { ...o, status: 'cancelled', cancelReason: reason, cancelledBy } : o
    ));

    const actorName = cancelledBy === 'customer' 
      ? (user.firstName || 'Mijoz') 
      : cancelledBy === 'restaurant' 
      ? (authenticatedStaff?.name || 'Oshxona') 
      : cancelledBy === 'courier' 
      ? (authenticatedStaff?.name || 'Kuryer') 
      : 'Super Admin';

    logAction(cancelledBy, actorName, 'Buyurtma bekor qilindi', `Buyurtma #${orderId} bekor qilindi (${actorName}). Sabab: ${reason}`, 'alert');

    fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'cancelled', cancelReason: reason, cancelledBy }),
    }).catch(console.error);

    hapticImpact('medium');
    return { success: true };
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

  const resetStaffPassword = (id: string, customPass?: string): string => {
    hapticImpact('heavy');
    const newPass = customPass || generateStaffPassword();
    setStaffAccounts(prev => prev.map(s => s.id === id ? { ...s, pass: newPass } : s));
    const target = staffAccounts.find(s => s.id === id);
    // Never write passwords into audit logs.
    logAction('admin', 'Super Admin', 'Xodim paroli yangilandi', `"${target?.name || id}" uchun yangi parol o'rnatildi`, 'warning');
    fetch(`/api/staff/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pass: newPass }),
    }).catch(console.error);
    return newPass;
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
          body: JSON.stringify({ ...draft, clientRequestId: attempt.key, promoCode: appliedPromo?.code, coinsUsed: coinsUsed || 0 }),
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
        return { ok: false, error: data.error || (lang === 'uz' ? "Buyurtmani yuborib bo'lmadi. Qayta urinib ko'ring." : 'Не удалось отправить заказ. Попробуйте ещё раз.') };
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
    const branchOrders = orders.filter(o => o.branchId === activeBranchId || !o.branchId);
    const active = branchOrders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');
    const cooking = branchOrders.filter(o => o.status === 'cooking');
    const rev = branchOrders.reduce((sum, o) => sum + o.total, 0) + (currentBranch?.totalRevenue || 0);

    return {
      branchRevenue: rev,
      branchOrdersCount: branchOrders.length + (currentBranch?.totalOrders || 0),
      activeOrdersCount: active.length,
      cookingOrdersCount: cooking.length,
      rating: currentBranch?.rating || 4.9
    };
  }, [orders, activeBranchId, currentBranch]);

  // Courier State
  const [courierIsOnline, setCourierIsOnline] = useState<boolean>(true);
  const [courierEarnings, setCourierEarnings] = useState<number>(135000);
  const [courierDeliveriesCount, setCourierDeliveriesCount] = useState<number>(9);

  const acceptOrderAsCourier = (orderId: string) => {
    hapticImpact('heavy');
    setOrders(prev => prev.map(o => 
      o.id === orderId ? { ...o, status: 'delivering', eta: '15-20 daqiqa' } : o
    ));
    void patchStaffOrder(orderId, { status: 'delivering' });
  };

  const deliverOrderAsCourier = (orderId: string) => {
    hapticImpact('heavy');
    setOrders(prev => prev.map(o => 
      o.id === orderId ? { ...o, status: 'completed', eta: 'Yetkazilgan' } : o
    ));
    void patchStaffOrder(orderId, { status: 'completed' }).then(ok => {
      if (!ok) return;
      setCourierEarnings(prev => prev + 15000); // 15 000 so'm per delivery
      setCourierDeliveriesCount(prev => prev + 1);
    });
  };

  const courierStats = useMemo(() => ({
    todayEarnings: courierEarnings,
    todayDeliveriesCount: courierDeliveriesCount,
    rating: 4.95,
    totalDeliveries: courierDeliveriesCount + 142
  }), [courierEarnings, courierDeliveriesCount]);

  const profitForecast = useMemo<ProfitForecast>(() => {
    const totalGmv = adminStats.totalRevenue || 148500000;
    const commissionRate = appSettings.platformCommissionRate || 15;
    const commissionIncome = Math.round(totalGmv * (commissionRate / 100));
    const deliveryIncome = orders.filter(o => o.deliveryType === 'delivery').length * (appSettings.defaultDeliveryFee || 15000);
    const operatingCosts = Math.round(commissionIncome * 0.28);
    const netPlatformProfit = commissionIncome + Math.round(deliveryIncome * 0.15) - operatingCosts;

    const restaurantProjected = Math.round(totalGmv * 0.85);
    const foodCostMargin = 34;
    const laborMargin = 16;
    const netKitchenProfit = Math.round(restaurantProjected * (1 - (foodCostMargin + laborMargin) / 100));

    const totalDeliveries = Math.max(orders.length, 120);
    const courierPayout = appSettings.courierPayoutPerOrder || 15000;
    const totalEarningsPool = totalDeliveries * courierPayout;
    const activeCouriersCount = staffAccounts.filter(s => s.role === 'courier' && s.isActive).length || 8;
    const avgCourierMonthly = Math.round((totalEarningsPool * 4) / Math.max(1, activeCouriersCount));

    return {
      projectedGmv: totalGmv,
      platformProfit: {
        commissionRate,
        commissionIncome,
        deliveryIncome,
        operatingCosts,
        netProfit: netPlatformProfit,
        growthRate: 24.8
      },
      restaurantForecast: {
        projectedRevenue: restaurantProjected,
        foodCostMargin,
        laborMargin,
        netKitchenProfit,
        topDishName: products[0]?.titleUz || 'Chizzi Lavash Standart'
      },
      courierForecast: {
        totalDeliveries,
        averagePayoutPerOrder: courierPayout,
        totalEarningsPool,
        avgCourierMonthlyPayout: avgCourierMonthly,
        activeCouriersCount
      }
    };
  }, [adminStats.totalRevenue, appSettings, orders, staffAccounts, products]);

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
        clearAuditLogs,
        profitForecast,
        adminUpdateOrder,
        cancelOrder,
        cancelMyOrder,
        deleteOrder,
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
        rateOrder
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
