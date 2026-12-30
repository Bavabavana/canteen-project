import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  UserCheck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { api, formatDateTime, formatINR } from '../lib/api';
import {
  CATEGORY_META,
  FOOD_CATEGORIES,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  type AdminCustomer,
  type FoodCategory,
  type InventoryLogEntry,
  type MenuItem,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type SalesReport,
} from '../types';
import { DishVisual } from './DishVisual';
import {
  CancelledOrdersPanel,
  DailySavingsPanel,
  OrderedStudentsPanel,
  PickupSlotsPanel,
} from './AdminUpgradePanels';

type AdminSection =
  | 'overview'
  | 'food'
  | 'orders'
  | 'ordered-students'
  | 'cancelled-orders'
  | 'savings'
  | 'slots'
  | 'inventory'
  | 'customers'
  | 'reports';

interface AdminDashboardProps {
  menu: MenuItem[];
  syncTick: number;
  onMenuRefresh: () => Promise<void>;
  onGoHome: () => void;
  onSignedOut: () => void;
}

interface MenuFormState {
  name: string;
  category: FoodCategory;
  description: string;
  price: string;
  prepMinutes: string;
  totalStock: string;
  spiceLevel: 'Mild' | 'Medium' | 'Spicy';
  imageUrl: string;
  isVeg: boolean;
  available: boolean;
  featured: boolean;
}

const EMPTY_FORM: MenuFormState = {
  name: '',
  category: 'VEG',
  description: '',
  price: '',
  prepMinutes: '6',
  totalStock: '30',
  spiceLevel: 'Medium',
  imageUrl: '',
  isVeg: true,
  available: true,
  featured: false,
};

const NAV_ITEMS: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'customers', label: 'All Registered Students', icon: Users },
  { id: 'orders', label: 'All Orders', icon: ClipboardList },
  { id: 'ordered-students', label: 'Ordered Students', icon: UserCheck },
  { id: 'cancelled-orders', label: 'Cancelled Orders', icon: Ban },
  { id: 'food', label: 'Food Management', icon: UtensilsCrossed },
  { id: 'inventory', label: 'Food Inventory', icon: Boxes },
  { id: 'slots', label: 'Time Slots (3)', icon: Clock },
  { id: 'reports', label: 'Daily Revenue', icon: BarChart3 },
  { id: 'savings', label: 'Daily Savings', icon: PiggyBank },
];

const PAGE_SIZE = 8;

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function PaginationControls({
  page,
  totalItems,
  pageSize = PAGE_SIZE,
  onChange,
}: {
  page: number;
  totalItems: number;
  pageSize?: number;
  onChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-[#1C1830]/8 text-xs text-[#554E70]">
      <span className="tabular-nums">
        Showing <strong className="text-[#1C1830]">{start}–{end}</strong> of{' '}
        <strong className="text-[#1C1830]">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold text-[#1C1830] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2 font-mono font-semibold text-[#1C1830] tabular-nums">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold text-[#1C1830] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function AdminDashboard({
  menu,
  syncTick,
  onMenuRefresh,
  onGoHome,
  onSignedOut,
}: AdminDashboardProps) {
  const { user, token, logout } = useAuth();

  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLogEntry[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [report, setReport] = useState<SalesReport | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters & Pagination
  const [foodSearch, setFoodSearch] = useState('');
  const [foodCatFilter, setFoodCatFilter] = useState<'All' | FoodCategory>('All');
  const [foodPage, setFoodPage] = useState(1);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<OrderStatus | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus | 'all'>('all');
  const [orderSortDir, setOrderSortDir] = useState<'newest' | 'oldest'>('newest');
  const [orderPage, setOrderPage] = useState(1);

  const [invSearch, setInvSearch] = useState('');
  const [invFilter, setInvFilter] = useState<'all' | 'low' | 'out' | FoodCategory>('all');
  const [invPage, setInvPage] = useState(1);
  const [logEventFilter, setLogEventFilter] = useState<string>('all');
  const [logPage, setLogPage] = useState(1);

  const [customerSearch, setCustomerSearch] = useState('');
  const [customerPage, setCustomerPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState<AdminCustomer | null>(null);

  const [reportRange, setReportRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  // Food editor modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [form, setForm] = useState<MenuFormState>(EMPTY_FORM);
  const [savingItem, setSavingItem] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<Order | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAllData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [ordersRes, reportRes, logsRes, customersRes] = await Promise.all([
        api.getAdminOrders(token, 'all', 'all'),
        api.getSalesReport(token),
        api.getInventoryLogs(token),
        api.getAdminCustomers(token),
      ]);
      setOrders(ordersRes.orders);
      setReport(reportRes.report);
      setInventoryLogs(logsRes.logs);
      setCustomers(customersRes.customers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData, syncTick]);

  // Reset pagination when filters change
  useEffect(() => setFoodPage(1), [foodSearch, foodCatFilter]);
  useEffect(() => setOrderPage(1), [orderSearch, orderFilter, paymentFilter]);
  useEffect(() => setInvPage(1), [invSearch, invFilter]);
  useEffect(() => setLogPage(1), [logEventFilter]);
  useEffect(() => setCustomerPage(1), [customerSearch]);

  // ---- Derived Live Metrics (Zero Static Mock Data) ----
  const lowStockItems = useMemo(
    () => menu.filter((m) => m.available && m.availableStock > 0 && m.availableStock < 5),
    [menu]
  );
  const outOfStockItems = useMemo(
    () => menu.filter((m) => !m.available || m.availableStock === 0),
    [menu]
  );
  const totalAvailableStock = useMemo(
    () => menu.reduce((s, m) => s + m.availableStock, 0),
    [menu]
  );
  const totalReservedStock = useMemo(
    () => menu.reduce((s, m) => s + m.reservedStock, 0),
    [menu]
  );
  const todayOrders = useMemo(
    () => orders.filter((o) => isToday(o.createdAt)),
    [orders]
  );
  const pendingOrders = useMemo(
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
  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'completed'),
    [orders]
  );
  const todayRevenue = useMemo(
    () =>
      report?.dailyRevenue ??
      todayOrders
        .filter((o) => o.paymentStatus === 'paid')
        .reduce((s, o) => s + o.totalAmount, 0),
    [report, todayOrders]
  );
  const newConfirmedOrders = useMemo(
    () => orders.filter((o) => o.status === 'confirmed'),
    [orders]
  );

  const notificationCount =
    newConfirmedOrders.length + lowStockItems.length + outOfStockItems.length;

  // ---- Filtered Table Data ----
  const filteredFood = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    return menu.filter((item) => {
      if (foodCatFilter !== 'All' && item.category !== foodCatFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menu, foodSearch, foodCatFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    const matched = orders.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (paymentFilter !== 'all' && o.paymentStatus !== paymentFilter) return false;
      if (q) {
        const itemsText = o.items.map((i) => i.name).join(' ').toLowerCase();
        const match =
          o.tokenNumber.toLowerCase().includes(q) ||
          o.id.toLowerCase().includes(q) ||
          o.userName.toLowerCase().includes(q) ||
          (o.rollNumber || '').toLowerCase().includes(q) ||
          o.userEmail.toLowerCase().includes(q) ||
          o.pickupSlot.toLowerCase().includes(q) ||
          itemsText.includes(q);
        if (!match) return false;
      }
      return true;
    });
    return [...matched].sort((a, b) => {
      const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return orderSortDir === 'newest' ? diff : -diff;
    });
  }, [orders, orderSearch, orderFilter, paymentFilter, orderSortDir]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return menu.filter((item) => {
      if (invFilter === 'low' && !(item.available && item.availableStock > 0 && item.availableStock < 5)) {
        return false;
      }
      if (invFilter === 'out' && !(item.availableStock === 0 || !item.available)) {
        return false;
      }
      if (FOOD_CATEGORIES.includes(invFilter as FoodCategory) && item.category !== invFilter) {
        return false;
      }
      if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menu, invSearch, invFilter]);

  const filteredLogs = useMemo(
    () =>
      logEventFilter === 'all'
        ? inventoryLogs
        : inventoryLogs.filter((l) => l.type === logEventFilter),
    [inventoryLogs, logEventFilter]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.rollNumber || '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const pagedFood = filteredFood.slice((foodPage - 1) * PAGE_SIZE, foodPage * PAGE_SIZE);
  const pagedOrders = filteredOrders.slice((orderPage - 1) * PAGE_SIZE, orderPage * PAGE_SIZE);
  const pagedInventory = filteredInventory.slice((invPage - 1) * PAGE_SIZE, invPage * PAGE_SIZE);
  const pagedLogs = filteredLogs.slice((logPage - 1) * PAGE_SIZE, logPage * PAGE_SIZE);
  const pagedCustomers = filteredCustomers.slice(
    (customerPage - 1) * PAGE_SIZE,
    customerPage * PAGE_SIZE
  );

  // ---- Actions ----
  const handleStatusUpdate = async (orderId: string, nextStatus: OrderStatus) => {
    if (!token) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await api.updateOrderStatus(token, orderId, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setFeedback(`${res.order.tokenNumber} updated to ${ORDER_STATUS_META[nextStatus].label}.`);
      const rep = await api.getSalesReport(token);
      setReport(rep.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleRefundOrder = async (orderId: string, tokenNumber: string, reason?: string) => {
    if (!token) return;
    setRefunding(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.refundOrder(token, orderId, true, reason);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setFeedback(
        `${tokenNumber} cancelled & refunded (${res.order.refundTransactionId}). Stock restored.`
      );
      setRefundTarget(null);
      setRefundReason('');
      await onMenuRefresh();
      await loadAllData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed.');
    } finally {
      setRefunding(false);
    }
  };

  const handleAddStock = async (item: MenuItem, amount: number) => {
    if (!token) return;
    setError(null);
    setFeedback(null);
    try {
      await api.updateMenuItem(token, item.id, { addStock: amount });
      setFeedback(`Added +${amount} units to ${item.name}.`);
      await onMenuRefresh();
      const logsRes = await api.getInventoryLogs(token);
      setInventoryLogs(logsRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update stock.');
    }
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    if (!token) return;
    setError(null);
    try {
      await api.updateMenuItem(token, item.id, { available: !item.available });
      setFeedback(`${item.name} marked ${!item.available ? 'Available' : 'Disabled'}.`);
      await onMenuRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not toggle availability.');
    }
  };

  const openCreateForm = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setEditorOpen(true);
    setError(null);
  };

  const openEditForm = (item: MenuItem) => {
    setEditingItem(item);
    setForm({
      name: item.name,
      category: item.category,
      description: item.description,
      price: String(item.price),
      prepMinutes: String(item.prepMinutes),
      totalStock: String(item.availableStock),
      spiceLevel: item.spiceLevel || 'Medium',
      imageUrl: item.imageUrl || '',
      isVeg: item.isVeg,
      available: item.available,
      featured: item.featured,
    });
    setEditorOpen(true);
    setError(null);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please choose a PNG, JPG, or WebP food image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be smaller than 2 MB.');
      return;
    }
    setUploadingImage(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadImage(token, dataUrl);
      setForm((prev) => ({ ...prev, imageUrl: res.imageUrl }));
      setFeedback('Food image uploaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveMenuItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingItem(true);
    setError(null);
    setFeedback(null);
    try {
      if (editingItem) {
        await api.updateMenuItem(token, editingItem.id, {
          name: form.name.trim(),
          category: form.category,
          description: form.description.trim(),
          price: Number(form.price),
          prepMinutes: Number(form.prepMinutes),
          setAvailableStock: Number(form.totalStock),
          spiceLevel: form.spiceLevel,
          imageUrl: form.imageUrl.trim(),
          isVeg: form.category === 'NON-VEG' ? false : form.isVeg,
          available: form.available,
          featured: form.featured,
        });
        setFeedback(`Updated "${form.name.trim()}".`);
      } else {
        await api.createMenuItem(token, {
          name: form.name.trim(),
          category: form.category,
          description: form.description.trim(),
          price: Number(form.price),
          prepMinutes: Number(form.prepMinutes),
          totalStock: Number(form.totalStock),
          spiceLevel: form.spiceLevel,
          imageUrl: form.imageUrl.trim() || undefined,
          isVeg: form.category === 'NON-VEG' ? false : form.isVeg,
          available: form.available,
          featured: form.featured,
        });
        setFeedback(`Added "${form.name.trim()}" to ${form.category}.`);
      }
      await onMenuRefresh();
      await loadAllData();
      setEditorOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteMenuItem = async (id: string) => {
    if (!token) return;
    setError(null);
    try {
      await api.deleteMenuItem(token, id);
      setConfirmDeleteId(null);
      setFeedback('Food item deleted.');
      await onMenuRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item.');
    }
  };

  const handleExportCsv = () => {
    if (!report) return;
    const rows = [
      ['Metric', 'Value'],
      ['Daily Revenue (INR)', String(report.dailyRevenue)],
      ['Daily Orders', String(report.dailyOrders)],
      ['Weekly Revenue (INR)', String(report.weeklyRevenue)],
      ['Weekly Orders', String(report.weeklyOrders)],
      ['Monthly Revenue (INR)', String(report.monthlyRevenue)],
      ['Monthly Orders', String(report.monthlyOrders)],
      ['Total Revenue (INR)', String(report.totalRevenue)],
      ['Successful Payments', String(report.successfulPayments)],
      ['Failed/Expired Payments', String(report.failedPayments)],
      ['Refunded Payments', String(report.refundedPayments)],
      ['Refunded Amount (INR)', String(report.refundedAmount)],
      [],
      ['Item', 'Category', 'Orders', 'Units Sold', 'Revenue (INR)'],
      ...report.itemOrderCounts.map((r) => [
        r.name,
        r.category,
        String(r.ordersCount),
        String(r.unitsSold),
        String(r.revenue),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-canteen-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectSection = (next: AdminSection) => {
    setSection(next);
    setMobileDrawerOpen(false);
    setNotificationsOpen(false);
  };

  const maxCategoryRevenue = Math.max(
    1,
    ...(report?.categoryBreakdown.map((c) => c.revenue) || [1])
  );

  const activeReportSeries =
    reportRange === 'daily'
      ? report?.dailySeries || []
      : reportRange === 'monthly'
        ? report?.monthlySeries || []
        : report?.weeklySeries || [];

  const totalStudentSpend = customers.reduce((s, c) => s + c.totalSpent, 0);
  const activeBuyers = customers.filter((c) => c.successfulOrders > 0).length;

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#1C1830] text-[#F7F3FF]">
      {/* Brand */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => selectSection('overview')}
          className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
        >
          <span className="w-9 h-9 rounded-xl bg-[#6C3CE9] text-white flex items-center justify-center shrink-0 font-display font-bold text-lg">
            S
          </span>
          {(isMobile || !sidebarCollapsed) && (
            <div className="min-w-0">
              <p className="font-display font-bold text-base leading-none text-white truncate">
                Smart Canteen
              </p>
              <p className="text-[11px] text-[#FFD43B] mt-1 leading-none">Admin Console</p>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="p-1.5 rounded-lg text-[#F7F3FF]/70 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-[#F7F3FF]/70 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Nav Links */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Admin sections">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          const cancelledCount = orders.filter((o) => o.status === 'cancelled').length;
          const badge =
            item.id === 'orders' && newConfirmedOrders.length > 0
              ? newConfirmedOrders.length
              : item.id === 'customers' && customers.length > 0
                ? customers.length
                : item.id === 'cancelled-orders' && cancelledCount > 0
                  ? cancelledCount
                  : item.id === 'inventory' && lowStockItems.length + outOfStockItems.length > 0
                    ? lowStockItems.length + outOfStockItems.length
                    : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSection(item.id)}
              title={item.label}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#6C3CE9] text-white shadow-sm'
                  : 'text-[#F7F3FF]/80 hover:bg-white/10 hover:text-white'
              } ${!isMobile && sidebarCollapsed ? 'justify-center px-2' : ''}`}
            >
              <Icon className="w-4.5 h-4.5 shrink-0" />
              {(isMobile || !sidebarCollapsed) && (
                <>
                  <span className="flex-1 text-left truncate">{item.label}</span>
                  {badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums ${
                        active ? 'bg-white text-[#5428CA]' : 'bg-[#6C3CE9] text-white'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Actions */}
      <div className="p-3 border-t border-white/10 space-y-1 shrink-0">
        <button
          type="button"
          onClick={onGoHome}
          title="View Storefront"
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#F7F3FF]/80 hover:bg-white/10 hover:text-white cursor-pointer ${
            !isMobile && sidebarCollapsed ? 'justify-center px-2' : ''
          }`}
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          {(isMobile || !sidebarCollapsed) && <span>View Storefront</span>}
        </button>
        <button
          type="button"
          onClick={() => {
            logout();
            onSignedOut();
          }}
          title="Sign Out"
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#FFD43B] hover:bg-white/10 hover:text-white cursor-pointer ${
            !isMobile && sidebarCollapsed ? 'justify-center px-2' : ''
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(isMobile || !sidebarCollapsed) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  const sectionTitle = NAV_ITEMS.find((n) => n.id === section)?.label || 'Overview';

  return (
    <div className="min-h-screen flex bg-[#F7F3FF] text-[#1C1830]">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#120F21]/55 backdrop-blur-[1px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {sidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#1C1830]/10 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#1C1830] hover:bg-[#F7F3FF] cursor-pointer"
              aria-label="Open menu"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#1C1830] truncate leading-tight">
                {sectionTitle}
              </h1>
              <p className="hidden sm:block text-xs text-[#554E70] leading-none mt-0.5">
                Live data synced · {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                void onMenuRefresh();
                void loadAllData();
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 text-xs font-semibold text-[#1C1830] hover:border-[#6C3CE9] cursor-pointer"
              aria-label="Refresh live data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((o) => !o)}
                className="relative w-9 h-9 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 flex items-center justify-center text-[#1C1830] hover:border-[#6C3CE9] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF6B6B] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {notificationCount > 99 ? '99+' : notificationCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white border border-[#1C1830]/12 shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#1C1830]/8 flex items-center justify-between">
                    <span className="text-sm font-bold text-[#1C1830]">Live Alerts</span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs text-[#554E70] hover:text-[#1C1830] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#1C1830]/8">
                    {notificationCount === 0 ? (
                      <p className="p-4 text-xs text-[#554E70]">All clear — no new orders or low-stock alerts.</p>
                    ) : (
                      <>
                        {newConfirmedOrders.slice(0, 5).map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => selectSection('orders')}
                            className="w-full text-left px-4 py-3 hover:bg-[#FFFFFF] cursor-pointer"
                          >
                            <p className="text-xs font-bold text-[#1C1830]">
                              New Paid Order: {o.tokenNumber}
                            </p>
                            <p className="text-xs text-[#554E70] mt-0.5 truncate">
                              {o.userName} · {formatINR(o.totalAmount)} · Pickup {o.pickupSlot}
                            </p>
                          </button>
                        ))}
                        {outOfStockItems.slice(0, 5).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setInvFilter('out');
                              selectSection('inventory');
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-[#FFFFFF] cursor-pointer"
                          >
                            <p className="text-xs font-bold text-[#D63636]">
                              OUT OF STOCK: {m.name}
                            </p>
                            <p className="text-xs text-[#554E70] mt-0.5">
                              {m.category} · Tap to restock immediately
                            </p>
                          </button>
                        ))}
                        {lowStockItems.slice(0, 5).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setInvFilter('low');
                              selectSection('inventory');
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-[#FFFFFF] cursor-pointer"
                          >
                            <p className="text-xs font-bold text-[#6C3CE9]">
                              Low Stock: {m.name} (Only {m.availableStock} left)
                            </p>
                            <p className="text-xs text-[#554E70] mt-0.5">
                              {m.category} · Consider restocking soon
                            </p>
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-[#1C1830]/10">
              <div className="w-8 h-8 rounded-full bg-[#FFF5CC] text-[#5428CA] font-bold text-xs flex items-center justify-center">
                {(user?.name || 'A').charAt(0).toUpperCase()}
              </div>
              <div className="leading-tight max-w-[140px]">
                <p className="text-xs font-semibold text-[#1C1830] truncate">{user?.name}</p>
                <p className="text-[10px] text-[#554E70] truncate">{user?.email}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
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

          {/* ================= OVERVIEW ================= */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* 6 Required Summary KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 shadow-[0_4px_16px_-10px_rgba(28,24,48,0.14)] flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#FFF5CC] text-[#5428CA] flex items-center justify-center shrink-0">
                    <UtensilsCrossed className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#554E70]">Total Food Items</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                      {menu.length}
                    </p>
                    <p className="text-[11px] text-[#7E7796]">{outOfStockItems.length} unavailable / out</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 shadow-[0_4px_16px_-10px_rgba(28,24,48,0.14)] flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#F1ECFF] text-[#1C1830] flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#554E70]">Total Orders Today</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                      {todayOrders.length}
                    </p>
                    <p className="text-[11px] text-[#7E7796]">{report?.dailyOrders ?? 0} verified paid</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 shadow-[0_4px_16px_-10px_rgba(28,24,48,0.14)] flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#FDECC8] text-[#9A5B13] flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#554E70]">Pending Orders</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-[#5428CA] tabular-nums">
                      {pendingOrders.length}
                    </p>
                    <p className="text-[11px] text-[#7E7796]">{newConfirmedOrders.length} awaiting prep</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 shadow-[0_4px_16px_-10px_rgba(28,24,48,0.14)] flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#EDE4FF] text-[#1C1830] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#554E70]">Completed Orders</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                      {completedOrders.length}
                    </p>
                    <p className="text-[11px] text-[#7E7796]">All-time fulfilled orders</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 shadow-[0_4px_16px_-10px_rgba(28,24,48,0.14)] flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#FFF5CC] text-[#5428CA] flex items-center justify-center shrink-0">
                    <IndianRupee className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#554E70]">Total Revenue Today</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                      {formatINR(todayRevenue)}
                    </p>
                    <p className="text-[11px] text-[#7E7796]">
                      All-time: {formatINR(report?.totalRevenue ?? 0)}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 shadow-[0_4px_16px_-10px_rgba(28,24,48,0.14)] flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#F1ECFF] text-[#5C3A21] flex items-center justify-center shrink-0">
                    <PackageCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#554E70]">Total Available Food Stock</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                      {totalAvailableStock}
                    </p>
                    <p className="text-[11px] text-[#7E7796]">{totalReservedStock} held in checkout</p>
                  </div>
                </div>
              </div>

              {/* Daily & Weekly Sales Charts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="rounded-2xl bg-white p-5 sm:p-6 border border-[#1C1830]/8">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#1C1830]">
                        Daily Revenue Trend
                      </h2>
                      <p className="text-xs text-[#554E70]">Today&apos;s verified online payments</p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#5428CA] tabular-nums">
                      {formatINR(todayRevenue)}
                    </span>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={report?.dailySeries || []}>
                        <defs>
                          <linearGradient id="dailyRevGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6C3CE9" stopOpacity={0.38} />
                            <stop offset="95%" stopColor="#6C3CE9" stopOpacity={0.03} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EDE4FF" />
                        <XAxis dataKey="label" tick={{ fill: '#554E70', fontSize: 12 }} />
                        <YAxis tick={{ fill: '#554E70', fontSize: 12 }} tickFormatter={(v) => `₹${v}`} />
                        <Tooltip
                          formatter={(value: unknown) => [formatINR(Number(value)), 'Revenue']}
                          contentStyle={{ borderRadius: 12, borderColor: '#EDE4FF', fontSize: 12 }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#6C3CE9"
                          strokeWidth={2.5}
                          fill="url(#dailyRevGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-5 sm:p-6 border border-[#1C1830]/10">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#1C1830]">
                        Weekly Sales (Last 7 Days)
                      </h2>
                      <p className="text-xs text-[#554E70]">Daily revenue across the past week</p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#1C1830] tabular-nums">
                      {formatINR(report?.weeklyRevenue ?? 0)}
                    </span>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report?.weeklySeries || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EDE4FF" />
                        <XAxis dataKey="label" tick={{ fill: '#554E70', fontSize: 12 }} />
                        <YAxis tick={{ fill: '#554E70', fontSize: 12 }} tickFormatter={(v) => `₹${v}`} />
                        <Tooltip
                          formatter={(value: unknown) => [formatINR(Number(value)), 'Revenue']}
                          contentStyle={{ borderRadius: 12, borderColor: '#EDE4FF', fontSize: 12 }}
                        />
                        <Bar dataKey="revenue" fill="#1C1830" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Lower Overview Grid: Today's Orders, Popular Items & Low-Stock Alerts */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Today's Orders */}
                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 flex flex-col">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-lg font-bold text-[#1C1830]">
                      Today&apos;s Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectSection('orders')}
                      className="text-xs font-semibold text-[#5428CA] hover:underline cursor-pointer"
                    >
                      Manage all
                    </button>
                  </div>
                  {todayOrders.length === 0 ? (
                    <p className="text-sm text-[#554E70] py-6">
                      No orders placed today yet. New orders appear here live.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#1C1830]/8">
                      {todayOrders.slice(0, 6).map((o) => {
                        const meta = ORDER_STATUS_META[o.status];
                        return (
                          <div key={o.id} className="py-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-sm font-bold text-[#1C1830]">
                                {o.tokenNumber}{' '}
                                <span className="font-sans font-normal text-xs text-[#554E70]">
                                  · {o.userName}
                                </span>
                              </p>
                              <p className="text-xs text-[#7E7796] truncate">
                                {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-xs font-bold text-[#1C1830] tabular-nums">
                                {formatINR(o.totalAmount)}
                              </p>
                              <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${meta.toneClass}`}>
                                {meta.label}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Popular Food Items */}
                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-lg font-bold text-[#1C1830]">
                      Popular Food Items
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectSection('reports')}
                      className="text-xs font-semibold text-[#5428CA] hover:underline cursor-pointer"
                    >
                      Full report
                    </button>
                  </div>
                  {(report?.itemOrderCounts || []).length === 0 ? (
                    <p className="text-sm text-[#554E70] py-6">
                      Top sellers will populate automatically after verified orders.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#1C1830]/8">
                      {(report?.itemOrderCounts || []).slice(0, 6).map((item, idx) => (
                        <div key={item.menuItemId} className="py-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 h-6 rounded-md bg-[#F7F3FF] text-[#5428CA] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#1C1830] truncate">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-[#7E7796]">{item.category}</p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono text-xs font-bold text-[#1C1830] tabular-nums">
                              {item.unitsSold} sold
                            </p>
                            <p className="font-mono text-[11px] text-[#1C1830] tabular-nums">
                              {formatINR(item.revenue)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Low-Stock Alerts */}
                <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-lg font-bold text-[#1C1830] flex items-center gap-2">
                      <AlertTriangle className="w-4.5 h-4.5 text-[#6C3CE9]" />
                      <span>Low-Stock Alerts</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setInvFilter('low');
                        selectSection('inventory');
                      }}
                      className="text-xs font-semibold text-[#5428CA] hover:underline cursor-pointer"
                    >
                      Inventory
                    </button>
                  </div>
                  {lowStockItems.length === 0 && outOfStockItems.length === 0 ? (
                    <div className="py-6 text-center">
                      <CheckCircle2 className="w-8 h-8 text-[#1C1830] mx-auto mb-2" />
                      <p className="text-sm font-semibold text-[#1C1830]">Stock looks healthy</p>
                      <p className="text-xs text-[#554E70] mt-1">
                        All {menu.length} items have 5 or more units available.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#1C1830]/8">
                      {[...outOfStockItems, ...lowStockItems].slice(0, 6).map((item) => (
                        <div key={item.id} className="py-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1C1830] truncate">
                              {item.name}
                            </p>
                            <p
                              className={`text-xs font-semibold tabular-nums ${
                                !item.available || item.availableStock === 0
                                  ? 'text-[#D63636]'
                                  : 'text-[#6C3CE9]'
                              }`}
                            >
                              {!item.available
                                ? 'Disabled'
                                : item.availableStock === 0
                                  ? 'OUT OF STOCK'
                                  : `Only ${item.availableStock} left`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleAddStock(item, 10)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#F1ECFF] text-[#1C1830] text-xs font-semibold hover:bg-[#CDE9DA] cursor-pointer shrink-0"
                          >
                            +10 Stock
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= FOOD MANAGEMENT ================= */}
          {section === 'food' && (
            <div className="space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="w-4 h-4 text-[#7E7796] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={foodSearch}
                      onChange={(e) => setFoodSearch(e.target.value)}
                      placeholder="Search dish name..."
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830]"
                    />
                  </div>
                  <select
                    value={foodCatFilter}
                    onChange={(e) => setFoodCatFilter(e.target.value as 'All' | FoodCategory)}
                    className="h-10 px-3 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]"
                  >
                    <option value="All">All Categories ({menu.length})</option>
                    {FOOD_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] cursor-pointer shrink-0 self-start md:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Food Item</span>
                </button>
              </div>

              <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/60">
                        <th className="py-3.5 px-4">Item</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4 text-right">Price</th>
                        <th className="py-3.5 px-4 text-right">Live Stock</th>
                        <th className="py-3.5 px-4">Availability</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1C1830]/8 text-sm">
                      {pagedFood.map((item) => {
                        const meta = CATEGORY_META[item.category];
                        return (
                          <tr key={item.id} className="hover:bg-[#FFFFFF]/50">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <DishVisual
                                  item={item}
                                  className="w-12 h-12 rounded-lg shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#1C1830] truncate">{item.name}</p>
                                  <p className="text-xs text-[#7E7796] truncate max-w-xs">
                                    {item.description}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded text-xs font-bold ${meta.accentBgClass} ${meta.badgeTextClass}`}>
                                {item.category}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-right tabular-nums whitespace-nowrap">
                              {formatINR(item.price)}
                            </td>
                            <td
                              className={`py-3 px-4 font-mono font-bold text-right tabular-nums whitespace-nowrap ${
                                item.availableStock === 0
                                  ? 'text-[#D63636]'
                                  : item.availableStock < 5
                                    ? 'text-[#6C3CE9]'
                                    : 'text-[#1C1830]'
                              }`}
                            >
                              {item.availableStock} / {item.totalStock}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void handleToggleAvailability(item)}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                                  item.available
                                    ? 'bg-[#EDE4FF] text-[#1C1830]'
                                    : 'bg-[#FFE4E4] text-[#9F1239]'
                                }`}
                              >
                                {item.available ? 'Enabled' : 'Disabled'}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                              <button
                                type="button"
                                onClick={() => openEditForm(item)}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#554E70] hover:bg-[#EDE4FF] cursor-pointer"
                                aria-label={`Edit ${item.name}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              {confirmDeleteId === item.id ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMenuItem(item.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#FF6B6B] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Delete
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#7E7796] hover:bg-[#FFE4E4] hover:text-[#FF6B6B] cursor-pointer"
                                  aria-label={`Delete ${item.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <PaginationControls
                  page={foodPage}
                  totalItems={filteredFood.length}
                  onChange={setFoodPage}
                />
              </div>
            </div>
          )}

          {/* ================= ORDER MANAGEMENT ================= */}
          {section === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#7E7796] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order ID, customer, dish..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={orderFilter}
                    onChange={(e) => setOrderFilter(e.target.value as OrderStatus | 'all')}
                    aria-label="Filter order status"
                    className="h-10 px-3 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]"
                  >
                    <option value="all">Status: All</option>
                    <option value="awaiting_payment">Pending Payment</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="accepted">Accepted</option>
                    <option value="preparing">Preparing</option>
                    <option value="ready">Ready for Pickup</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="payment_failed">Payment Failed</option>
                    <option value="expired">Expired</option>
                  </select>
                  <select
                    value={paymentFilter}
                    onChange={(e) => setPaymentFilter(e.target.value as PaymentStatus | 'all')}
                    aria-label="Filter payment status"
                    className="h-10 px-3 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]"
                  >
                    <option value="all">Payment: All</option>
                    <option value="paid">Successful</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                    <option value="expired">Expired</option>
                    <option value="refunded">Refunded</option>
                  </select>
                  <select
                    value={orderSortDir}
                    onChange={(e) => setOrderSortDir(e.target.value as 'newest' | 'oldest')}
                    aria-label="Sort orders by date"
                    className="h-10 px-3 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]"
                  >
                    <option value="newest">Date: Newest First</option>
                    <option value="oldest">Date: Oldest First</option>
                  </select>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
                <div className="overflow-x-auto">
                  {filteredOrders.length === 0 ? (
                    <div className="p-10 text-center">
                      <p className="font-display text-xl font-semibold text-[#1C1830]">
                        No matching orders
                      </p>
                      <p className="mt-1 text-sm text-[#554E70]">
                        Orders placed by students will stream in here automatically.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse min-w-[980px]">
                      <thead>
                        <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/60">
                          <th className="py-3.5 px-4">Order / Priority</th>
                          <th className="py-3.5 px-4">Customer</th>
                          <th className="py-3.5 px-4">Items &amp; Qty</th>
                          <th className="py-3.5 px-4">Pickup</th>
                          <th className="py-3.5 px-4">Payment</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Amount</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1C1830]/8 text-sm">
                        {pagedOrders.map((order) => {
                          const meta = ORDER_STATUS_META[order.status];
                          const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                          const canRefund =
                            order.paymentStatus === 'paid' && order.status !== 'completed';
                          return (
                            <tr key={order.id} className="hover:bg-[#FFFFFF]/50 align-top">
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-[#1C1830] tabular-nums">
                                    {order.tokenNumber}
                                  </span>
                                  {typeof order.priorityNumber === 'number' && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#1C1830] text-[#F7F3FF] font-mono text-[10px] font-bold">
                                      P#{order.priorityNumber}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#7E7796] mt-0.5">
                                  {formatDateTime(order.createdAt)}
                                </p>
                              </td>
                              <td className="py-3.5 px-4">
                                <p className="font-semibold text-[#1C1830]">{order.userName}</p>
                                <p className="text-xs text-[#554E70]">
                                  {order.rollNumber || order.userEmail}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 max-w-xs">
                                <p className="text-[#1C1830]">
                                  {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                                </p>
                                {order.note && (
                                  <p className="mt-0.5 text-xs text-[#5428CA]">Note: {order.note}</p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-[#1C1830] font-medium whitespace-nowrap">
                                {order.pickupSlot}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded text-xs font-semibold ${payMeta.toneClass}`}>
                                  {payMeta.label}
                                </span>
                                <p className="text-[11px] font-mono text-[#7E7796] mt-0.5">
                                  {order.paymentChannel}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className={`px-2.5 py-1 rounded text-xs font-semibold ${meta.toneClass}`}>
                                  {meta.label}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-mono font-bold text-[#1C1830] text-right tabular-nums whitespace-nowrap">
                                {formatINR(order.totalAmount)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                                {order.status === 'confirmed' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleStatusUpdate(order.id, 'preparing')}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#6C3CE9] text-white text-xs font-semibold hover:bg-[#5428CA] cursor-pointer"
                                  >
                                    Prepare
                                  </button>
                                )}
                                {order.status === 'accepted' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleStatusUpdate(order.id, 'preparing')}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#6C3CE9] text-white text-xs font-semibold hover:bg-[#5428CA] cursor-pointer"
                                  >
                                    Prepare
                                  </button>
                                )}
                                {order.status === 'preparing' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleStatusUpdate(order.id, 'ready')}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#1C1830] text-white text-xs font-semibold hover:bg-[#151126] cursor-pointer"
                                  >
                                    Ready
                                  </button>
                                )}
                                {order.status === 'ready' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleStatusUpdate(order.id, 'completed')}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#1C1830] text-white text-xs font-semibold hover:bg-[#151126] cursor-pointer"
                                  >
                                    Complete
                                  </button>
                                )}
                                {canRefund && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRefundTarget(order);
                                      setRefundReason('');
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFE4E4] text-[#D63636] text-xs font-semibold hover:bg-[#F5CFC8] cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Cancel &amp; Refund
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
                <PaginationControls
                  page={orderPage}
                  totalItems={filteredOrders.length}
                  onChange={setOrderPage}
                />
              </div>
            </div>
          )}

          {/* ================= ORDERED STUDENTS ================= */}
          {section === 'ordered-students' && token && (
            <OrderedStudentsPanel token={token} syncTick={syncTick} />
          )}

          {/* ================= CANCELLED ORDERS ================= */}
          {section === 'cancelled-orders' && token && (
            <CancelledOrdersPanel token={token} syncTick={syncTick} />
          )}

          {/* ================= DAILY SAVINGS & REVENUE ANALYTICS ================= */}
          {section === 'savings' && token && (
            <DailySavingsPanel token={token} syncTick={syncTick} />
          )}

          {/* ================= PICKUP TIME SLOTS (EXACTLY 4) ================= */}
          {section === 'slots' && token && (
            <PickupSlotsPanel token={token} orders={orders} syncTick={syncTick} />
          )}

          {/* ================= INVENTORY MANAGEMENT ================= */}
          {section === 'inventory' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl bg-white p-4 border border-[#1C1830]/8">
                  <p className="text-xs text-[#554E70]">Available Units</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                    {totalAvailableStock}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 border border-[#1C1830]/8">
                  <p className="text-xs text-[#554E70]">Active Reserved</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#5428CA] tabular-nums">
                    {totalReservedStock}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 border border-[#1C1830]/8">
                  <p className="text-xs text-[#554E70]">Low Stock (&lt; 5)</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#6C3CE9] tabular-nums">
                    {lowStockItems.length}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 border border-[#1C1830]/8">
                  <p className="text-xs text-[#554E70]">Sold Out / Disabled</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#D63636] tabular-nums">
                    {outOfStockItems.length}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-4 h-4 text-[#7E7796] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder="Search inventory..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830]"
                  />
                </div>
                {(['all', 'low', 'out', ...FOOD_CATEGORIES] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setInvFilter(f)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      invFilter === f
                        ? 'bg-[#1C1830] text-[#F7F3FF]'
                        : 'bg-white border border-[#1C1830]/12 text-[#554E70] hover:text-[#1C1830]'
                    }`}
                  >
                    {f === 'all' ? 'All Items' : f === 'low' ? 'Low Stock' : f === 'out' ? 'Sold Out' : f}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/60">
                        <th className="py-3 px-4">Food Item</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">Confirmed</th>
                        <th className="py-3 px-4 text-right">Reserved</th>
                        <th className="py-3 px-4 text-right">Available</th>
                        <th className="py-3 px-4">Restock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1C1830]/8 text-sm">
                      {pagedInventory.map((item) => (
                        <tr key={item.id} className="hover:bg-[#FFFFFF]/50">
                          <td className="py-3 px-4 font-semibold text-[#1C1830]">{item.name}</td>
                          <td className="py-3 px-4 text-xs font-bold text-[#554E70]">{item.category}</td>
                          <td className="py-3 px-4 font-mono text-right tabular-nums text-[#554E70]">{item.totalStock}</td>
                          <td className="py-3 px-4 font-mono text-right tabular-nums text-[#554E70]">{item.confirmedStock}</td>
                          <td className="py-3 px-4 font-mono text-right tabular-nums text-[#5428CA] font-semibold">{item.reservedStock}</td>
                          <td
                            className={`py-3 px-4 font-mono text-right tabular-nums font-bold ${
                              item.availableStock === 0
                                ? 'text-[#D63636]'
                                : item.availableStock < 5
                                  ? 'text-[#6C3CE9]'
                                  : 'text-[#1C1830]'
                            }`}
                          >
                            {item.availableStock === 0 ? 'OUT' : item.availableStock}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => void handleAddStock(item, 10)}
                              className="px-2.5 py-1 rounded-lg bg-[#F1ECFF] text-[#1C1830] text-xs font-semibold hover:bg-[#CDE9DA] cursor-pointer"
                            >
                              +10
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleAddStock(item, 25)}
                              className="px-2.5 py-1 rounded-lg bg-[#F1ECFF] text-[#1C1830] text-xs font-semibold hover:bg-[#CDE9DA] cursor-pointer"
                            >
                              +25
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(item)}
                              className="px-2.5 py-1 rounded-lg bg-[#F7F3FF] text-[#1C1830] text-xs font-semibold hover:bg-[#EDE4FF] cursor-pointer"
                            >
                              Set
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <PaginationControls
                  page={invPage}
                  totalItems={filteredInventory.length}
                  onChange={setInvPage}
                />
              </div>

              {/* Stock Transaction History */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-[#1C1830]">
                    Stock Transaction History
                  </h2>
                  <select
                    value={logEventFilter}
                    onChange={(e) => setLogEventFilter(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]"
                  >
                    <option value="all">All Events</option>
                    <option value="RESERVE">RESERVE</option>
                    <option value="CONFIRM">CONFIRM</option>
                    <option value="RELEASE_FAIL">RELEASE_FAIL</option>
                    <option value="RELEASE_EXPIRED">RELEASE_EXPIRED</option>
                    <option value="REFUND_RELEASE">REFUND_RELEASE</option>
                    <option value="ADMIN_RESTOCK">ADMIN_RESTOCK</option>
                    <option value="ADMIN_ADJUST">ADMIN_ADJUST</option>
                  </select>
                </div>

                <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
                  <div className="overflow-x-auto">
                    {filteredLogs.length === 0 ? (
                      <p className="p-6 text-sm text-[#554E70]">
                        No stock transactions recorded yet.
                      </p>
                    ) : (
                      <table className="w-full text-left border-collapse min-w-[760px] text-xs">
                        <thead>
                          <tr className="border-b border-[#1C1830]/10 text-[#554E70] font-semibold bg-[#FFFFFF]/60">
                            <th className="py-3 px-4">Time</th>
                            <th className="py-3 px-4">Event</th>
                            <th className="py-3 px-4">Item</th>
                            <th className="py-3 px-4 text-right">Change</th>
                            <th className="py-3 px-4 text-right">Avail. After</th>
                            <th className="py-3 px-4">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1C1830]/8">
                          {pagedLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-[#FFFFFF]/50">
                              <td className="py-2.5 px-4 font-mono text-[#554E70] whitespace-nowrap">
                                {formatDateTime(log.timestamp)}
                              </td>
                              <td className="py-2.5 px-4 font-mono font-semibold text-[#1C1830] whitespace-nowrap">
                                {log.type}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-[#1C1830]">{log.itemName}</td>
                              <td
                                className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums ${
                                  log.quantityDelta < 0
                                    ? 'text-[#D63636]'
                                    : log.quantityDelta > 0
                                      ? 'text-[#1C1830]'
                                      : 'text-[#554E70]'
                                }`}
                              >
                                {log.quantityDelta > 0 ? `+${log.quantityDelta}` : log.quantityDelta}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1C1830]">
                                {log.resultingAvailable}
                              </td>
                              <td className="py-2.5 px-4 text-[#554E70]">{log.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                  <PaginationControls
                    page={logPage}
                    totalItems={filteredLogs.length}
                    onChange={setLogPage}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= CUSTOMER MANAGEMENT ================= */}
          {section === 'customers' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl bg-white p-4 border border-[#1C1830]/8">
                  <p className="text-xs text-[#554E70]">Registered Students</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                    {customers.length}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 border border-[#1C1830]/8">
                  <p className="text-xs text-[#554E70]">Active Ordering Students</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                    {activeBuyers}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-4 border border-[#1C1830]/8">
                  <p className="text-xs text-[#554E70]">Total Student Spending</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#5428CA] tabular-nums">
                    {formatINR(totalStudentSpend)}
                  </p>
                </div>
              </div>

              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-[#7E7796] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search student name, email, roll ID..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830]"
                />
              </div>

              <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
                <div className="overflow-x-auto">
                  {filteredCustomers.length === 0 ? (
                    <p className="p-10 text-center text-sm text-[#554E70]">
                      No registered students found yet.
                    </p>
                  ) : (
                    <table className="w-full text-left border-collapse min-w-[760px]">
                      <thead>
                        <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/60">
                          <th className="py-3.5 px-4">Student</th>
                          <th className="py-3.5 px-4">Roll / ID</th>
                          <th className="py-3.5 px-4 text-right">Total Orders</th>
                          <th className="py-3.5 px-4 text-right">Paid Orders</th>
                          <th className="py-3.5 px-4 text-right">Total Spending</th>
                          <th className="py-3.5 px-4">Joined</th>
                          <th className="py-3.5 px-4 text-right">History</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1C1830]/8 text-sm">
                        {pagedCustomers.map((cust) => (
                          <tr key={cust.id} className="hover:bg-[#FFFFFF]/50">
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-[#1C1830]">{cust.name}</p>
                              <p className="text-xs text-[#554E70]">{cust.email}</p>
                              {cust.phone && (
                                <p className="text-[11px] font-mono text-[#7E7796]">{cust.phone}</p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-[#554E70]">
                              {cust.rollNumber || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                              {cust.totalOrders}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-[#1C1830] font-semibold tabular-nums">
                              {cust.successfulOrders}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-[#1C1830] tabular-nums">
                              {formatINR(cust.totalSpent)}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#554E70] whitespace-nowrap">
                              {formatDateTime(cust.createdAt)}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomer(cust)}
                                className="px-3 py-1.5 rounded-lg bg-[#F7F3FF] text-[#1C1830] text-xs font-semibold hover:bg-[#EDE4FF] cursor-pointer"
                              >
                                View Orders ({cust.orders.length})
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                <PaginationControls
                  page={customerPage}
                  totalItems={filteredCustomers.length}
                  onChange={setCustomerPage}
                />
              </div>
            </div>
          )}

          {/* ================= SALES REPORTS ================= */}
          {section === 'reports' && (
            <div className="space-y-6">
              {!report ? (
                <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#554E70]">
                  {loading ? 'Loading live sales analytics...' : 'No sales data yet.'}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-[#EDE4FF] rounded-xl">
                      {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setReportRange(r)}
                          className={`px-4 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                            reportRange === r ? 'bg-white text-[#1C1830] shadow-sm' : 'text-[#554E70]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1C1830] text-[#F7F3FF] text-xs font-semibold hover:bg-[#151126] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
                      <p className="text-xs text-[#554E70]">Daily Sales (Today)</p>
                      <p className="mt-1 font-mono text-2xl font-bold text-[#5428CA] tabular-nums">
                        {formatINR(report.dailyRevenue)}
                      </p>
                      <p className="text-xs text-[#7E7796] mt-1">{report.dailyOrders} paid orders</p>
                    </div>
                    <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
                      <p className="text-xs text-[#554E70]">Weekly Sales (7 Days)</p>
                      <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                        {formatINR(report.weeklyRevenue)}
                      </p>
                      <p className="text-xs text-[#7E7796] mt-1">{report.weeklyOrders} paid orders</p>
                    </div>
                    <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
                      <p className="text-xs text-[#554E70]">Monthly Sales (30 Days)</p>
                      <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                        {formatINR(report.monthlyRevenue)}
                      </p>
                      <p className="text-xs text-[#7E7796] mt-1">{report.monthlyOrders} paid orders</p>
                    </div>
                    <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
                      <p className="text-xs text-[#554E70]">Avg. Order Value</p>
                      <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                        {formatINR(report.averageOrderValue)}
                      </p>
                      <p className="text-xs text-[#D63636] mt-1">
                        {report.failedPayments} failed · {report.refundedPayments} refunded
                      </p>
                    </div>
                  </div>

                  {/* Interactive Range Chart */}
                  <div className="rounded-2xl bg-white p-6 border border-[#1C1830]/8">
                    <h2 className="font-display text-lg font-bold text-[#1C1830] capitalize mb-4">
                      {reportRange} Sales Overview
                    </h2>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={activeReportSeries}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EDE4FF" />
                          <XAxis dataKey="label" tick={{ fill: '#554E70', fontSize: 12 }} />
                          <YAxis tick={{ fill: '#554E70', fontSize: 12 }} tickFormatter={(v) => `₹${v}`} />
                          <Tooltip
                            formatter={(value: unknown, name: unknown) => [
                              name === 'revenue' ? formatINR(Number(value)) : Number(value),
                              name === 'revenue' ? 'Revenue' : 'Orders',
                            ]}
                            contentStyle={{ borderRadius: 10, borderColor: '#EDE4FF', fontSize: 12 }}
                          />
                          <Bar dataKey="revenue" fill="#6C3CE9" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="rounded-2xl bg-white p-6 border border-[#1C1830]/8 space-y-4">
                      <h2 className="font-display text-lg font-bold text-[#1C1830]">
                        Revenue by Category
                      </h2>
                      <div className="space-y-4">
                        {report.categoryBreakdown.map((cat) => {
                          const pct = Math.round((cat.revenue / maxCategoryRevenue) * 100);
                          const color =
                            cat.category === 'VEG'
                              ? 'bg-[#1C1830]'
                              : cat.category === 'NON-VEG'
                                ? 'bg-[#FF6B6B]'
                                : cat.category === 'SNACKS'
                                  ? 'bg-[#6C3CE9]'
                                  : 'bg-[#5C3A21]';
                          return (
                            <div key={cat.category} className="space-y-1.5">
                              <div className="flex justify-between text-sm">
                                <span className="font-medium text-[#1C1830]">
                                  {cat.category}{' '}
                                  <span className="text-xs text-[#7E7796]">({cat.unitsSold} sold)</span>
                                </span>
                                <span className="font-mono font-bold tabular-nums">
                                  {formatINR(cat.revenue)}
                                </span>
                              </div>
                              <div className="h-2.5 w-full rounded-full bg-[#EDE4FF] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${color}`}
                                  style={{ width: `${Math.max(cat.revenue > 0 ? 4 : 0, pct)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white p-6 border border-[#1C1830]/8 overflow-x-auto">
                      <h2 className="font-display text-lg font-bold text-[#1C1830] mb-4">
                        Most Popular Food Items
                      </h2>
                      {report.itemOrderCounts.length === 0 ? (
                        <p className="text-sm text-[#554E70] py-6">
                          Popular dishes appear once students complete online payments.
                        </p>
                      ) : (
                        <table className="w-full text-sm text-left">
                          <thead>
                            <tr className="border-b border-[#1C1830]/10 text-xs text-[#554E70]">
                              <th className="py-2 font-semibold">Item</th>
                              <th className="py-2 font-semibold text-right">Orders</th>
                              <th className="py-2 font-semibold text-right">Qty</th>
                              <th className="py-2 font-semibold text-right">Revenue</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1C1830]/8">
                            {report.itemOrderCounts.map((row) => (
                              <tr key={row.menuItemId}>
                                <td className="py-2.5 font-medium text-[#1C1830]">{row.name}</td>
                                <td className="py-2.5 text-right font-mono text-[#554E70] tabular-nums">{row.ordersCount}</td>
                                <td className="py-2.5 text-right font-mono text-[#554E70] tabular-nums">{row.unitsSold}</td>
                                <td className="py-2.5 text-right font-mono font-bold tabular-nums">{formatINR(row.revenue)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Food Item Modal with Real Image Upload */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#120F21]/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Edit food item' : 'Add food item'}
        >
          <form
            onSubmit={handleSaveMenuItem}
            className="w-full max-w-lg rounded-2xl bg-[#FFFFFF] p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1C1830]/10">
              <h2 className="font-display text-2xl font-bold text-[#1C1830]">
                {editingItem ? 'Edit Food Item' : 'Add Food Item'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#554E70] hover:bg-[#1C1830]/10 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Image Upload & Preview */}
            <div className="flex items-center gap-4 p-3 rounded-xl bg-white border border-[#1C1830]/10">
              <div className="w-20 h-20 rounded-xl bg-[#EDE4FF] overflow-hidden shrink-0 flex items-center justify-center">
                {form.imageUrl ? (
                  <img
                    src={form.imageUrl}
                    alt="Food preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UtensilsCrossed className="w-6 h-6 text-[#7E7796]" />
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF5CC] text-[#5428CA] text-xs font-semibold hover:bg-[#F5D2B2] cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingImage ? 'Uploading...' : 'Upload Photo'}
                </button>
                <input
                  type="text"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="Or paste image URL (/uploads/... or https://...)"
                  className="w-full h-8 px-2.5 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 text-xs text-[#1C1830]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1C1830] mb-1">Food Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#1C1830]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value as FoodCategory,
                      isVeg: e.target.value !== 'NON-VEG',
                    })
                  }
                  className="w-full h-10 px-2 rounded-lg bg-white border border-[#1C1830]/15 text-xs"
                >
                  {FOOD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">Price (₹)</label>
                <input
                  type="number"
                  required
                  min="1"
                  max="2000"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#1C1830]/15 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">
                  {editingItem ? 'Avail. Stock' : 'Init. Stock'}
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  max="5000"
                  value={form.totalStock}
                  onChange={(e) => setForm({ ...form, totalStock: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#1C1830]/15 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">Prep (m)</label>
                <input
                  type="number"
                  required
                  min="1"
                  max="90"
                  value={form.prepMinutes}
                  onChange={(e) => setForm({ ...form, prepMinutes: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#1C1830]/15 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1C1830] mb-1">Description</label>
              <textarea
                rows={2}
                required
                minLength={5}
                maxLength={260}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-3 rounded-lg bg-white border border-[#1C1830]/15 text-sm resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5 text-sm text-[#1C1830]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.available}
                  onChange={(e) => setForm({ ...form, available: e.target.checked })}
                  className="w-4 h-4 accent-[#1C1830]"
                />
                <span>Available</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  className="w-4 h-4 accent-[#6C3CE9]"
                />
                <span>Featured</span>
              </label>
              <select
                value={form.spiceLevel}
                onChange={(e) =>
                  setForm({ ...form, spiceLevel: e.target.value as 'Mild' | 'Medium' | 'Spicy' })
                }
                aria-label="Spice level"
                className="h-8 px-2 rounded-lg bg-white border border-[#1C1830]/15 text-xs"
              >
                <option value="Mild">Mild</option>
                <option value="Medium">Medium</option>
                <option value="Spicy">Spicy</option>
              </select>
            </div>

            <div className="pt-4 border-t border-[#1C1830]/10 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-[#554E70] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="px-5 py-2 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold hover:bg-[#5428CA] disabled:opacity-50 cursor-pointer"
              >
                {savingItem ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer Order History Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#120F21]/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Customer order history"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-[#FFFFFF] p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between pb-3 border-b border-[#1C1830]/10">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#1C1830]">
                  {selectedCustomer.name}
                </h2>
                <p className="text-xs text-[#554E70] mt-0.5">
                  {selectedCustomer.rollNumber ? `${selectedCustomer.rollNumber} · ` : ''}
                  {selectedCustomer.email} · {selectedCustomer.totalOrders} orders ·{' '}
                  {formatINR(selectedCustomer.totalSpent)} spent
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#554E70] hover:bg-[#1C1830]/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-3 pr-1">
              {selectedCustomer.orders.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#554E70]">
                  This student hasn&apos;t placed an order yet.
                </p>
              ) : (
                selectedCustomer.orders.map((o) => {
                  const meta = ORDER_STATUS_META[o.status];
                  const payMeta = PAYMENT_STATUS_META[o.paymentStatus];
                  return (
                    <div key={o.id} className="rounded-xl bg-white p-4 border border-[#1C1830]/8 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-[#1C1830]">{o.tokenNumber}</span>
                          <span className="ml-2 text-xs text-[#7E7796]">{formatDateTime(o.createdAt)}</span>
                        </div>
                        <span className="font-mono font-bold text-[#1C1830] tabular-nums">
                          {formatINR(o.totalAmount)}
                        </span>
                      </div>
                      <p className="text-xs text-[#554E70]">
                        {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${meta.toneClass}`}>
                          {meta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${payMeta.toneClass}`}>
                          {payMeta.label} · {o.paymentChannel}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
      {/* Admin Cancel & Refund Reason Modal */}
      {refundTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#120F21]/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel and refund order"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFE4E4] text-[#D63636] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-[#1C1830]">
                  Cancel &amp; Refund {refundTarget.tokenNumber}?
                </h2>
                <p className="mt-1 text-xs text-[#554E70]">
                  Restores ordered stock immediately and marks{' '}
                  <strong>{formatINR(refundTarget.totalAmount)}</strong> as refunded for{' '}
                  {refundTarget.userName}.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-refund-reason"
                className="block text-xs font-semibold text-[#1C1830] mb-1.5"
              >
                Cancellation Reason
              </label>
              <textarea
                id="admin-refund-reason"
                rows={2}
                maxLength={240}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Kitchen item sold out, student requested cancellation..."
                className="w-full p-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm resize-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={refunding}
                onClick={() => {
                  setRefundTarget(null);
                  setRefundReason('');
                }}
                className="px-4 py-2 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={refunding}
                onClick={() =>
                  void handleRefundOrder(refundTarget.id, refundTarget.tokenNumber, refundReason)
                }
                className="px-4 py-2 rounded-xl bg-[#FF6B6B] text-white text-xs font-semibold hover:bg-[#E84B4B] disabled:opacity-50 cursor-pointer"
              >
                {refunding ? 'Processing...' : 'Confirm Cancel & Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
