import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { EmployeesPage } from '@/pages/employees-page';
import { Permission, Role, UserStatus } from '@barber-pos/shared';

const mockGetPaginated = vi.fn();

vi.mock('@/lib/api-client', () => ({
  api: {
    getPaginated: (...args: unknown[]) => mockGetPaginated(...args),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('EmployeesPage', () => {
  beforeEach(() => {
    mockGetPaginated.mockReset();
    mockGetPaginated.mockResolvedValue({
      data: [
        {
          id: 'emp1',
          fullName: 'Rohan Sharma',
          phone: '+919876543210',
          employeeCode: 'EMP-001',
          jobRole: 'Senior Barber',
          role: Role.EMPLOYEE,
          permissions: [Permission.CREATE_BILLS, Permission.VIEW_PRODUCTS],
          status: UserStatus.ACTIVE,
          joiningDate: new Date().toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
  });

  it('renders employees table and opens Add Employee dialog with permission toggles', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <EmployeesPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Rohan Sharma')).toBeInTheDocument();
    expect(screen.getByText('EMP-001')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /add employee/i }));
    expect(await screen.findByRole('heading', { name: /add employee/i })).toBeInTheDocument();

    // Validation check
    await userEvent.click(screen.getByRole('button', { name: /save employee/i }));
    expect(await screen.findByText(/full name and phone number are required/i)).toBeInTheDocument();

    // Permission toggle
    const discountCheckbox = screen.getByLabelText(/apply discounts/i) as HTMLInputElement;
    expect(discountCheckbox.checked).toBe(false);
    await userEvent.click(discountCheckbox);
    expect(discountCheckbox.checked).toBe(true);
  });
});
