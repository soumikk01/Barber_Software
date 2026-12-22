import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProductsPage } from '@/pages/products-page';

const mockGet = vi.fn();
const mockGetPaginated = vi.fn();

vi.mock('@/lib/api-client', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public statusCode: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    getPaginated: (...args: unknown[]) => mockGetPaginated(...args),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('ProductsPage', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGetPaginated.mockReset();
    mockGet.mockResolvedValue([{ id: 'cat1', name: 'Styling', slug: 'styling', isActive: true, itemCount: 1 }]);
    mockGetPaginated.mockResolvedValue({
      data: [
        {
          id: 'prod1',
          name: 'Matte Hair Wax',
          sku: 'WAX-01',
          barcode: '8901234567890',
          categoryId: 'cat1',
          categoryName: 'Styling',
          purchasePricePaise: 15000,
          sellingPricePaise: 29900,
          currentStock: 10,
          lowStockThreshold: 3,
          unit: 'pcs',
          taxConfig: { taxable: false, ratePercent: 0 },
          isActive: true,
          isArchived: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
  });

  it('renders products list and barcode lookup bar', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ProductsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Matte Hair Wax')).toBeInTheDocument();
    expect(screen.getByText('WAX-01')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/scan or type barcode/i)).toBeInTheDocument();
  });

  it('opens Add Product modal and validates required fields', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ProductsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /add product/i }));
    expect(await screen.findByRole('heading', { name: /add product/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /save product/i }));
    expect(await screen.findByText(/product name is required/i)).toBeInTheDocument();
  });
});
