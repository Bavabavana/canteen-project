import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ShoppingBag, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthView } from './components/AuthView';
import { CampusCravingsSection, CategoryCardsSection } from './components/CampusCravingsSection';
import { CartDrawer } from './components/CartDrawer';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { MenuSection } from './components/MenuSection';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar, type AppView } from './components/Navbar';
import { PickupTicketSection } from './components/PickupTicketSection';
import { PromoBannerSection } from './components/PromoBannerSection';
import { StudentDashboard } from './components/StudentDashboard';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider, useCart } from './context/CartContext';
import { api, apiUrl } from './lib/api';
import type { FoodCategory, MenuItem, User } from './types';

function SmartCanteenShell() {
  const { user, setupStatus } = useAuth();
  const { syncWithMenu, clearCart, toastMessage, dismissToast, setIsOpen: setCartOpen, totalItems } = useCart();
  const [prevUserId, setPrevUserId] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('home');
  const [menuCategory, setMenuCategory] = useState<'All' | FoodCategory>('All');
  const [authContextMessage, setAuthContextMessage] = useState<string | undefined>(undefined);
  const [authTargetView, setAuthTargetView] = useState<AppView>('orders');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register' | 'claim-admin'>('login');

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [orderSyncTick, setOrderSyncTick] = useState(0);

  const loadMenu = useCallback(async () => {
    setMenuError(null);
    try {
      const res = await api.getMenu();
      setMenu(res.items);
      syncWithMenu(res.items);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Unable to load menu right now.');
    } finally {
      setMenuLoading(false);
    }
  }, [syncWithMenu]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  // Real-time SSE connection for zero-refresh stock, orders & registered student updates
  useEffect(() => {
    const source = new EventSource(apiUrl('/api/events'));

    source.addEventListener('inventory:update', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as { items?: MenuItem[] };
        if (Array.isArray(data.items)) {
          setMenu(data.items);
          syncWithMenu(data.items);
          setMenuLoading(false);
        }
      } catch {
        // Ignore malformed event frame
      }
    });

    source.addEventListener('order:update', () => {
      setOrderSyncTick((prev) => prev + 1);
    });

    source.addEventListener('slots:update', () => {
      setOrderSyncTick((prev) => prev + 1);
    });

    source.addEventListener('user:update', () => {
      setOrderSyncTick((prev) => prev + 1);
    });

    return () => {
      source.close();
    };
  }, [syncWithMenu]);

  // Keep carts strictly scoped per signed-in user account
  useEffect(() => {
    const currentId = user?.id ?? null;
    if (prevUserId !== null && prevUserId !== currentId) {
      clearCart();
    }
    setPrevUserId(currentId);
  }, [user, prevUserId, clearCart]);

  const navigate = useCallback((view: AppView, category?: 'All' | FoodCategory) => {
    if (category) {
      setMenuCategory(category);
    } else if (view === 'menu') {
      setMenuCategory('All');
    }
    setActiveView(view);
    setAuthContextMessage(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const promptAuth = useCallback(
    (target: AppView, message?: string, mode: 'login' | 'register' | 'claim-admin' = 'login') => {
      setAuthTargetView(target);
      setAuthContextMessage(message);
      setAuthInitialMode(mode);
      setActiveView('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleAuthSuccess = (authedUser: User) => {
    if (authTargetView === 'admin' && authedUser.role === 'admin') {
      navigate('admin');
      return;
    }
    if (authedUser.role === 'admin' && authTargetView === 'home') {
      navigate('admin');
      return;
    }
    navigate(authTargetView === 'admin' ? 'orders' : authTargetView);
  };

  const isAdminWorkspace = activeView === 'admin' && user?.role === 'admin';

  if (isAdminWorkspace) {
    return (
      <AdminDashboard
        menu={menu}
        syncTick={orderSyncTick}
        onMenuRefresh={loadMenu}
        onGoHome={() => navigate('home')}
        onSignedOut={() => navigate('home')}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F3FF] text-[#1C1830] overflow-x-clip">
      <Navbar activeView={activeView} onNavigate={(view) => navigate(view)} />

      <main className="flex-1 animate-fade-rise" key={activeView}>
        {activeView === 'home' && (
          <>
            <HeroSection
              onBrowseMenu={() => navigate('menu', 'All')}
              onSignIn={() => promptAuth('orders', undefined, 'login')}
              onOpenDashboard={() =>
                navigate(user?.role === 'admin' ? 'admin' : 'orders')
              }
            />
            <CategoryCardsSection
              items={menu}
              onSelectCategory={(cat) => navigate('menu', cat)}
            />
            <CampusCravingsSection
              items={menu}
              loading={menuLoading}
              onSelectCategory={(cat) => navigate('menu', cat)}
            />
            <PromoBannerSection onOrderNow={() => navigate('menu', 'All')} />
            <HowItWorksSection />
            <PickupTicketSection
              onOrderNow={() => navigate('menu', 'All')}
              studentPreview={user?.name ? user.name.toUpperCase() : 'YOUR NAME'}
            />
            <ContactSection />
          </>
        )}

        {activeView === 'menu' && (
          <MenuSection
            items={menu}
            loading={menuLoading}
            error={menuError}
            onRetry={() => void loadMenu()}
            initialCategory={menuCategory}
          />
        )}

        {activeView === 'auth' && (
          <div className="pb-24 md:pb-8">
            <AuthView
              initialMode={authInitialMode}
              contextMessage={authContextMessage}
              onSuccess={handleAuthSuccess}
            />
          </div>
        )}

        {activeView === 'orders' && (
          <div className="pb-24 md:pb-8">
            {user ? (
              <StudentDashboard
                menu={menu}
                syncTick={orderSyncTick}
                onBrowseMenu={() => navigate('menu', 'All')}
                onSignedOut={() => navigate('home')}
              />
            ) : (
              <AuthView
                initialMode="login"
                contextMessage="Sign in or register to reserve stock, complete online payment, and track live order status."
                onSuccess={handleAuthSuccess}
              />
            )}
          </div>
        )}

        {activeView === 'admin' && (
          <div className="pb-24 md:pb-8">
            {user && user.role !== 'admin' ? (
              <section className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
                <h1 className="font-display text-3xl font-extrabold text-[#1C1830]">
                  Admin Access Required
                </h1>
                <p className="text-sm text-[#554E70]">
                  You are signed in as a student ({user.email}). Sign in with an administrator account to monitor inventory, orders, payments, refunds, and sales.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('orders')}
                  className="px-6 py-3 rounded-2xl bg-[#6C3CE9] text-white text-sm font-extrabold hover:bg-[#5428CA] cursor-pointer shadow-md"
                >
                  Go to My Orders
                </button>
              </section>
            ) : (
              <AuthView
                initialMode={setupStatus?.adminSetupRequired ? 'claim-admin' : 'login'}
                contextMessage={
                  setupStatus?.adminSetupRequired
                    ? 'No admin account has been configured yet. Create the first canteen administrator account below.'
                    : 'Sign in with your canteen administrator account to manage inventory, live orders, refunds, and sales reports.'
                }
                onSuccess={(authedUser) => {
                  if (authedUser.role === 'admin') {
                    navigate('admin');
                  } else {
                    navigate('orders');
                  }
                }}
              />
            )}
          </div>
        )}
      </main>

      <Footer onNavigate={navigate} />

      {/* Mobile app-style sticky bottom navigation */}
      <MobileBottomNav activeView={activeView} onNavigate={(view) => navigate(view)} />

      <CartDrawer
        syncTick={orderSyncTick}
        onRequireAuth={() =>
          promptAuth('menu', 'Sign in to reserve stock for 5 minutes and complete mandatory online payment.')
        }
        onOrderConfirmed={() => navigate('orders')}
        onMenuRefresh={loadMenu}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 md:bottom-6 right-4 sm:right-6 z-50 animate-toast-in flex items-center gap-3 rounded-2xl bg-[#1C1830] text-white pl-4 pr-3 py-3 shadow-[0_18px_40px_-10px_rgba(28,24,48,0.55)] border-2 border-[#FFD43B] max-w-[calc(100vw-2rem)]"
        >
          <span className="h-8 w-8 rounded-full bg-[#FFD43B] text-[#1C1830] flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-4.5 w-4.5" strokeWidth={2.5} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold leading-tight truncate">{toastMessage}</p>
            <p className="text-[11px] text-[#FFD43B] font-semibold leading-tight mt-0.5">
              {totalItems} {totalItems === 1 ? 'item' : 'items'} in your cart
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              dismissToast();
              setCartOpen(true);
            }}
            className="ml-1 inline-flex items-center gap-1 rounded-xl bg-[#6C3CE9] hover:bg-[#5428CA] text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            View
          </button>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="p-1 text-white/65 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <SmartCanteenShell />
      </CartProvider>
    </AuthProvider>
  );
}
