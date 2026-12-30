import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { MenuItem, PaymentChannel } from '../types';

export interface CartLine {
  menuItem: MenuItem;
  quantity: number;
}

interface CartContextValue {
  lines: CartLine[];
  isOpen: boolean;
  pickupSlot: string;
  paymentChannel: PaymentChannel;
  note: string;
  totalItems: number;
  estimatedTotal: number;
  toastMessage: string | null;
  cartPulseTick: number;
  dismissToast: () => void;
  setIsOpen: (open: boolean) => void;
  setPickupSlot: (slot: string) => void;
  setPaymentChannel: (channel: PaymentChannel) => void;
  setNote: (note: string) => void;
  addItem: (item: MenuItem) => void;
  decrementItem: (menuItemId: string) => void;
  removeItem: (menuItemId: string) => void;
  clearCart: () => void;
  getQuantity: (menuItemId: string) => number;
  syncWithMenu: (menu: MenuItem[]) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [pickupSlot, setPickupSlot] = useState('12:45 PM');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('UPI');
  const [note, setNote] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cartPulseTick, setCartPulseTick] = useState(0);
  const toastTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const addItem = useCallback((item: MenuItem) => {
    if (!item.available || item.availableStock <= 0) return;
    let added = false;
    setLines((prev) => {
      const idx = prev.findIndex((line) => line.menuItem.id === item.id);
      const maxAllowed = Math.min(20, item.availableStock);
      if (idx === -1) {
        if (maxAllowed < 1) return prev;
        added = true;
        return [...prev, { menuItem: item, quantity: 1 }];
      }
      const current = prev[idx];
      if (current.quantity >= maxAllowed) return prev;
      added = true;
      const updated = [...prev];
      updated[idx] = { menuItem: item, quantity: current.quantity + 1 };
      return updated;
    });
    if (added) {
      setCartPulseTick((prev) => prev + 1);
      showToast(`Added ${item.name} to cart`);
    }
  }, [showToast]);

  const decrementItem = useCallback((menuItemId: string) => {
    setLines((prev) => {
      const idx = prev.findIndex((line) => line.menuItem.id === menuItemId);
      if (idx === -1) return prev;
      const current = prev[idx];
      if (current.quantity <= 1) {
        return prev.filter((line) => line.menuItem.id !== menuItemId);
      }
      const updated = [...prev];
      updated[idx] = { ...current, quantity: current.quantity - 1 };
      return updated;
    });
  }, []);

  const removeItem = useCallback((menuItemId: string) => {
    setLines((prev) => prev.filter((line) => line.menuItem.id !== menuItemId));
  }, []);

  const clearCart = useCallback(() => {
    setLines([]);
    setNote('');
  }, []);

  const getQuantity = useCallback(
    (menuItemId: string) => lines.find((l) => l.menuItem.id === menuItemId)?.quantity || 0,
    [lines]
  );

  const syncWithMenu = useCallback((menu: MenuItem[]) => {
    const byId = new Map(menu.map((item) => [item.id, item]));
    setLines((prev) =>
      prev
        .filter((line) => byId.has(line.menuItem.id))
        .map((line) => {
          const latest = byId.get(line.menuItem.id)!;
          return {
            menuItem: latest,
            quantity: Math.min(line.quantity, Math.max(0, latest.availableStock)),
          };
        })
        .filter((line) => line.quantity > 0 || !byId.get(line.menuItem.id)?.available)
    );
  }, []);

  const totalItems = useMemo(
    () => lines.reduce((sum, line) => sum + line.quantity, 0),
    [lines]
  );

  const estimatedTotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.menuItem.price * line.quantity, 0),
    [lines]
  );

  return (
    <CartContext.Provider
      value={{
        lines,
        isOpen,
        pickupSlot,
        paymentChannel,
        note,
        totalItems,
        estimatedTotal,
        toastMessage,
        cartPulseTick,
        dismissToast,
        setIsOpen,
        setPickupSlot,
        setPaymentChannel,
        setNote,
        addItem,
        decrementItem,
        removeItem,
        clearCart,
        getQuantity,
        syncWithMenu,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
