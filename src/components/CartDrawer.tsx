import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  CreditCard,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api, formatCountdown, formatINR } from '../lib/api';
import {
  PAYMENT_CHANNELS,
  type Order,
  type PaymentChannel,
  type PickupSlot,
  type ReservationResponse,
} from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: () => void) => void;
    };
  }
}

interface CartDrawerProps {
  syncTick?: number;
  onRequireAuth: () => void;
  onOrderConfirmed: (order: Order) => void;
  onMenuRefresh: () => Promise<void>;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CartDrawer({
  syncTick = 0,
  onRequireAuth,
  onOrderConfirmed,
  onMenuRefresh,
}: CartDrawerProps) {
  const { user, token } = useAuth();
  const {
    lines,
    isOpen,
    pickupSlot,
    paymentChannel,
    note,
    estimatedTotal,
    totalItems,
    setIsOpen,
    setPickupSlot,
    setPaymentChannel,
    setNote,
    addItem,
    decrementItem,
    removeItem,
    clearCart,
  } = useCart();

  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentFailedMsg, setPaymentFailedMsg] = useState<string | null>(null);
  const [reservation, setReservation] = useState<ReservationResponse | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const clockOffsetRef = useRef(0);
  const idempotencyKeyRef = useRef<string>('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    api
      .getPickupSlots()
      .then((res) => {
        if (!active) return;
        const threeSlots = res.slots.slice(0, 3);
        setSlots(threeSlots);
        const currentValid = threeSlots.find(
          (s) => s.label === pickupSlot && s.enabled && !s.isFull && !s.isExpired
        );
        if (!currentValid) {
          const firstOpen = threeSlots.find((s) => s.enabled && !s.isFull && !s.isExpired);
          if (firstOpen) {
            setPickupSlot(firstOpen.label);
          } else if (threeSlots.length > 0 && !threeSlots.some((s) => s.label === pickupSlot)) {
            setPickupSlot(threeSlots[0].label);
          }
        }
      })
      .catch(() => {
        if (active) setSlots([]);
      });
    return () => {
      active = false;
    };
  }, [isOpen, pickupSlot, setPickupSlot, syncTick]);

  // Live 5-minute countdown synced against server timestamp
  useEffect(() => {
    if (!reservation?.order.reservationExpiresAt) return;
    const serverMs = Date.parse(reservation.serverNow);
    clockOffsetRef.current = Number.isNaN(serverMs) ? 0 : serverMs - Date.now();
    const expMs = Date.parse(reservation.order.reservationExpiresAt);

    const tick = () => {
      const approxServerNow = Date.now() + clockOffsetRef.current;
      const left = Math.max(0, expMs - approxServerNow);
      setRemainingMs(left);
      if (left === 0 && !confirmedOrder) {
        setReservation(null);
        setPaymentFailedMsg('Reservation expired after 5 minutes. Reserved stock was released back to the menu.');
        void onMenuRefresh();
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [reservation, confirmedOrder, onMenuRefresh]);

  useEffect(() => {
    if (!isOpen) {
      setConfirmedOrder(null);
      setError(null);
      setPaymentFailedMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasStockConflict = lines.some(
    (l) => !l.menuItem.available || l.menuItem.availableStock < l.quantity
  );
  const selectedSlotObj = slots.find((s) => s.label === pickupSlot);
  const slotUnavailable =
    Boolean(selectedSlotObj) &&
    (!selectedSlotObj!.enabled || selectedSlotObj!.isFull || selectedSlotObj!.isExpired);

  const handleReserveAndProceed = async () => {
    if (!user || !token) {
      setIsOpen(false);
      onRequireAuth();
      return;
    }
    if (lines.length === 0) return;

    setSubmitting(true);
    setError(null);
    setPaymentFailedMsg(null);
    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = crypto.randomUUID();
      }
      const res = await api.createReservation(token, {
        items: lines.map((line) => ({
          menuItemId: line.menuItem.id,
          quantity: line.quantity,
        })),
        pickupSlot,
        paymentChannel,
        idempotencyKey: idempotencyKeyRef.current,
        note: note.trim() || undefined,
      });
      setReservation(res);
      idempotencyKeyRef.current = '';
      await onMenuRefresh();

      // Automatically open Razorpay modal if gateway keys are configured on the server
      if (res.paymentSession.mode === 'razorpay' && res.paymentSession.razorpayKeyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setError('Could not load Razorpay Checkout. Please check your connection and try again.');
          return;
        }
        const rzp = new window.Razorpay({
          key: res.paymentSession.razorpayKeyId,
          amount: res.paymentSession.amountPaise,
          currency: res.paymentSession.currency,
          name: 'Smart Canteen',
          description: `Pre-Order ${res.order.tokenNumber} (${res.order.pickupSlot})`,
          order_id: res.paymentSession.gatewayOrderId,
          prefill: {
            name: user.name,
            email: user.email,
          },
          theme: { color: '#6C3CE9' },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            setProcessingPayment(true);
            try {
              const verified = await api.verifyPayment(token, {
                orderId: res.order.id,
                gatewayOrderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              });
              setConfirmedOrder(verified.order);
              setReservation(null);
              clearCart();
              await onMenuRefresh();
              onOrderConfirmed(verified.order);
            } catch (err) {
              setPaymentFailedMsg(
                err instanceof Error ? err.message : 'Payment Failed – Please Try Again'
              );
            } finally {
              setProcessingPayment(false);
            }
          },
        });
        rzp.on('payment.failed', () => {
          void handlePaymentFailure('failed', res.order.id);
        });
        rzp.open();
      }
    } catch (err) {
      idempotencyKeyRef.current = '';
      setError(err instanceof Error ? err.message : 'Sorry! This item is currently unavailable.');
      await onMenuRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxConfirm = async () => {
    if (!reservation || !token || !reservation.paymentSession.sandboxSignature) return;
    setProcessingPayment(true);
    setError(null);
    setPaymentFailedMsg(null);
    try {
      const verified = await api.verifyPayment(token, {
        orderId: reservation.order.id,
        gatewayOrderId: reservation.paymentSession.gatewayOrderId,
        signature: reservation.paymentSession.sandboxSignature,
      });
      setConfirmedOrder(verified.order);
      setReservation(null);
      clearCart();
      await onMenuRefresh();
      onOrderConfirmed(verified.order);
    } catch (err) {
      setPaymentFailedMsg(
        err instanceof Error ? err.message : 'Payment Failed – Please Try Again'
      );
      await onMenuRefresh();
    } finally {
      setProcessingPayment(false);
    }
  };

  const handlePaymentFailure = async (reason: 'failed' | 'cancelled', orderId?: string) => {
    const targetId = orderId || reservation?.order.id;
    if (!targetId || !token) return;
    setProcessingPayment(true);
    setError(null);
    try {
      await api.failPayment(token, { orderId: targetId, reason });
    } catch {
      // Ignore if already expired/released
    } finally {
      setReservation(null);
      setProcessingPayment(false);
      setPaymentFailedMsg(
        reason === 'cancelled'
          ? 'Payment cancelled. Reserved stock has been released back to the menu.'
          : 'Payment Failed – Please Try Again'
      );
      await onMenuRefresh();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart and checkout"
    >
      <div
        className="absolute inset-0 bg-[#120F21]/45 backdrop-blur-[2px]"
        onClick={() => !reservation && setIsOpen(false)}
      />

      <div className="relative w-full max-w-md bg-[#FFFFFF] h-full shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-[#1C1830]/10 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#6C3CE9]" />
            <h2 className="font-display text-xl font-bold text-[#1C1830]">
              {confirmedOrder
                ? 'Order Confirmed'
                : reservation
                  ? 'Complete Online Payment'
                  : 'Cart & Checkout'}
            </h2>
          </div>
          {!reservation && (
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#554E70] hover:bg-[#1C1830]/5 hover:text-[#1C1830] cursor-pointer"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* STEP 3: CONFIRMED ORDER RECEIPT (Strictly after verified backend payment) */}
          {confirmedOrder && confirmedOrder.paymentStatus === 'paid' ? (
            <div className="py-5 text-center space-y-5">
              {/* Animated Green Circle with White Tick Mark */}
              <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
                <span className="absolute inset-0 rounded-full bg-[#16A34A]/25 animate-confirm-ring" />
                <div className="relative w-20 h-20 rounded-full bg-[#16A34A] shadow-[0_12px_28px_-8px_rgba(22,163,74,0.55)] flex items-center justify-center animate-confirm-circle">
                  <svg
                    viewBox="0 0 52 52"
                    className="w-11 h-11 text-white"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M14 27.5 L22.5 36 L38.5 17"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-confirm-tick"
                    />
                  </svg>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#059669]">
                  Payment Verified
                </p>
                <h3 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#065F46]">
                  Order Confirmed Successfully!
                </h3>
                <p className="mt-2 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                  {confirmedOrder.tokenNumber}
                </p>
                <p className="mt-1 text-sm text-[#554E70]">
                  Ordered by <strong className="text-[#1C1830]">{confirmedOrder.userName}</strong>
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#16A34A]/25 p-4 text-left space-y-3 shadow-sm">
                <div className="grid grid-cols-2 gap-3 pb-3 border-b border-[#1C1830]/10 text-xs">
                  <div>
                    <p className="text-[#7E7796]">Pickup Time Slot</p>
                    <p className="mt-0.5 font-semibold text-[#1C1830]">
                      {confirmedOrder.pickupSlot}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[#7E7796]">Payment Mode</p>
                    <p className="mt-0.5 font-semibold text-[#1C1830]">
                      {confirmedOrder.paymentChannel}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#554E70]">Ordered Food Items</p>
                  {confirmedOrder.items.map((item) => (
                    <div key={item.menuItemId} className="flex justify-between text-sm">
                      <span className="text-[#1C1830]">
                        {item.quantity} × {item.name}
                      </span>
                      <span className="font-mono tabular-nums text-[#554E70]">
                        {formatINR(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-[#1C1830]/10 flex justify-between font-bold text-sm">
                  <span className="text-[#1C1830]">Total Paid</span>
                  <span className="font-mono text-base text-[#059669] tabular-nums">
                    {formatINR(confirmedOrder.totalAmount)}
                  </span>
                </div>

                {confirmedOrder.paymentTransactionId && (
                  <p className="text-[11px] font-mono text-[#7E7796] break-all pt-1">
                    Txn ID: {confirmedOrder.paymentTransactionId}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full py-3.5 rounded-xl bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#059669] transition-colors cursor-pointer"
              >
                Track My Order
              </button>
            </div>
          ) : reservation ? (
            /* STEP 2: ACTIVE 5-MINUTE TEMPORARY RESERVATION & MANDATORY ONLINE PAYMENT */
            <div className="space-y-5">
              <div className="rounded-xl bg-[#FFF5CC] border border-[#6C3CE9]/40 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Timer className="w-5 h-5 text-[#5428CA] shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-[#6C3CE9]">
                      Stock Temporarily Reserved (FCFS)
                    </p>
                    <p className="text-xs text-[#554E70]">
                      Complete payment before timer hits 00:00
                    </p>
                  </div>
                </div>
                <span className="font-mono text-2xl font-bold text-[#6C3CE9] tabular-nums shrink-0">
                  {formatCountdown(remainingMs)}
                </span>
              </div>

              <div className="rounded-xl bg-white border border-[#1C1830]/10 p-4 space-y-2.5">
                <div className="flex justify-between text-xs text-[#554E70]">
                  <span>Order ID</span>
                  <span className="font-mono font-semibold text-[#1C1830]">
                    {reservation.order.tokenNumber}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-[#554E70]">
                  <span>Pickup Window</span>
                  <span className="font-semibold text-[#1C1830]">
                    {reservation.order.pickupSlot}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-[#554E70]">
                  <span>Payment Method</span>
                  <span className="font-semibold text-[#1C1830]">
                    {reservation.order.paymentChannel}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-[#1C1830]/10 space-y-1.5">
                  {reservation.order.items.map((item) => (
                    <div key={item.menuItemId} className="flex justify-between text-sm">
                      <span className="text-[#1C1830]">
                        {item.quantity} × {item.name} ({formatINR(item.unitPrice)})
                      </span>
                      <span className="font-mono tabular-nums text-[#1C1830]">
                        {formatINR(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2.5 border-t border-[#1C1830]/10 flex justify-between font-bold">
                  <span className="text-[#1C1830]">Total Payable</span>
                  <span className="font-mono text-lg text-[#1C1830] tabular-nums">
                    {formatINR(reservation.order.totalAmount)}
                  </span>
                </div>
              </div>

              {reservation.paymentSession.mode === 'sandbox' ? (
                <div className="rounded-xl bg-white border border-[#1C1830]/15 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1C1830]">
                    <ShieldCheck className="w-4 h-4 text-[#1C1830]" />
                    <span>Server-Verified Payment Gateway (Test Mode)</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#554E70]">
                    Razorpay API keys are not yet configured in server environment variables. Use the signed test controls below to verify order confirmation or automatic stock release on failure/cancellation.
                  </p>
                  <button
                    type="button"
                    disabled={processingPayment}
                    onClick={() => void handleSandboxConfirm()}
                    className="w-full py-3 rounded-xl bg-[#1C1830] text-white text-sm font-semibold hover:bg-[#151126] disabled:opacity-50 cursor-pointer"
                  >
                    {processingPayment
                      ? 'Verifying Payment...'
                      : `Complete Verified Payment · ${formatINR(reservation.order.totalAmount)}`}
                  </button>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={processingPayment}
                      onClick={() => void handlePaymentFailure('failed')}
                      className="py-2.5 rounded-xl bg-[#FFE4E4] text-[#D63636] text-xs font-semibold hover:bg-[#FFC9C9] disabled:opacity-50 cursor-pointer"
                    >
                      Simulate Payment Fail
                    </button>
                    <button
                      type="button"
                      disabled={processingPayment}
                      onClick={() => void handlePaymentFailure('cancelled')}
                      className="py-2.5 rounded-xl bg-[#F1ECFF] text-[#1C1830] text-xs font-semibold hover:bg-[#DDD0FF] disabled:opacity-50 cursor-pointer"
                    >
                      Cancel &amp; Release Stock
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white border border-[#1C1830]/15 p-4 space-y-3 text-center">
                  <p className="text-xs text-[#554E70]">
                    Complete payment inside the Razorpay window to confirm your order.
                  </p>
                  <button
                    type="button"
                    disabled={processingPayment}
                    onClick={() => void handlePaymentFailure('cancelled')}
                    className="w-full py-2.5 rounded-xl bg-[#F1ECFF] text-[#1C1830] text-xs font-semibold hover:bg-[#DDD0FF] cursor-pointer"
                  >
                    Cancel Reservation &amp; Release Stock
                  </button>
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-[#FFE4E4] px-3.5 py-2.5 text-sm text-[#9F1239]">
                  {error}
                </div>
              )}
            </div>
          ) : lines.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              {paymentFailedMsg && (
                <div className="mb-4 rounded-xl bg-[#FFE4E4] border border-[#FF6B6B]/30 px-4 py-3 text-left flex items-start gap-2.5 text-sm text-[#D63636]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{paymentFailedMsg}</span>
                </div>
              )}
              <div className="mx-auto w-24 h-24 rounded-full bg-[#EDE4FF]/80 flex items-center justify-center mb-2">
                <svg viewBox="0 0 64 64" className="w-12 h-12 text-[#1C1830]" fill="none" aria-hidden="true">
                  <path d="M18 24h28l-3 26H21L18 24Z" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" fill="#F7F3FF" />
                  <path d="M25 24v-4a7 7 0 0 1 14 0v4" stroke="#6C3CE9" strokeWidth="3.2" strokeLinecap="round" />
                  <circle cx="27" cy="36" r="2.2" fill="#1C1830" />
                  <circle cx="37" cy="36" r="2.2" fill="#1C1830" />
                  <path d="M27.5 42.5c2.2 2 6.8 2 9 0" stroke="#6C3CE9" strokeWidth="2.8" strokeLinecap="round" />
                </svg>
              </div>
              <p className="font-display text-xl font-bold text-[#1C1830]">
                Your cart is feeling hungry
              </p>
              <p className="text-sm text-[#554E70] max-w-xs mx-auto">
                Add fresh Breakfast, Lunch, Snacks, or Beverages to lock your pickup slot.
              </p>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="mt-2 px-6 py-2.5 rounded-xl bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] shadow-sm cursor-pointer"
              >
                Explore Menu
              </button>
            </div>
          ) : (
            /* STEP 1: CART SUMMARY & ONLINE PAYMENT SELECTION */
            <div className="space-y-6">
              {paymentFailedMsg && (
                <div className="rounded-xl bg-[#FFE4E4] border border-[#FF6B6B]/30 px-4 py-3 flex items-start gap-2.5 text-sm text-[#D63636]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{paymentFailedMsg}</span>
                </div>
              )}

              <div className="divide-y divide-[#1C1830]/10">
                {lines.map((line) => {
                  const maxAllowed = Math.min(20, line.menuItem.availableStock);
                  return (
                    <div
                      key={line.menuItem.id}
                      className="py-3.5 first:pt-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#1C1830] truncate">
                          {line.menuItem.name}
                        </p>
                        <p className="text-xs text-[#554E70] font-mono tabular-nums mt-0.5">
                          {formatINR(line.menuItem.price)} each ·{' '}
                          <span
                            className={
                              line.menuItem.availableStock === 0
                                ? 'text-[#D63636] font-semibold'
                                : line.menuItem.availableStock < 5
                                  ? 'text-[#6C3CE9] font-semibold'
                                  : 'text-[#1C1830]'
                            }
                          >
                            {line.menuItem.availableStock === 0
                              ? 'OUT OF STOCK'
                              : `${line.menuItem.availableStock} left`}
                          </span>
                        </p>
                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="inline-flex items-center gap-1 bg-white border border-[#1C1830]/12 rounded-md p-0.5">
                            <button
                              type="button"
                              onClick={() => decrementItem(line.menuItem.id)}
                              aria-label={`Decrease quantity of ${line.menuItem.name}`}
                              className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#F7F3FF] text-[#1C1830] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-xs font-mono font-semibold tabular-nums text-[#1C1830]">
                              {line.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => addItem(line.menuItem)}
                              disabled={!line.menuItem.available || line.quantity >= maxAllowed}
                              aria-label={`Increase quantity of ${line.menuItem.name}`}
                              className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#F7F3FF] text-[#1C1830] disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(line.menuItem.id)}
                            className="p-1.5 text-[#7E7796] hover:text-[#FF6B6B] cursor-pointer"
                            aria-label={`Remove ${line.menuItem.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <span className="font-mono text-sm font-semibold text-[#1C1830] tabular-nums shrink-0">
                        {formatINR(line.menuItem.price * line.quantity)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Pickup slot picker — strictly 3 configurable canteen slots */}
              <div className="pt-4 border-t border-[#1C1830]/10">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#6C3CE9]" />
                    <span className="text-sm font-semibold text-[#1C1830]">
                      Select Pickup Time Slot
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#1C1830] bg-[#EDE4FF] px-2 py-0.5 rounded-full">
                    3 campus slots
                  </span>
                </div>

                {slots.length === 0 ? (
                  <div className="rounded-xl bg-white border border-[#1C1830]/12 px-3.5 py-2.5 text-xs text-[#554E70]">
                    Loading pickup slots...
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    {slots.slice(0, 3).map((slot) => {
                      const remaining = slot.remaining ?? Math.max(0, slot.capacity - slot.activeOrders);
                      const disabled = !slot.enabled || slot.isFull || slot.isExpired || remaining === 0;
                      const active = pickupSlot === slot.label;
                      const statusText = !slot.enabled
                        ? 'Closed'
                        : slot.isExpired
                          ? 'Expired'
                          : remaining === 0
                            ? 'Slot Full'
                            : `${remaining} left`;
                      return (
                        <button
                          key={slot.id || slot.label}
                          type="button"
                          disabled={disabled}
                          onClick={() => setPickupSlot(slot.label)}
                          className={`rounded-xl border p-3 text-left transition-all ${
                            disabled
                              ? 'bg-[#F1ECFF]/60 border-[#1C1830]/10 opacity-60 cursor-not-allowed'
                              : active
                                ? 'bg-[#FFF5CC] border-[#6C3CE9] shadow-sm cursor-pointer'
                                : 'bg-white border-[#1C1830]/15 hover:border-[#6C3CE9]/60 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-xs font-bold text-[#1C1830]">
                              {slot.label}
                            </span>
                            <span
                              className={`text-[10px] font-bold tabular-nums ${
                                disabled
                                  ? 'text-[#D63636]'
                                  : remaining <= 5
                                    ? 'text-[#6C3CE9]'
                                    : 'text-[#1C1830]'
                              }`}
                            >
                              {statusText}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#554E70] leading-tight truncate">
                            {slot.window}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mandatory Online Payment Channel Selector (NO Cash on Pickup) */}
              <div className="pt-4 border-t border-[#1C1830]/10">
                <p className="text-sm font-semibold text-[#1C1830] mb-1">
                  Online Payment Required
                </p>
                <p className="text-xs text-[#554E70] mb-3">
                  Cash on Pickup is disabled. Your stock will be held for 5 minutes once you proceed.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PAYMENT_CHANNELS.map((channel: PaymentChannel) => {
                    const active = paymentChannel === channel;
                    const Icon = channel.includes('Card') ? CreditCard : Smartphone;
                    return (
                      <button
                        key={channel}
                        type="button"
                        onClick={() => setPaymentChannel(channel)}
                        className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#FFF5CC] border-[#6C3CE9] text-[#1C1830] font-semibold'
                            : 'bg-white border-[#1C1830]/12 text-[#554E70] hover:border-[#1C1830]/30'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#5428CA]' : 'text-[#7E7796]'}`} />
                        <span className="text-xs truncate">{channel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="order-note" className="block text-sm font-semibold text-[#1C1830] mb-1.5">
                  Cooking Note (Optional)
                </label>
                <textarea
                  id="order-note"
                  rows={2}
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Less spicy, extra chutney..."
                  className="w-full p-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830] placeholder:text-[#7E7796] focus:outline-none focus:border-[#6C3CE9] resize-none"
                />
              </div>

              {error && (
                <div className="rounded-lg bg-[#FFE4E4] px-3.5 py-2.5 text-sm text-[#9F1239]">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {!confirmedOrder && !reservation && lines.length > 0 && (
          <div className="px-6 py-5 border-t border-[#1C1830]/10 bg-white space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#554E70]">Total Bill ({totalItems} items)</span>
              <span className="font-mono text-xl font-bold text-[#1C1830] tabular-nums">
                {formatINR(estimatedTotal)}
              </span>
            </div>
            <p className="text-xs text-[#7E7796]">
              First-come-first-served stock lock starts on the server when you proceed.
            </p>
            <button
              type="button"
              disabled={submitting || hasStockConflict || slotUnavailable}
              onClick={() => void handleReserveAndProceed()}
              className="w-full py-3.5 rounded-xl bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Reserving Stock...'
                : !user
                  ? 'Sign In & Proceed to Payment'
                  : hasStockConflict
                    ? 'Adjust Out-of-Stock Items First'
                    : slotUnavailable
                      ? 'Select an Available Pickup Slot'
                      : `Proceed to Payment · ${formatINR(estimatedTotal)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
