import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  FoodCategory,
  InventoryLogEntry,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  PaymentChannel,
  PaymentStatus,
  PickupSlot,
  SalesReport,
  SavingsAnalytics,
  SavingsConfig,
  SavingsSeriesPoint,
  User,
  UserRole,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Signing keys strictly from server env with ephemeral random fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const SANDBOX_PAYMENT_SECRET = crypto.randomBytes(32).toString('hex');

const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const ENV_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@smartcanteen.local').trim().toLowerCase();

const RAZORPAY_KEY_ID = (process.env.RAZORPAY_KEY_ID || '').trim();
const RAZORPAY_KEY_SECRET = (process.env.RAZORPAY_KEY_SECRET || '').trim();
const RAZORPAY_WEBHOOK_SECRET = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
const RAZORPAY_CONFIGURED = RAZORPAY_KEY_ID.length > 0 && RAZORPAY_KEY_SECRET.length > 0;

const RESERVATION_HOLD_MS = 5 * 60 * 1000; // 5 minutes
const CURRENT_MENU_VERSION = 3;

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'canteen-db.json');

interface StoredUser extends User {
  passwordHash: string;
}

interface StoredMenuItem {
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
  imageUrl?: string;
  accentTone?: string;
  spiceLevel?: 'Mild' | 'Medium' | 'Spicy';
  createdAt: string;
  updatedAt: string;
}

interface StoredOrder extends Order {
  idempotencyKey?: string;
}

interface StoredPickupSlot {
  id: string;
  label: string;
  window: string;
  capacity: number;
  enabled: boolean;
  expiredManually?: boolean;
}

interface CanteenDatabase {
  users: StoredUser[];
  menu: StoredMenuItem[];
  orders: StoredOrder[];
  inventoryLogs: InventoryLogEntry[];
  processedWebhookEvents: string[];
  pickupSlots: StoredPickupSlot[];
  savingsConfig: SavingsConfig;
  meta: {
    nextTokenNumber: number;
    adminClaimed: boolean;
    menuVersion: number;
  };
}

interface SessionPayload {
  sub: string;
  email: string;
  role: UserRole;
  name: string;
  exp: number;
}

interface AuthedRequest extends Request {
  user?: User;
}

const VALID_CATEGORIES: FoodCategory[] = ['VEG', 'NON-VEG', 'SNACKS', 'BEVERAGES'];
const VALID_PAYMENT_CHANNELS: PaymentChannel[] = [
  'UPI',
  'Google Pay',
  'PhonePe',
  'Paytm',
  'Debit Card',
  'Credit Card',
];
const VALID_SPICE_LEVELS = ['Mild', 'Medium', 'Spicy'] as const;

const DEFAULT_PICKUP_SLOTS: StoredPickupSlot[] = [
  { id: 'slot-1', label: '09:30 AM', window: 'Morning Break (09:30 – 10:00)', capacity: 50, enabled: true, expiredManually: false },
  { id: 'slot-2', label: '12:45 PM', window: 'Lunch Break (12:45 – 01:30)', capacity: 70, enabled: true, expiredManually: false },
  { id: 'slot-3', label: '03:30 PM', window: 'Evening Break (03:30 – 04:00)', capacity: 50, enabled: true, expiredManually: false },
];

const DEFAULT_SAVINGS_CONFIG: SavingsConfig = {
  baselineDailyWasteCost: 500,
  wasteSavingPerPreOrder: 15,
  baselineDailyOpCost: 300,
  opSavingPerPreOrder: 10,
  updatedAt: '2026-01-15T08:00:00.000Z',
};

const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  awaiting_payment: [],
  confirmed: ['accepted', 'preparing', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed'],
  completed: [],
  payment_failed: [],
  expired: [],
  cancelled: [],
};

const NOW_SEED = '2026-01-15T08:00:00.000Z';

function seedItem(
  id: string,
  name: string,
  category: FoodCategory,
  price: number,
  totalStock: number,
  description: string,
  opts: {
    prepMinutes?: number;
    isVeg?: boolean;
    featured?: boolean;
    imageUrl?: string;
    accentTone?: string;
    spiceLevel?: 'Mild' | 'Medium' | 'Spicy';
  } = {}
): StoredMenuItem {
  return {
    id,
    name,
    category,
    description,
    price,
    prepMinutes: opts.prepMinutes ?? 6,
    isVeg: opts.isVeg ?? category !== 'NON-VEG',
    available: true,
    featured: opts.featured ?? false,
    totalStock,
    confirmedStock: 0,
    imageUrl: opts.imageUrl,
    accentTone:
      opts.accentTone ??
      (category === 'VEG'
        ? 'forest'
        : category === 'NON-VEG'
          ? 'chili'
          : category === 'SNACKS'
            ? 'saffron'
            : 'espresso'),
    spiceLevel: opts.spiceLevel ?? 'Medium',
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
  };
}

// All 39 exact food items with exact prices, images, and initial stock quantities (Idly = 50 per spec)
const SEED_MENU: StoredMenuItem[] = [
  // ---- 1. VEG ITEMS (11) ----
  seedItem('veg-idly', 'Idly', 'VEG', 20, 50, 'Soft steamed rice cakes served hot with lentil sambar and coconut chutney.', {
    prepMinutes: 4, featured: true, imageUrl: '/src/assets/images/dish_idli_vada_1798608164466.jpg', spiceLevel: 'Mild',
  }),
  seedItem('veg-dosa', 'Dosa', 'VEG', 30, 40, 'Thin crisp golden fermented crepe served with fresh chutney and sambar.', {
    prepMinutes: 6, imageUrl: '/src/assets/images/dish_masala_dosa_1798608164182.jpg', spiceLevel: 'Mild',
  }),
  seedItem('veg-masala-dosa', 'Masala Dosa', 'VEG', 50, 35, 'Golden dosa filled with spiced potato masala, roasted onions, and served with chutneys.', {
    prepMinutes: 8, featured: true, imageUrl: '/src/assets/images/dish_masala_dosa_1798608164182.jpg', spiceLevel: 'Medium',
  }),
  seedItem('veg-pongal', 'Pongal', 'VEG', 35, 30, 'Creamy ghee ven pongal tempered with cashews, cumin, and black pepper.', {
    prepMinutes: 5, imageUrl: '/src/assets/images/dish_poori_pongal_1798613627492.jpg', spiceLevel: 'Mild',
  }),
  seedItem('veg-poori', 'Poori', 'VEG', 40, 30, 'Fluffy puffed golden wheat pooris paired with spiced potato masala.', {
    prepMinutes: 7, imageUrl: '/src/assets/images/dish_poori_pongal_1798613627492.jpg', spiceLevel: 'Medium',
  }),
  seedItem('veg-meals', 'Veg Meals', 'VEG', 80, 40, 'Complete South Indian banana-leaf thali with rice, sambar, rasam, kootu, poriyal, curd, and appalam.', {
    prepMinutes: 8, featured: true, imageUrl: '/src/assets/images/dish_veg_meals_1798613623853.jpg', spiceLevel: 'Medium',
  }),
  seedItem('veg-fried-rice', 'Veg Fried Rice', 'VEG', 60, 35, 'Wok-tossed basmati rice with crisp carrots, beans, cabbage, and spring onions.', {
    prepMinutes: 9, imageUrl: '/src/assets/images/dish_veg_fried_rice_1798613624963.jpg', spiceLevel: 'Medium',
  }),
  seedItem('veg-noodles', 'Veg Noodles', 'VEG', 60, 30, 'Stir-fried canteen noodles tossed with fresh vegetables and mild soy-pepper glaze.', {
    prepMinutes: 9, spiceLevel: 'Medium',
  }),
  seedItem('veg-chapathi', 'Chapathi (2 Pieces)', 'VEG', 30, 45, 'Two soft whole-wheat tawa chapathis served with flavorful vegetable kurma.', {
    prepMinutes: 6, spiceLevel: 'Mild',
  }),
  seedItem('veg-parotta', 'Parotta (2 Pieces)', 'VEG', 40, 35, 'Two flaky layered Malabar parottas served hot with veg salna.', {
    prepMinutes: 7, spiceLevel: 'Medium',
  }),
  seedItem('veg-paneer-rice', 'Paneer Rice', 'VEG', 70, 25, 'Aromatic spiced rice loaded with seared paneer cubes, peppers, and herbs.', {
    prepMinutes: 10, imageUrl: '/src/assets/images/dish_veg_fried_rice_1798613624963.jpg', spiceLevel: 'Medium',
  }),

  // ---- 2. NON-VEG ITEMS (8) ----
  seedItem('nonveg-chicken-biryani', 'Chicken Biryani', 'NON-VEG', 120, 35, 'Aromatic saffron dum biryani with tender spiced chicken, roasted cashews, and raita.', {
    prepMinutes: 10, isVeg: false, featured: true, imageUrl: '/src/assets/images/dish_hyderabadi_biryani_1798608165148.jpg', spiceLevel: 'Spicy',
  }),
  seedItem('nonveg-egg-biryani', 'Egg Biryani', 'NON-VEG', 90, 30, 'Fragrant spiced basmati biryani served with two masala-roasted eggs and raita.', {
    prepMinutes: 8, isVeg: false, imageUrl: '/src/assets/images/dish_hyderabadi_biryani_1798608165148.jpg', spiceLevel: 'Medium',
  }),
  seedItem('nonveg-chicken-fried-rice', 'Chicken Fried Rice', 'NON-VEG', 90, 30, 'Smoky wok-tossed rice with juicy chicken strips, egg, and crisp spring onions.', {
    prepMinutes: 10, isVeg: false, imageUrl: '/src/assets/images/dish_veg_fried_rice_1798613624963.jpg', spiceLevel: 'Medium',
  }),
  seedItem('nonveg-egg-fried-rice', 'Egg Fried Rice', 'NON-VEG', 70, 30, 'Classic fried rice tossed with scrambled egg, cracked pepper, and vegetables.', {
    prepMinutes: 8, isVeg: false, spiceLevel: 'Medium',
  }),
  seedItem('nonveg-chicken-noodles', 'Chicken Noodles', 'NON-VEG', 90, 25, 'Hot stir-fried noodles with spiced shredded chicken, egg, and crunchy peppers.', {
    prepMinutes: 10, isVeg: false, spiceLevel: 'Spicy',
  }),
  seedItem('nonveg-chicken-65', 'Chicken 65', 'NON-VEG', 100, 25, 'Crispy South Indian deep-fried spiced chicken tossed with curry leaves and lime.', {
    prepMinutes: 9, isVeg: false, featured: true, imageUrl: '/src/assets/images/dish_chicken_65_1798613625089.jpg', spiceLevel: 'Spicy',
  }),
  seedItem('nonveg-chicken-meals', 'Chicken Meals', 'NON-VEG', 130, 20, 'Full canteen non-veg meal with steamed rice, rich chicken gravy, rasam, and sides.', {
    prepMinutes: 10, isVeg: false, spiceLevel: 'Spicy',
  }),
  seedItem('nonveg-egg-dosa', 'Egg Dosa', 'NON-VEG', 50, 30, 'Crispy dosa layered with seasoned beaten egg, onions, black pepper, and chutney.', {
    prepMinutes: 7, isVeg: false, imageUrl: '/src/assets/images/dish_masala_dosa_1798608164182.jpg', spiceLevel: 'Medium',
  }),

  // ---- 3. SNACKS (10) ----
  seedItem('snack-samosa', 'Samosa', 'SNACKS', 15, 60, 'Crispy flaky triangle pastry stuffed with spiced potatoes, peas, and chutney.', {
    prepMinutes: 3, isVeg: true, featured: true, imageUrl: '/src/assets/images/dish_samosa_chai_1798608165331.jpg', spiceLevel: 'Medium',
  }),
  seedItem('snack-veg-puffs', 'Veg Puffs', 'SNACKS', 20, 40, 'Golden baked puff pastry filled with peppery onion-carrot masala.', {
    prepMinutes: 2, isVeg: true, imageUrl: '/src/assets/images/dish_paneer_roll_1798608162811.jpg', spiceLevel: 'Medium',
  }),
  seedItem('snack-egg-puffs', 'Egg Puffs', 'SNACKS', 25, 35, 'Flaky bakery puff pastry stuffed with spiced onion masala and boiled egg.', {
    prepMinutes: 2, isVeg: false, spiceLevel: 'Medium',
  }),
  seedItem('snack-sandwich', 'Sandwich', 'SNACKS', 40, 25, 'Toasted veggie sandwich with green chutney, crisp cucumber, tomato, and cheese.', {
    prepMinutes: 5, isVeg: true, imageUrl: '/src/assets/images/dish_paneer_roll_1798608162811.jpg', spiceLevel: 'Mild',
  }),
  seedItem('snack-burger', 'Burger', 'SNACKS', 60, 25, 'Sesame bun grilled veggie patty burger with lettuce, tomato, and melted cheese.', {
    prepMinutes: 7, isVeg: true, featured: true, imageUrl: '/src/assets/images/dish_burger_fries_1798613627073.jpg', spiceLevel: 'Mild',
  }),
  seedItem('snack-french-fries', 'French Fries', 'SNACKS', 50, 30, 'Hot golden crispy potato fries dusted with sea salt and served with ketchup.', {
    prepMinutes: 6, isVeg: true, imageUrl: '/src/assets/images/dish_burger_fries_1798613627073.jpg', spiceLevel: 'Mild',
  }),
  seedItem('snack-cutlet', 'Cutlet', 'SNACKS', 20, 40, 'Crunchy crumb-coated vegetable cutlet served warm with tomato ketchup.', {
    prepMinutes: 3, isVeg: true, spiceLevel: 'Medium',
  }),
  seedItem('snack-bajji', 'Bajji', 'SNACKS', 15, 50, 'Crispy gram-flour dipped hot onion and chili fritters with coconut chutney.', {
    prepMinutes: 4, isVeg: true, spiceLevel: 'Medium',
  }),
  seedItem('snack-vada', 'Vada', 'SNACKS', 10, 60, 'Freshly fried crisp medu vada with pepper and curry leaves.', {
    prepMinutes: 3, isVeg: true, imageUrl: '/src/assets/images/dish_idli_vada_1798608164466.jpg', spiceLevel: 'Mild',
  }),
  seedItem('snack-cake', 'Cake', 'SNACKS', 30, 20, 'Soft bakery sponge cake slice — fresh daily chocolate or vanilla treat.', {
    prepMinutes: 1, isVeg: true, spiceLevel: 'Mild', accentTone: 'amber',
  }),

  // ---- 4. BEVERAGES (10) ----
  seedItem('bev-tea', 'Tea', 'BEVERAGES', 10, 80, 'Hot brewed Indian milk tea infused with cardamom and crushed ginger.', {
    prepMinutes: 2, isVeg: true, imageUrl: '/src/assets/images/dish_samosa_chai_1798608165331.jpg', spiceLevel: 'Mild',
  }),
  seedItem('bev-coffee', 'Coffee', 'BEVERAGES', 15, 70, 'Steaming South Indian filter coffee frothed smooth with hot milk.', {
    prepMinutes: 2, isVeg: true, featured: true, spiceLevel: 'Mild', accentTone: 'espresso',
  }),
  seedItem('bev-milk', 'Milk', 'BEVERAGES', 15, 40, 'Warm sweetened fresh milk lightly flavored with cardamom.', {
    prepMinutes: 2, isVeg: true, spiceLevel: 'Mild', accentTone: 'espresso',
  }),
  seedItem('bev-badam-milk', 'Badam Milk', 'BEVERAGES', 25, 35, 'Rich saffron-almond milk served warm or chilled with crushed nuts.', {
    prepMinutes: 2, isVeg: true, spiceLevel: 'Mild', accentTone: 'amber',
  }),
  seedItem('bev-fresh-juice', 'Fresh Juice', 'BEVERAGES', 40, 30, 'Seasonal pressed fruit juice served chilled with no artificial flavors.', {
    prepMinutes: 4, isVeg: true, spiceLevel: 'Mild', accentTone: 'saffron',
  }),
  seedItem('bev-lemon-juice', 'Lemon Juice', 'BEVERAGES', 20, 45, 'Refreshing lime juice with a light twist of mint and chilled water.', {
    prepMinutes: 2, isVeg: true, spiceLevel: 'Mild', accentTone: 'forest',
  }),
  seedItem('bev-rose-milk', 'Rose Milk', 'BEVERAGES', 25, 35, 'Chilled pastel pink rose-infused milk topped with crushed pistachios.', {
    prepMinutes: 2, isVeg: true, imageUrl: '/src/assets/images/dish_cold_drinks_1798613627189.jpg', spiceLevel: 'Mild',
  }),
  seedItem('bev-cold-coffee', 'Cold Coffee', 'BEVERAGES', 40, 30, 'Frothy iced coffee blended creamy with milk and dark cocoa drizzle.', {
    prepMinutes: 3, isVeg: true, featured: true, imageUrl: '/src/assets/images/dish_cold_drinks_1798613627189.jpg', spiceLevel: 'Mild',
  }),
  seedItem('bev-milkshake', 'Milkshake', 'BEVERAGES', 50, 25, 'Thick creamy blended milkshake — rich chocolate, mango, or strawberry.', {
    prepMinutes: 4, isVeg: true, imageUrl: '/src/assets/images/dish_cold_drinks_1798613627189.jpg', spiceLevel: 'Mild',
  }),
  seedItem('bev-water-bottle', 'Water Bottle', 'BEVERAGES', 20, 100, 'Chilled sealed 1-litre packaged drinking water bottle.', {
    prepMinutes: 1, isVeg: true, spiceLevel: 'Mild', accentTone: 'forest',
  }),
];

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function saveDatabase(data: CanteenDatabase): void {
  ensureDataDir();
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

function normalizeLegacyOrder(raw: Record<string, unknown>): StoredOrder {
  const statusStr = String(raw.status || 'confirmed');
  const status: OrderStatus =
    statusStr === 'placed' || statusStr === 'pending'
      ? 'confirmed'
      : statusStr === 'awaiting_payment' ||
          statusStr === 'confirmed' ||
          statusStr === 'accepted' ||
          statusStr === 'preparing' ||
          statusStr === 'ready' ||
          statusStr === 'completed' ||
          statusStr === 'payment_failed' ||
          statusStr === 'expired' ||
          statusStr === 'cancelled'
        ? statusStr
        : 'confirmed';

  const paymentStatusStr = String(raw.paymentStatus || (status === 'cancelled' ? 'failed' : 'paid'));
  const paymentStatus: PaymentStatus =
    paymentStatusStr === 'pending' ||
    paymentStatusStr === 'paid' ||
    paymentStatusStr === 'failed' ||
    paymentStatusStr === 'expired' ||
    paymentStatusStr === 'refunded'
      ? paymentStatusStr
      : 'paid';

  const channelStr = String(raw.paymentChannel || 'UPI');
  const paymentChannel: PaymentChannel = VALID_PAYMENT_CHANNELS.includes(channelStr as PaymentChannel)
    ? (channelStr as PaymentChannel)
    : 'UPI';

  return {
    id: String(raw.id),
    tokenNumber: String(raw.tokenNumber),
    userId: String(raw.userId),
    userName: String(raw.userName),
    userEmail: String(raw.userEmail),
    rollNumber: typeof raw.rollNumber === 'string' ? raw.rollNumber : undefined,
    items: Array.isArray(raw.items) ? (raw.items as OrderItem[]) : [],
    totalAmount: Number(raw.totalAmount) || 0,
    pickupSlot: String(raw.pickupSlot || '12:45 PM'),
    paymentChannel,
    paymentStatus,
    paymentTransactionId:
      typeof raw.paymentTransactionId === 'string' ? raw.paymentTransactionId : undefined,
    gatewayOrderId: typeof raw.gatewayOrderId === 'string' ? raw.gatewayOrderId : undefined,
    gatewayMode: raw.gatewayMode === 'razorpay' ? 'razorpay' : 'sandbox',
    status,
    note: typeof raw.note === 'string' ? raw.note : undefined,
    reservedAt: typeof raw.reservedAt === 'string' ? raw.reservedAt : String(raw.createdAt),
    reservationExpiresAt:
      typeof raw.reservationExpiresAt === 'string' ? raw.reservationExpiresAt : undefined,
    paidAt: typeof raw.paidAt === 'string' ? raw.paidAt : undefined,
    cancelledAt: typeof raw.cancelledAt === 'string' ? raw.cancelledAt : undefined,
    cancelledBy:
      raw.cancelledBy === 'student' || raw.cancelledBy === 'admin' || raw.cancelledBy === 'system'
        ? raw.cancelledBy
        : undefined,
    cancellationReason:
      typeof raw.cancellationReason === 'string' ? raw.cancellationReason : undefined,
    refundStatus:
      raw.refundStatus === 'none' ||
      raw.refundStatus === 'pending' ||
      raw.refundStatus === 'refunded' ||
      raw.refundStatus === 'not_applicable'
        ? raw.refundStatus
        : paymentStatus === 'refunded'
          ? 'refunded'
          : undefined,
    refundedAt: typeof raw.refundedAt === 'string' ? raw.refundedAt : undefined,
    refundTransactionId:
      typeof raw.refundTransactionId === 'string' ? raw.refundTransactionId : undefined,
    createdAt: String(raw.createdAt),
    updatedAt: String(raw.updatedAt || raw.createdAt),
    idempotencyKey: typeof raw.idempotencyKey === 'string' ? raw.idempotencyKey : undefined,
  };
}

function loadDatabase(): CanteenDatabase {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const initial: CanteenDatabase = {
      users: [],
      menu: SEED_MENU,
      orders: [],
      inventoryLogs: [],
      processedWebhookEvents: [],
      pickupSlots: DEFAULT_PICKUP_SLOTS.map((s) => ({ ...s })),
      savingsConfig: { ...DEFAULT_SAVINGS_CONFIG },
      meta: {
        nextTokenNumber: 101,
        adminClaimed: false,
        menuVersion: CURRENT_MENU_VERSION,
      },
    };
    saveDatabase(initial);
    return initial;
  }

  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const users = Array.isArray(parsed.users) ? (parsed.users as StoredUser[]) : [];
  const orders = Array.isArray(parsed.orders)
    ? parsed.orders.map((o) => normalizeLegacyOrder(o as Record<string, unknown>))
    : [];
  const inventoryLogs = Array.isArray(parsed.inventoryLogs)
    ? (parsed.inventoryLogs as InventoryLogEntry[])
    : [];
  const processedWebhookEvents = Array.isArray(parsed.processedWebhookEvents)
    ? (parsed.processedWebhookEvents as string[])
    : [];

  const metaObj = (parsed.meta as Record<string, unknown>) || {};
  let menuVersion = typeof metaObj.menuVersion === 'number' ? metaObj.menuVersion : 1;
  const rawMenu = Array.isArray(parsed.menu) ? (parsed.menu as Array<Partial<StoredMenuItem>>) : [];

  const seedById = new Map(SEED_MENU.map((m) => [m.id, m]));
  let menu: StoredMenuItem[];
  let changed = false;

  if (menuVersion < CURRENT_MENU_VERSION) {
    // Preserve any existing items' names/prices/images while adding stock tracking cleanly
    const existingById = new Map(rawMenu.map((m) => [String(m.id), m]));
    menu = SEED_MENU.map((seed) => {
      const existing = existingById.get(seed.id);
      if (!existing) return seed;
      const totalStock =
        typeof existing.totalStock === 'number' && existing.totalStock >= 0
          ? existing.totalStock
          : seed.totalStock;
      const confirmedStock =
        typeof existing.confirmedStock === 'number' && existing.confirmedStock >= 0
          ? existing.confirmedStock
          : 0;
      return {
        ...seed,
        name: typeof existing.name === 'string' ? existing.name : seed.name,
        price: typeof existing.price === 'number' ? existing.price : seed.price,
        description:
          typeof existing.description === 'string' ? existing.description : seed.description,
        available: typeof existing.available === 'boolean' ? existing.available : seed.available,
        imageUrl: typeof existing.imageUrl === 'string' ? existing.imageUrl : seed.imageUrl,
        totalStock,
        confirmedStock: Math.min(confirmedStock, totalStock),
      };
    });
    // Include any custom admin-added items not in seed list
    for (const existing of rawMenu) {
      if (existing.id && !seedById.has(existing.id) && existing.name && existing.category) {
        const cat: FoodCategory = VALID_CATEGORIES.includes(existing.category as FoodCategory)
          ? (existing.category as FoodCategory)
          : 'VEG';
        menu.push({
          id: existing.id,
          name: existing.name,
          category: cat,
          description: existing.description || 'Fresh canteen special.',
          price: Number(existing.price) || 30,
          prepMinutes: Number(existing.prepMinutes) || 6,
          isVeg: Boolean(existing.isVeg),
          available: existing.available !== false,
          featured: Boolean(existing.featured),
          totalStock: typeof existing.totalStock === 'number' ? existing.totalStock : 30,
          confirmedStock: typeof existing.confirmedStock === 'number' ? existing.confirmedStock : 0,
          imageUrl: existing.imageUrl,
          accentTone: existing.accentTone,
          spiceLevel: existing.spiceLevel,
          createdAt: existing.createdAt || NOW_SEED,
          updatedAt: existing.updatedAt || NOW_SEED,
        });
      }
    }
    menuVersion = CURRENT_MENU_VERSION;
    changed = true;
  } else {
    menu = rawMenu.map((m) => ({
      ...(m as StoredMenuItem),
      totalStock: Math.max(0, Number(m.totalStock) || 0),
      confirmedStock: Math.max(0, Number(m.confirmedStock) || 0),
    }));
  }

  let pickupSlots: StoredPickupSlot[];
  if (Array.isArray(parsed.pickupSlots) && parsed.pickupSlots.length === 3) {
    pickupSlots = parsed.pickupSlots.map((rawSlot, idx) => {
      const s = (rawSlot || {}) as Partial<StoredPickupSlot>;
      const fallback = DEFAULT_PICKUP_SLOTS[idx];
      return {
        id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : fallback.id,
        label: typeof s.label === 'string' && s.label.trim() ? s.label.trim() : fallback.label,
        window: typeof s.window === 'string' && s.window.trim() ? s.window.trim() : fallback.window,
        capacity:
          typeof s.capacity === 'number' && Number.isFinite(s.capacity) && s.capacity >= 1
            ? Math.min(500, Math.round(s.capacity))
            : fallback.capacity,
        enabled: typeof s.enabled === 'boolean' ? s.enabled : true,
        expiredManually: Boolean(s.expiredManually),
      };
    });
  } else {
    pickupSlots = DEFAULT_PICKUP_SLOTS.map((s) => ({ ...s }));
    changed = true;
  }

  let savingsConfig: SavingsConfig;
  const rawSavings = parsed.savingsConfig as Partial<SavingsConfig> | undefined;
  if (rawSavings && typeof rawSavings === 'object') {
    savingsConfig = {
      baselineDailyWasteCost: Math.max(0, Number(rawSavings.baselineDailyWasteCost) || 0),
      wasteSavingPerPreOrder: Math.max(0, Number(rawSavings.wasteSavingPerPreOrder) || 0),
      baselineDailyOpCost: Math.max(0, Number(rawSavings.baselineDailyOpCost) || 0),
      opSavingPerPreOrder: Math.max(0, Number(rawSavings.opSavingPerPreOrder) || 0),
      updatedAt:
        typeof rawSavings.updatedAt === 'string'
          ? rawSavings.updatedAt
          : DEFAULT_SAVINGS_CONFIG.updatedAt,
    };
  } else {
    savingsConfig = { ...DEFAULT_SAVINGS_CONFIG };
    changed = true;
  }

  const nextDb: CanteenDatabase = {
    users,
    menu,
    orders,
    inventoryLogs,
    processedWebhookEvents,
    pickupSlots,
    savingsConfig,
    meta: {
      nextTokenNumber:
        typeof metaObj.nextTokenNumber === 'number' ? metaObj.nextTokenNumber : 101,
      adminClaimed: Boolean(metaObj.adminClaimed),
      menuVersion,
    },
  };

  if (changed) {
    saveDatabase(nextDb);
  }
  return nextDb;
}

let db = loadDatabase();

// ---- Atomic Mutex Transaction Queue ----
let txChain: Promise<unknown> = Promise.resolve();
function runTransaction<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = txChain.then(() => fn());
  txChain = next.catch(() => undefined);
  return next;
}

// ---- Real-Time Server-Sent Events (SSE) Hub ----
interface SseClient {
  id: string;
  res: Response;
}
const sseClients = new Set<SseClient>();

function broadcastEvent(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function getReservedStockMap(nowMs = Date.now()): Map<string, number> {
  const reserved = new Map<string, number>();
  for (const order of db.orders) {
    if (order.status !== 'awaiting_payment' || !order.reservationExpiresAt) continue;
    const expMs = Date.parse(order.reservationExpiresAt);
    if (Number.isNaN(expMs) || expMs <= nowMs) continue;
    for (const item of order.items) {
      reserved.set(item.menuItemId, (reserved.get(item.menuItemId) || 0) + item.quantity);
    }
  }
  return reserved;
}

function toPublicMenuItem(m: StoredMenuItem, reservedMap: Map<string, number>): MenuItem {
  const totalStock = Math.max(0, m.totalStock);
  const confirmedStock = Math.max(0, Math.min(totalStock, m.confirmedStock));
  const reservedStock = Math.max(0, reservedMap.get(m.id) || 0);
  const availableStock = Math.max(0, totalStock - confirmedStock - reservedStock);
  return {
    ...m,
    totalStock,
    confirmedStock,
    reservedStock,
    availableStock,
  };
}

function getPublicMenu(): MenuItem[] {
  const reservedMap = getReservedStockMap();
  return db.menu.map((m) => toPublicMenuItem(m, reservedMap));
}

function appendInventoryLog(entry: Omit<InventoryLogEntry, 'id' | 'timestamp'>): void {
  const record: InventoryLogEntry = {
    id: `inv_${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  db.inventoryLogs.unshift(record);
  if (db.inventoryLogs.length > 500) {
    db.inventoryLogs = db.inventoryLogs.slice(0, 500);
  }
}

function releaseExpiredReservations(): boolean {
  const nowMs = Date.now();
  let releasedAny = false;
  const expiredOrders: StoredOrder[] = [];

  for (const order of db.orders) {
    if (order.status !== 'awaiting_payment' || !order.reservationExpiresAt) continue;
    const expMs = Date.parse(order.reservationExpiresAt);
    if (!Number.isNaN(expMs) && expMs <= nowMs) {
      order.status = 'expired';
      order.paymentStatus = 'expired';
      order.updatedAt = new Date().toISOString();
      releasedAny = true;
      expiredOrders.push(order);
    }
  }

  if (releasedAny) {
    const reservedAfter = getReservedStockMap(nowMs);
    for (const order of expiredOrders) {
      for (const item of order.items) {
        const menuItem = db.menu.find((m) => m.id === item.menuItemId);
        if (!menuItem) continue;
        const pub = toPublicMenuItem(menuItem, reservedAfter);
        appendInventoryLog({
          menuItemId: menuItem.id,
          itemName: menuItem.name,
          type: 'RELEASE_EXPIRED',
          quantityDelta: item.quantity,
          resultingAvailable: pub.availableStock,
          orderId: order.id,
          tokenNumber: order.tokenNumber,
          actorEmail: 'system@smartcanteen',
          note: `5-minute payment window expired — released ${item.quantity} unit(s)`,
        });
      }
      broadcastEvent('order:update', { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus });
    }
    saveDatabase(db);
    broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: new Date().toISOString() });
  }
  return releasedAny;
}

// Background sweeper to auto-release expired 5-minute holds in real time
setInterval(() => {
  void runTransaction(() => {
    releaseExpiredReservations();
  });
}, 5000);

// ---- Crypto & Auth Helpers ----

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signSandboxOrder(gatewayOrderId: string, amountPaise: number, orderId: string): string {
  return crypto
    .createHmac('sha256', SANDBOX_PAYMENT_SECRET)
    .update(`${gatewayOrderId}|${amountPaise}|${orderId}`)
    .digest('hex');
}

function signSessionToken(user: User): string {
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function toPublicUser(u: StoredUser): User {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    rollNumber: u.rollNumber,
    createdAt: u.createdAt,
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function sanitizeImageUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed.slice(0, 500);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function hasClaimedAdmin(): boolean {
  return db.meta.adminClaimed || db.users.some((u) => u.role === 'admin');
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/[\s\-+()]/g, '');
  return /^\d{10,15}$/.test(digits);
}

function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').trim();
}

function computePickupSlots(): PickupSlot[] {
  return db.pickupSlots.slice(0, 3).map((slot) => {
    const activeOrders = db.orders.filter(
      (order) =>
        order.pickupSlot === slot.label &&
        (order.status === 'awaiting_payment' ||
          order.status === 'confirmed' ||
          order.status === 'accepted' ||
          order.status === 'preparing' ||
          order.status === 'ready')
    ).length;
    const remaining = Math.max(0, slot.capacity - activeOrders);
    const isFull = activeOrders >= slot.capacity;
    const isExpired = Boolean(slot.expiredManually);
    return {
      id: slot.id,
      label: slot.label,
      window: slot.window,
      activeOrders,
      capacity: slot.capacity,
      remaining,
      enabled: slot.enabled,
      isFull,
      isExpired,
      expiredManually: Boolean(slot.expiredManually),
    };
  });
}

function parseLocalDateKey(dateStr?: string): Date {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  return new Date();
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isWithinDays(iso: string, days: number, nowMs: number): boolean {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  return nowMs - ts <= days * 24 * 60 * 60 * 1000;
}

function isSameLocalDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

async function createRazorpayOrder(amountPaise: number, receipt: string): Promise<string> {
  const authHeader = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${authHeader}`,
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      payment_capture: 1,
    }),
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Payment gateway order creation failed (${response.status}): ${errText}`);
  }
  const data = (await response.json()) as { id?: string };
  if (!data.id) {
    throw new Error('Payment gateway did not return an order ID.');
  }
  return data.id;
}

function confirmOrderPayment(
  order: StoredOrder,
  paymentTransactionId: string,
  actorEmail: string,
  note: string
): void {
  if (order.paymentStatus === 'paid') {
    return; // Idempotent guard
  }
  order.paymentStatus = 'paid';
  order.paymentTransactionId = paymentTransactionId;
  order.status = 'confirmed';
  order.paidAt = new Date().toISOString();
  order.reservationExpiresAt = undefined;
  order.updatedAt = order.paidAt;

  for (const item of order.items) {
    const menuItem = db.menu.find((m) => m.id === item.menuItemId);
    if (!menuItem) continue;
    menuItem.confirmedStock = Math.min(menuItem.totalStock, menuItem.confirmedStock + item.quantity);
    menuItem.updatedAt = order.paidAt;
  }

  const reservedAfter = getReservedStockMap();
  for (const item of order.items) {
    const menuItem = db.menu.find((m) => m.id === item.menuItemId);
    if (!menuItem) continue;
    const pub = toPublicMenuItem(menuItem, reservedAfter);
    appendInventoryLog({
      menuItemId: menuItem.id,
      itemName: menuItem.name,
      type: 'CONFIRM',
      quantityDelta: 0,
      resultingAvailable: pub.availableStock,
      orderId: order.id,
      tokenNumber: order.tokenNumber,
      actorEmail,
      note,
    });
  }

  saveDatabase(db);
  broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: new Date().toISOString() });
  broadcastEvent('order:update', { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus });
}

function releaseReservation(
  order: StoredOrder,
  reason: 'RELEASE_FAIL' | 'RELEASE_CANCEL',
  actorEmail: string,
  note: string
): void {
  if (order.status !== 'awaiting_payment') {
    return; // Idempotent guard
  }
  order.status = reason === 'RELEASE_FAIL' ? 'payment_failed' : 'cancelled';
  order.paymentStatus = 'failed';
  order.reservationExpiresAt = undefined;
  order.updatedAt = new Date().toISOString();

  const reservedAfter = getReservedStockMap();
  for (const item of order.items) {
    const menuItem = db.menu.find((m) => m.id === item.menuItemId);
    if (!menuItem) continue;
    const pub = toPublicMenuItem(menuItem, reservedAfter);
    appendInventoryLog({
      menuItemId: menuItem.id,
      itemName: menuItem.name,
      type: reason,
      quantityDelta: item.quantity,
      resultingAvailable: pub.availableStock,
      orderId: order.id,
      tokenNumber: order.tokenNumber,
      actorEmail,
      note,
    });
  }

  saveDatabase(db);
  broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: new Date().toISOString() });
  broadcastEvent('order:update', { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus });
}

// Rate limiter for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (entry.count >= 25) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
    return;
  }
  entry.count += 1;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  if (payload.sub === 'env-admin' && ENV_ADMIN_PASSCODE) {
    req.user = {
      id: 'env-admin',
      name: 'Canteen Administrator',
      email: ENV_ADMIN_EMAIL,
      role: 'admin',
      createdAt: new Date(0).toISOString(),
    };
    next();
    return;
  }
  const stored = db.users.find((u) => u.id === payload.sub);
  if (!stored) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }
  req.user = toPublicUser(stored);
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user || req.user.role !== 'admin') {
      res.status(403).json({ error: 'Admin access is required for this action.' });
      return;
    }
    next();
  });
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Dedicated upload parser (strictly scoped to image upload endpoint)
app.use('/api/admin/upload-image', express.json({ limit: '4mb' }));

// Preserve raw body strictly for Razorpay webhook HMAC verification
app.use(
  express.json({
    limit: '100kb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve admin-uploaded food images safely (no directory listing, strict nosniff)
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
app.use('/uploads', express.static(UPLOAD_DIR, { index: false, maxAge: '7d' }));

// ---- Real-Time Server-Sent Events Stream ----

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const client: SseClient = { id: crypto.randomUUID(), res };
  sseClients.add(client);

  releaseExpiredReservations();
  res.write(
    `event: inventory:update\ndata: ${JSON.stringify({
      items: getPublicMenu(),
      serverNow: new Date().toISOString(),
    })}\n\n`
  );

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(client);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(client);
  });
});

// ---- Auth & Setup Status ----

app.get('/api/auth/setup-status', (_req, res) => {
  const envAdminConfigured = ENV_ADMIN_PASSCODE.length > 0;
  const adminSetupRequired = !envAdminConfigured && !hasClaimedAdmin();
  res.json({
    adminSetupRequired,
    envAdminConfigured,
    adminEmailHint: envAdminConfigured ? ENV_ADMIN_EMAIL : undefined,
    razorpayConfigured: RAZORPAY_CONFIGURED,
  });
});

app.post('/api/auth/claim-admin', checkAuthRateLimit, async (req, res) => {
  await runTransaction(() => {
    if (ENV_ADMIN_PASSCODE.length > 0) {
      res.status(403).json({ error: 'Admin access is configured via server environment variables.' });
      return;
    }
    if (hasClaimedAdmin()) {
      res.status(403).json({ error: 'An admin account has already been claimed. Please sign in.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Enter a valid administrator name (2–80 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const newAdmin: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      name,
      email,
      role: 'admin',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    db.users.push(newAdmin);
    db.meta.adminClaimed = true;
    saveDatabase(db);
    broadcastEvent('user:update', {
      userId: newAdmin.id,
      role: newAdmin.role,
      createdAt: newAdmin.createdAt,
    });

    const publicUser = toPublicUser(newAdmin);
    res.status(201).json({
      token: signSessionToken(publicUser),
      user: publicUser,
    });
  });
});

app.post('/api/auth/register', checkAuthRateLimit, async (req, res) => {
  await runTransaction(() => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phoneRaw = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const rollNumber = typeof req.body?.rollNumber === 'string' ? req.body.rollNumber.trim().toUpperCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid college email address.' });
      return;
    }
    if (!isValidPhone(phoneRaw)) {
      res.status(400).json({ error: 'Please enter a valid phone number (10–15 digits).' });
      return;
    }
    if (!rollNumber || rollNumber.length < 3 || rollNumber.length > 32) {
      res.status(400).json({ error: 'Please enter a unique Student ID / Roll Number (3–32 characters).' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (email === ENV_ADMIN_EMAIL && ENV_ADMIN_PASSCODE.length > 0) {
      res.status(409).json({ error: 'This email is reserved for canteen administration.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email is already registered.' });
      return;
    }
    if (db.users.some((u) => (u.rollNumber || '').trim().toUpperCase() === rollNumber)) {
      res.status(409).json({ error: 'An account with this Student ID / Roll Number is already registered.' });
      return;
    }

    const newUser: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      name,
      email,
      phone: normalizePhone(phoneRaw),
      role: 'student',
      rollNumber,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    saveDatabase(db);
    broadcastEvent('user:update', {
      userId: newUser.id,
      role: newUser.role,
      createdAt: newUser.createdAt,
    });

    const publicUser = toPublicUser(newUser);
    res.status(201).json({
      token: signSessionToken(publicUser),
      user: publicUser,
    });
  });
});

app.post('/api/auth/login', checkAuthRateLimit, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  if (ENV_ADMIN_PASSCODE.length > 0 && email === ENV_ADMIN_EMAIL) {
    if (timingSafeTextEqual(password, ENV_ADMIN_PASSCODE)) {
      const adminUser: User = {
        id: 'env-admin',
        name: 'Canteen Administrator',
        email: ENV_ADMIN_EMAIL,
        role: 'admin',
        createdAt: new Date(0).toISOString(),
      };
      res.json({
        token: signSessionToken(adminUser),
        user: adminUser,
      });
      return;
    }
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const stored = db.users.find((u) => u.email === email);
  if (!stored || !verifyPassword(password, stored.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const publicUser = toPublicUser(stored);
  res.json({
    token: signSessionToken(publicUser),
    user: publicUser,
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

// ---- Public Catalog & Slots ----

app.get('/api/menu', (_req, res) => {
  releaseExpiredReservations();
  res.json({ items: getPublicMenu(), serverNow: new Date().toISOString() });
});

app.get('/api/pickup-slots', (_req, res) => {
  releaseExpiredReservations();
  res.json({ slots: computePickupSlots() });
});

// ---- Atomic FCFS Stock Reservation & Mandatory Online Payment ----

app.post('/api/reservations', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const pickupSlot = typeof req.body?.pickupSlot === 'string' ? req.body.pickupSlot.trim() : '';
  const paymentChannelRaw = typeof req.body?.paymentChannel === 'string' ? req.body.paymentChannel.trim() : 'UPI';
  const idempotencyKey =
    typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim().slice(0, 100) : '';
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';

  if (!VALID_PAYMENT_CHANNELS.includes(paymentChannelRaw as PaymentChannel)) {
    res.status(400).json({ error: 'Online payment is mandatory. Please select UPI, Google Pay, PhonePe, Paytm, or Card.' });
    return;
  }
  const paymentChannel = paymentChannelRaw as PaymentChannel;

  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Your cart is empty. Add at least one dish.' });
    return;
  }
  if (rawItems.length > 39) {
    res.status(400).json({ error: 'Too many different items in one order.' });
    return;
  }

  try {
    const result = await runTransaction(async () => {
      releaseExpiredReservations();

      // Idempotency guard against double-clicks / duplicate network retries
      if (idempotencyKey) {
        const existing = db.orders.find(
          (o) =>
            o.userId === user.id &&
            o.idempotencyKey === idempotencyKey &&
            (o.status === 'awaiting_payment' || o.paymentStatus === 'paid')
        );
        if (existing) {
          const amountPaise = Math.round(existing.totalAmount * 100);
          return {
            duplicate: true as const,
            order: existing,
            amountPaise,
            gatewayOrderId: existing.gatewayOrderId || `sandbox_${existing.id}`,
          };
        }
      }

      const slotInfo = computePickupSlots().find((s) => s.label === pickupSlot);
      if (!slotInfo) {
        throw { status: 400, message: 'Please select a valid pickup time slot.' };
      }
      if (!slotInfo.enabled) {
        throw {
          status: 409,
          message: `The ${slotInfo.label} pickup slot is currently closed. Please choose another available slot.`,
        };
      }
      if (slotInfo.isExpired) {
        throw {
          status: 409,
          message: `The ${slotInfo.label} pickup slot has expired. Please choose an upcoming time slot.`,
        };
      }
      if (slotInfo.isFull || slotInfo.activeOrders >= slotInfo.capacity) {
        throw {
          status: 409,
          message: `The ${slotInfo.label} pickup slot is currently full. Please choose another time slot.`,
        };
      }

      // Merge duplicate menu item IDs and strictly validate positive integer quantities
      const qtyByItem = new Map<string, number>();
      for (const raw of rawItems) {
        const itemId = typeof raw?.menuItemId === 'string' ? raw.menuItemId.trim() : '';
        const quantity = Number(raw?.quantity);
        if (!itemId || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
          throw { status: 400, message: 'Each dish must have a valid quantity between 1 and 20.' };
        }
        const nextQty = (qtyByItem.get(itemId) || 0) + quantity;
        if (nextQty > 20) {
          throw { status: 400, message: 'Maximum 20 portions per item in one pre-order.' };
        }
        qtyByItem.set(itemId, nextQty);
      }

      // Atomic stock availability check (FCFS by server timestamp)
      const reservedMap = getReservedStockMap();
      const validatedItems: OrderItem[] = [];
      let serverTotal = 0;

      for (const [itemId, quantity] of qtyByItem.entries()) {
        const menuItem = db.menu.find((m) => m.id === itemId);
        if (!menuItem || !menuItem.available) {
          throw { status: 409, message: 'Sorry! This item is currently unavailable.' };
        }
        const pub = toPublicMenuItem(menuItem, reservedMap);
        if (pub.availableStock < quantity) {
          throw {
            status: 409,
            message:
              pub.availableStock === 0
                ? `Sorry! ${menuItem.name} is currently unavailable.`
                : `Sorry! Only ${pub.availableStock} ${menuItem.name} left right now.`,
          };
        }
        const lineTotal = Math.round(menuItem.price * quantity * 100) / 100;
        serverTotal += lineTotal;
        validatedItems.push({
          menuItemId: menuItem.id,
          name: menuItem.name,
          unitPrice: menuItem.price,
          quantity,
          lineTotal,
          isVeg: menuItem.isVeg,
        });
      }

      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const expiresIso = new Date(nowDate.getTime() + RESERVATION_HOLD_MS).toISOString();
      const tokenNumber = `SC-${db.meta.nextTokenNumber}`;
      const orderId = `ord_${crypto.randomUUID()}`;
      const amountPaise = Math.round(serverTotal * 100);

      let gatewayOrderId: string;
      let gatewayMode: 'razorpay' | 'sandbox';

      if (RAZORPAY_CONFIGURED) {
        gatewayOrderId = await createRazorpayOrder(amountPaise, tokenNumber);
        gatewayMode = 'razorpay';
      } else {
        gatewayOrderId = `sbx_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
        gatewayMode = 'sandbox';
      }

      db.meta.nextTokenNumber += 1;
      const order: StoredOrder = {
        id: orderId,
        tokenNumber,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        rollNumber: user.rollNumber,
        items: validatedItems,
        totalAmount: Math.round(serverTotal * 100) / 100,
        pickupSlot,
        paymentChannel,
        paymentStatus: 'pending',
        gatewayOrderId,
        gatewayMode,
        status: 'awaiting_payment',
        note: note || undefined,
        reservedAt: nowIso,
        reservationExpiresAt: expiresIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        idempotencyKey: idempotencyKey || undefined,
      };

      db.orders.unshift(order);

      const reservedAfter = getReservedStockMap(nowDate.getTime());
      for (const item of validatedItems) {
        const menuItem = db.menu.find((m) => m.id === item.menuItemId);
        if (!menuItem) continue;
        const pub = toPublicMenuItem(menuItem, reservedAfter);
        appendInventoryLog({
          menuItemId: menuItem.id,
          itemName: menuItem.name,
          type: 'RESERVE',
          quantityDelta: -item.quantity,
          resultingAvailable: pub.availableStock,
          orderId: order.id,
          tokenNumber: order.tokenNumber,
          actorEmail: user.email,
          note: `FCFS reservation held for 5 min (${paymentChannel})`,
        });
      }

      saveDatabase(db);
      broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: nowIso });
      broadcastEvent('order:update', { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus });

      return {
        duplicate: false as const,
        order,
        amountPaise,
        gatewayOrderId,
      };
    });

    const publicOrder: Order = { ...result.order };
    delete (publicOrder as Partial<StoredOrder>).idempotencyKey;

    res.status(result.duplicate ? 200 : 201).json({
      order: publicOrder,
      serverNow: new Date().toISOString(),
      paymentSession: {
        mode: result.order.gatewayMode,
        razorpayKeyId: result.order.gatewayMode === 'razorpay' ? RAZORPAY_KEY_ID : undefined,
        gatewayOrderId: result.gatewayOrderId,
        amountPaise: result.amountPaise,
        currency: 'INR',
        sandboxSignature:
          result.order.gatewayMode === 'sandbox'
            ? signSandboxOrder(result.gatewayOrderId, result.amountPaise, result.order.id)
            : undefined,
      },
    });
  } catch (err) {
    const known = err as { status?: number; message?: string };
    if (known?.status && known?.message) {
      res.status(known.status).json({ error: known.message });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to reserve stock right now.' });
  }
});

// Verify payment server-side and permanently confirm order
app.post('/api/payments/verify', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
  const gatewayOrderId = typeof req.body?.gatewayOrderId === 'string' ? req.body.gatewayOrderId.trim() : '';
  const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
  const signature = typeof req.body?.signature === 'string' ? req.body.signature.trim() : '';

  if (!orderId || !gatewayOrderId || !signature) {
    res.status(400).json({ error: 'Missing required payment verification details.' });
    return;
  }

  try {
    const order = await runTransaction(() => {
      releaseExpiredReservations();
      const target = db.orders.find((o) => o.id === orderId);
      if (!target) {
        throw { status: 404, message: 'Order reservation not found.' };
      }
      if (target.userId !== user.id && user.role !== 'admin') {
        throw { status: 403, message: 'You are not authorized to verify this order.' };
      }
      if (target.paymentStatus === 'paid') {
        return target; // Idempotent return
      }
      if (target.status === 'expired' || target.paymentStatus === 'expired') {
        throw { status: 409, message: 'Reservation expired after 5 minutes. Please place a new order.' };
      }
      if (target.status !== 'awaiting_payment') {
        throw { status: 409, message: 'This order is no longer awaiting payment.' };
      }
      if (target.gatewayOrderId !== gatewayOrderId) {
        throw { status: 400, message: 'Payment order reference mismatch.' };
      }

      const amountPaise = Math.round(target.totalAmount * 100);
      if (target.gatewayMode === 'razorpay') {
        if (!paymentId || !RAZORPAY_KEY_SECRET) {
          throw { status: 400, message: 'Payment gateway verification is unavailable.' };
        }
        const expected = crypto
          .createHmac('sha256', RAZORPAY_KEY_SECRET)
          .update(`${gatewayOrderId}|${paymentId}`)
          .digest('hex');
        if (!timingSafeTextEqual(signature, expected)) {
          throw { status: 400, message: 'Payment signature verification failed.' };
        }
        confirmOrderPayment(
          target,
          paymentId,
          user.email,
          `Razorpay payment verified (${target.paymentChannel})`
        );
      } else {
        const expected = signSandboxOrder(gatewayOrderId, amountPaise, target.id);
        if (!timingSafeTextEqual(signature, expected)) {
          throw { status: 400, message: 'Payment verification token mismatch.' };
        }
        const txId = `PAY-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
        confirmOrderPayment(
          target,
          txId,
          user.email,
          `Server-verified sandbox online payment (${target.paymentChannel})`
        );
      }
      return target;
    });

    const publicOrder: Order = { ...order };
    delete (publicOrder as Partial<StoredOrder>).idempotencyKey;
    res.json({ order: publicOrder });
  } catch (err) {
    const known = err as { status?: number; message?: string };
    if (known?.status && known?.message) {
      res.status(known.status).json({ error: known.message });
      return;
    }
    res.status(500).json({ error: 'Payment verification failed.' });
  }
});

// Handle failed or cancelled online payment -> immediately release reserved stock
app.post('/api/payments/fail', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
  const reason = req.body?.reason === 'cancelled' ? 'RELEASE_CANCEL' : 'RELEASE_FAIL';

  if (!orderId) {
    res.status(400).json({ error: 'Order ID is required.' });
    return;
  }

  try {
    const order = await runTransaction(() => {
      const target = db.orders.find((o) => o.id === orderId);
      if (!target) {
        throw { status: 404, message: 'Order reservation not found.' };
      }
      if (target.userId !== user.id && user.role !== 'admin') {
        throw { status: 403, message: 'You are not authorized to update this reservation.' };
      }
      if (target.paymentStatus === 'paid') {
        throw { status: 409, message: 'Payment has already been completed for this order.' };
      }
      releaseReservation(
        target,
        reason,
        user.email,
        reason === 'RELEASE_CANCEL'
          ? 'Customer cancelled payment — stock released immediately'
          : 'Online payment failed — stock released immediately'
      );
      return target;
    });

    const publicOrder: Order = { ...order };
    delete (publicOrder as Partial<StoredOrder>).idempotencyKey;
    res.json({ order: publicOrder });
  } catch (err) {
    const known = err as { status?: number; message?: string };
    res.status(known?.status || 500).json({ error: known?.message || 'Unable to release reservation.' });
  }
});

// Secure Razorpay Webhook handler (idempotent + HMAC-SHA256 verified)
app.post('/api/payments/webhook', async (req, res) => {
  if (!RAZORPAY_WEBHOOK_SECRET) {
    res.status(503).json({ error: 'Webhook secret not configured.' });
    return;
  }
  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!signature || !rawBody) {
    res.status(400).json({ error: 'Missing webhook signature or payload.' });
    return;
  }
  const expectedSig = crypto
    .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  if (!timingSafeTextEqual(signature, expectedSig)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  const eventId = String(req.headers['x-razorpay-event-id'] || '');
  const eventType = String(req.body?.event || '');
  const entity = req.body?.payload?.payment?.entity as
    | { id?: string; order_id?: string }
    | undefined;

  await runTransaction(() => {
    if (eventId && db.processedWebhookEvents.includes(eventId)) {
      return; // Idempotent webhook guard
    }
    if (entity?.order_id) {
      const target = db.orders.find((o) => o.gatewayOrderId === entity.order_id);
      if (target) {
        if (eventType === 'payment.captured' && entity.id) {
          confirmOrderPayment(
            target,
            entity.id,
            'webhook@razorpay',
            'Confirmed via verified Razorpay webhook'
          );
        } else if (eventType === 'payment.failed') {
          releaseReservation(
            target,
            'RELEASE_FAIL',
            'webhook@razorpay',
            'Payment failed via verified Razorpay webhook'
          );
        }
      }
    }
    if (eventId) {
      db.processedWebhookEvents.push(eventId);
      if (db.processedWebhookEvents.length > 500) {
        db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
      }
      saveDatabase(db);
    }
  });

  res.json({ received: true });
});

// ---- Customer Orders ----

app.get('/api/orders/mine', requireAuth, (req: AuthedRequest, res) => {
  releaseExpiredReservations();
  const userId = req.user!.id;
  const orders = db.orders
    .filter((o) => o.userId === userId)
    .map((o) => {
      const copy: Order = { ...o };
      delete (copy as Partial<StoredOrder>).idempotencyKey;
      return copy;
    });
  res.json({ orders, serverNow: new Date().toISOString() });
});

async function cancelAndRefundOrderInternal(
  order: StoredOrder,
  actor: User,
  reasonText: string | undefined,
  restoreStock: boolean
): Promise<void> {
  const nowIso = new Date().toISOString();
  const cleanReason =
    typeof reasonText === 'string' && reasonText.trim()
      ? reasonText.trim().slice(0, 240)
      : actor.role === 'admin'
        ? 'Cancelled by canteen administrator'
        : 'Cancelled by student before preparation started';

  if (order.status === 'awaiting_payment') {
    order.cancelledAt = nowIso;
    order.cancelledBy = actor.role === 'admin' ? 'admin' : 'student';
    order.cancellationReason = cleanReason;
    order.refundStatus = 'not_applicable';
    releaseReservation(order, 'RELEASE_CANCEL', actor.email, cleanReason);
    return;
  }

  // Paid order cancellation + refund handling + stock restoration
  let refundTxId = `RFND-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  if (
    order.paymentStatus === 'paid' &&
    order.gatewayMode === 'razorpay' &&
    RAZORPAY_CONFIGURED &&
    order.paymentTransactionId
  ) {
    try {
      const authHeader = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
      const resp = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(order.paymentTransactionId)}/refund`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Basic ${authHeader}`,
          },
          body: JSON.stringify({ amount: Math.round(order.totalAmount * 100) }),
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as { id?: string };
        if (data.id) refundTxId = data.id;
      }
    } catch {
      // Keep local audit refund reference if gateway network fails
    }
  }

  const wasPaid = order.paymentStatus === 'paid';
  order.status = 'cancelled';
  order.cancelledAt = nowIso;
  order.cancelledBy = actor.role === 'admin' ? 'admin' : 'student';
  order.cancellationReason = cleanReason;
  if (wasPaid) {
    order.paymentStatus = 'refunded';
    order.refundStatus = 'refunded';
    order.refundedAt = nowIso;
    order.refundTransactionId = refundTxId;
  }
  order.updatedAt = nowIso;

  if (restoreStock && wasPaid) {
    for (const item of order.items) {
      const menuItem = db.menu.find((m) => m.id === item.menuItemId);
      if (!menuItem) continue;
      menuItem.confirmedStock = Math.max(0, menuItem.confirmedStock - item.quantity);
      menuItem.updatedAt = nowIso;
    }
    const reservedAfter = getReservedStockMap();
    for (const item of order.items) {
      const menuItem = db.menu.find((m) => m.id === item.menuItemId);
      if (!menuItem) continue;
      const pub = toPublicMenuItem(menuItem, reservedAfter);
      appendInventoryLog({
        menuItemId: menuItem.id,
        itemName: menuItem.name,
        type: 'REFUND_RELEASE',
        quantityDelta: item.quantity,
        resultingAvailable: pub.availableStock,
        orderId: order.id,
        tokenNumber: order.tokenNumber,
        actorEmail: actor.email,
        note: `${actor.role === 'admin' ? 'Admin' : 'Student'} cancelled order (${refundTxId}) — restored ${item.quantity} unit(s)`,
      });
    }
  }

  saveDatabase(db);
  broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: nowIso });
  broadcastEvent('order:update', {
    orderId: order.id,
    status: order.status,
    paymentStatus: order.paymentStatus,
    cancelledAt: order.cancelledAt,
  });
}

// Student cancellation strictly BEFORE food preparation starts
app.post('/api/orders/:id/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;

  try {
    const order = await runTransaction(async () => {
      releaseExpiredReservations();
      const target = db.orders.find((o) => o.id === req.params.id);
      if (!target) {
        throw { status: 404, message: 'Order not found.' };
      }
      if (target.userId !== user.id && user.role !== 'admin') {
        throw { status: 403, message: 'You can only cancel your own orders.' };
      }
      if (target.status === 'cancelled') {
        throw { status: 409, message: 'This order has already been cancelled.' };
      }
      if (
        target.status !== 'awaiting_payment' &&
        target.status !== 'confirmed' &&
        target.status !== 'accepted'
      ) {
        throw {
          status: 409,
          message:
            'Orders cannot be cancelled once food preparation has started. Please check with the canteen counter.',
        };
      }
      await cancelAndRefundOrderInternal(target, user, reason, true);
      return target;
    });

    const publicOrder: Order = { ...order };
    delete (publicOrder as Partial<StoredOrder>).idempotencyKey;
    res.json({ order: publicOrder });
  } catch (err) {
    const known = err as { status?: number; message?: string };
    res.status(known?.status || 500).json({ error: known?.message || 'Unable to cancel order.' });
  }
});

// ---- Admin Menu & Real-Time Inventory Management ----

app.post('/api/menu', requireAdmin, async (req: AuthedRequest, res) => {
  await runTransaction(() => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = req.body?.category as FoodCategory;
    const price = Number(req.body?.price);
    const prepMinutes = Number(req.body?.prepMinutes);
    const totalStock = Number(req.body?.totalStock ?? 30);
    const isVeg = req.body?.isVeg !== undefined ? Boolean(req.body.isVeg) : category !== 'NON-VEG';
    const available = req.body?.available === undefined ? true : Boolean(req.body.available);
    const featured = Boolean(req.body?.featured);
    const spiceLevel = VALID_SPICE_LEVELS.includes(req.body?.spiceLevel)
      ? req.body.spiceLevel
      : 'Medium';
    const accentTone =
      typeof req.body?.accentTone === 'string'
        ? req.body.accentTone.trim()
        : category === 'VEG'
          ? 'forest'
          : category === 'NON-VEG'
            ? 'chili'
            : category === 'SNACKS'
              ? 'saffron'
              : 'espresso';
    const imageUrl = sanitizeImageUrl(req.body?.imageUrl);

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Dish name must be between 2 and 80 characters.' });
      return;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Select VEG, NON-VEG, SNACKS, or BEVERAGES.' });
      return;
    }
    if (description.length < 5 || description.length > 260) {
      res.status(400).json({ error: 'Description must be between 5 and 260 characters.' });
      return;
    }
    if (!Number.isFinite(price) || price <= 0 || price > 2000) {
      res.status(400).json({ error: 'Price must be between ₹1 and ₹2,000.' });
      return;
    }
    if (!Number.isInteger(prepMinutes) || prepMinutes < 1 || prepMinutes > 90) {
      res.status(400).json({ error: 'Prep time must be between 1 and 90 minutes.' });
      return;
    }
    if (!Number.isInteger(totalStock) || totalStock < 0 || totalStock > 5000) {
      res.status(400).json({ error: 'Stock quantity must be an integer between 0 and 5000.' });
      return;
    }

    const now = new Date().toISOString();
    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
    const newItem: StoredMenuItem = {
      id: `${slugBase || 'dish'}-${crypto.randomBytes(3).toString('hex')}`,
      name,
      category,
      description,
      price: Math.round(price * 100) / 100,
      prepMinutes,
      isVeg,
      available,
      featured,
      totalStock,
      confirmedStock: 0,
      imageUrl,
      accentTone,
      spiceLevel,
      createdAt: now,
      updatedAt: now,
    };

    db.menu.unshift(newItem);
    appendInventoryLog({
      menuItemId: newItem.id,
      itemName: newItem.name,
      type: 'ADMIN_RESTOCK',
      quantityDelta: totalStock,
      resultingAvailable: totalStock,
      actorEmail: req.user!.email,
      note: `New item created with initial stock of ${totalStock}`,
    });
    saveDatabase(db);
    broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: now });
    res.status(201).json({ item: toPublicMenuItem(newItem, getReservedStockMap()) });
  });
});

app.patch('/api/menu/:id', requireAdmin, async (req: AuthedRequest, res) => {
  await runTransaction(() => {
    releaseExpiredReservations();
    const item = db.menu.find((m) => m.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }

    if (req.body?.name !== undefined) {
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Dish name must be between 2 and 80 characters.' });
        return;
      }
      item.name = name;
    }
    if (req.body?.description !== undefined) {
      const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
      if (description.length < 5 || description.length > 260) {
        res.status(400).json({ error: 'Description must be between 5 and 260 characters.' });
        return;
      }
      item.description = description;
    }
    if (req.body?.category !== undefined) {
      if (!VALID_CATEGORIES.includes(req.body.category)) {
        res.status(400).json({ error: 'Invalid category.' });
        return;
      }
      item.category = req.body.category;
    }
    if (req.body?.price !== undefined) {
      const price = Number(req.body.price);
      if (!Number.isFinite(price) || price <= 0 || price > 2000) {
        res.status(400).json({ error: 'Price must be between ₹1 and ₹2,000.' });
        return;
      }
      item.price = Math.round(price * 100) / 100;
    }
    if (req.body?.prepMinutes !== undefined) {
      const prepMinutes = Number(req.body.prepMinutes);
      if (!Number.isInteger(prepMinutes) || prepMinutes < 1 || prepMinutes > 90) {
        res.status(400).json({ error: 'Prep time must be between 1 and 90 minutes.' });
        return;
      }
      item.prepMinutes = prepMinutes;
    }
    if (req.body?.isVeg !== undefined) {
      item.isVeg = Boolean(req.body.isVeg);
    }
    if (req.body?.available !== undefined) {
      item.available = Boolean(req.body.available);
    }
    if (req.body?.featured !== undefined) {
      item.featured = Boolean(req.body.featured);
    }
    if (req.body?.spiceLevel !== undefined && VALID_SPICE_LEVELS.includes(req.body.spiceLevel)) {
      item.spiceLevel = req.body.spiceLevel;
    }
    if (req.body?.imageUrl !== undefined) {
      const cleanedUrl = sanitizeImageUrl(req.body.imageUrl);
      if (req.body.imageUrl === '' || req.body.imageUrl === null) {
        item.imageUrl = undefined;
      } else if (cleanedUrl) {
        item.imageUrl = cleanedUrl;
      }
    }

    const reservedMap = getReservedStockMap();
    const currentlyReserved = reservedMap.get(item.id) || 0;

    if (req.body?.addStock !== undefined) {
      const delta = Number(req.body.addStock);
      if (!Number.isInteger(delta) || delta <= 0 || delta > 2000) {
        res.status(400).json({ error: 'Restock quantity must be a positive integer.' });
        return;
      }
      item.totalStock += delta;
      const pub = toPublicMenuItem(item, reservedMap);
      appendInventoryLog({
        menuItemId: item.id,
        itemName: item.name,
        type: 'ADMIN_RESTOCK',
        quantityDelta: delta,
        resultingAvailable: pub.availableStock,
        actorEmail: req.user!.email,
        note: `Admin added +${delta} stock (Total now ${item.totalStock})`,
      });
    } else if (req.body?.setAvailableStock !== undefined) {
      const targetAvail = Number(req.body.setAvailableStock);
      if (!Number.isInteger(targetAvail) || targetAvail < 0 || targetAvail > 5000) {
        res.status(400).json({ error: 'Available stock must be a non-negative integer.' });
        return;
      }
      const prevAvail = Math.max(0, item.totalStock - item.confirmedStock - currentlyReserved);
      item.totalStock = item.confirmedStock + currentlyReserved + targetAvail;
      appendInventoryLog({
        menuItemId: item.id,
        itemName: item.name,
        type: 'ADMIN_ADJUST',
        quantityDelta: targetAvail - prevAvail,
        resultingAvailable: targetAvail,
        actorEmail: req.user!.email,
        note: `Admin adjusted available stock from ${prevAvail} to ${targetAvail}`,
      });
    }

    item.updatedAt = new Date().toISOString();
    saveDatabase(db);
    broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: item.updatedAt });
    res.json({ item: toPublicMenuItem(item, reservedMap) });
  });
});

app.delete('/api/menu/:id', requireAdmin, async (req, res) => {
  await runTransaction(() => {
    const index = db.menu.findIndex((m) => m.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    db.menu.splice(index, 1);
    saveDatabase(db);
    broadcastEvent('inventory:update', { items: getPublicMenu(), serverNow: new Date().toISOString() });
    res.json({ deleted: true });
  });
});

// ---- Admin Image Upload, Orders, Refunds, Customers, Logs & Sales Reports ----

app.post('/api/admin/upload-image', requireAdmin, (req, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Please upload a valid PNG, JPG, or WebP image.' });
    return;
  }

  const extMap: Record<string, string> = { png: 'png', jpeg: 'jpg', jpg: 'jpg', webp: 'webp' };
  const ext = extMap[match[1]] || 'jpg';
  const buffer = Buffer.from(match[2], 'base64');

  if (buffer.length < 16 || buffer.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be smaller than 2 MB.' });
    return;
  }

  // Validate image magic bytes so non-image payloads cannot be uploaded
  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if ((ext === 'png' && !isPng) || (ext === 'jpg' && !isJpg) || (ext === 'webp' && !isWebp)) {
    res.status(400).json({ error: 'File content does not match the declared image format.' });
    return;
  }

  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  const filename = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOAD_DIR, filename);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }
  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({ imageUrl: `/uploads/${filename}` });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  releaseExpiredReservations();
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
  const paymentFilter = typeof req.query.payment === 'string' ? req.query.payment : 'all';

  // Compute server-timestamp FCFS priority queue position across active orders
  const activeQueue = db.orders
    .filter((o) =>
      o.status === 'awaiting_payment' ||
      o.status === 'confirmed' ||
      o.status === 'accepted' ||
      o.status === 'preparing' ||
      o.status === 'ready'
    )
    .sort((a, b) => Date.parse(a.reservedAt || a.createdAt) - Date.parse(b.reservedAt || b.createdAt));
  const priorityMap = new Map<string, number>();
  activeQueue.forEach((o, idx) => priorityMap.set(o.id, idx + 1));

  let list = db.orders;
  if (statusFilter !== 'all') {
    list = list.filter((order) => order.status === statusFilter);
  }
  if (paymentFilter !== 'all') {
    list = list.filter((order) => order.paymentStatus === paymentFilter);
  }

  const orders = list.map((o) => {
    const copy: Order = { ...o, priorityNumber: priorityMap.get(o.id) };
    delete (copy as Partial<StoredOrder>).idempotencyKey;
    return copy;
  });
  res.json({ orders });
});

app.get('/api/admin/customers', requireAdmin, (_req, res) => {
  releaseExpiredReservations();
  const students = db.users.filter((u) => u.role === 'student');
  const customers = students.map((student) => {
    const studentOrders = db.orders
      .filter((o) => o.userId === student.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((o) => {
        const copy: Order = { ...o };
        delete (copy as Partial<StoredOrder>).idempotencyKey;
        return copy;
      });
    const paidOrders = studentOrders.filter((o) => o.paymentStatus === 'paid');
    const totalSpent = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
    return {
      id: student.id,
      name: student.name,
      email: student.email,
      phone: student.phone,
      rollNumber: student.rollNumber,
      createdAt: student.createdAt,
      totalOrders: studentOrders.length,
      successfulOrders: paidOrders.length,
      totalSpent: Math.round(totalSpent * 100) / 100,
      lastOrderAt: studentOrders[0]?.createdAt,
      orders: studentOrders,
    };
  });
  customers.sort((a, b) => b.totalSpent - a.totalSpent || b.totalOrders - a.totalOrders);
  res.json({ customers });
});

app.get('/api/admin/ordered-students', requireAdmin, (req, res) => {
  releaseExpiredReservations();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const dateFilter = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';

  let list = db.orders.filter((o) => o.status !== 'awaiting_payment' || statusFilter === 'awaiting_payment');
  if (statusFilter !== 'all') {
    list = list.filter((o) => o.status === statusFilter);
  }
  if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
    const targetDate = parseLocalDateKey(dateFilter);
    list = list.filter((o) => isSameLocalDay(o.createdAt, targetDate));
  }
  if (search) {
    list = list.filter((o) => {
      const itemsText = o.items.map((i) => i.name).join(' ').toLowerCase();
      return (
        o.userName.toLowerCase().includes(search) ||
        o.userEmail.toLowerCase().includes(search) ||
        (o.rollNumber || '').toLowerCase().includes(search) ||
        o.tokenNumber.toLowerCase().includes(search) ||
        itemsText.includes(search)
      );
    });
  }

  const orders = list.map((o) => {
    const copy: Order = { ...o };
    delete (copy as Partial<StoredOrder>).idempotencyKey;
    return copy;
  });
  res.json({ orders });
});

app.get('/api/admin/cancelled-orders', requireAdmin, (_req, res) => {
  releaseExpiredReservations();
  const orders = db.orders
    .filter((o) => o.status === 'cancelled')
    .sort(
      (a, b) =>
        Date.parse(b.cancelledAt || b.updatedAt || b.createdAt) -
        Date.parse(a.cancelledAt || a.updatedAt || a.createdAt)
    )
    .map((o) => {
      const copy: Order = { ...o };
      delete (copy as Partial<StoredOrder>).idempotencyKey;
      return copy;
    });
  res.json({ orders });
});

app.get('/api/admin/pickup-slots', requireAdmin, (_req, res) => {
  releaseExpiredReservations();
  res.json({ slots: computePickupSlots() });
});

app.patch('/api/admin/pickup-slots', requireAdmin, async (req, res) => {
  await runTransaction(() => {
    const rawSlots = Array.isArray(req.body?.slots) ? req.body.slots : null;
    if (!rawSlots || rawSlots.length !== 3) {
      res.status(400).json({ error: 'Smart Canteen requires exactly 3 pickup time slots.' });
      return;
    }

    const updated: StoredPickupSlot[] = [];
    const seenLabels = new Set<string>();
    for (let i = 0; i < 3; i += 1) {
      const item = rawSlots[i] as Partial<StoredPickupSlot>;
      const label = typeof item?.label === 'string' ? item.label.trim() : '';
      const windowText = typeof item?.window === 'string' ? item.window.trim() : '';
      const capacity = Number(item?.capacity);
      if (!label || label.length > 24) {
        res.status(400).json({ error: `Slot ${i + 1} needs a valid label (1–24 chars).` });
        return;
      }
      if (seenLabels.has(label.toUpperCase())) {
        res.status(400).json({ error: `Duplicate slot label "${label}". Each of the 3 slots must be unique.` });
        return;
      }
      seenLabels.add(label.toUpperCase());
      if (!windowText || windowText.length > 64) {
        res.status(400).json({ error: `Slot ${i + 1} needs a valid window description.` });
        return;
      }
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
        res.status(400).json({ error: `Slot ${i + 1} capacity must be between 1 and 500.` });
        return;
      }
      updated.push({
        id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : `slot-${i + 1}`,
        label,
        window: windowText,
        capacity,
        enabled: item?.enabled !== false,
        expiredManually: Boolean(item?.expiredManually),
      });
    }

    db.pickupSlots = updated;
    saveDatabase(db);
    const computed = computePickupSlots();
    broadcastEvent('slots:update', { slots: computed });
    res.json({ slots: computed });
  });
});

app.get('/api/admin/savings', requireAdmin, (req, res) => {
  releaseExpiredReservations();
  const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const selectedDateObj = parseLocalDateKey(dateParam);
  const selectedDateKey = toLocalDateKey(selectedDateObj);
  const cfg = db.savingsConfig;

  const isSameDay = (iso: string, target: Date) => isSameLocalDay(iso, target);
  const round2 = (n: number) => Math.round(n * 100) / 100;

  // Orders on selected date
  const ordersOnDate = db.orders.filter(
    (o) => isSameDay(o.createdAt, selectedDateObj) && o.status !== 'payment_failed' && o.status !== 'expired'
  );
  const paidOnDate = db.orders.filter(
    (o) => o.paymentStatus === 'paid' && isSameDay(o.paidAt || o.createdAt, selectedDateObj)
  );
  const cancelledOnDate = db.orders.filter(
    (o) => o.status === 'cancelled' && isSameDay(o.cancelledAt || o.updatedAt || o.createdAt, selectedDateObj)
  );
  const refundedOnDate = db.orders.filter(
    (o) => o.paymentStatus === 'refunded' && isSameDay(o.refundedAt || o.cancelledAt || o.updatedAt, selectedDateObj)
  );

  const totalFoodSalesToday = round2(
    ordersOnDate.filter((o) => o.paymentStatus === 'paid' || o.paymentStatus === 'refunded').reduce((s, o) => s + o.totalAmount, 0)
  );
  const totalRefundAmount = round2(refundedOnDate.reduce((s, o) => s + o.totalAmount, 0));
  const totalRevenueCollected = round2(paidOnDate.reduce((s, o) => s + o.totalAmount, 0));

  // Savings strictly from real paid pre-order count × admin-configured cost reduction baselines (NEVER total sales!)
  const dailyWasteSaving = round2(paidOnDate.length * cfg.wasteSavingPerPreOrder);
  const dailyOpSaving = round2(paidOnDate.length * cfg.opSavingPerPreOrder);
  const dailySavingsAmount = round2(dailyWasteSaving + dailyOpSaving);

  const endOfSelectedMs = new Date(
    selectedDateObj.getFullYear(),
    selectedDateObj.getMonth(),
    selectedDateObj.getDate(),
    23,
    59,
    59,
    999
  ).getTime();

  const inRangeDays = (iso: string, days: number) => {
    const t = Date.parse(iso);
    return !Number.isNaN(t) && t <= endOfSelectedMs && t > endOfSelectedMs - days * 86_400_000;
  };

  const paidWeek = db.orders.filter((o) => o.paymentStatus === 'paid' && inRangeDays(o.paidAt || o.createdAt, 7));
  const paidMonth = db.orders.filter((o) => o.paymentStatus === 'paid' && inRangeDays(o.paidAt || o.createdAt, 30));
  const refundedWeek = db.orders.filter(
    (o) => o.paymentStatus === 'refunded' && inRangeDays(o.refundedAt || o.cancelledAt || o.updatedAt, 7)
  );
  const refundedMonth = db.orders.filter(
    (o) => o.paymentStatus === 'refunded' && inRangeDays(o.refundedAt || o.cancelledAt || o.updatedAt, 30)
  );

  const perOrderTotalSaving = cfg.wasteSavingPerPreOrder + cfg.opSavingPerPreOrder;

  const dailyBuckets: SavingsSeriesPoint[] = [
    { label: '08–10 AM', revenue: 0, savings: 0, wasteSavings: 0, opSavings: 0, refunds: 0, orders: 0, cancelled: 0 },
    { label: '10–12 PM', revenue: 0, savings: 0, wasteSavings: 0, opSavings: 0, refunds: 0, orders: 0, cancelled: 0 },
    { label: '12–02 PM', revenue: 0, savings: 0, wasteSavings: 0, opSavings: 0, refunds: 0, orders: 0, cancelled: 0 },
    { label: '02–04 PM', revenue: 0, savings: 0, wasteSavings: 0, opSavings: 0, refunds: 0, orders: 0, cancelled: 0 },
    { label: '04–06 PM', revenue: 0, savings: 0, wasteSavings: 0, opSavings: 0, refunds: 0, orders: 0, cancelled: 0 },
  ];
  const bucketIdx = (iso: string) => {
    const h = new Date(iso).getHours();
    if (h >= 16) return 4;
    if (h >= 14) return 3;
    if (h >= 12) return 2;
    if (h >= 10) return 1;
    return 0;
  };
  for (const o of paidOnDate) {
    const b = dailyBuckets[bucketIdx(o.paidAt || o.createdAt)];
    b.revenue = round2(b.revenue + o.totalAmount);
    b.wasteSavings = round2(b.wasteSavings + cfg.wasteSavingPerPreOrder);
    b.opSavings = round2(b.opSavings + cfg.opSavingPerPreOrder);
    b.savings = round2(b.wasteSavings + b.opSavings);
    b.orders += 1;
  }
  for (const o of cancelledOnDate) {
    const b = dailyBuckets[bucketIdx(o.cancelledAt || o.updatedAt || o.createdAt)];
    b.cancelled += 1;
    if (o.paymentStatus === 'refunded') b.refunds = round2(b.refunds + o.totalAmount);
  }

  const weeklySeries: SavingsSeriesPoint[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(selectedDateObj);
    d.setDate(selectedDateObj.getDate() - i);
    const p = db.orders.filter((o) => o.paymentStatus === 'paid' && isSameDay(o.paidAt || o.createdAt, d));
    const c = db.orders.filter(
      (o) => o.status === 'cancelled' && isSameDay(o.cancelledAt || o.updatedAt || o.createdAt, d)
    );
    const r = db.orders.filter(
      (o) => o.paymentStatus === 'refunded' && isSameDay(o.refundedAt || o.cancelledAt || o.updatedAt, d)
    );
    const ws = round2(p.length * cfg.wasteSavingPerPreOrder);
    const os = round2(p.length * cfg.opSavingPerPreOrder);
    weeklySeries.push({
      label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
      revenue: round2(p.reduce((s, o) => s + o.totalAmount, 0)),
      wasteSavings: ws,
      opSavings: os,
      savings: round2(ws + os),
      refunds: round2(r.reduce((s, o) => s + o.totalAmount, 0)),
      orders: p.length,
      cancelled: c.length,
    });
  }

  const monthlySeries: SavingsSeriesPoint[] = [];
  for (let w = 3; w >= 0; w -= 1) {
    const endMs = endOfSelectedMs - w * 7 * 86_400_000;
    const startMs = endMs - 7 * 86_400_000;
    const inWin = (iso: string) => {
      const t = Date.parse(iso);
      return !Number.isNaN(t) && t > startMs && t <= endMs;
    };
    const p = db.orders.filter((o) => o.paymentStatus === 'paid' && inWin(o.paidAt || o.createdAt));
    const c = db.orders.filter((o) => o.status === 'cancelled' && inWin(o.cancelledAt || o.updatedAt || o.createdAt));
    const r = db.orders.filter((o) => o.paymentStatus === 'refunded' && inWin(o.refundedAt || o.cancelledAt || o.updatedAt));
    const ws = round2(p.length * cfg.wasteSavingPerPreOrder);
    const os = round2(p.length * cfg.opSavingPerPreOrder);
    monthlySeries.push({
      label: w === 0 ? 'Current Wk' : `${w}w Ago`,
      revenue: round2(p.reduce((s, o) => s + o.totalAmount, 0)),
      wasteSavings: ws,
      opSavings: os,
      savings: round2(ws + os),
      refunds: round2(r.reduce((s, o) => s + o.totalAmount, 0)),
      orders: p.length,
      cancelled: c.length,
    });
  }

  const analytics: SavingsAnalytics = {
    selectedDate: selectedDateKey,
    totalOrdersToday: ordersOnDate.length,
    totalFoodSalesToday,
    totalCancelledOrders: cancelledOnDate.length,
    totalRefundAmount,
    totalRevenueCollected,
    dailyWasteSaving,
    dailyOpSaving,
    dailySavingsAmount,
    weeklySavings: round2(paidWeek.length * perOrderTotalSaving),
    monthlySavings: round2(paidMonth.length * perOrderTotalSaving),
    weeklyRevenue: round2(paidWeek.reduce((s, o) => s + o.totalAmount, 0)),
    monthlyRevenue: round2(paidMonth.reduce((s, o) => s + o.totalAmount, 0)),
    weeklyRefunds: round2(refundedWeek.reduce((s, o) => s + o.totalAmount, 0)),
    monthlyRefunds: round2(refundedMonth.reduce((s, o) => s + o.totalAmount, 0)),
    config: cfg,
    dailySeries: dailyBuckets,
    weeklySeries,
    monthlySeries,
  };

  res.json({ analytics });
});

app.patch('/api/admin/savings-config', requireAdmin, async (req, res) => {
  await runTransaction(() => {
    const parseNonNeg = (v: unknown, fallback: number) => {
      if (v === undefined) return fallback;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100000) return NaN;
      return Math.round(n * 100) / 100;
    };

    const baselineDailyWasteCost = parseNonNeg(
      req.body?.baselineDailyWasteCost,
      db.savingsConfig.baselineDailyWasteCost
    );
    const wasteSavingPerPreOrder = parseNonNeg(
      req.body?.wasteSavingPerPreOrder,
      db.savingsConfig.wasteSavingPerPreOrder
    );
    const baselineDailyOpCost = parseNonNeg(
      req.body?.baselineDailyOpCost,
      db.savingsConfig.baselineDailyOpCost
    );
    const opSavingPerPreOrder = parseNonNeg(
      req.body?.opSavingPerPreOrder,
      db.savingsConfig.opSavingPerPreOrder
    );

    if (
      Number.isNaN(baselineDailyWasteCost) ||
      Number.isNaN(wasteSavingPerPreOrder) ||
      Number.isNaN(baselineDailyOpCost) ||
      Number.isNaN(opSavingPerPreOrder)
    ) {
      res.status(400).json({ error: 'All baseline savings values must be non-negative numbers.' });
      return;
    }

    db.savingsConfig = {
      baselineDailyWasteCost,
      wasteSavingPerPreOrder,
      baselineDailyOpCost,
      opSavingPerPreOrder,
      updatedAt: new Date().toISOString(),
    };
    saveDatabase(db);
    broadcastEvent('order:update', { type: 'savings_config' });
    res.json({ config: db.savingsConfig });
  });
});

app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res) => {
  await runTransaction(() => {
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const nextStatus = req.body?.status as OrderStatus;
    if (!ALLOWED_STATUS_TRANSITIONS[order.status]?.includes(nextStatus)) {
      res.status(409).json({
        error: `Cannot move order from "${order.status}" to "${nextStatus}".`,
      });
      return;
    }
    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();
    saveDatabase(db);
    broadcastEvent('order:update', { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus });
    res.json({ order });
  });
});

app.post('/api/admin/orders/:id/refund', requireAdmin, async (req: AuthedRequest, res) => {
  await runTransaction(async () => {
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.paymentStatus !== 'paid') {
      res.status(409).json({ error: 'Only paid orders can be refunded.' });
      return;
    }
    if (order.status === 'completed') {
      res.status(409).json({ error: 'Completed orders cannot be cancelled and refunded.' });
      return;
    }

    const restoreStock = req.body?.restoreStock !== false;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    await cancelAndRefundOrderInternal(order, req.user!, reason, restoreStock);

    const publicOrder: Order = { ...order };
    delete (publicOrder as Partial<StoredOrder>).idempotencyKey;
    res.json({ order: publicOrder });
  });
});

app.get('/api/admin/inventory-logs', requireAdmin, (_req, res) => {
  res.json({ logs: db.inventoryLogs.slice(0, 120) });
});

app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  const nowDate = new Date();
  const nowMs = nowDate.getTime();

  const paidOrders = db.orders.filter((o) => o.paymentStatus === 'paid');
  const failedOrders = db.orders.filter(
    (o) => o.paymentStatus === 'failed' || o.paymentStatus === 'expired'
  );
  const refundedOrders = db.orders.filter((o) => o.paymentStatus === 'refunded');
  const activeOrders = paidOrders.filter(
    (o) => o.status === 'confirmed' || o.status === 'accepted' || o.status === 'preparing' || o.status === 'ready'
  );
  const completedOrders = paidOrders.filter((o) => o.status === 'completed');

  const dailyList = paidOrders.filter((o) => isSameLocalDay(o.paidAt || o.createdAt, nowDate));
  const weeklyList = paidOrders.filter((o) => isWithinDays(o.paidAt || o.createdAt, 7, nowMs));
  const monthlyList = paidOrders.filter((o) => isWithinDays(o.paidAt || o.createdAt, 30, nowMs));

  const sumAmount = (list: StoredOrder[]) => list.reduce((s, o) => s + o.totalAmount, 0);

  const menuById = new Map(db.menu.map((m) => [m.id, m]));
  const categoryStats = new Map<FoodCategory, { revenue: number; unitsSold: number }>();
  for (const cat of VALID_CATEGORIES) {
    categoryStats.set(cat, { revenue: 0, unitsSold: 0 });
  }

  const itemStats = new Map<
    string,
    { menuItemId: string; name: string; category: FoodCategory; ordersCount: number; unitsSold: number; revenue: number }
  >();
  const slotStats = new Map<string, { pickupSlot: string; orders: number; revenue: number }>();

  for (const order of paidOrders) {
    const slotEntry = slotStats.get(order.pickupSlot) || {
      pickupSlot: order.pickupSlot,
      orders: 0,
      revenue: 0,
    };
    slotEntry.orders += 1;
    slotEntry.revenue += order.totalAmount;
    slotStats.set(order.pickupSlot, slotEntry);

    for (const item of order.items) {
      const cat: FoodCategory = menuById.get(item.menuItemId)?.category || (item.isVeg ? 'VEG' : 'NON-VEG');
      const catEntry = categoryStats.get(cat) || { revenue: 0, unitsSold: 0 };
      catEntry.revenue += item.lineTotal;
      catEntry.unitsSold += item.quantity;
      categoryStats.set(cat, catEntry);

      const itemEntry = itemStats.get(item.menuItemId) || {
        menuItemId: item.menuItemId,
        name: item.name,
        category: cat,
        ordersCount: 0,
        unitsSold: 0,
        revenue: 0,
      };
      itemEntry.ordersCount += 1;
      itemEntry.unitsSold += item.quantity;
      itemEntry.revenue += item.lineTotal;
      itemStats.set(item.menuItemId, itemEntry);
    }
  }

  const totalRevenue = sumAmount(paidOrders);

  // Build real-time Daily (hourly buckets for today), Weekly (last 7 days), and Monthly (4 weeks) series
  const dailyBuckets: Array<{ hour: number; label: string; revenue: number; orders: number }> = [
    { hour: 8, label: '8 AM', revenue: 0, orders: 0 },
    { hour: 10, label: '10 AM', revenue: 0, orders: 0 },
    { hour: 12, label: '12 PM', revenue: 0, orders: 0 },
    { hour: 14, label: '2 PM', revenue: 0, orders: 0 },
    { hour: 16, label: '4 PM', revenue: 0, orders: 0 },
    { hour: 18, label: '6 PM', revenue: 0, orders: 0 },
  ];
  for (const order of dailyList) {
    const h = new Date(order.paidAt || order.createdAt).getHours();
    let idx = 0;
    if (h >= 18) idx = 5;
    else if (h >= 16) idx = 4;
    else if (h >= 14) idx = 3;
    else if (h >= 12) idx = 2;
    else if (h >= 10) idx = 1;
    dailyBuckets[idx].revenue = Math.round((dailyBuckets[idx].revenue + order.totalAmount) * 100) / 100;
    dailyBuckets[idx].orders += 1;
  }

  const weeklySeries: Array<{ label: string; revenue: number; orders: number }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(nowDate);
    d.setDate(nowDate.getDate() - i);
    const matching = paidOrders.filter((o) => isSameLocalDay(o.paidAt || o.createdAt, d));
    weeklySeries.push({
      label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      revenue: Math.round(sumAmount(matching) * 100) / 100,
      orders: matching.length,
    });
  }

  const monthlySeries: Array<{ label: string; revenue: number; orders: number }> = [];
  for (let w = 3; w >= 0; w -= 1) {
    const endMs = nowMs - w * 7 * 24 * 60 * 60 * 1000;
    const startMs = endMs - 7 * 24 * 60 * 60 * 1000;
    const matching = paidOrders.filter((o) => {
      const t = Date.parse(o.paidAt || o.createdAt);
      return t > startMs && t <= endMs;
    });
    monthlySeries.push({
      label: w === 0 ? 'This Week' : `${w}w Ago`,
      revenue: Math.round(sumAmount(matching) * 100) / 100,
      orders: matching.length,
    });
  }

  const pendingOrdersCount = db.orders.filter(
    (o) => o.status === 'awaiting_payment' || o.status === 'confirmed' || o.status === 'accepted' || o.status === 'preparing' || o.status === 'ready'
  ).length;

  const report: SalesReport = {
    dailyRevenue: Math.round(sumAmount(dailyList) * 100) / 100,
    dailyOrders: dailyList.length,
    weeklyRevenue: Math.round(sumAmount(weeklyList) * 100) / 100,
    weeklyOrders: weeklyList.length,
    monthlyRevenue: Math.round(sumAmount(monthlyList) * 100) / 100,
    monthlyOrders: monthlyList.length,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    successfulPayments: paidOrders.length,
    failedPayments: failedOrders.length,
    refundedPayments: refundedOrders.length,
    refundedAmount: Math.round(sumAmount(refundedOrders) * 100) / 100,
    activeOrders: activeOrders.length,
    pendingOrdersCount,
    completedOrders: completedOrders.length,
    averageOrderValue:
      paidOrders.length > 0 ? Math.round((totalRevenue / paidOrders.length) * 100) / 100 : 0,
    dailySeries: dailyBuckets.map(({ label, revenue, orders }) => ({ label, revenue, orders })),
    weeklySeries,
    monthlySeries,
    categoryBreakdown: VALID_CATEGORIES.map((category) => ({
      category,
      revenue: Math.round((categoryStats.get(category)?.revenue || 0) * 100) / 100,
      unitsSold: categoryStats.get(category)?.unitsSold || 0,
    })),
    itemOrderCounts: Array.from(itemStats.values()).sort((a, b) => b.unitsSold - a.unitsSold),
    slotDemand: Array.from(slotStats.values()).sort((a, b) => b.orders - a.orders),
  };

  res.json({ report });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Smart Canteen server running on http://localhost:${PORT} (Razorpay: ${RAZORPAY_CONFIGURED ? 'configured' : 'sandbox'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start Smart Canteen server:', err);
  process.exit(1);
});
