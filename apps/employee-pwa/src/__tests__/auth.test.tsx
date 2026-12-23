import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Permission, Role, UserStatus } from '@barber-pos/shared';
import { LoginPage } from '@/features/auth/LoginPage';
import { useAuthStore } from '@/stores/auth-store';

vi.mock('@/lib/axios', () => ({
  apiPost: vi.fn(),
  apiGet: vi.fn(),
  refreshAccessToken: vi.fn().mockResolvedValue(null),
  setAccessToken: vi.fn(),
  setSessionExpiredHandler: vi.fn(),
}));

import { apiPost } from '@/lib/axios';

describe('Employee Auth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isBootstrapping: false,
      sessionMessage: null,
    });
  });

  it('validates empty login fields', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/enter your employee code, phone, or email/i)).toBeInTheDocument();
    expect(await screen.findByText(/password is required/i)).toBeInTheDocument();
  });

  it('logs in employee and checks granted permissions', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce({
      accessToken: 'jwt-token',
      user: {
        id: 'emp-1',
        fullName: 'Rohan Barber',
        phone: '+919876543210',
        employeeCode: 'EMP-001',
        role: Role.EMPLOYEE,
        permissions: [Permission.CREATE_BILLS, Permission.VIEW_OWN_BILLS],
        status: UserStatus.ACTIVE,
      },
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText(/employee code/i), 'EMP-001');
    await userEvent.type(screen.getByLabelText(/^password/i), 'StaffPass1');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
    });
    expect(useAuthStore.getState().hasPermission(Permission.CREATE_BILLS)).toBe(true);
    expect(useAuthStore.getState().hasPermission(Permission.ADD_PRODUCTS)).toBe(false);
  });

  it('displays error message when employee account is deactivated', async () => {
    vi.mocked(apiPost).mockRejectedValueOnce(new Error('Your account has been deactivated'));

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText(/employee code/i), 'EMP-002');
    await userEvent.type(screen.getByLabelText(/^password/i), 'StaffPass1');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/account has been deactivated/i)).toBeInTheDocument();
  });
});
