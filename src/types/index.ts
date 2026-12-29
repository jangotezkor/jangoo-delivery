export type Language = 'uz' | 'ru';
export type Theme = 'light' | 'dark';

export type AppRole = 'customer' | 'restaurant' | 'courier' | 'admin';

export type CategoryId = string;

export interface Category {
  id: string;
  nameUz: string;
  nameRu: string;
  icon: string;
  badge?: string;
}

export interface StaffAccount {
  id: string;
  role: 'restaurant' | 'courier';
  login: string;
  pass: string;
  name: string;
  phone?: string;
  branchId?: string;
  branchName?: string;
  createdAt: string;
  isActive: boolean;
  status?: 'active' | 'blocked';
}

export interface ProductAddon {
  id: string;
  nameUz: string;
  nameRu: string;
  price: number;
}

export interface ProductSize {
  id: string;
  nameUz: string;
  nameRu: string;
  priceDelta: number;
}

export interface Product {
  id: string;
  categoryId: CategoryId;
  titleUz: string;
  titleRu: string;
  descriptionUz: string;
  descriptionRu: string;
  price: number;
  oldPrice?: number;
  image: string;
  badge?: 'new' | 'hit' | 'discount' | 'chizzi';
  badgeTextUz?: string;
  badgeTextRu?: string;
  sizes?: ProductSize[];
  addons?: ProductAddon[];
  calories?: number;
  weight?: string;
  inStock?: boolean;
  branchId?: string;
}

export interface CartItem {
  cartItemId: string; // unique based on product + selected sizes + addons
  product: Product;
  quantity: number;
  selectedSize?: ProductSize;
  selectedAddons: ProductAddon[];
  totalItemPrice: number;
  remarks?: string;
}

export interface StorySlide {
  id: string;
  titleUz: string;
  titleRu: string;
  subtitleUz: string;
  subtitleRu: string;
  image: string;
  actionTextUz?: string;
  actionTextRu?: string;
  productId?: string;
  /** Set on generated promo stories: the code the CTA applies. */
  promoCode?: string;
}

export interface Story {
  id: string;
  titleUz: string;
  titleRu: string;
  thumbnail: string;
  slides: StorySlide[];
  isViewed?: boolean;
}

export interface PromoBanner {
  id: string;
  titleUz: string;
  titleRu: string;
  subtitleUz: string;
  subtitleRu: string;
  image: string;
  badgeUz: string;
  badgeRu: string;
  tagColor: string;
  buttonTextUz: string;
  buttonTextRu: string;
  targetCategoryId?: CategoryId;
}

export type OrderStatus = 'received' | 'cooking' | 'ready' | 'delivering' | 'completed' | 'cancelled';

export type PaymentMethod = 'gpay' | 'click' | 'payme' | 'paynet' | 'card' | 'cash';

export interface UserAuthSession {
  id: string;
  phone: string;
  name: string;
  coins: number;
  token: string;
  isNew?: boolean;
}

export interface PaymentInitiateResult {
  success: boolean;
  paymentId?: string;
  provider?: PaymentMethod;
  checkoutUrl?: string;
  deepLink?: string;
  cardType?: string;
  maskedCard?: string;
  demoSmsCode?: string;
  error?: string;
}

export interface Order {
  id: string;
  date: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  status: OrderStatus;
  deliveryType: 'delivery' | 'pickup';
  address: string;
  paymentMethod: PaymentMethod;
  phone: string;
  customerName?: string;
  customerPhone?: string;
  branchId?: string;
  eta: string;
  note?: string;
  cancelledBy?: 'customer' | 'restaurant' | 'courier' | 'admin';
  cancelReason?: string;
  courierId?: string;
  courierName?: string;
  courierPhone?: string;
  /** Frozen courier earning for this order (staff only). */
  courierPayout?: number;
  /** Staff only: a paid payment row exists for this order. */
  isPaid?: boolean;
  /** Server-saved rating (owner and admin only). */
  rating?: { foodStars: number; courierStars: number | null; comment: string | null };
  /** Owner only: this completed order has a courier that can be rated. */
  canRateCourier?: boolean;
  /** Owner only: 4 digits to tell the courier, present while the order is on the way. */
  deliveryCode?: string | null;
  /** Owner only: closed without the code, so "not received" can still be reported. */
  canReportNotReceived?: boolean;
  /** Owner and admin: when the customer reported that nothing arrived. */
  notReceivedAt?: number | null;
  /** Admin only. */
  courierTakenAt?: number | null;
  deliveryConfirmedBy?: 'code' | 'admin' | null;
  /** Admin only: too many wrong codes, only an admin can complete the order. */
  codeLocked?: boolean;
  isDelayed?: boolean;
  /** Server time the order was created (ms). */
  createdAt?: number;
  /** Client time the order was placed (ms): the cancel window is measured from it. */
  placedAt?: number;
  lat?: number | null;
  lng?: number | null;
  statusTimes?: Partial<Record<OrderStatus, number>>;
}

export type FilterSortBy = 'default' | 'fast_delivery' | 'near_you' | 'trending' | 'popular';

export interface AdvancedFilterState {
  categories: string[];
  sortBy: FilterSortBy;
}

export type BranchStatus = 'active' | 'pending' | 'blocked';

export interface Branch {
  id: string;
  nameUz: string;
  nameRu: string;
  addressUz: string;
  addressRu: string;
  distance: string;
  workHours: string;
  isOpen: boolean;
  status: BranchStatus;
  phone: string;
  managerName: string;
  totalRevenue: number;
  totalOrders: number;
  rating: number;
  lat?: number;
  lng?: number;
}

export interface PromoCode {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxUses?: number;
  usedCount: number;
  isActive: boolean;
  expiryDate?: string;
  descriptionUz?: string;
  oncePerUser?: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  role: 'customer' | 'restaurant' | 'courier' | 'admin' | 'system';
  actorName: string;
  action: string;
  details: string;
  level?: 'info' | 'success' | 'warning' | 'alert';
}

export interface ProfitForecast {
  projectedGmv: number;
  platformProfit: {
    commissionRate: number;
    commissionIncome: number;
    deliveryIncome: number;
    operatingCosts: number;
    netProfit: number;
    growthRate: number;
  };
  restaurantForecast: {
    projectedRevenue: number;
    foodCostMargin: number;
    laborMargin: number;
    netKitchenProfit: number;
    topDishName: string;
  };
  courierForecast: {
    totalDeliveries: number;
    averagePayoutPerOrder: number;
    totalEarningsPool: number;
    avgCourierMonthlyPayout: number;
    activeCouriersCount: number;
  };
}

export interface AppSettings {
  brandName: string;
  brandSubName: string;
  deliveryNoticeUz: string;
  deliveryNoticeRu: string;
  phone: string;
  defaultDeliveryFee: number;
  freeDeliveryThreshold: number;
  cashbackPercent: number;
  platformCommissionRate: number;
  courierPayoutPerOrder: number;
  estimatedDeliveryMinutes: number;
  maintenanceMode: boolean;
  telegramNotificationsEnabled: boolean;
  accentColor?: string;
  fontFamily?: string;
  fontSize?: 'normal' | 'large' | 'compact';
  supportPhone?: string;
  supportTelegram?: string;
  supportAddressUz?: string;
  supportAddressRu?: string;
  supportWorkingHours?: string;
  welcomeTitleUz?: string;
  welcomeTitleRu?: string;
  welcomeSubtitleUz?: string;
  welcomeSubtitleRu?: string;
  restaurantSloganUz?: string;
  restaurantSloganRu?: string;
  /** Filled by GET /api/settings: methods that really work right now (always includes cash). */
  availablePaymentMethods?: string[];
  /** Filled by GET /api/settings: cashback / J-Coins switch. */
  loyaltyEnabled?: boolean;
}

export interface UserProfile {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  phone: string;
  coins: number;
  cashbackPercent: number;
  role: AppRole;
  isBlocked?: boolean;
  totalSpent?: number;
  ordersCount?: number;
  registeredAt?: string;
  branchId?: string; // If role is restaurant
  savedAddresses: {
    id: string;
    title: string;
    address: string;
    entrance?: string;
    floor?: string;
    apartment?: string;
    intercom?: string;
    landmark?: string;
    courierNote?: string;
    isDefault?: boolean;
    lat?: number;
    lng?: number;
  }[];
}
