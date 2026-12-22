export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum StockMovementType {
  STOCK_IN = 'STOCK_IN',
  STOCK_SOLD = 'STOCK_SOLD',
  STOCK_RETURNED = 'STOCK_RETURNED',
  STOCK_ADJUSTED = 'STOCK_ADJUSTED',
  STOCK_DAMAGED = 'STOCK_DAMAGED',
}

export enum StockReferenceType {
  INITIAL = 'INITIAL',
  PURCHASE = 'PURCHASE',
  SALE = 'SALE',
  SALE_CANCELLATION = 'SALE_CANCELLATION',
  MANUAL = 'MANUAL',
}

export enum PaymentMethod {
  CASH = 'CASH',
  UPI = 'UPI',
  CARD = 'CARD',
  OTHER = 'OTHER',
}

export enum SalePaymentMethod {
  CASH = 'CASH',
  UPI = 'UPI',
  CARD = 'CARD',
  OTHER = 'OTHER',
  SPLIT = 'SPLIT',
}

export enum PaymentType {
  PAYMENT = 'PAYMENT',
  REFUND = 'REFUND',
}

export enum RecordPaymentStatus {
  COMPLETED = 'COMPLETED',
  VOID = 'VOID',
}

export enum SaleType {
  SERVICE = 'SERVICE',
  PRODUCT = 'PRODUCT',
  MIXED = 'MIXED',
}

export enum SaleItemType {
  SERVICE = 'SERVICE',
  PRODUCT = 'PRODUCT',
}

export enum SaleStatus {
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum SalePaymentStatus {
  PAID = 'PAID',
  PARTIAL = 'PARTIAL',
  REFUNDED = 'REFUNDED',
  VOID = 'VOID',
}

export enum PurchaseStatus {
  DRAFT = 'DRAFT',
  RECEIVED = 'RECEIVED',
  CANCELLED = 'CANCELLED',
}

export enum PurchasePaymentStatus {
  UNPAID = 'UNPAID',
  PARTIAL = 'PARTIAL',
  PAID = 'PAID',
}

export enum ExpenseCategory {
  RENT = 'RENT',
  ELECTRICITY = 'ELECTRICITY',
  WATER = 'WATER',
  SALARY = 'SALARY',
  EQUIPMENT = 'EQUIPMENT',
  SUPPLIES = 'SUPPLIES',
  MARKETING = 'MARKETING',
  MAINTENANCE = 'MAINTENANCE',
  OTHER = 'OTHER',
}

export enum TaxPricingMode {
  INCLUSIVE = 'INCLUSIVE',
  EXCLUSIVE = 'EXCLUSIVE',
}

export enum CategoryType {
  PRODUCT = 'product',
  SERVICE = 'service',
}

export enum ReportPreset {
  TODAY = 'today',
  YESTERDAY = 'yesterday',
  LAST_7_DAYS = 'last_7_days',
  LAST_30_DAYS = 'last_30_days',
  THIS_MONTH = 'this_month',
  PREVIOUS_MONTH = 'previous_month',
  THIS_YEAR = 'this_year',
  CUSTOM = 'custom',
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  [ExpenseCategory.RENT]: 'Shop Rent',
  [ExpenseCategory.ELECTRICITY]: 'Electricity',
  [ExpenseCategory.WATER]: 'Water',
  [ExpenseCategory.SALARY]: 'Staff Salary',
  [ExpenseCategory.EQUIPMENT]: 'Equipment',
  [ExpenseCategory.SUPPLIES]: 'Shop Supplies',
  [ExpenseCategory.MARKETING]: 'Marketing',
  [ExpenseCategory.MAINTENANCE]: 'Maintenance',
  [ExpenseCategory.OTHER]: 'Other',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod | SalePaymentMethod, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  OTHER: 'Other',
  SPLIT: 'Split',
};

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  [StockMovementType.STOCK_IN]: 'Stock In',
  [StockMovementType.STOCK_SOLD]: 'Sold',
  [StockMovementType.STOCK_RETURNED]: 'Returned',
  [StockMovementType.STOCK_ADJUSTED]: 'Adjusted',
  [StockMovementType.STOCK_DAMAGED]: 'Damaged',
};
