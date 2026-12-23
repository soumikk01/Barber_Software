import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Scissors } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { Button, Card, Input, Label } from '@/components/common/ui';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your employee code, phone, or email'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login, isAuthenticated, sessionMessage, clearSessionMessage } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  if (isAuthenticated) {
    const dest = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';
    return <Navigate to={dest} replace />;
  }

  const onSubmit = async (values: LoginForm) => {
    setError('');
    clearSessionMessage();
    try {
      await login(values.identifier, values.password);
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Invalid credentials');
    }
  };

  return (
    <div className="safe-pt safe-pb flex min-h-[100dvh] flex-col justify-center bg-canvas px-4 py-10">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-charcoal text-copper shadow-sm">
            <Scissors className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal">Barber POS</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Fast staff billing &amp; instant receipt sharing
          </p>
        </div>

        <Card className="p-5 sm:p-6">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {(error || sessionMessage) && (
              <div
                role="alert"
                className="rounded-xl border border-error/25 bg-error-soft px-3.5 py-2.5 text-xs font-medium text-error"
              >
                {error || sessionMessage}
              </div>
            )}

            <div>
              <Label htmlFor="identifier" required>
                Employee Code, Phone, or Email
              </Label>
              <Input
                id="identifier"
                type="text"
                autoComplete="username"
                placeholder="e.g. EMP-001 or 9876543210"
                {...register('identifier')}
              />
              {errors.identifier?.message && (
                <p className="mt-1 text-xs text-error">{errors.identifier.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="password" required>
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="pr-11"
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-neutral-500 hover:text-charcoal"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password?.message && (
                <p className="mt-1 text-xs text-error">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? 'Signing in…' : 'Sign In'}
            </Button>
          </form>
        </Card>

        <p className="mt-6 text-center text-xs text-neutral-500">
          Need access or a password reset? Ask your shop owner.
        </p>
      </div>
    </div>
  );
}
