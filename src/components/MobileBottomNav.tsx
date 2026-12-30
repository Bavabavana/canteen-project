import { Home, ShieldCheck, ShoppingBag, UtensilsCrossed, ReceiptText } from 'lucide-react';
import { useCart } from '../context/CartContext';
import type { AppView } from './Navbar';

interface MobileBottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

export function MobileBottomNav({ activeView, onNavigate }: MobileBottomNavProps) {
  const { totalItems, cartPulseTick, setIsOpen } = useCart();

  const items: Array<{ label: string; view: AppView; icon: typeof Home }> = [
    { label: 'Home', view: 'home', icon: Home },
    { label: 'Menu', view: 'menu', icon: UtensilsCrossed },
    { label: 'Orders', view: 'orders', icon: ReceiptText },
    { label: 'Admin', view: 'admin', icon: ShieldCheck },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-3 inset-x-3 z-40 rounded-3xl bg-[#1C1830]/96 backdrop-blur-md text-white shadow-[0_18px_40px_-10px_rgba(28,24,48,0.55)] border border-white/10 px-2 py-2 flex items-center justify-around"
    >
      {items.slice(0, 2).map((item) => {
        const Icon = item.icon;
        const active = activeView === item.view;
        return (
          <button
            key={item.view}
            type="button"
            onClick={() => onNavigate(item.view)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl min-w-[56px] transition-colors cursor-pointer ${
              active ? 'text-[#FFD43B]' : 'text-white/70 hover:text-white'
            }`}
          >
            <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} />
            <span className="text-[11px] font-bold leading-none">{item.label}</span>
          </button>
        );
      })}

      {/* Center elevated Cart FAB */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`Open cart with ${totalItems} items`}
        className="relative -mt-6 w-14 h-14 rounded-2xl bg-[#6C3CE9] text-white shadow-[0_10px_24px_-4px_rgba(108,60,233,0.75)] ring-4 ring-[#F7F3FF] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
      >
        <ShoppingBag className="w-6 h-6" strokeWidth={2.3} />
        <span
          key={cartPulseTick}
          className={`absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1 rounded-full bg-[#FFD43B] text-[#1C1830] font-mono text-[11px] font-extrabold flex items-center justify-center shadow ${
            cartPulseTick > 0 ? 'animate-cart-bump' : ''
          }`}
        >
          {totalItems}
        </span>
      </button>

      {items.slice(2).map((item) => {
        const Icon = item.icon;
        const active = activeView === item.view;
        return (
          <button
            key={item.view}
            type="button"
            onClick={() => onNavigate(item.view)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl min-w-[56px] transition-colors cursor-pointer ${
              active ? 'text-[#FFD43B]' : 'text-white/70 hover:text-white'
            }`}
          >
            <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} />
            <span className="text-[11px] font-bold leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
