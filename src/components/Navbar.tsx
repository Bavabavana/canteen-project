import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR } from '../lib/api';

export type AppView = 'home' | 'menu' | 'orders' | 'admin' | 'auth';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

export function SmartCanteenLogo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 40 40"
        className="w-10 h-10 shrink-0"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="40" height="40" rx="13" fill="#6C3CE9" />
        <circle cx="30" cy="11" r="6" fill="#FFD43B" />
        <path
          d="M9 21h22a11 11 0 0 1-22 0Z"
          fill="#FFFFFF"
        />
        <rect x="7" y="19" width="26" height="3.2" rx="1.6" fill="#FF6B6B" />
        <path
          d="M15 15c0-2 1.8-2 1.8-4M20.5 15c0-2 1.8-2 1.8-4"
          stroke="#FFD43B"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-display text-xl sm:text-[1.4rem] font-extrabold tracking-tight leading-none ${
          dark ? 'text-white' : 'text-[#1C1830]'
        }`}
      >
        Smart<span className="text-[#6C3CE9]">Canteen</span>
      </span>
    </span>
  );
}

export function Navbar({ activeView, onNavigate }: NavbarProps) {
  const { user } = useAuth();
  const { totalItems, estimatedTotal, cartPulseTick, setIsOpen } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (view: AppView) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  const navItems: Array<{ label: string; view: AppView }> = [
    { label: 'Home', view: 'home' },
    { label: 'Menu', view: 'menu' },
    { label: 'My Orders', view: 'orders' },
    { label: 'Admin', view: 'admin' },
  ];

  return (
    <div className="sticky top-0 z-40 px-3 sm:px-5 pt-3 pointer-events-none">
      <header className="pointer-events-auto max-w-7xl mx-auto rounded-2xl sm:rounded-full bg-white/96 backdrop-blur-md shadow-[0_12px_36px_-14px_rgba(28,24,48,0.22)] border border-[#6C3CE9]/10 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Unique colorful brand logo */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6C3CE9] rounded-xl"
          aria-label="Smart Canteen Home"
        >
          <SmartCanteenLogo />
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#554E70]"
          aria-label="Main navigation"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative whitespace-nowrap shrink-0 cursor-pointer py-1.5 transition-colors ${
                  isActive
                    ? 'text-[#6C3CE9] font-bold'
                    : 'hover:text-[#1C1830]'
                }`}
              >
                <span>{item.label}</span>
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-[#FFD43B] transition-transform duration-200 origin-center ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
          {!user && (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              aria-current={activeView === 'auth' ? 'page' : undefined}
              className={`relative whitespace-nowrap shrink-0 cursor-pointer py-1.5 transition-colors ${
                activeView === 'auth'
                  ? 'text-[#6C3CE9] font-bold'
                  : 'hover:text-[#1C1830]'
              }`}
            >
              <span>Sign In</span>
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-[#FF6B6B] transition-transform duration-200 origin-center ${
                  activeView === 'auth' ? 'scale-x-100' : 'scale-x-0'
                }`}
              />
            </button>
          )}
        </nav>

        {/* Zone 3: Prominent electric purple Cart button with animated sunshine yellow count badge */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full bg-[#6C3CE9] text-white text-sm font-bold shadow-[0_10px_24px_-8px_rgba(108,60,233,0.65)] hover:bg-[#5428CA] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD43B]"
            aria-label={`Open cart with ${totalItems} items`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={2.3} />
            <span className="hidden sm:inline">Cart</span>
            <span
              key={cartPulseTick}
              className={`tabular-nums font-mono text-xs font-extrabold bg-[#FFD43B] text-[#1C1830] px-2 py-0.5 rounded-full min-w-[1.5rem] text-center ${
                cartPulseTick > 0 ? 'animate-cart-bump' : ''
              }`}
            >
              {totalItems}
            </span>
            {totalItems > 0 && (
              <span className="hidden lg:inline font-mono text-xs tabular-nums text-white/95 border-l border-white/25 pl-2">
                {formatINR(estimatedTotal)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full text-[#1C1830] bg-[#F7F3FF] border border-[#6C3CE9]/15 hover:bg-[#EDE4FF] transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile slide-down drawer */}
      {mobileMenuOpen && (
        <nav
          className="pointer-events-auto md:hidden mt-2 max-w-7xl mx-auto rounded-3xl bg-white p-3 space-y-1 shadow-[0_18px_40px_-14px_rgba(28,24,48,0.28)] border border-[#6C3CE9]/12 animate-fade-rise"
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center justify-between w-full text-left px-4 py-3 rounded-2xl text-sm font-bold min-h-[44px] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#6C3CE9] text-white'
                    : 'text-[#554E70] hover:bg-[#F7F3FF] hover:text-[#1C1830]'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span className="text-[11px] font-extrabold bg-[#FFD43B] text-[#1C1830] px-2 py-0.5 rounded-full">
                    Here
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() =>
              handleNav(user ? (user.role === 'admin' ? 'admin' : 'orders') : 'auth')
            }
            className="flex items-center justify-between w-full text-left px-4 py-3 rounded-2xl text-sm font-bold min-h-[44px] text-[#554E70] hover:bg-[#F7F3FF] cursor-pointer"
          >
            <span>
              {user ? `Hi, ${user.name.split(' ')[0]}` : 'Sign In / Register'}
            </span>
          </button>
        </nav>
      )}
    </div>
  );
}
