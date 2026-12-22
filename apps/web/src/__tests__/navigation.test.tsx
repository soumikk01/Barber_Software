import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/routes/protected-route';
import { OwnerLayout } from '@/layouts/owner-layout';
import { Role, UserStatus } from '@barber-pos/shared';

const mockUseAuth = vi.fn();

vi.mock('@/stores/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/api-client', () => ({
  api: {
    get: vi.fn((path: string) => {
      if (path === '/inventory/low-stock') return Promise.resolve([]);
      if (path === '/settings') return Promise.resolve({ shopName: 'Royal Cuts' });
      return Promise.resolve({});
    }),
    post: vi.fn(() => Promise.resolve({})),
  },
}));

describe('Navigation & Route Protection', () => {
  it('redirects unauthenticated users to /login', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/owner/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route element={<ProtectedRoute allowedRoles={[Role.OWNER]} />}>
            <Route path="/owner/dashboard" element={<div>Owner Dashboard</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('blocks non-owner users from accessing the Owner portal', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'emp1',
        fullName: 'Rohan',
        phone: '+919876543210',
        role: Role.EMPLOYEE,
        permissions: [],
        status: UserStatus.ACTIVE,
      },
      isAuthenticated: true,
      isLoading: false,
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/owner/dashboard']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={[Role.OWNER]} />}>
            <Route path="/owner/dashboard" element={<div>Owner Dashboard</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument();
  });

  it('renders OwnerLayout sidebar navigation and mobile menu toggle', async () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'owner1',
        fullName: 'Vikram Singh',
        email: 'owner@royalcuts.in',
        phone: '+919876543210',
        role: Role.OWNER,
        permissions: [],
        status: UserStatus.ACTIVE,
      },
      isAuthenticated: true,
      isLoading: false,
      logout: vi.fn(),
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <Routes>
            <Route path="/owner" element={<OwnerLayout />}>
              <Route path="dashboard" element={<div>Dashboard Body</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Dashboard Body')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /products/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /employees/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /reports/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /settings/i })).toBeInTheDocument();

    // Open and close mobile drawer
    await userEvent.click(screen.getByRole('button', { name: /open navigation menu/i }));
    expect(screen.getByRole('button', { name: /close navigation menu/i })).toBeInTheDocument();
  });
});
