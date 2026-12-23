import { beforeEach, describe, expect, it } from 'vitest';
import {
  SaleItemType,
  TaxPricingMode,
  type ProductRecord,
  type ServiceRecord,
  type ShopSettings,
} from '@barber-pos/shared';
import { useCartStore } from '@/stores/cart-store';

const sampleService: ServiceRecord = {
  id: 'svc-1',
  name: 'Classic Haircut',
  categoryId: 'cat-s',
  pricePaise: 25000,
  durationMinutes: 30,
  taxConfig: { taxable: false, ratePercent: 0 },
  isActive: true,
  isArchived: false,
  createdAt: '2026-12-23T06:00:00.000Z',
  updatedAt: '2026-12-23T06:00:00.000Z',
};

const sampleProduct: ProductRecord = {
  id: 'prd-1',
  name: 'Matte Wax',
  sku: 'WAX-1',
  barcode: '8901111111111',
  categoryId: 'cat-p',
  purchasePricePaise: 15000,
  sellingPricePaise: 30000,
  currentStock: 2,
  lowStockThreshold: 1,
  unit: 'pcs',
  taxConfig: { taxable: true, ratePercent: 18, pricingMode: TaxPricingMode.INCLUSIVE },
  isActive: true,
  isArchived: false,
  createdAt: '2026-12-23T06:00:00.000Z',
  updatedAt: '2026-12-23T06:00:00.000Z',
};

describe('useCartStore', () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
  });

  it('adds services and products, enforces stock cap, and updates totals', () => {
    const store = useCartStore.getState();
    store.addService(sampleService);
    expect(store.addProduct(sampleProduct).added).toBe(true);
    expect(store.addProduct(sampleProduct).added).toBe(true);
    // 3rd unit must be blocked (stock is 2)
    const blocked = store.addProduct(sampleProduct);
    expect(blocked.added).toBe(false);
    expect(blocked.reason).toMatch(/only 2 left/i);

    const totals = useCartStore.getState().getEstimatedTotals();
    expect(totals.itemCount).toBe(3);
    expect(totals.subtotalPaise).toBe(25000 + 60000);
    expect(totals.grandTotalPaise).toBe(85000);
  });

  it('keeps idempotencyKey stable across edits and resets it on clearCart', () => {
    const firstKey = useCartStore.getState().ensureIdempotencyKey();
    useCartStore.getState().addService(sampleService);
    expect(useCartStore.getState().ensureIdempotencyKey()).toBe(firstKey);

    useCartStore.getState().clearCart();
    expect(useCartStore.getState().ensureIdempotencyKey()).not.toBe(firstKey);
  });

  it('clamps discounts to gross item amount and handles tax-exclusive preview', () => {
    const store = useCartStore.getState();
    store.addProduct(sampleProduct);
    store.setItemDiscountPaise(`${SaleItemType.PRODUCT}:prd-1`, 999999);
    const item = useCartStore.getState().items[0];
    expect(item.discountPaise).toBe(30000);

    store.setItemDiscountPaise(`${SaleItemType.PRODUCT}:prd-1`, 5000);
    const settings = {
      tax: { enabled: true, defaultRatePercent: 18, pricingMode: TaxPricingMode.EXCLUSIVE, label: 'GST' },
    } as ShopSettings;
    const totals = useCartStore.getState().getEstimatedTotals(settings);
    expect(totals.discountPaise).toBe(5000);
  });
});
