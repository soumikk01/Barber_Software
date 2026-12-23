import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import {
  SalePaymentMethod,
  SalePaymentStatus,
  SaleStatus,
  SaleType,
} from '@barber-pos/shared';
import { HistoryPage } from '@/features/history/HistoryPage';

vi.mock('@/services/pos-api', () => ({
  billingApi: {
    listSales: vi.fn().mockResolvedValue({
      data: [
        {
          id: 'sale-9',
          invoiceNumber: 'INV-2026-27-00009',
          saleType: SaleType.SERVICE,
          customerSnapshot: { name: 'Karan Mehta' },
          employeeId: 'emp-1',
          employeeSnapshot: { name: 'Rohan' },
          items: [],
          subtotalPaise: 30000,
          discountPaise: 0,
          taxPaise: 0,
          grandTotalPaise: 30000,
          paidPaise: 30000,
          paymentSummary: [],
          primaryPaymentMethod: SalePaymentMethod.UPI,
          paymentStatus: SalePaymentStatus.PAID,
          status: SaleStatus.COMPLETED,
          createdAt: '2026-12-23T06:00:00.000Z',
          updatedAt: '2026-12-23T06:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
  },
}));

describe('HistoryPage', () => {
  it('renders authorized bills without delete or edit controls', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('INV-2026-27-00009')).toBeInTheDocument();
    expect(screen.getByText(/Karan Mehta/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
  });
});
