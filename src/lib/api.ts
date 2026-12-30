import type {
  AdminCustomer,
  AuthResponse,
  InventoryLogEntry,
  MenuItem,
  Order,
  OrderStatus,
  PaymentChannel,
  PaymentStatus,
  PickupSlot,
  ReservationResponse,
  SalesReport,
  SavingsAnalytics,
  SavingsConfig,
  SetupStatus,
  User,
} from '../types';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '')
  .trim()
  .replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(apiUrl(path), {
    ...options,
    headers,
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export const api = {
  getSetupStatus(): Promise<SetupStatus> {
    return request<SetupStatus>('/api/auth/setup-status');
  },

  register(input: {
    name: string;
    email: string;
    phone: string;
    rollNumber: string;
    password: string;
  }): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  claimAdmin(input: {
    name: string;
    email: string;
    password: string;
  }): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  login(input: { email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  me(token: string): Promise<{ user: User }> {
    return request<{ user: User }>('/api/auth/me', {}, token);
  },

  getMenu(): Promise<{ items: MenuItem[]; serverNow: string }> {
    return request<{ items: MenuItem[]; serverNow: string }>('/api/menu');
  },

  getPickupSlots(): Promise<{ slots: PickupSlot[] }> {
    return request<{ slots: PickupSlot[] }>('/api/pickup-slots');
  },

  createReservation(
    token: string,
    input: {
      items: Array<{ menuItemId: string; quantity: number }>;
      pickupSlot: string;
      paymentChannel: PaymentChannel;
      idempotencyKey: string;
      note?: string;
    }
  ): Promise<ReservationResponse> {
    return request<ReservationResponse>(
      '/api/reservations',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      token
    );
  },

  verifyPayment(
    token: string,
    input: {
      orderId: string;
      gatewayOrderId: string;
      paymentId?: string;
      signature: string;
    }
  ): Promise<{ order: Order }> {
    return request<{ order: Order }>(
      '/api/payments/verify',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      token
    );
  },

  failPayment(
    token: string,
    input: {
      orderId: string;
      reason: 'failed' | 'cancelled';
    }
  ): Promise<{ order: Order }> {
    return request<{ order: Order }>(
      '/api/payments/fail',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      token
    );
  },

  getMyOrders(token: string): Promise<{ orders: Order[]; serverNow: string }> {
    return request<{ orders: Order[]; serverNow: string }>('/api/orders/mine', {}, token);
  },

  cancelOrder(
    token: string,
    orderId: string,
    reason?: string
  ): Promise<{ order: Order }> {
    return request<{ order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ reason: reason?.trim() || undefined }),
      },
      token
    );
  },

  createMenuItem(
    token: string,
    input: {
      name: string;
      category: MenuItem['category'];
      description: string;
      price: number;
      prepMinutes: number;
      totalStock: number;
      isVeg: boolean;
      available: boolean;
      featured: boolean;
      spiceLevel?: 'Mild' | 'Medium' | 'Spicy';
      accentTone?: string;
      imageUrl?: string;
    }
  ): Promise<{ item: MenuItem }> {
    return request<{ item: MenuItem }>(
      '/api/menu',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      token
    );
  },

  updateMenuItem(
    token: string,
    id: string,
    input: Partial<{
      name: string;
      category: MenuItem['category'];
      description: string;
      price: number;
      prepMinutes: number;
      isVeg: boolean;
      available: boolean;
      featured: boolean;
      addStock: number;
      setAvailableStock: number;
      imageUrl: string;
      spiceLevel: 'Mild' | 'Medium' | 'Spicy';
    }>
  ): Promise<{ item: MenuItem }> {
    return request<{ item: MenuItem }>(
      `/api/menu/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      token
    );
  },

  deleteMenuItem(token: string, id: string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(
      `/api/menu/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    );
  },

  getAdminOrders(
    token: string,
    status: OrderStatus | 'all' = 'all',
    payment: PaymentStatus | 'all' = 'all'
  ): Promise<{ orders: Order[] }> {
    const params = new URLSearchParams();
    if (status !== 'all') params.set('status', status);
    if (payment !== 'all') params.set('payment', payment);
    const qs = params.toString();
    return request<{ orders: Order[] }>(`/api/admin/orders${qs ? `?${qs}` : ''}`, {}, token);
  },

  updateOrderStatus(
    token: string,
    orderId: string,
    status: OrderStatus
  ): Promise<{ order: Order }> {
    return request<{ order: Order }>(
      `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      token
    );
  },

  refundOrder(
    token: string,
    orderId: string,
    restoreStock = true,
    reason?: string
  ): Promise<{ order: Order }> {
    return request<{ order: Order }>(
      `/api/admin/orders/${encodeURIComponent(orderId)}/refund`,
      {
        method: 'POST',
        body: JSON.stringify({ restoreStock, reason: reason?.trim() || undefined }),
      },
      token
    );
  },

  getOrderedStudents(
    token: string,
    params: { search?: string; date?: string; status?: string } = {}
  ): Promise<{ orders: Order[] }> {
    const qs = new URLSearchParams();
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.date?.trim()) qs.set('date', params.date.trim());
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    const suffix = qs.toString();
    return request<{ orders: Order[] }>(
      `/api/admin/ordered-students${suffix ? `?${suffix}` : ''}`,
      {},
      token
    );
  },

  getCancelledOrders(token: string): Promise<{ orders: Order[] }> {
    return request<{ orders: Order[] }>('/api/admin/cancelled-orders', {}, token);
  },

  getAdminPickupSlots(token: string): Promise<{ slots: PickupSlot[] }> {
    return request<{ slots: PickupSlot[] }>('/api/admin/pickup-slots', {}, token);
  },

  updateAdminPickupSlots(
    token: string,
    slots: Array<{
      id: string;
      label: string;
      window: string;
      capacity: number;
      enabled: boolean;
      expiredManually?: boolean;
    }>
  ): Promise<{ slots: PickupSlot[] }> {
    return request<{ slots: PickupSlot[] }>(
      '/api/admin/pickup-slots',
      {
        method: 'PATCH',
        body: JSON.stringify({ slots }),
      },
      token
    );
  },

  getSavingsAnalytics(token: string, date?: string): Promise<{ analytics: SavingsAnalytics }> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<{ analytics: SavingsAnalytics }>(`/api/admin/savings${qs}`, {}, token);
  },

  updateSavingsConfig(
    token: string,
    config: Partial<Omit<SavingsConfig, 'updatedAt'>>
  ): Promise<{ config: SavingsConfig }> {
    return request<{ config: SavingsConfig }>(
      '/api/admin/savings-config',
      {
        method: 'PATCH',
        body: JSON.stringify(config),
      },
      token
    );
  },

  getInventoryLogs(token: string): Promise<{ logs: InventoryLogEntry[] }> {
    return request<{ logs: InventoryLogEntry[] }>('/api/admin/inventory-logs', {}, token);
  },

  getAdminCustomers(token: string): Promise<{ customers: AdminCustomer[] }> {
    return request<{ customers: AdminCustomer[] }>('/api/admin/customers', {}, token);
  },

  uploadImage(token: string, dataUrl: string): Promise<{ imageUrl: string }> {
    return request<{ imageUrl: string }>(
      '/api/admin/upload-image',
      {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      },
      token
    );
  },

  getSalesReport(token: string): Promise<{ report: SalesReport }> {
    return request<{ report: SalesReport }>('/api/admin/reports', {}, token);
  },
};

export function formatINR(amount: number): string {
  return `₹${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function formatCountdown(remainingMs: number): string {
  const safe = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
