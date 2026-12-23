import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  SaleItemType,
  TaxPricingMode,
  calculateLineTotals,
  type CustomerRecord,
  type ProductRecord,
  type ServiceRecord,
  type ShopSettings,
} from '@barber-pos/shared';
import { generateIdempotencyKey } from '@/lib/utils';

export interface CartItem {
  key: string; // `${itemType}:${itemId}`
  itemType: SaleItemType;
  itemId: string;
  name: string;
  sku?: string;
  barcode?: string;
  unitPricePaise: number;
  quantity: number;
  discountPaise: number;
  maxStock?: number; // undefined for services
  taxable: boolean;
  taxRatePercent: number;
  taxMode?: ShopSettings['tax']['pricingMode'];
}

export interface CartEstimatedTotals {
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  itemCount: number;
}

interface CartState {
  items: CartItem[];
  customer: Pick<CustomerRecord, 'id' | 'name' | 'phone'> | null;
  walkInName: string;
  notes: string;
  idempotencyKey: string;
  addService: (service: ServiceRecord) => void;
  addProduct: (product: ProductRecord) => { added: boolean; reason?: string };
  incrementItem: (key: string) => { updated: boolean; reason?: string };
  decrementItem: (key: string) => void;
  setItemQuantity: (key: string, quantity: number) => { updated: boolean; reason?: string };
  setItemDiscountPaise: (key: string, discountPaise: number) => void;
  removeItem: (key: string) => void;
  setCustomer: (customer: Pick<CustomerRecord, 'id' | 'name' | 'phone'> | null) => void;
  setWalkInName: (name: string) => void;
  setNotes: (notes: string) => void;
  ensureIdempotencyKey: () => string;
  clearCart: () => void;
  getEstimatedTotals: (settings?: ShopSettings) => CartEstimatedTotals;
}

export const CART_STORAGE_KEY = 'barber-pos-employee-cart-v1';

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      customer: null,
      walkInName: '',
      notes: '',
      idempotencyKey: generateIdempotencyKey(),

      addService: (service) => {
        const key = `${SaleItemType.SERVICE}:${service.id}`;
        set((state) => {
          const existing = state.items.find((i) => i.key === key);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.key === key ? { ...i, quantity: i.quantity + 1 } : i,
              ),
            };
          }
          return {
            items: [
              ...state.items,
              {
                key,
                itemType: SaleItemType.SERVICE,
                itemId: service.id,
                name: service.name,
                unitPricePaise: service.pricePaise,
                quantity: 1,
                discountPaise: 0,
                taxable: Boolean(service.taxConfig?.taxable),
                taxRatePercent: service.taxConfig?.ratePercent ?? 0,
                taxMode: service.taxConfig?.pricingMode,
              },
            ],
          };
        });
      },

      addProduct: (product) => {
        const key = `${SaleItemType.PRODUCT}:${product.id}`;
        const existing = get().items.find((i) => i.key === key);
        const nextQty = (existing?.quantity ?? 0) + 1;

        if (product.currentStock <= 0) {
          return { added: false, reason: `"${product.name}" is out of stock.` };
        }
        if (nextQty > product.currentStock) {
          return {
            added: false,
            reason: `Only ${product.currentStock} left in stock for "${product.name}".`,
          };
        }

        set((state) => {
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.key === key
                  ? {
                      ...i,
                      quantity: nextQty,
                      maxStock: product.currentStock,
                      unitPricePaise: product.sellingPricePaise,
                    }
                  : i,
              ),
            };
          }
          return {
            items: [
              ...state.items,
              {
                key,
                itemType: SaleItemType.PRODUCT,
                itemId: product.id,
                name: product.name,
                sku: product.sku,
                barcode: product.barcode,
                unitPricePaise: product.sellingPricePaise,
                quantity: 1,
                discountPaise: 0,
                maxStock: product.currentStock,
                taxable: Boolean(product.taxConfig?.taxable),
                taxRatePercent: product.taxConfig?.ratePercent ?? 0,
                taxMode: product.taxConfig?.pricingMode,
              },
            ],
          };
        });
        return { added: true };
      },

      incrementItem: (key) => {
        const item = get().items.find((i) => i.key === key);
        if (!item) return { updated: false };
        return get().setItemQuantity(key, item.quantity + 1);
      },

      decrementItem: (key) => {
        const item = get().items.find((i) => i.key === key);
        if (!item) return;
        if (item.quantity <= 1) {
          get().removeItem(key);
          return;
        }
        set((state) => ({
          items: state.items.map((i) => {
            if (i.key !== key) return i;
            const nextQty = i.quantity - 1;
            const maxDiscount = i.unitPricePaise * nextQty;
            return { ...i, quantity: nextQty, discountPaise: Math.min(i.discountPaise, maxDiscount) };
          }),
        }));
      },

      setItemQuantity: (key, quantity) => {
        const item = get().items.find((i) => i.key === key);
        if (!item) return { updated: false };
        const cleanQty = Math.floor(quantity);
        if (cleanQty <= 0) {
          get().removeItem(key);
          return { updated: true };
        }
        if (item.maxStock !== undefined && cleanQty > item.maxStock) {
          return {
            updated: false,
            reason: `Only ${item.maxStock} in stock for "${item.name}".`,
          };
        }
        set((state) => ({
          items: state.items.map((i) => {
            if (i.key !== key) return i;
            const maxDiscount = i.unitPricePaise * cleanQty;
            return {
              ...i,
              quantity: cleanQty,
              discountPaise: Math.min(i.discountPaise, maxDiscount),
            };
          }),
        }));
        return { updated: true };
      },

      setItemDiscountPaise: (key, discountPaise) => {
        set((state) => ({
          items: state.items.map((i) => {
            if (i.key !== key) return i;
            const gross = i.unitPricePaise * i.quantity;
            const clamped = Math.max(0, Math.min(Math.round(discountPaise), gross));
            return { ...i, discountPaise: clamped };
          }),
        }));
      },

      removeItem: (key) => {
        set((state) => ({ items: state.items.filter((i) => i.key !== key) }));
      },

      setCustomer: (customer) => {
        set({ customer, ...(customer ? { walkInName: '' } : {}) });
      },

      setWalkInName: (walkInName) => {
        set({ walkInName, ...(walkInName ? { customer: null } : {}) });
      },

      setNotes: (notes) => set({ notes }),

      ensureIdempotencyKey: () => {
        const current = get().idempotencyKey;
        if (current) return current;
        const fresh = generateIdempotencyKey();
        set({ idempotencyKey: fresh });
        return fresh;
      },

      clearCart: () =>
        set({
          items: [],
          customer: null,
          walkInName: '',
          notes: '',
          idempotencyKey: generateIdempotencyKey(),
        }),

      getEstimatedTotals: (settings) => {
        let subtotalPaise = 0;
        let discountPaise = 0;
        let taxPaise = 0;
        let grandTotalPaise = 0;
        let itemCount = 0;

        for (const item of get().items) {
          const taxEnabled = Boolean(settings?.tax.enabled && item.taxable);
          const taxRate = taxEnabled
            ? item.taxRatePercent || settings?.tax.defaultRatePercent || 0
            : 0;
          const taxMode = item.taxMode ?? settings?.tax.pricingMode ?? TaxPricingMode.INCLUSIVE;

          const calc = calculateLineTotals({
            unitPricePaise: item.unitPricePaise,
            quantity: item.quantity,
            discountPaise: item.discountPaise,
            taxable: taxEnabled,
            taxRatePercent: taxRate,
            taxMode,
          });
          subtotalPaise += calc.lineSubtotalPaise;
          discountPaise += calc.discountPaise;
          taxPaise += calc.taxPaise;
          grandTotalPaise += calc.lineTotalPaise;
          itemCount += item.quantity;
        }

        return { subtotalPaise, discountPaise, taxPaise, grandTotalPaise, itemCount };
      },
    }),
    {
      name: CART_STORAGE_KEY,
      partialize: (state) => ({
        items: state.items,
        customer: state.customer,
        walkInName: state.walkInName,
        notes: state.notes,
        idempotencyKey: state.idempotencyKey,
      }),
    },
  ),
);
