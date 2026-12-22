import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DashboardPage } from '@/pages/dashboard-page';
import { Role, UserStatus, PaymentMethod, type DashboardResponse } from '@barber-pos/shared';

const mockGet = vi.fn();
vi.mock('@/lib/api-client', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

vi.mock('@/stores/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 'owner1',
      fullName: 'Vikram Singh',
      phone: '+919876543210',
      role: Role.OWNER,
      permissions: [],
      status: UserStatus.ACTIVE,
    },
    isAuthenticated: true,
    isLoading: false,
  }),
}));

const emptyDashboard: DashboardResponse = {
  hasAnyData: false,
  generatedAt: new Date().toISOString(),
  timezone: 'Asia/Kolkata',
  summary: {
    todayRevenuePaise: { value: 0, previousValue: 0, changePercent: 0 },
    weeklyRevenuePaise: { value: 0, previousValue: 0, changePercent: 0 },
    monthlyRevenuePaise: { value: 0, previousValue: 0, changePercent: 0 },
    totalBills: 0,
    totalCustomers: 0,
    totalEmployees: 0,
    totalProducts: 0,
    lowStockProducts: 0,
  },
  dailySales: [{ date: '2026-12-22', label: '22 Dec', revenuePaise: 0, billCount: 0 }],
  revenueHeatmap: [],
  paymentMethods: Object.values(PaymentMethod).map((method) => ({
    method,
    amountPaise: 0,
    count: 0,
  })),
  bestSellingProducts: [],
  popularServices: [],
  employeePerformance: [],
  recentTransactions: [],
};

describe('DashboardPage', () => {
  it('renders onboarding guidance and zero states when database is empty', async () => {
    mockGet.mockResolvedValueOnce(emptyDashboard);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/Welcome back, Vikram/i)).toBeInTheDocument();
    expect(screen.getByText(/Set up your barber shop/i)).toBeInTheDocument();
    expect(screen.getByText(/No transactions yet/i)).toBeInTheDocument();
    expect(screen.getByText("Today's Revenue")).toBeInTheDocument();
    expect(screen.getByText('Low Stock Products')).toBeInTheDocument();
    expect(screen.getByText('Monthly Revenue (Last 12 Months)')).toBeInTheDocument();
    expect(screen.getByText('Low')).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();
  });

  it('shows error banner when API request fails', async () => {
    mockGet.mockRejectedValueOnce(new Error('Database unavailable'));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('shows date, bills, and revenue on heatmap hover and navigates on double-click', async () => {
    const populated: DashboardResponse = {
      ...emptyDashboard,
      hasAnyData: true,
      generatedAt: '2026-12-23T06:00:00.000Z',
      revenueHeatmap: [{ date: '2026-12-23', revenuePaise: 150000, billCount: 3 }],
    };
    mockGet.mockResolvedValueOnce(populated);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <Routes>
            <Route path="/owner/dashboard" element={<DashboardPage />} />
            <Route path="/owner/bills" element={<div>Bills Page Destination</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const cells = await screen.findAllByRole('button', { name: /INR/i });
    const latestCell = cells[cells.length - 1];

    await userEvent.hover(latestCell);
    await waitFor(() => {
      const tooltip = screen.getByRole('tooltip');
      expect(tooltip).toBeVisible();
      expect(tooltip).toHaveTextContent(/23 Dec,? 2026/i);
      expect(tooltip).toHaveTextContent(/3 bills/i);
      expect(tooltip).toHaveTextContent(/1,500\.00/);
      expect(tooltip).toHaveTextContent(/Double-click to view bills & sales/i);
    });

    await userEvent.dblClick(latestCell);
    expect(await screen.findByText('Bills Page Destination')).toBeInTheDocument();
  });
});
