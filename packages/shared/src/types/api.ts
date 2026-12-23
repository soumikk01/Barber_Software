import { Permission, Role } from '../constants/roles';
import {
  ExpenseCategory,
  PaymentMethod,
  PaymentType,
  PurchasePaymentStatus,
  PurchaseStatus,
  RecordPaymentStatus,
  SaleItemType,
  SalePaymentMethod,
  SalePaymentStatus,
  SaleStatus,
  SaleType,
  StockMovementType,
  StockReferenceType,
  TaxPricingMode,
  UserStatus,
} from '../constants/domain';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    statusCode: number;
    timestamp: string;
    path: string;
  };
}

export interface AuthUser {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  role: Role;
  permissions: Permission[];
  employeeCode?: string;
  jobRole?: string;
  status: UserStatus;
  profileImage?: string;
  joiningDate?: string;
  lastLoginAt?: string;
  createdAt?: string;
}

export interface TaxConfig {
  taxable: boolean;
  ratePercent: number;
  pricingMode?: TaxPricingMode;
}

export interface ShopSettings {
  id: string;
  shopName: string;
  logoUrl?: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  currency: 'INR';
  timezone: 'Asia/Kolkata';
  invoice: {
    prefix: string;
    financialYear: string;
    startingNumber: number;
    footerMessage: string;
    showGstin: boolean;
  };
  tax: {
    enabled: boolean;
    defaultRatePercent: number;
    pricingMode: TaxPricingMode;
    label: string;
  };
  discounts: {
    enabled: boolean;
    maxEmployeeDiscountPercent: number;
  };
  business: {
    enableServices: boolean;
    enableProducts: boolean;
    defaultLowStockThreshold: number;
    allowNegativeStock: boolean;
  };
  defaultEmployeePermissions: Permission[];
  updatedAt?: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
  isActive: boolean;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRecord {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  sku: string;
  barcode?: string;
  categoryId: string;
  categoryName?: string;
  purchasePricePaise: number;
  sellingPricePaise: number;
  currentStock: number;
  lowStockThreshold: number;
  unit: string;
  taxConfig: TaxConfig;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRecord {
  id: string;
  name: string;
  description?: string;
  categoryId: string;
  categoryName?: string;
  pricePaise: number;
  durationMinutes: number;
  taxConfig: TaxConfig;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  isWalkIn: boolean;
  totalVisits: number;
  totalSpentPaise: number;
  lastVisitAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementRecord {
  id: string;
  productId: string;
  productNameSnapshot: string;
  skuSnapshot: string;
  type: StockMovementType;
  previousStock: number;
  quantityChanged: number;
  newStock: number;
  reason: string;
  referenceType: StockReferenceType;
  referenceId?: string;
  performedBy: string;
  performedByName: string;
  createdAt: string;
}

export interface SupplierRecord {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItemRecord {
  productId: string;
  productNameSnapshot: string;
  skuSnapshot?: string;
  quantity: number;
  unitCostPaise: number;
  totalCostPaise: number;
}

export interface PurchaseRecord {
  id: string;
  supplierId: string;
  supplierNameSnapshot: string;
  purchaseDate: string;
  invoiceReference?: string;
  status: PurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  items: PurchaseItemRecord[];
  totalCostPaise: number;
  receivedAt?: string;
  receivedBy?: string;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SaleItemSnapshot {
  itemType: SaleItemType;
  itemId: string;
  name: string;
  sku?: string;
  barcode?: string;
  quantity: number;
  unitPricePaise: number;
  costPricePaise: number;
  discountPaise: number;
  taxRatePercent: number;
  taxMode: TaxPricingMode;
  taxPaise: number;
  lineSubtotalPaise: number;
  lineTotalPaise: number;
}

export interface SalePaymentSummary {
  method: PaymentMethod;
  amountPaise: number;
  reference?: string;
}

export interface SaleRecord {
  id: string;
  invoiceNumber: string;
  saleType: SaleType;
  customerId?: string;
  customerSnapshot?: {
    name: string;
    phone?: string;
  };
  employeeId: string;
  employeeSnapshot: {
    name: string;
    employeeCode?: string;
  };
  items: SaleItemSnapshot[];
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  paidPaise: number;
  paymentSummary: SalePaymentSummary[];
  primaryPaymentMethod: SalePaymentMethod;
  paymentStatus: SalePaymentStatus;
  status: SaleStatus;
  notes?: string;
  cancellation?: {
    reason: string;
    cancelledBy: string;
    cancelledByName: string;
    cancelledAt: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  saleId: string;
  invoiceNumber: string;
  type: PaymentType;
  method: PaymentMethod;
  amountPaise: number;
  reference?: string;
  status: RecordPaymentStatus;
  receivedBy: string;
  receivedByName?: string;
  notes?: string;
  refundedPaymentId?: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  description?: string;
  expenseDate: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export interface MetricWithComparison {
  value: number;
  previousValue: number;
  changePercent: number | null;
}

export interface DashboardResponse {
  hasAnyData: boolean;
  generatedAt: string;
  timezone: string;
  summary: {
    todayRevenuePaise: MetricWithComparison;
    weeklyRevenuePaise: MetricWithComparison;
    monthlyRevenuePaise: MetricWithComparison;
    totalBills: number;
    totalCustomers: number;
    totalEmployees: number;
    totalProducts: number;
    lowStockProducts: number;
  };
  dailySales: Array<{ date: string; label: string; revenuePaise: number; billCount: number }>;
  revenueHeatmap: Array<{ date: string; revenuePaise: number; billCount: number }>;
  paymentMethods: Array<{ method: PaymentMethod; amountPaise: number; count: number }>;
  bestSellingProducts: Array<{
    productId: string;
    name: string;
    quantitySold: number;
    revenuePaise: number;
  }>;
  popularServices: Array<{
    serviceId: string;
    name: string;
    count: number;
    revenuePaise: number;
  }>;
  employeePerformance: Array<{
    employeeId: string;
    name: string;
    billCount: number;
    revenuePaise: number;
  }>;
  recentTransactions: SaleRecord[];
}

export interface EmployeeDashboardResponse {
  generatedAt: string;
  timezone: 'Asia/Kolkata';
  summary: {
    todaySalesPaise: number;
    todayCompletedBills: number;
    customersServedToday: number;
    servicesSoldToday: number;
    productsSoldToday: number;
  };
  recentTransactions: SaleRecord[];
}
