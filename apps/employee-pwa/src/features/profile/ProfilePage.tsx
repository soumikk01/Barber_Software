import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { PERMISSION_LABELS } from '@barber-pos/shared';
import { authApi } from '@/services/pos-api';
import { useAuthStore } from '@/stores/auth-store';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { toast } from '@/stores/toast-store';
import { Badge, Button, Card, Input, Label } from '@/components/common/ui';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';

export function ProfilePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [logoutOpen, setLogoutOpen] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwLoading(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      toast.success('Password updated. Please sign in again.');
      setCurrentPassword('');
      setNewPassword('');
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setPwError((err as Error).message || 'Could not update password.');
    } finally {
      setPwLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-bold tracking-tight text-charcoal">Profile</h1>

      {/* Employee Card */}
      <Card className="p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-charcoal text-lg font-bold text-copper">
            {user?.fullName?.charAt(0).toUpperCase() ?? 'S'}
          </div>
          <div className="min-w-0">
            <div className="truncate text-base font-bold text-charcoal">{user?.fullName}</div>
            <div className="truncate text-xs text-neutral-500">
              {user?.jobRole ?? user?.role}
              {user?.employeeCode ? ` • ${user.employeeCode}` : ''}
            </div>
            <div className="truncate text-xs text-neutral-500">{user?.email ?? user?.phone}</div>
          </div>
        </div>

        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-neutral-600">
            <ShieldCheck className="h-4 w-4 text-copper" />
            Granted Permissions
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(user?.permissions ?? []).length === 0 ? (
              <span className="text-xs text-neutral-500">Full access</span>
            ) : (
              user?.permissions.map((perm) => (
                <Badge key={perm} variant="neutral">
                  {PERMISSION_LABELS[perm] ?? perm}
                </Badge>
              ))
            )}
          </div>
        </div>
      </Card>

      {/* Install PWA Card */}
      {!isInstalled && canInstall && (
        <Card className="flex items-center justify-between gap-3 p-4">
          <div>
            <div className="text-sm font-semibold text-charcoal">Install Barber POS</div>
            <p className="text-xs text-neutral-500">
              Add to your home screen for fast full-screen billing.
            </p>
          </div>
          <Button variant="copper" size="sm" onClick={() => void promptInstall()}>
            <Download className="h-4 w-4" />
            Install
          </Button>
        </Card>
      )}

      {/* Change Password */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-charcoal">
          <KeyRound className="h-4 w-4 text-copper" />
          Change Password
        </div>
        <form onSubmit={(e) => void handlePasswordChange(e)} className="space-y-3">
          {pwError && (
            <div
              role="alert"
              className="rounded-xl border border-error/25 bg-error-soft px-3 py-2 text-xs text-error"
            >
              {pwError}
            </div>
          )}
          <div>
            <Label htmlFor="curr-pw" required>
              Current Password
            </Label>
            <Input
              id="curr-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="new-pw" required>
              New Password
            </Label>
            <Input
              id="new-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars, upper, lower & digit"
              required
            />
          </div>
          <Button type="submit" variant="primary" disabled={pwLoading}>
            {pwLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Update Password
          </Button>
        </form>
      </Card>

      <Button
        variant="outline"
        className="w-full border-error/30 text-error hover:bg-error-soft"
        onClick={() => setLogoutOpen(true)}
      >
        <LogOut className="h-4 w-4" />
        Sign Out
      </Button>

      <ConfirmDialog
        open={logoutOpen}
        title="Sign out?"
        description="You will need to enter your password again to continue billing."
        confirmLabel="Sign Out"
        danger
        onConfirm={() => void handleLogout()}
        onCancel={() => setLogoutOpen(false)}
      />
    </div>
  );
}
