import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Ban,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  IndianRupee,
  PiggyBank,
  Save,
  Search,
  Settings2,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatDateTime, formatINR } from '../lib/api';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  type Order,
  type OrderStatus,
  type PickupSlot,
  type SavingsAnalytics,
} from '../types';

const PAGE_SIZE = 10;

function todayInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function totalUnits(order: Order): number {
  return order.items.reduce((sum, i) => sum + i.quantity, 0);
}

/* ================= 1. ORDERED STUDENTS NAME LIST ================= */

export function OrderedStudentsPanel({
  token,
  syncTick,
}: {
  token: string;
  syncTick: number;
}) {
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [sortDir, setSortDir] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getOrderedStudents(token, {
        search,
        date: dateFilter,
        status: statusFilter,
      });
      setRows(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load ordered students.');
    } finally {
      setLoading(false);
    }
  }, [token, search, dateFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load, syncTick]);

  useEffect(() => setPage(1), [search, dateFilter, statusFilter, sortDir]);

  const sortedRows = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
        return sortDir === 'newest' ? diff : -diff;
      }),
    [rows, sortDir]
  );

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const paged = sortedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const uniqueStudents = useMemo(
    () => new Set(rows.map((r) => r.userId)).size,
    [rows]
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white p-4 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Matching Orders</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
            {rows.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Unique Students</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
            {uniqueStudents}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Total Portions Ordered</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#5428CA] tabular-nums">
            {rows.reduce((s, o) => s + totalUnits(o), 0)}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Total Order Value</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
            {formatINR(rows.reduce((s, o) => s + o.totalAmount, 0))}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#7E7796] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student name, ID, order ID..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-white border border-[#1C1830]/15 text-xs text-[#554E70]">
            <Calendar className="w-3.5 h-3.5" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by order date"
              className="text-xs font-medium text-[#1C1830] focus:outline-none bg-transparent"
            />
          </label>
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="h-10 px-3 rounded-xl bg-[#EDE4FF] text-xs font-semibold text-[#1C1830] cursor-pointer"
            >
              Clear Date
            </button>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'all')}
            aria-label="Filter order status"
            className="h-10 px-3 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="accepted">Accepted</option>
            <option value="preparing">Preparing</option>
            <option value="ready">Ready for Pickup</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="awaiting_payment">Awaiting Payment</option>
          </select>
          <select
            value={sortDir}
            onChange={(e) => setSortDir(e.target.value as 'newest' | 'oldest')}
            aria-label="Sort orders by date"
            className="h-10 px-3 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]"
          >
            <option value="newest">Date: Newest First</option>
            <option value="oldest">Date: Oldest First</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[#FFE4E4] px-4 py-3 text-sm text-[#9F1239]">{error}</div>
      )}

      <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <p className="p-8 text-center text-sm text-[#554E70]">Loading ordered students...</p>
          ) : paged.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#554E70]">
              No ordered students match your current filter. Confirmed orders stream here automatically.
            </p>
          ) : (
            <table className="w-full text-left border-collapse min-w-[1060px] text-sm">
              <thead>
                <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/70">
                  <th className="py-3.5 px-4">Student Name</th>
                  <th className="py-3.5 px-4">Student ID</th>
                  <th className="py-3.5 px-4">Food Items Ordered</th>
                  <th className="py-3.5 px-4 text-right">Qty</th>
                  <th className="py-3.5 px-4 text-right">Total Amount</th>
                  <th className="py-3.5 px-4">Order ID</th>
                  <th className="py-3.5 px-4">Order Time</th>
                  <th className="py-3.5 px-4">Payment Status</th>
                  <th className="py-3.5 px-4">Order Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1830]/8">
                {paged.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                  return (
                    <tr key={order.id} className="hover:bg-[#FFFFFF]/50 align-top">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#1C1830]">{order.userName}</p>
                        <p className="text-[11px] text-[#7E7796]">{order.userEmail}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#1C1830] whitespace-nowrap">
                        {order.rollNumber || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#1C1830] max-w-xs">
                        {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {totalUnits(order)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#1C1830] tabular-nums whitespace-nowrap">
                        {formatINR(order.totalAmount)}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-[#5428CA] whitespace-nowrap">
                        {order.tokenNumber}
                        <p className="font-sans font-normal text-[11px] text-[#7E7796]">
                          {order.pickupSlot}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#554E70] whitespace-nowrap">
                        {formatDateTime(order.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${payMeta.toneClass}`}>
                          {payMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${statusMeta.toneClass}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[#1C1830]/8 text-xs text-[#554E70]">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#1C1830]/12 font-semibold disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= 2. CANCELLED STUDENTS NAME LIST ================= */

export function CancelledOrdersPanel({
  token,
  syncTick,
}: {
  token: string;
  syncTick: number;
}) {
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getCancelledOrders(token);
      setRows(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load cancelled orders.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load, syncTick]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((o) =>
      `${o.userName} ${o.rollNumber || ''} ${o.tokenNumber} ${o.cancellationReason || ''} ${o.items
        .map((i) => i.name)
        .join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [rows, search]);

  const totalCancelledAmount = useMemo(
    () => rows.reduce((s, o) => s + o.totalAmount, 0),
    [rows]
  );
  const refundedAmount = useMemo(
    () =>
      rows
        .filter((o) => o.paymentStatus === 'refunded')
        .reduce((s, o) => s + o.totalAmount, 0),
    [rows]
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white p-4 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Total Cancelled Orders</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#D63636] tabular-nums">
            {rows.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Total Cancelled Value</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
            {formatINR(totalCancelledAmount)}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-[#1C1830]/8">
          <p className="text-xs text-[#554E70]">Total Refunded</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#5428CA] tabular-nums">
            {formatINR(refundedAmount)}
          </p>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#7E7796] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student, order ID, reason..."
          className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#1C1830]/15 text-sm text-[#1C1830]"
        />
      </div>

      {error && (
        <div className="rounded-xl bg-[#FFE4E4] px-4 py-3 text-sm text-[#9F1239]">{error}</div>
      )}

      <div className="rounded-2xl bg-white border border-[#1C1830]/8 overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <p className="p-8 text-center text-sm text-[#554E70]">Loading cancelled orders...</p>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <Ban className="w-8 h-8 text-[#7E7796] mx-auto" />
              <p className="text-sm font-semibold text-[#1C1830]">No cancelled orders yet</p>
              <p className="text-xs text-[#554E70]">
                Whenever a student or admin cancels an order, it appears here automatically.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[1060px] text-sm">
              <thead>
                <tr className="border-b border-[#1C1830]/10 text-xs font-semibold text-[#554E70] bg-[#FFFFFF]/70">
                  <th className="py-3.5 px-4">Student Name</th>
                  <th className="py-3.5 px-4">Student ID</th>
                  <th className="py-3.5 px-4">Order ID</th>
                  <th className="py-3.5 px-4">Cancelled Food Items</th>
                  <th className="py-3.5 px-4 text-right">Qty</th>
                  <th className="py-3.5 px-4 text-right">Order Amount</th>
                  <th className="py-3.5 px-4">Cancellation Time</th>
                  <th className="py-3.5 px-4">Cancellation Reason</th>
                  <th className="py-3.5 px-4">Refund Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1830]/8">
                {filtered.map((order) => {
                  const refundLabel =
                    order.paymentStatus === 'refunded'
                      ? 'Refunded'
                      : order.refundStatus === 'not_applicable' || order.paymentStatus === 'failed'
                        ? 'Not Charged'
                        : 'Pending';
                  const refundTone =
                    order.paymentStatus === 'refunded'
                      ? 'bg-[#EDE4FF] text-[#1C1830]'
                      : 'bg-[#F1ECFF] text-[#5A4235]';
                  return (
                    <tr key={order.id} className="hover:bg-[#FFFFFF]/50 align-top">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#1C1830]">{order.userName}</p>
                        <p className="text-[11px] text-[#7E7796] capitalize">
                          By {order.cancelledBy || 'system'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#1C1830] whitespace-nowrap">
                        {order.rollNumber || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-[#D63636] whitespace-nowrap">
                        {order.tokenNumber}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#1C1830] max-w-xs">
                        {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {totalUnits(order)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#1C1830] tabular-nums whitespace-nowrap">
                        {formatINR(order.totalAmount)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#554E70] whitespace-nowrap">
                        {formatDateTime(order.cancelledAt || order.updatedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#554E70] max-w-[220px]">
                        {order.cancellationReason || '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${refundTone}`}>
                          {refundLabel}
                        </span>
                        {order.refundTransactionId && (
                          <p className="font-mono text-[10px] text-[#7E7796] mt-0.5">
                            {order.refundTransactionId}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= 3. DAILY MONEY SAVINGS & REVENUE ANALYTICS ================= */

export function DailySavingsPanel({
  token,
  syncTick,
}: {
  token: string;
  syncTick: number;
}) {
  const [selectedDate, setSelectedDate] = useState<string>(todayInputValue());
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [analytics, setAnalytics] = useState<SavingsAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const [wasteBaseline, setWasteBaseline] = useState('500');
  const [wastePerOrder, setWastePerOrder] = useState('15');
  const [opBaseline, setOpBaseline] = useState('300');
  const [opPerOrder, setOpPerOrder] = useState('10');

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getSavingsAnalytics(token, selectedDate);
      setAnalytics(res.analytics);
      setWasteBaseline(String(res.analytics.config.baselineDailyWasteCost));
      setWastePerOrder(String(res.analytics.config.wasteSavingPerPreOrder));
      setOpBaseline(String(res.analytics.config.baselineDailyOpCost));
      setOpPerOrder(String(res.analytics.config.opSavingPerPreOrder));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load savings analytics.');
    } finally {
      setLoading(false);
    }
  }, [token, selectedDate]);

  useEffect(() => {
    void load();
  }, [load, syncTick]);

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setError(null);
    setFeedback(null);
    try {
      await api.updateSavingsConfig(token, {
        baselineDailyWasteCost: Number(wasteBaseline),
        wasteSavingPerPreOrder: Number(wastePerOrder),
        baselineDailyOpCost: Number(opBaseline),
        opSavingPerPreOrder: Number(opPerOrder),
      });
      setFeedback('Baseline savings parameters saved. Analytics recalculated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save savings configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const chartSeries =
    range === 'daily'
      ? analytics?.dailySeries || []
      : range === 'monthly'
        ? analytics?.monthlySeries || []
        : analytics?.weeklySeries || [];

  return (
    <div className="space-y-6">
      {/* Top Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-white border border-[#1C1830]/15 text-xs font-semibold text-[#1C1830]">
            <Calendar className="w-4 h-4 text-[#5428CA]" />
            <span>Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent focus:outline-none font-mono"
            />
          </label>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EDE4FF] rounded-xl w-fit">
          {(['daily', 'weekly', 'monthly'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                range === r ? 'bg-white text-[#1C1830] shadow-sm' : 'text-[#554E70]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[#FFE4E4] px-4 py-3 text-sm text-[#9F1239]">{error}</div>
      )}
      {feedback && (
        <div className="rounded-xl bg-[#EDE4FF] px-4 py-3 text-sm text-[#1C1830]">{feedback}</div>
      )}

      {loading || !analytics ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#554E70]">
          Loading savings &amp; revenue analytics...
        </div>
      ) : (
        <>
          {/* Strictly Separated Revenue & Savings KPI Grid (8 required metrics) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
              <p className="text-xs text-[#554E70]">Total Orders Today</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                {analytics.totalOrdersToday}
              </p>
              <p className="text-[11px] text-[#7E7796] mt-1">Date: {analytics.selectedDate}</p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
              <p className="text-xs text-[#554E70]">Total Food Sales Today</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#1C1830] tabular-nums">
                {formatINR(analytics.totalFoodSalesToday)}
              </p>
              <p className="text-[11px] text-[#7E7796] mt-1">Gross paid + refunded orders</p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
              <p className="text-xs text-[#554E70]">Total Cancelled Orders</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#D63636] tabular-nums">
                {analytics.totalCancelledOrders}
              </p>
              <p className="text-[11px] text-[#7E7796] mt-1">Cancelled on selected date</p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-[#1C1830]/8">
              <p className="text-xs text-[#554E70]">Total Refund Amount</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#6C3CE9] tabular-nums">
                {formatINR(analytics.totalRefundAmount)}
              </p>
              <p className="text-[11px] text-[#7E7796] mt-1">
                Weekly: {formatINR(analytics.weeklyRefunds)}
              </p>
            </div>

            <div className="rounded-2xl bg-white p-5 border border-[#6C3CE9]/30">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5428CA]">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Total Revenue Collected</span>
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-[#5428CA] tabular-nums">
                {formatINR(analytics.totalRevenueCollected)}
              </p>
              <p className="text-[11px] text-[#554E70] mt-1">
                Net paid sales (excludes refunds)
              </p>
            </div>

            <div className="rounded-2xl bg-[#ECFDF3] p-5 border border-[#16A34A]/30">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                <PiggyBank className="w-3.5 h-3.5" />
                <span>Daily Savings Amount</span>
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-[#059669] tabular-nums">
                {formatINR(analytics.dailySavingsAmount)}
              </p>
              <p className="text-[11px] text-[#166534] mt-1">
                Waste {formatINR(analytics.dailyWasteSaving)} + Ops {formatINR(analytics.dailyOpSaving)}
              </p>
            </div>

            <div className="rounded-2xl bg-[#ECFDF3] p-5 border border-[#16A34A]/25">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Weekly Savings (7d)</span>
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-[#059669] tabular-nums">
                {formatINR(analytics.weeklySavings)}
              </p>
              <p className="text-[11px] text-[#166534] mt-1">
                Separate from {formatINR(analytics.weeklyRevenue)} revenue
              </p>
            </div>

            <div className="rounded-2xl bg-[#ECFDF3] p-5 border border-[#16A34A]/25">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Monthly Savings (30d)</span>
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-[#059669] tabular-nums">
                {formatINR(analytics.monthlySavings)}
              </p>
              <p className="text-[11px] text-[#166534] mt-1">
                Separate from {formatINR(analytics.monthlyRevenue)} revenue
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white p-6 border border-[#1C1830]/8">
              <h2 className="font-display text-lg font-bold text-[#1C1830] capitalize mb-1">
                {range} Revenue vs. Refunds
              </h2>
              <p className="text-xs text-[#554E70] mb-4">
                Collected pre-order revenue tracked separately from refunded orders
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EDE4FF" />
                    <XAxis dataKey="label" tick={{ fill: '#554E70', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#554E70', fontSize: 12 }} tickFormatter={(v) => `₹${v}`} />
                    <Tooltip
                      formatter={(val: unknown, name: unknown) => [
                        formatINR(Number(val)),
                        name === 'revenue' ? 'Revenue Collected' : 'Refund Amount',
                      ]}
                      contentStyle={{ borderRadius: 10, borderColor: '#EDE4FF', fontSize: 12 }}
                    />
                    <Legend />
                    <Bar dataKey="revenue" name="Revenue" fill="#6C3CE9" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="refunds" name="Refunds" fill="#FF6B6B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-6 border border-[#1C1830]/8">
              <h2 className="font-display text-lg font-bold text-[#1C1830] capitalize mb-1">
                {range} Savings Breakdown
              </h2>
              <p className="text-xs text-[#554E70] mb-4">
                Food-wastage reduction &amp; operational cost savings from verified pre-orders
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EDE4FF" />
                    <XAxis dataKey="label" tick={{ fill: '#554E70', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#554E70', fontSize: 12 }} tickFormatter={(v) => `₹${v}`} />
                    <Tooltip
                      formatter={(val: unknown, name: unknown) => [
                        formatINR(Number(val)),
                        name === 'wasteSavings' ? 'Waste Reduction Saving' : 'Operational Saving',
                      ]}
                      contentStyle={{ borderRadius: 10, borderColor: '#EDE4FF', fontSize: 12 }}
                    />
                    <Legend />
                    <Bar
                      dataKey="wasteSavings"
                      name="Waste Reduction"
                      stackId="s"
                      fill="#16A34A"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="opSavings"
                      name="Operational"
                      stackId="s"
                      fill="#1C1830"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Admin-Configurable Baseline Settings */}
          <form
            onSubmit={(e) => void handleSaveConfig(e)}
            className="rounded-2xl bg-white p-6 border border-[#1C1830]/8 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings2 className="w-5 h-5 text-[#6C3CE9]" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#1C1830]">
                    Configurable Baseline &amp; Savings Formula
                  </h3>
                  <p className="text-xs text-[#554E70]">
                    Savings = Verified Paid Pre-Orders × (Waste Reduction Saving + Operational Saving per order). Zero revenue is counted as savings.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[#7E7796]">
                Updated {formatDateTime(analytics.config.updatedAt)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">
                  Baseline Daily Waste Cost (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={wasteBaseline}
                  onChange={(e) => setWasteBaseline(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">
                  Waste Saving / Pre-Order (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={wastePerOrder}
                  onChange={(e) => setWastePerOrder(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">
                  Baseline Daily Op. Cost (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={opBaseline}
                  onChange={(e) => setOpBaseline(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1830] mb-1">
                  Op. Saving / Pre-Order (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={opPerOrder}
                  onChange={(e) => setOpPerOrder(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#FFFFFF] border border-[#1C1830]/15 text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingConfig ? 'Saving...' : 'Save Savings Baseline'}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

/* ================= 4. CONFIGURE EXACTLY 3 TIME SLOTS & GROUPED ORDERS ================= */

export function PickupSlotsPanel({
  token,
  orders,
  syncTick,
}: {
  token: string;
  orders: Order[];
  syncTick: number;
}) {
  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getAdminPickupSlots(token);
      setSlots(res.slots.slice(0, 3));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pickup slots.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load, syncTick]);

  const updateField = (idx: number, patch: Partial<PickupSlot>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleSaveSlots = async (e: FormEvent) => {
    e.preventDefault();
    if (slots.length !== 3) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.updateAdminPickupSlots(
        token,
        slots.map((s) => ({
          id: s.id,
          label: s.label.trim(),
          window: s.window.trim(),
          capacity: Number(s.capacity),
          enabled: s.enabled,
          expiredManually: Boolean(s.expiredManually),
        }))
      );
      setSlots(res.slots);
      setFeedback('All 3 pickup time slots updated and synced live to students.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update pickup slots.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-[#FFE4E4] px-4 py-3 text-sm text-[#9F1239]">{error}</div>
      )}
      {feedback && (
        <div className="rounded-xl bg-[#EDE4FF] px-4 py-3 text-sm text-[#1C1830]">{feedback}</div>
      )}

      <form
        onSubmit={(e) => void handleSaveSlots(e)}
        className="rounded-2xl bg-white p-6 border border-[#1C1830]/8 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#6C3CE9]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#1C1830]">
                Pickup Time Slots (Exactly 3 Slots)
              </h2>
              <p className="text-xs text-[#554E70]">
                Configure capacities, labels, and availability for your 3 campus breaks. Full, closed, or expired slots automatically block new pre-orders.
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving || loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6C3CE9] text-white text-xs font-semibold hover:bg-[#5428CA] disabled:opacity-50 cursor-pointer self-start sm:self-auto"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save All 3 Slots'}
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-[#554E70]">Loading pickup slots...</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {slots.map((slot, idx) => (
              <div
                key={slot.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  slot.enabled && !slot.expiredManually
                    ? 'bg-[#FFFFFF] border-[#1C1830]/12'
                    : 'bg-[#F1ECFF]/70 border-[#FF6B6B]/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#5428CA]">Slot {idx + 1}</span>
                  <span className="text-[11px] font-mono font-semibold text-[#554E70]">
                    {slot.activeOrders} active / {slot.capacity} cap ({slot.remaining} left)
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#554E70] mb-1">
                      Time Label
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={slot.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#1C1830]/15 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#554E70] mb-1">
                      Capacity
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max="500"
                      value={slot.capacity}
                      onChange={(e) =>
                        updateField(idx, { capacity: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#1C1830]/15 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#554E70] mb-1">
                    Window Description
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={slot.window}
                    onChange={(e) => updateField(idx, { window: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#1C1830]/15 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#1C1830]">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => updateField(idx, { enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#1C1830]"
                    />
                    <span>Enabled for ordering</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#D63636]">
                    <input
                      type="checkbox"
                      checked={Boolean(slot.expiredManually)}
                      onChange={(e) => updateField(idx, { expiredManually: e.target.checked })}
                      className="w-4 h-4 accent-[#FF6B6B]"
                    />
                    <span>Mark expired</span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Orders Grouped by Pickup Time Slot */}
      <div className="space-y-3">
        <h3 className="font-display text-xl font-bold text-[#1C1830]">
          Orders Grouped by Time Slot
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {slots.map((slot) => {
            const slotOrders = orders.filter(
              (o) =>
                o.pickupSlot === slot.label &&
                o.status !== 'payment_failed' &&
                o.status !== 'expired'
            );
            return (
              <div
                key={slot.id}
                className="rounded-2xl bg-white p-5 border border-[#1C1830]/8 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1C1830]/10">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#1C1830]">{slot.label}</p>
                    <p className="text-xs text-[#554E70]">{slot.window}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-bold tabular-nums ${
                      slot.isFull
                        ? 'bg-[#FFE4E4] text-[#D63636]'
                        : 'bg-[#EDE4FF] text-[#1C1830]'
                    }`}
                  >
                    {slot.activeOrders} / {slot.capacity} active
                  </span>
                </div>

                {slotOrders.length === 0 ? (
                  <p className="text-xs text-[#7E7796] py-3">
                    No orders assigned to this slot yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#1C1830]/8 max-h-60 overflow-y-auto pr-1">
                    {slotOrders.map((o) => {
                      const meta = ORDER_STATUS_META[o.status];
                      return (
                        <div key={o.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1C1830] truncate">
                              <span className="font-mono text-[#5428CA] mr-1.5">{o.tokenNumber}</span>
                              {o.userName}
                            </p>
                            <p className="text-[11px] text-[#554E70] truncate">
                              {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${meta.toneClass}`}>
                            {meta.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
