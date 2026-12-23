import type {
  AuthUser,
  CategoryRecord,
  CategoryType,
  CustomerRecord,
  EmployeeDashboardResponse,
  PaymentMethod,
  PaymentRecord,
  ProductRecord,
  SaleItemType,
  SaleRecord,
  ServiceRecord,
  ShopSettings,
} from '@barber-pos/shared';
import { apiGet, apiGetPaginated, apiPost } from '@/lib/axios';

export interface ReceiptResponse {
  shop: {
    shopName: string;
    logoUrl?: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    taxLabel?: string;
    footerMessage?: string;
  };
  sale: SaleRecord;
  payments: PaymentRecord[];
  dateLabel: string;
  whatsappShare: {
    channel: string;
    url: string;
    message: string;
  };
}

export interface CreateSaleRequest {
  idempotencyKey: string;
  customerId?: string;
  walkInCustomerName?: string;
  items: Array<{
    itemType: SaleItemType;
    itemId: string;
    quantity: number;
    discountPaise?: number;
  }>;
  payments: Array<{
    method: PaymentMethod;
    amountPaise: number;
    reference?: string;
  }>;
  notes?: string;
}

export const authApi = {
  me: (signal?: AbortSignal) => apiGet<AuthUser>('/auth/me', { signal }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiPost<{ message: string }>('/auth/change-password', { currentPassword, newPassword }),
};

export const settingsApi = {
  get: (signal?: AbortSignal) => apiGet<ShopSettings>('/settings', { signal }),
};

export const catalogApi = {
  categories: (type: CategoryType, signal?: AbortSignal) =>
    apiGet<CategoryRecord[]>('/categories', { params: { type }, signal }),
  services: (
    params: { search?: string; categoryId?: string; page?: number; limit?: number },
    signal?: AbortSignal,
  ) =>
    apiGetPaginated<ServiceRecord>('/services', {
      params: { status: 'active', limit: 60, ...params },
      signal,
    }),
  products: (
    params: { search?: string; categoryId?: string; page?: number; limit?: number },
    signal?: AbortSignal,
  ) =>
    apiGetPaginated<ProductRecord>('/products', {
      params: { status: 'active', limit: 60, ...params },
      signal,
    }),
  lookupBarcode: (code: string, signal?: AbortSignal) =>
    apiGet<ProductRecord>(`/products/barcode/${encodeURIComponent(code.trim())}`, { signal }),
  createProduct: (payload: {
    name: string;
    sku: string;
    barcode?: string;
    categoryId: string;
    purchasePricePaise: number;
    sellingPricePaise: number;
    initialStock?: number;
    unit?: string;
  }) => apiPost<ProductRecord>('/products', payload),
};

export const customersApi = {
  list: (params: { search?: string; page?: number; limit?: number }, signal?: AbortSignal) =>
    apiGetPaginated<CustomerRecord>('/customers', {
      params: { limit: 20, ...params },
      signal,
    }),
  create: (payload: { name: string; phone?: string; email?: string; notes?: string }) =>
    apiPost<CustomerRecord>('/customers', payload),
  history: (customerId: string, signal?: AbortSignal) =>
    apiGet<{
      customer: CustomerRecord;
      bills: SaleRecord[];
      previousServices: Array<{ name: string; count: number }>;
      previousProducts: Array<{ name: string; quantity: number }>;
    }>(`/customers/${customerId}/history`, { signal }),
};

export const billingApi = {
  myDashboard: (signal?: AbortSignal) =>
    apiGet<EmployeeDashboardResponse>('/billing/my-dashboard', { signal }),
  listSales: (
    params: {
      page?: number;
      limit?: number;
      search?: string;
      from?: string;
      to?: string;
      paymentMethod?: PaymentMethod;
    },
    signal?: AbortSignal,
  ) => apiGetPaginated<SaleRecord>('/billing', { params: { limit: 20, ...params }, signal }),
  createSale: (payload: CreateSaleRequest) => apiPost<SaleRecord>('/billing', payload),
  receipt: (saleId: string, signal?: AbortSignal) =>
    apiGet<ReceiptResponse>(`/billing/${saleId}/receipt`, { signal }),
};
