import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  History,
  LogOut,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api, formatDateTime, formatINR } from '../lib/api';
import {
  CATEGORY_META,
  FOOD_CATEGORIES,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  type FoodCategory,
  type MenuItem,
  type Order,
  type OrderStatus,
} from '../types';
import { CategoryIcon, DishVisual } from './DishVisual';

type StudentTab = 'menu' | 'tracking' | 'history' | 'payments';

const TRACK_STEPS: Array<{ key: string; label: string }> = [
  { key: 'confirmed', label: 'Order Placed' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready for Pickup' },
  { key: 'completed', label: 'Completed' },
];

function getTrackStepIndex(status: OrderStatus): number {
  if (status === 'completed') return 3;
  if (status === 'ready') return 2;
  if (status === 'preparing') return 1;
  return 0;
}

const PAGE_SIZE = 8;

interface StudentDashboardProps {
  menu: MenuItem[];
  syncTick: number;
  onBrowseMenu: () => void;
  onSignedOut: () => void;
}

export function StudentDashboard({
  menu,
  syncTick,
  onSignedOut,
}: StudentDashboardProps) {
  const { user, token, logout } = useAuth();
  const { totalItems: totalCartUnits, estimatedTotal: cartSubtotal, addItem, decrementItem, getQuantity, setIsOpen } =
    useCart();

  const [activeTab, setActiveTab] = useState<StudentTab>('menu');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Embedded food search & category filter
  const [foodSearch, setFoodSearch] = useState('');
  const [foodCategory, setFoodCategory] = useState<'All' | FoodCategory>('All');

  // Order history search, filter & pagination
  const [historyFilter, setHistoryFilter] = useState<'all' | 'active' | 'completed' | 'failed'>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);

  const [paymentPage, setPaymentPage] = useState(1);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const fetchOrders = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const res = await api.getMyOrders(token);
      setOrders(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your orders.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders, syncTick]);

  useEffect(() => setHistoryPage(1), [historyFilter, historySearch]);

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'awaiting_payment' ||
          o.status === 'confirmed' ||
          o.status === 'accepted' ||
          o.status === 'preparing' ||
          o.status === 'ready'
      ),
    [orders]
  );

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !token) return;
    setCancelling(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.cancelOrder(token, cancelTarget.id, cancelReason);
      const refundNote = res.order.refundTransactionId
        ? ` Refund reference: ${res.order.refundTransactionId}.`
        : '';
      setFeedback(
        `Order ${res.order.tokenNumber} cancelled and food stock restored.${refundNote}`
      );
      setCancelTarget(null);
      setCancelReason('');
      await fetchOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel this order.');
    } finally {
      setCancelling(false);
    }
  };

  const paidOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'paid'),
    [orders]
  );

  const totalSpent = useMemo(
    () => paidOrders.reduce((sum, o) => sum + o.totalAmount, 0),
    [paidOrders]
  );

  const stockById = useMemo(
    () => new Map(menu.map((m) => [m.id, m.availableStock])),
    [menu]
  );

  const filteredMenu = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    return menu.filter((item) => {
      if (foodCategory !== 'All' && item.category !== foodCategory) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [menu, foodSearch, foodCategory]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (historyFilter === 'active') {
        if (
          order.status !== 'confirmed' &&
          order.status !== 'accepted' &&
          order.status !== 'preparing' &&
          order.status !== 'ready'
        ) {
          return false;
        }
      } else if (historyFilter === 'failed') {
        if (
          order.paymentStatus !== 'failed' &&
          order.paymentStatus !== 'expired' &&
          order.status !== 'cancelled'
        ) {
          return false;
        }
      } else if (historyFilter === 'completed' && order.status !== 'completed') {
        return false;
      }
      if (q) {
        const text = `${order.tokenNumber} ${order.items.map((i) => i.name).join(' ')}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [orders, historyFilter, historySearch]);

  const pagedHistory = filteredHistory.slice(
    (historyPage - 1) * PAGE_SIZE,
    historyPage * PAGE_SIZE
  );
  const historyTotalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));

  const pagedPayments = orders.slice((paymentPage - 1) * PAGE_SIZE, paymentPage * PAGE_SIZE);
  const paymentTotalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#1C1830]/12">
        <div>
          <p className="text-xs sm:text-sm font-semibold text-[#5428CA]">Student Dashboard</p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#1C1830]">
            Welcome, {user?.name}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#554E70] font-mono">
            {user?.rollNumber ? `ID: ${user.rollNumber} · ` : ''}
            {user?.phone ? `${user.phone} · ` : ''}
            {user?.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="tabular-nums">
              Cart ({totalCartUnits}) · {formatINR(cartSubtotal)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void fetchOrders()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#1C1830]/15 text-sm font-medium text-[#1C1830] hover:border-[#1C1830]/35 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              onSignedOut();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#1C1830]/15 text-sm font-medium text-[#554E70] hover:text-[#1C1830] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Live Active Orders</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#5428CA] tabular-nums">
            {activeOrders.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Total Paid Orders</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#1C1830] tabular-nums">
            {paidOrders.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Total Spent</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#1C1830] tabular-nums">
            {formatINR(totalSpent)}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Current Cart Total</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#1C1830] tabular-nums">
            {formatINR(cartSubtotal)}
          </p>
        </div>
      </div>

      {/* Dashboard Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-[#EDE4FF] rounded-xl overflow-x-auto w-fit max-w-full">
        {(
          [
            { id: 'menu', label: 'Order Food', icon: UtensilsCrossed },
            { id: 'tracking', label: `My Orders (${activeOrders.length})`, icon: Clock },
            { id: 'history', label: 'Order History', icon: History },
            { id: 'payments', label: 'Payment History', icon: CreditCard },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer ${
                active ? 'bg-white text-[#1C1830] shadow-sm' : 'text-[#554E70] hover:text-[#1C1830]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-[#FFE4E4] px-4 py-3 text-sm text-[#9F1239] flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {feedback && (
        <div className="rounded-xl bg-[#EDE4FF] px-4 py-3 text-sm text-[#1C1830] flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================= TAB 1: ORDER FOOD ================= */}
      {activeTab === 'menu' && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#7E7796] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={foodSearch}
                onChange={(e) => setFoodSearch(e.target.value)}
                placeholder="Search Idly, Biryani, Samosa, Cold Coffee..."
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setFoodCategory('All')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  foodCategory === 'All'
                    ? 'bg-[#1C1830] text-[#F7F3FF]'
                    : 'bg-white border border-[#1C1830]/12 text-[#554E70]'
                }`}
              >
                All ({menu.length})
              </button>
              {FOOD_CATEGORIES.map((cat) => {
                const meta = CATEGORY_META[cat];
                const active = foodCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFoodCategory(cat)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap border ${
                      active
                        ? `${meta.buttonClass} border-transparent`
                        : `bg-white ${meta.badgeTextClass} ${meta.borderClass}`
                    }`}
                  >
                    <CategoryIcon category={cat} className="w-3.5 h-3.5" />
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {totalCartUnits > 0 && (
            <div className="rounded-xl bg-[#1C1830] text-[#F7F3FF] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm font-medium">
                <strong className="text-white">{totalCartUnits} item(s)</strong> in your cart · Total{' '}
                <strong className="font-mono text-[#FFD43B]">{formatINR(cartSubtotal)}</strong>
              </p>
              <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] cursor-pointer self-start sm:self-auto"
              >
                Checkout &amp; Pay Online
              </button>
            </div>
          )}

          {filteredMenu.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center border border-[#1C1830]/8">
              <p className="font-display text-xl font-semibold text-[#1C1830]">
                No food items match your search
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filteredMenu.map((item) => {
                const qty = getQuantity(item.id);
                const meta = CATEGORY_META[item.category];
                const isOut = !item.available || item.availableStock <= 0;
                const isLow = !isOut && item.availableStock < 5;
                const maxAllowed = Math.min(20, item.availableStock);

                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl bg-white border ${meta.borderClass} overflow-hidden flex flex-col`}
                  >
                    <DishVisual item={item} className="aspect-[4/3] w-full shrink-0" />
                    <div className="p-4 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`font-semibold ${meta.badgeTextClass}`}>
                          {item.category}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                            isOut
                              ? 'text-[#D63636]'
                              : isLow
                                ? 'text-[#6C3CE9]'
                                : 'text-[#1C1830]'
                          }`}
                        >
                          {isOut ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {isOut
                            ? 'OUT OF STOCK'
                            : isLow
                              ? `Only ${item.availableStock} Left`
                              : `${item.availableStock} left`}
                        </span>
                      </div>

                      <h3 className="mt-1.5 font-display text-lg font-bold text-[#1C1830] leading-snug">
                        {item.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#554E70] line-clamp-2 flex-1">
                        {item.description}
                      </p>

                      <div className="mt-4 pt-3 border-t border-[#1C1830]/8 flex items-center justify-between gap-2">
                        <span className="font-mono text-lg font-bold text-[#1C1830] tabular-nums">
                          {formatINR(item.price)}
                        </span>

                        {isOut ? (
                          <button
                            type="button"
                            disabled
                            className="px-3 py-2 rounded-lg bg-[#F1ECFF] text-[#9F1239] text-xs font-bold cursor-not-allowed"
                          >
                            Sold Out
                          </button>
                        ) : qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${meta.buttonClass}`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        ) : (
                          <div className={`inline-flex items-center gap-1 rounded-lg p-0.5 ${meta.accentBgClass}`}>
                            <button
                              type="button"
                              onClick={() => decrementItem(item.id)}
                              className="w-7 h-7 rounded bg-white text-[#1C1830] flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center font-mono text-xs font-bold text-[#1C1830] tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => addItem(item)}
                              disabled={qty >= maxAllowed}
                              className={`w-7 h-7 rounded flex items-center justify-center disabled:opacity-45 cursor-pointer ${meta.buttonClass}`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: MY ORDERS (LIVE TRACKING) ================= */}
      {activeTab === 'tracking' && (
        <div className="space-y-4">
          {loading && orders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 animate-pulse space-y-4">
              <div className="h-6 w-48 bg-[#EDE4FF] rounded" />
              <div className="h-4 w-full bg-[#EDE4FF]/70 rounded" />
            </div>
          ) : activeOrders.length === 0 ? (
            <div className="rounded-3xl bg-white p-10 text-center border border-[#1C1830]/10 shadow-xs space-y-3">
              <div className="mx-auto w-24 h-24 rounded-full bg-[#EDE4FF]/80 flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-12 h-12 text-[#1C1830]" fill="none" aria-hidden="true">
                  <path d="M14 34h36a18 18 0 0 1-36 0Z" fill="#F7F3FF" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" />
                  <path d="M10 34h44" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M24 26c0-4 3-4 3-8" stroke="#6C3CE9" strokeWidth="3" strokeLinecap="round" />
                  <path d="M32 26c0-4 3-4 3-8" stroke="#6C3CE9" strokeWidth="3" strokeLinecap="round" />
                  <path d="M40 26c0-4 3-4 3-8" stroke="#6C3CE9" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </div>
              <p className="font-display text-xl font-bold text-[#1C1830]">
                No active orders yet
              </p>
              <p className="text-sm text-[#554E70] max-w-sm mx-auto">
                Ready for a break snack or hot meal? Add your favourites and pick a break slot to track it live here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('menu')}
                className="mt-2 px-6 py-2.5 rounded-xl bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] shadow-sm cursor-pointer"
              >
                Order Food Now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {activeOrders.map((order) => {
                const statusIndex = getTrackStepIndex(order.status);
                const meta = ORDER_STATUS_META[order.status];
                const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                return (
                  <article
                    key={order.id}
                    className="rounded-3xl bg-white p-6 border border-[#1C1830]/10 shadow-[0_6px_20px_-14px_rgba(28,24,48,0.18)] space-y-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#554E70]">
                          Pickup: <strong className="text-[#1C1830]">{order.pickupSlot}</strong> ·{' '}
                          {formatDateTime(order.createdAt)}
                        </p>
                        <h3 className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                          {order.tokenNumber}
                        </h3>
                        <p className="mt-0.5 text-xs font-mono text-[#7E7796]">
                          {order.paymentChannel} · {order.paymentTransactionId || 'Verified'}
                        </p>
                      </div>
                      <div className="text-right space-y-1">
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-semibold ${meta.toneClass}`}>
                          {meta.label}
                        </span>
                        <p className="text-[11px] font-semibold text-[#1C1830]">{payMeta.label}</p>
                      </div>
                    </div>

                    {/* Visual 4-Step Order Tracking Timeline */}
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {TRACK_STEPS.map((step, idx) => {
                        const reached = idx <= statusIndex;
                        const isCurrent = idx === statusIndex;
                        return (
                          <div key={step.key} className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                                  reached
                                    ? isCurrent
                                      ? 'bg-[#6C3CE9] text-white ring-4 ring-[#6C3CE9]/20'
                                      : 'bg-[#1C1830] text-white'
                                    : 'bg-[#F1ECFF] text-[#7E7796]'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div
                                className={`h-1.5 flex-1 rounded-full ${
                                  reached ? (isCurrent ? 'bg-[#6C3CE9]' : 'bg-[#1C1830]') : 'bg-[#F1ECFF]'
                                }`}
                              />
                            </div>
                            <p
                              className={`text-[10px] sm:text-xs leading-tight ${
                                reached ? 'font-semibold text-[#1C1830]' : 'text-[#7E7796]'
                              }`}
                            >
                              {step.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-4 border-t border-[#1C1830]/8 space-y-1.5">
                      {order.items.map((item) => {
                        const liveStock = stockById.get(item.menuItemId);
                        return (
                          <div key={item.menuItemId} className="flex justify-between items-center text-sm gap-2">
                            <span className="text-[#1C1830]">
                              {item.quantity} × {item.name}
                              {typeof liveStock === 'number' && (
                                <span className="ml-2 text-[11px] text-[#7E7796] tabular-nums">
                                  ({liveStock} left)
                                </span>
                              )}
                            </span>
                            <span className="font-mono font-semibold tabular-nums">
                              {formatINR(item.lineTotal)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-3 border-t border-[#1C1830]/8 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <span className="text-xs text-[#554E70]">Total Paid: </span>
                        <span className="font-mono text-base font-bold text-[#1C1830] tabular-nums">
                          {formatINR(order.totalAmount)}
                        </span>
                      </div>

                      {order.status === 'awaiting_payment' ||
                      order.status === 'confirmed' ||
                      order.status === 'accepted' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(order);
                            setCancelReason('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFE4E4] text-[#D63636] text-xs font-semibold hover:bg-[#FFC9C9] transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel Order
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium text-[#7E7796]">
                          Preparation started — cannot cancel
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: ORDER HISTORY ================= */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-[#7E7796] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search order ID or dish..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EDE4FF] rounded-xl w-fit">
              {(['all', 'active', 'completed', 'failed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setHistoryFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    historyFilter === tab ? 'bg-white text-[#1C1830] shadow-sm' : 'text-[#554E70]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
            <div className="overflow-x-auto">
              {filteredHistory.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#554E70]">
                  No orders match this filter yet.
                </p>
              ) : (
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/60">
                      <th className="py-3.5 px-5">Order ID</th>
                      <th className="py-3.5 px-5">Items</th>
                      <th className="py-3.5 px-5">Pickup</th>
                      <th className="py-3.5 px-5">Status</th>
                      <th className="py-3.5 px-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1C1830]/8 text-sm">
                    {pagedHistory.map((order) => {
                      const meta = ORDER_STATUS_META[order.status];
                      return (
                        <tr key={order.id} className="hover:bg-[#FFFFFF]/50">
                          <td className="py-3.5 px-5 font-mono font-bold text-[#1C1830] whitespace-nowrap">
                            {order.tokenNumber}
                            <p className="font-sans font-normal text-xs text-[#7E7796]">
                              {formatDateTime(order.createdAt)}
                            </p>
                          </td>
                          <td className="py-3.5 px-5 text-[#1C1830] max-w-xs truncate">
                            {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                          </td>
                          <td className="py-3.5 px-5 text-[#554E70] whitespace-nowrap">
                            {order.pickupSlot}
                          </td>
                          <td className="py-3.5 px-5 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded text-xs font-semibold ${meta.toneClass}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 font-mono font-bold text-right tabular-nums whitespace-nowrap">
                            {formatINR(order.totalAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            {historyTotalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-[#1C1830]/8 text-xs text-[#554E70]">
                <span>
                  Page {historyPage} of {historyTotalPages}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => p - 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={historyPage >= historyTotalPages}
                    onClick={() => setHistoryPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4: PAYMENT HISTORY ================= */}
      {activeTab === 'payments' && (
        <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
          <div className="overflow-x-auto">
            {orders.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#554E70]">
                No online payment transactions recorded yet.
              </p>
            ) : (
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/60">
                    <th className="py-3.5 px-5">Transaction ID</th>
                    <th className="py-3.5 px-5">Order ID</th>
                    <th className="py-3.5 px-5">Method</th>
                    <th className="py-3.5 px-5">Date &amp; Time</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C1830]/8 text-sm">
                  {pagedPayments.map((order) => {
                    const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                    return (
                      <tr key={order.id} className="hover:bg-[#FFFFFF]/50">
                        <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#1C1830] whitespace-nowrap">
                          {order.paymentTransactionId || order.gatewayOrderId || '—'}
                          {order.refundTransactionId && (
                            <p className="text-[11px] text-[#9F1239] mt-0.5">
                              Refund: {order.refundTransactionId}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-5 font-mono font-bold text-[#1C1830] whitespace-nowrap">
                          {order.tokenNumber}
                        </td>
                        <td className="py-3.5 px-5 text-[#554E70] whitespace-nowrap">
                          {order.paymentChannel}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#554E70] whitespace-nowrap">
                          {formatDateTime(order.paidAt || order.createdAt)}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded text-xs font-semibold ${payMeta.toneClass}`}>
                            {payMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 font-mono font-bold text-right tabular-nums whitespace-nowrap">
                          {formatINR(order.totalAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {paymentTotalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[#1C1830]/8 text-xs text-[#554E70]">
              <span>
                Page {paymentPage} of {paymentTotalPages}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={paymentPage <= 1}
                  onClick={() => setPaymentPage((p) => p - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={paymentPage >= paymentTotalPages}
                  onClick={() => setPaymentPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* In-App Student Order Cancellation Confirmation Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#120F21]/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel order confirmation"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFE4E4] text-[#D63636] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-display text-xl font-bold text-[#1C1830]">
                  Cancel Order {cancelTarget.tokenNumber}?
                </h2>
                <p className="mt-1 text-xs text-[#554E70]">
                  Your reserved food quantities will be restored to live stock immediately
                  {cancelTarget.paymentStatus === 'paid'
                    ? `, and ${formatINR(cancelTarget.totalAmount)} will be marked for refund.`
                    : '.'}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#1C1830]/10 p-3 text-xs text-[#1C1830] space-y-1">
              <p className="font-semibold">
                {cancelTarget.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
              </p>
              <p className="text-[#554E70]">Pickup Slot: {cancelTarget.pickupSlot}</p>
            </div>

            <div>
              <label
                htmlFor="student-cancel-reason"
                className="block text-xs font-semibold text-[#1C1830] mb-1.5"
              >
                Cancellation Reason <span className="font-normal text-[#7E7796]">(optional)</span>
              </label>
              <textarea
                id="student-cancel-reason"
                rows={2}
                maxLength={240}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Schedule changed, ordered by mistake..."
                className="w-full p-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => {
                  setCancelTarget(null);
                  setCancelReason('');
                }}
                className="px-4 py-2.5 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830] hover:bg-[#F7F3FF] cursor-pointer"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleConfirmCancel()}
                className="px-4 py-2.5 rounded-xl bg-[#FF6B6B] text-white text-xs font-semibold hover:bg-[#E84B4B] disabled:opacity-50 cursor-pointer"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
