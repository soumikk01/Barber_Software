import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Loader2, Scissors } from 'lucide-react';
import { Role } from '@barber-pos/shared';
import { useAuth } from '@/stores/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField, InlineAlert } from '@/components/ui/common';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email, phone number, or employee code is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  if (isAuthenticated && user?.role === Role.OWNER) {
    const dest =
      (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
      '/owner/dashboard';
    return <Navigate to={dest} replace />;
  }

  const onSubmit = async (values: LoginForm) => {
    setError('');
    try {
      const signedIn = await login(values.identifier, values.password);
      if (signedIn.role === Role.OWNER) {
        navigate('/owner/dashboard', { replace: true });
      } else {
        setError(
          'This portal is for Shop Owners. The Employee Billing POS interface is planned for Stage 2.',
        );
      }
    } catch (err) {
      setError((err as Error).message || 'Invalid credentials');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-sidebar text-white">
            <Scissors className="h-5 w-5 text-amber-400" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Barber POS Admin
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in to manage your shop, staff, stock, and sales.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-surface p-6 shadow-card">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {error && <InlineAlert variant="error" message={error} />}

            <FormField
              label="Email or Phone Number"
              error={errors.identifier?.message}
              required
            >
              <Input
                type="text"
                autoComplete="username"
                placeholder="owner@yourshop.com"
                {...register('identifier')}
              />
            </FormField>

            <FormField label="Password" error={errors.password?.message} required>
              <Input
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                {...register('password')}
              />
            </FormField>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Need the initial owner account? Run{' '}
          <code className="rounded bg-stone-200/70 px-1 py-0.5 font-mono text-[11px]">
            npm run bootstrap:owner
          </code>
        </p>
      </div>
    </div>
  );
}
