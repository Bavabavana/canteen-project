export type UserRole = 'student' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  rollNumber?: string;
  createdAt: string;
}

export type FoodCategory = 'VEG' | 'NON-VEG' | 'SNACKS' | 'BEVERAGES';

export type PaymentChannel =
  | 'UPI'
  | 'Google Pay'
  | 'PhonePe'
  | 'Paytm'
  | 'Debit Card'
  | 'Credit Card';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';

export type OrderStatus =
  | 'awaiting_payment'
  | 'confirmed'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'payment_failed'
  | 'expired'
  | 'cancelled';

export interface MenuItem {
  id: string;
  name: string;
  category: FoodCategory;
  description: string;
  price: number;
  prepMinutes: number;
  isVeg: boolean;
  available: boolean;
  featured: boolean;
  totalStock: number;
  confirmedStock: number;
  reservedStock: number;
  availableStock: number;
  imageUrl?: string;
  accentTone?: string;
  spiceLevel?: 'Mild' | 'Medium' | 'Spicy';
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  isVeg: boolean;
}

export interface Order {
  id: string;
  tokenNumber: string;
  userId: string;
  userName: string;
  userEmail: string;
  rollNumber?: string;
  items: OrderItem[];
  totalAmount: number;
  pickupSlot: string;
  paymentChannel: PaymentChannel;
  paymentStatus: PaymentStatus;
  paymentTransactionId?: string;
  gatewayOrderId?: string;
  gatewayMode: 'razorpay' | 'sandbox';
  status: OrderStatus;
  note?: string;
  reservedAt: string;
  reservationExpiresAt?: string;
  paidAt?: string;
  cancelledAt?: string;
  cancelledBy?: 'student' | 'admin' | 'system';
  cancellationReason?: string;
  refundStatus?: 'none' | 'pending' | 'refunded' | 'not_applicable';
  refundedAt?: string;
  refundTransactionId?: string;
  priorityNumber?: number;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryLogEntry {
  id: string;
  menuItemId: string;
  itemName: string;
  type:
    | 'RESERVE'
    | 'CONFIRM'
    | 'RELEASE_FAIL'
    | 'RELEASE_CANCEL'
    | 'RELEASE_EXPIRED'
    | 'ADMIN_RESTOCK'
    | 'ADMIN_ADJUST'
    | 'REFUND_RELEASE';
  quantityDelta: number;
  resultingAvailable: number;
  orderId?: string;
  tokenNumber?: string;
  actorEmail: string;
  timestamp: string;
  note: string;
}

export interface PickupSlot {
  id: string;
  label: string;
  window: string;
  activeOrders: number;
  capacity: number;
  remaining: number;
  enabled: boolean;
  isFull: boolean;
  isExpired: boolean;
  expiredManually?: boolean;
}

export interface SavingsConfig {
  baselineDailyWasteCost: number;
  wasteSavingPerPreOrder: number;
  baselineDailyOpCost: number;
  opSavingPerPreOrder: number;
  updatedAt: string;
}

export interface SavingsSeriesPoint {
  label: string;
  revenue: number;
  savings: number;
  wasteSavings: number;
  opSavings: number;
  refunds: number;
  orders: number;
  cancelled: number;
}

export interface SavingsAnalytics {
  selectedDate: string;
  totalOrdersToday: number;
  totalFoodSalesToday: number;
  totalCancelledOrders: number;
  totalRefundAmount: number;
  totalRevenueCollected: number;
  dailyWasteSaving: number;
  dailyOpSaving: number;
  dailySavingsAmount: number;
  weeklySavings: number;
  monthlySavings: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
  weeklyRefunds: number;
  monthlyRefunds: number;
  config: SavingsConfig;
  dailySeries: SavingsSeriesPoint[];
  weeklySeries: SavingsSeriesPoint[];
  monthlySeries: SavingsSeriesPoint[];
}

export interface SalesReport {
  dailyRevenue: number;
  dailyOrders: number;
  weeklyRevenue: number;
  weeklyOrders: number;
  monthlyRevenue: number;
  monthlyOrders: number;
  totalRevenue: number;
  successfulPayments: number;
  failedPayments: number;
  refundedPayments: number;
  refundedAmount: number;
  activeOrders: number;
  pendingOrdersCount?: number;
  completedOrders: number;
  averageOrderValue: number;
  dailySeries?: Array<{ label: string; revenue: number; orders: number }>;
  weeklySeries?: Array<{ label: string; revenue: number; orders: number }>;
  monthlySeries?: Array<{ label: string; revenue: number; orders: number }>;
  categoryBreakdown: Array<{
    category: FoodCategory;
    revenue: number;
    unitsSold: number;
  }>;
  itemOrderCounts: Array<{
    menuItemId: string;
    name: string;
    category: FoodCategory;
    ordersCount: number;
    unitsSold: number;
    revenue: number;
  }>;
  slotDemand: Array<{
    pickupSlot: string;
    orders: number;
    revenue: number;
  }>;
}

export interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  rollNumber?: string;
  createdAt: string;
  totalOrders: number;
  successfulOrders: number;
  totalSpent: number;
  lastOrderAt?: string;
  orders: Order[];
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface SetupStatus {
  adminSetupRequired: boolean;
  envAdminConfigured: boolean;
  adminEmailHint?: string;
  razorpayConfigured: boolean;
}

export interface ReservationResponse {
  order: Order;
  serverNow: string;
  paymentSession: {
    mode: 'razorpay' | 'sandbox';
    razorpayKeyId?: string;
    gatewayOrderId: string;
    amountPaise: number;
    currency: 'INR';
    sandboxSignature?: string;
  };
}

export const FOOD_CATEGORIES: FoodCategory[] = [
  'VEG',
  'NON-VEG',
  'SNACKS',
  'BEVERAGES',
];

export const PAYMENT_CHANNELS: PaymentChannel[] = [
  'UPI',
  'Google Pay',
  'PhonePe',
  'Paytm',
  'Debit Card',
  'Credit Card',
];

export const CATEGORY_META: Record<
  FoodCategory,
  {
    label: string;
    subtitle: string;
    headingClass: string;
    accentBgClass: string;
    borderClass: string;
    badgeTextClass: string;
    buttonClass: string;
    cardBgClass: string;
    imageSrc: string;
  }
> = {
  VEG: {
    label: 'Veg',
    subtitle: 'Fresh tiffins, meals & sizzling rice bowls',
    headingClass: 'text-[#065F46]',
    accentBgClass: 'bg-[#D6F8EC]',
    borderClass: 'border-[#10B981]/30',
    badgeTextClass: 'text-[#047857]',
    buttonClass: 'bg-[#10B981] hover:bg-[#059669] text-white',
    cardBgClass: 'bg-[#D6F8EC]',
    imageSrc: '/src/assets/images/dish_masala_dosa_1798608164182.jpg',
  },
  'NON-VEG': {
    label: 'Non-Veg',
    subtitle: 'Dum biryani, spicy Chicken 65 & noodles',
    headingClass: 'text-[#9F1239]',
    accentBgClass: 'bg-[#FFE4E4]',
    borderClass: 'border-[#FF6B6B]/35',
    badgeTextClass: 'text-[#D63636]',
    buttonClass: 'bg-[#FF6B6B] hover:bg-[#E84B4B] text-white',
    cardBgClass: 'bg-[#FFE4E4]',
    imageSrc: '/src/assets/images/dish_hyderabadi_biryani_1798608165148.jpg',
  },
  SNACKS: {
    label: 'Snacks',
    subtitle: 'Crispy samosas, burgers, fries & puffs',
    headingClass: 'text-[#784A00]',
    accentBgClass: 'bg-[#FFF5CC]',
    borderClass: 'border-[#FFD43B]/60',
    badgeTextClass: 'text-[#8F5B00]',
    buttonClass: 'bg-[#FFD43B] hover:bg-[#F2BD11] text-[#1C1830]',
    cardBgClass: 'bg-[#FFF5CC]',
    imageSrc: '/src/assets/images/dish_burger_fries_1798613627073.jpg',
  },
  BEVERAGES: {
    label: 'Beverages',
    subtitle: 'Cold coffee, thick shakes, chai & juices',
    headingClass: 'text-[#4A22B8]',
    accentBgClass: 'bg-[#EDE4FF]',
    borderClass: 'border-[#6C3CE9]/25',
    badgeTextClass: 'text-[#6C3CE9]',
    buttonClass: 'bg-[#6C3CE9] hover:bg-[#5428CA] text-white',
    cardBgClass: 'bg-[#EDE4FF]',
    imageSrc: '/src/assets/images/dish_cold_drinks_1798613627189.jpg',
  },
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; description: string; toneClass: string }
> = {
  awaiting_payment: {
    label: 'Awaiting Payment',
    description: 'Stock reserved for 5 minutes',
    toneClass: 'text-[#784A00] bg-[#FFF5CC]',
  },
  confirmed: {
    label: 'Order Placed',
    description: 'Payment Successful · Received by canteen',
    toneClass: 'text-[#4A22B8] bg-[#EDE4FF]',
  },
  accepted: {
    label: 'Accepted',
    description: 'Kitchen accepted your order',
    toneClass: 'text-[#4A22B8] bg-[#EDE4FF]',
  },
  preparing: {
    label: 'Preparing',
    description: 'Freshly cooking in kitchen',
    toneClass: 'text-[#784A00] bg-[#FFD43B]/75',
  },
  ready: {
    label: 'Ready for Pickup',
    description: 'Show pickup token at express counter',
    toneClass: 'text-white bg-[#10B981]',
  },
  completed: {
    label: 'Completed',
    description: 'Order picked up — enjoy your meal',
    toneClass: 'text-[#065F46] bg-[#D6F8EC]',
  },
  payment_failed: {
    label: 'Payment Failed',
    description: 'Payment failed — stock released',
    toneClass: 'text-[#9F1239] bg-[#FFE4E4]',
  },
  expired: {
    label: 'Reservation Expired',
    description: 'Payment window ended — stock released',
    toneClass: 'text-[#9F1239] bg-[#FFE4E4]',
  },
  cancelled: {
    label: 'Cancelled',
    description: 'Order cancelled',
    toneClass: 'text-[#9F1239] bg-[#FFE4E4]',
  },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; toneClass: string }
> = {
  pending: { label: 'Pending', toneClass: 'text-[#784A00] bg-[#FFF5CC]' },
  paid: { label: 'Paid', toneClass: 'text-[#065F46] bg-[#D6F8EC]' },
  failed: { label: 'Failed', toneClass: 'text-[#9F1239] bg-[#FFE4E4]' },
  expired: { label: 'Expired', toneClass: 'text-[#9F1239] bg-[#FFE4E4]' },
  refunded: { label: 'Refunded', toneClass: 'text-[#554E70] bg-[#EDE4FF]' },
};
