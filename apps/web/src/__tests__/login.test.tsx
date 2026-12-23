import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '@/pages/login-page';
import { Role, UserStatus } from '@barber-pos/shared';

const mockLogin = vi.fn();
const mockRegisterOwner = vi.fn();

vi.mock('@/stores/auth-context', () => ({
  useAuth: () => ({
    login: mockLogin,
    registerOwner: mockRegisterOwner,
    isAuthenticated: false,
    isLoading: false,
    user: null,
  }),
}));

describe('LoginPage', () => {
  beforeEach(() => {
    mockLogin.mockReset();
    mockRegisterOwner.mockReset();
  });

  it('shows validation errors when submitting empty fields', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(
      await screen.findByText(/email, phone number, or employee code is required/i),
    ).toBeInTheDocument();
    expect(await screen.findByText(/password is required/i)).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('calls login with credentials when valid', async () => {
    mockLogin.mockResolvedValue({
      id: '1',
      fullName: 'Owner',
      phone: '+919876543210',
      role: Role.OWNER,
      permissions: [],
      status: UserStatus.ACTIVE,
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText('owner@yourshop.com'), 'owner@shop.com');
    await userEvent.type(screen.getByPlaceholderText('Enter your password'), 'Password1');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('owner@shop.com', 'Password1');
    });
  });

  it('shows error alert when credentials are invalid', async () => {
    mockLogin.mockRejectedValue(new Error('Invalid credentials'));

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText('owner@yourshop.com'), 'owner@shop.com');
    await userEvent.type(screen.getByPlaceholderText('Enter your password'), 'Wrong1');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
  });

  it('toggles password visibility when clicking the eye button', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const passwordInput = screen.getByPlaceholderText('Enter your password');
    expect(passwordInput).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await userEvent.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('switches to register form via pill switcher, validates, and calls registerOwner', async () => {
    mockRegisterOwner.mockResolvedValue({
      id: 'owner-2',
      fullName: 'Soumik Biswas',
      email: 'soumik@hairmo.in',
      phone: '+919876543210',
      role: Role.OWNER,
      permissions: [],
      status: UserStatus.ACTIVE,
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('tab', { name: /register/i }));
    expect(await screen.findByText(/Create your shop/i)).toBeInTheDocument();

    const createBtn = await screen.findByRole('button', { name: /create shop account/i });
    await userEvent.click(createBtn);
    expect(await screen.findByText(/Owner name must be at least 2 characters/i)).toBeInTheDocument();
    expect(await screen.findByText(/Shop name must be at least 2 characters/i)).toBeInTheDocument();
    expect(mockRegisterOwner).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText(/owner name/i), 'Soumik Biswas');
    await userEvent.type(screen.getByLabelText(/shop name/i), 'Hairmo Studio');
    await userEvent.type(screen.getByLabelText(/phone number/i), '+919876543210');
    await userEvent.type(screen.getByLabelText(/email address/i), 'soumik@hairmo.in');
    await userEvent.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'StrongPass1');
    await userEvent.click(createBtn);

    await waitFor(() => {
      expect(mockRegisterOwner).toHaveBeenCalledWith({
        ownerName: 'Soumik Biswas',
        shopName: 'Hairmo Studio',
        phone: '+919876543210',
        email: 'soumik@hairmo.in',
        password: 'StrongPass1',
      });
    });
  });
});
