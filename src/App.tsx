import React, { useEffect, useState } from 'react';
import { useBackLayer } from './hooks/useBackStack';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DesktopContainer } from './components/DesktopContainer';
import { Header } from './components/Header';
import { BottomNavigation } from './components/BottomNavigation';
import { FloatingCartBar } from './components/FloatingCartBar';
import { MenuTab } from './components/tabs/MenuTab';
import { ProductDetailModal } from './components/ProductDetailModal';
import { OnboardingModal } from './components/OnboardingModal';

// Code splitting: the menu (first screen) is in the main bundle; other tabs and modals
// are separate chunks, fetched in the background after the first paint (see prefetch below)
// so opening them stays instant. The map library (Leaflet) is only in those chunks.
const loadCartTab = () => import('./components/tabs/CartTab');
const loadOrdersTab = () => import('./components/tabs/OrdersTab');
const loadKitchensTab = () => import('./components/tabs/KitchensTab');
const loadOrderStatusPage = () => import('./components/orders/OrderStatusPage');
const loadProfileTab = () => import('./components/tabs/ProfileTab');
const loadAddressModal = () => import('./components/AddressSelectorModal');
const loadPaymentModal = () => import('./components/payment/PaymentModal');
const loadUserAuthModal = () => import('./components/auth/UserAuthModal');
const loadStaffLoginModal = () => import('./components/auth/StaffLoginModal');
const loadStoryViewerModal = () => import('./components/StoryViewerModal');
const loadSearchModal = () => import('./components/SearchModal');
const loadNotificationsModal = () => import('./components/NotificationsModal');
const loadFilterModal = () => import('./components/FilterModal');
const loadFavoritesModal = () => import('./components/FavoritesModal');
const loadRestaurantDetailModal = () => import('./components/RestaurantDetailModal');

const CartTab = React.lazy(() => loadCartTab().then(m => ({ default: m.CartTab })));
const OrdersTab = React.lazy(() => loadOrdersTab().then(m => ({ default: m.OrdersTab })));
const KitchensTab = React.lazy(() => loadKitchensTab().then(m => ({ default: m.KitchensTab })));
const OrderStatusPage = React.lazy(() => loadOrderStatusPage().then(m => ({ default: m.OrderStatusPage })));
const ProfileTab = React.lazy(() => loadProfileTab().then(m => ({ default: m.ProfileTab })));
const AddressSelectorModal = React.lazy(() => loadAddressModal().then(m => ({ default: m.AddressSelectorModal })));
const PaymentModal = React.lazy(() => loadPaymentModal().then(m => ({ default: m.PaymentModal })));
const UserAuthModal = React.lazy(() => loadUserAuthModal().then(m => ({ default: m.UserAuthModal })));
const StaffLoginModal = React.lazy(() => loadStaffLoginModal().then(m => ({ default: m.StaffLoginModal })));
const StoryViewerModal = React.lazy(() => loadStoryViewerModal().then(m => ({ default: m.StoryViewerModal })));
const SearchModal = React.lazy(() => loadSearchModal().then(m => ({ default: m.SearchModal })));
const NotificationsModal = React.lazy(() => loadNotificationsModal().then(m => ({ default: m.NotificationsModal })));
const FilterModal = React.lazy(() => loadFilterModal().then(m => ({ default: m.FilterModal })));
const FavoritesModal = React.lazy(() => loadFavoritesModal().then(m => ({ default: m.FavoritesModal })));
const RestaurantDetailModal = React.lazy(() => loadRestaurantDetailModal().then(m => ({ default: m.RestaurantDetailModal })));

const CUSTOMER_CHUNKS = [
  loadCartTab, loadOrdersTab, loadProfileTab, loadKitchensTab, loadOrderStatusPage, loadAddressModal, loadUserAuthModal,
  loadPaymentModal, loadStoryViewerModal, loadSearchModal, loadNotificationsModal, loadFilterModal,
  loadFavoritesModal, loadRestaurantDetailModal, loadStaffLoginModal,
];

/** Fetch the customer chunks once the first screen is shown and the main thread is idle. */
function usePrefetchCustomerChunks(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const run = () => CUSTOMER_CHUNKS.forEach(load => load().catch(() => {}));
    if (typeof w.requestIdleCallback === 'function') {
      const t = setTimeout(() => w.requestIdleCallback!(run, { timeout: 3000 }), 800);
      return () => clearTimeout(t);
    }
    const t = setTimeout(run, 1500);
    return () => clearTimeout(t);
  }, [enabled]);
}

/** True from the first time `open` is true; the modal then stays mounted, as before. */
function useOpenedOnce(open: boolean): boolean {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return opened || open;
}

const TabLoader: React.FC = () => (
  <div className="flex justify-center py-16">
    <div className="w-8 h-8 border-3 border-brand-500 border-t-transparent rounded-full animate-spin" />
  </div>
);

/** Lazy modals: each is mounted the first time it is opened, then behaves exactly as before. */
const LazyModals: React.FC = () => {
  const app = useApp();
  const staffLogin = useOpenedOnce(app.isStaffLoginModalOpen);
  const userAuth = useOpenedOnce(app.isAuthModalOpen);
  const payment = useOpenedOnce(app.isPaymentModalOpen);
  const story = useOpenedOnce(Boolean(app.activeStory));
  const address = useOpenedOnce(app.isAddressModalOpen);
  const search = useOpenedOnce(app.isSearchOpen);
  const notifications = useOpenedOnce(app.isNotificationsOpen);
  const filter = useOpenedOnce(app.isFilterModalOpen);
  const favorites = useOpenedOnce(app.isFavoritesOpen);
  const branch = useOpenedOnce(Boolean(app.activeBranchModal));
  const orderStatus = useOpenedOnce(Boolean(app.activeOrderId));
  return (
    <>
      {/* First, so auth / payment / story modals opened from it stack above (same z-index) */}
      {orderStatus && <React.Suspense fallback={null}><OrderStatusPage /></React.Suspense>}
      {staffLogin && <React.Suspense fallback={null}><StaffLoginModal /></React.Suspense>}
      {userAuth && <React.Suspense fallback={null}><UserAuthModal /></React.Suspense>}
      {payment && <React.Suspense fallback={null}><PaymentModal /></React.Suspense>}
      {story && <React.Suspense fallback={null}><StoryViewerModal /></React.Suspense>}
      {address && <React.Suspense fallback={null}><AddressSelectorModal /></React.Suspense>}
      {search && <React.Suspense fallback={null}><SearchModal /></React.Suspense>}
      {notifications && <React.Suspense fallback={null}><NotificationsModal /></React.Suspense>}
      {filter && <React.Suspense fallback={null}><FilterModal /></React.Suspense>}
      {favorites && <React.Suspense fallback={null}><FavoritesModal /></React.Suspense>}
      {branch && <React.Suspense fallback={null}><RestaurantDetailModal /></React.Suspense>}
      {/* Rendered after the branch page and search so a dish opened from them sits on top (same z-index) */}
      <ProductDetailModal />
      <OnboardingModal />
    </>
  );
};

// Code Splitting (React.lazy) - Heavy Admin, Restaurant, and Courier portals are loaded on-demand
const RestaurantPortal = React.lazy(() => import('./components/restaurant/RestaurantPortal').then(m => ({ default: m.RestaurantPortal })));
const CourierPortal = React.lazy(() => import('./components/courier/CourierPortal').then(m => ({ default: m.CourierPortal })));
const AdminPortal = React.lazy(() => import('./components/admin/AdminPortal').then(m => ({ default: m.AdminPortal })));
const LiveVisualEditor = React.lazy(() => import('./components/admin/LiveVisualEditor').then(m => ({ default: m.LiveVisualEditor })));

const PortalLoader: React.FC = () => (
  <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
    <div className="w-9 h-9 border-3 border-brand-500 border-t-transparent rounded-full animate-spin" />
    <span className="text-xs font-bold text-gray-500 dark:text-app-muted">JanGO yuklanmoqda...</span>
  </div>
);

const AppContent: React.FC = () => {
  const { activeTab, setActiveTab, currentRole, isAdminLoggedIn, appSettings, lang } = useApp();
  usePrefetchCustomerChunks(currentRole === 'customer');
  // Back from any other tab returns to the menu (registered first, so open modals close before it)
  useBackLayer(currentRole === 'customer' && activeTab !== 'menu', () => setActiveTab('menu'), 0);

  return (
    <DesktopContainer>
      <React.Suspense fallback={<PortalLoader />}>
        {/* 1. SUPER ADMIN PORTAL */}
        {currentRole === 'admin' && (
          <AdminPortal />
        )}

        {/* 2. RESTAURANT BRANCH PORTAL (Oshpaz / KDS) */}
        {currentRole === 'restaurant' && (
          <RestaurantPortal />
        )}

        {/* 3. COURIER PORTAL (Kuryer Haydovchi) */}
        {currentRole === 'courier' && (
          <CourierPortal />
        )}
      </React.Suspense>

      {/* 4. CUSTOMER PORTAL (EVOS style JanGO delivery) */}
      {currentRole === 'customer' && (
        <>
          {/* Top Header with Brand, Search, Lang, Notifications, Address */}
          <Header />

          {appSettings.maintenanceMode && (
            <div role="status" className="mx-4 mt-3 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs font-semibold text-amber-900 dark:text-amber-200">
              {lang === 'ru' ? 'Идут технические работы. Заказы пока не принимаются.' : "Texnik ishlar ketmoqda. Hozircha buyurtma qabul qilinmaydi."}
            </div>
          )}

          {/* Main Tab Views */}
          <main className="flex-1 pb-[env(safe-area-inset-bottom)] bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text transition-colors">
            {activeTab === 'menu' && <MenuTab />}
            <React.Suspense fallback={<TabLoader />}>
              {activeTab === 'orders' && <OrdersTab />}
              {activeTab === 'cart' && <CartTab />}
              {activeTab === 'kitchens' && <KitchensTab />}
              {activeTab === 'profile' && <ProfileTab />}
            </React.Suspense>
          </main>

          {/* Floating Cart Indicator when on menu */}
          <FloatingCartBar />

          {/* Fixed Bottom Navigation */}
          <BottomNavigation />

          {/* Live Visual Editor: loaded only for a signed-in admin, never for customers */}
          {isAdminLoggedIn && (
            <React.Suspense fallback={null}>
              <LiveVisualEditor />
            </React.Suspense>
          )}
        </>
      )}

      {/* Global Interactive Modals */}
      <LazyModals />
    </DesktopContainer>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
