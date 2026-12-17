import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DesktopContainer } from './components/DesktopContainer';
import { Header } from './components/Header';
import { BottomNavigation } from './components/BottomNavigation';
import { FloatingCartBar } from './components/FloatingCartBar';
import { MenuTab } from './components/tabs/MenuTab';
import { CartTab } from './components/tabs/CartTab';
import { OrdersTab } from './components/tabs/OrdersTab';
import { PromosTab } from './components/tabs/PromosTab';
import { ProfileTab } from './components/tabs/ProfileTab';
import { StoryViewerModal } from './components/StoryViewerModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { AddressSelectorModal } from './components/AddressSelectorModal';
import { SearchModal } from './components/SearchModal';
import { NotificationsModal } from './components/NotificationsModal';
import { FilterModal } from './components/FilterModal';
import { FavoritesModal } from './components/FavoritesModal';
import { RestaurantDetailModal } from './components/RestaurantDetailModal';
import { OnboardingModal } from './components/OnboardingModal';
import { StaffLoginModal } from './components/auth/StaffLoginModal';
import { UserAuthModal } from './components/auth/UserAuthModal';
import { PaymentModal } from './components/payment/PaymentModal';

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
  const { activeTab, currentRole, isAdminLoggedIn } = useApp();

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

          {/* Main Tab Views */}
          <main className="flex-1 pb-[env(safe-area-inset-bottom)] bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text transition-colors">
            {activeTab === 'menu' && <MenuTab />}
            {activeTab === 'orders' && <OrdersTab />}
            {activeTab === 'cart' && <CartTab />}
            {activeTab === 'promos' && <PromosTab />}
            {activeTab === 'profile' && <ProfileTab />}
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
      <StaffLoginModal />
      <UserAuthModal />
      <PaymentModal />
      <StoryViewerModal />
      <ProductDetailModal />
      <AddressSelectorModal />
      <SearchModal />
      <NotificationsModal />
      <FilterModal />
      <FavoritesModal />
      <RestaurantDetailModal />
      <OnboardingModal />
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
