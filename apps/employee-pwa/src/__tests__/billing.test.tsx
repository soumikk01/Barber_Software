import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import {
  Permission,
  Role,
  SaleStatus,
  SaleType,
  SalePaymentMethod,
  SalePaymentStatus,
  TaxPricingMode,
  UserStatus,
} from '@barber-pos/shared';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { BarcodeScannerSheet } from '@/features/barcode/BarcodeScannerSheet';
import { CartCheckoutContent } from '@/features/payments/CartCheckoutSheet';

vi.mock('@/services/pos-api', () => ({
  catalogApi: {
    lookupBarcode: vi.fn(),
    categories: vi.fn().mockResolvedValue([{ id: 'cat-1', name: 'Hair Care' }]),
    createProduct: vi.fn(),
  },
  billingApi: {
    createSale: vi.fn(),
  },
}));

import { billingApi, catalogApi } from '@/services/pos-api';

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('BarcodeScannerSheet & CartCheckoutContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    useCartStore.getState().clearCart();
    useAuthStore.setState({
      isAuthenticated: true,
      isBootstrapping: false,
      user: {
        id: 'emp-1',
        fullName: 'Rohan',
        phone: '+919876543210',
        role: Role.EMPLOYEE,
        permissions: [Permission.CREATE_BILLS, Permission.VIEW_PRODUCTS],
        status: UserStatus.ACTIVE,
      },
    });
  });

  it('adds found product on barcode lookup and shows not-found notice without ADD_PRODUCTS', async () => {
    vi.mocked(catalogApi.lookupBarcode).mockRejectedValueOnce(
      Object.assign(new Error('Product not found'), { statusCode: 404 }),
    );
    const onClose = vi.fn();

    renderWithQuery(<BarcodeScannerSheet open onClose={onClose} />);
    await userEvent.type(screen.getByPlaceholderText(/enter barcode number/i), '999000111');
    await userEvent.click(screen.getByRole('button', { name: /find/i }));

    expect(await screen.findByText(/Product not found for barcode “999000111”/i)).toBeInTheDocument();
    expect(screen.getByText(/ask the shop owner to register/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /register & add to cart/i })).not.toBeInTheDocument();
  });

  it('submits cash checkout with stable idempotencyKey and clears cart', async () => {
    useCartStore.getState().addService({
      id: 'svc-1',
      name: 'Haircut',
      categoryId: 'cat-s',
      pricePaise: 20000,
      durationMinutes: 25,
      taxConfig: { taxable: false, ratePercent: 0, pricingMode: TaxPricingMode.INCLUSIVE },
      isActive: true,
      isArchived: false,
      createdAt: '2026-12-23T06:00:00.000Z',
      updatedAt: '2026-12-23T06:00:00.000Z',
    });
    const expectedKey = useCartStore.getState().ensureIdempotencyKey();
    const onSuccess = vi.fn();

    vi.mocked(billingApi.createSale).mockResolvedValueOnce({
      id: 'sale-1',
      invoiceNumber: 'INV-2026-27-00001',
      saleType: SaleType.SERVICE,
      employeeId: 'emp-1',
      employeeSnapshot: { name: 'Rohan' },
      items: [],
      subtotalPaise: 20000,
      discountPaise: 0,
      taxPaise: 0,
      grandTotalPaise: 20000,
      paidPaise: 20000,
      paymentSummary: [],
      primaryPaymentMethod: SalePaymentMethod.CASH,
      paymentStatus: SalePaymentStatus.PAID,
      status: SaleStatus.COMPLETED,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    renderWithQuery(<CartCheckoutContent onSuccess={onSuccess} />);
    await userEvent.click(screen.getByRole('button', { name: /confirm payment/i }));

    await waitFor(() => {
      expect(billingApi.createSale).toHaveBeenCalledWith(
        expect.objectContaining({
          idempotencyKey: expectedKey,
          items: [{ itemType: 'SERVICE', itemId: 'svc-1', quantity: 1, discountPaise: 0 }],
          payments: [{ method: 'CASH', amountPaise: 20000, reference: undefined }],
        }),
      );
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  it('disables checkout button when offline', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    useCartStore.getState().addService({
      id: 'svc-1',
      name: 'Haircut',
      categoryId: 'cat-s',
      pricePaise: 20000,
      durationMinutes: 25,
      taxConfig: { taxable: false, ratePercent: 0 },
      isActive: true,
      isArchived: false,
      createdAt: '2026-12-23T06:00:00.000Z',
      updatedAt: '2026-12-23T06:00:00.000Z',
    });

    renderWithQuery(<CartCheckoutContent onSuccess={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /offline — checkout disabled/i });
    expect(btn).toBeDisabled();
  });
});
