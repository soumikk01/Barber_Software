import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  Cookie,
  FileText,
  FolderTree,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/stores/auth-context';
import {
  canRunLogoIntro,
  LogoIntroOverlay,
} from '@/components/brand/logo-intro-overlay';
import { api } from '@/lib/api-client';
import { openCookiePreferences } from '@/lib/cookie-consent';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField, InlineAlert } from '@/components/ui/common';

interface NavGroup {
  label: string;
  items: Array<{ to: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Catalog',
    items: [
      { to: '/owner/products', label: 'Products', icon: Package },
      { to: '/owner/categories', label: 'Categories', icon: FolderTree },
      { to: '/owner/services', label: 'Services', icon: Scissors },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/owner/bills', label: 'Bills & Sales', icon: Receipt },
      { to: '/owner/inventory', label: 'Inventory', icon: Boxes },
      { to: '/owner/suppliers', label: 'Suppliers', icon: Truck },
      { to: '/owner/purchases', label: 'Purchases', icon: ShoppingBag },
      { to: '/owner/customers', label: 'Customers', icon: Users },
      { to: '/owner/expenses', label: 'Expenses', icon: Wallet },
    ],
  },
  {
    label: 'Management',
    items: [
      { to: '/owner/employees', label: 'Employees', icon: UserCheck },
      { to: '/owner/reports', label: 'Reports', icon: BarChart3 },
      { to: '/owner/audit-logs', label: 'Audit Logs', icon: ShieldCheck },
      { to: '/owner/settings', label: 'Settings', icon: Settings },
    ],
  },
];

interface LowStockItem {
  id: string;
  name: string;
  sku: string;
  currentStock: number;
  lowStockThreshold: number;
  outOfStock: boolean;
}

export function OwnerLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [fromLogin] = useState(() =>
    Boolean((location.state as { fromLogin?: boolean } | null)?.fromLogin),
  );
  const [introStage, setIntroStage] = useState<'splash' | 'revealing' | 'done'>(() =>
    canRunLogoIntro() ? 'splash' : 'done',
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  const { data: lowStockItems = [] } = useQuery<LowStockItem[]>({
    queryKey: ['low-stock-alerts'],
    queryFn: () => api.get<LowStockItem[]>('/inventory/low-stock'),
    refetchInterval: 60_000,
  });

  const { data: settingsData } = useQuery<{ shopName: string; logoUrl?: string }>({
    queryKey: ['shop-settings'],
    queryFn: () => api.get<{ shopName: string; logoUrl?: string }>('/settings'),
  });
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [settingsData?.logoUrl]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/owner/products?search=${encodeURIComponent(q)}`);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    setPwLoading(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setPwSuccess('Password updated. Please sign in again with your new password.');
      setCurrentPassword('');
      setNewPassword('');
      setTimeout(() => {
        setPwOpen(false);
        void handleLogout();
      }, 1500);
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setPwLoading(false);
    }
  };

  const SidebarContent = (
    <div className="kl-sidebar-bg flex h-full flex-col text-white">
      <div
        data-tensil-logo-target="admin"
        className="flex h-14 items-center gap-2.5 border-b border-white/10 px-5"
      >
        {settingsData?.logoUrl && !logoError ? (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-white/15 bg-white/95 shadow-card">
            <img
              src={settingsData.logoUrl}
              alt={settingsData.shopName || 'Shop logo'}
              onError={() => setLogoError(true)}
              className="h-full w-full object-contain p-0.5"
            />
          </div>
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white text-[#030712] shadow-card">
            <Scissors className="h-4 w-4" />
          </div>
        )}
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold tracking-[-0.02em] text-white">
            {settingsData?.shopName ?? 'My Shop'}
          </div>
          <div className="truncate text-[10px] uppercase tracking-widest text-white/50">
            Owner Portal
          </div>
        </div>
      </div>

      <nav
        className={cn(
          'flex-1 space-y-5 overflow-y-auto px-3 py-4',
          introStage === 'splash' && 'kl-admin-hidden',
          introStage === 'revealing' && 'kl-admin-reveal-nav',
        )}
        aria-label="Primary navigation"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-white/40">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-white/[0.11] text-white ring-1 ring-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md'
                          : 'text-white/70 hover:bg-white/[0.06] hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className={cn('h-4 w-4 shrink-0', isActive && 'text-amber-400')} />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div
        className={cn(
          'border-t border-white/10 p-3',
          introStage === 'splash' && 'kl-admin-hidden',
          introStage === 'revealing' && 'kl-admin-reveal-nav',
        )}
      >
        <div className="rounded-xl border border-white/10 bg-[#0b0813]/45 px-3 py-2.5 text-xs backdrop-blur-md">
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5 font-medium text-white/90">
              <FileText className="h-3.5 w-3.5 text-amber-400" />
              <span>Employee POS</span>
            </span>
            <span className="rounded-md bg-[#3b4fd8] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#eef0ff]">
              Stage 2
            </span>
          </div>
          <p className="mt-1 text-[11px] text-white/50">
            Backend API ready — UI planned for Stage 2.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-64 max-w-[85vw] shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-60">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-white/85 px-4 backdrop-blur-xl lg:px-6">
          <div
            className={cn(
              'flex items-center gap-2',
              introStage === 'splash' && 'kl-admin-hidden',
              introStage === 'revealing' && 'kl-admin-reveal-header',
            )}
          >
            <button
              type="button"
              data-tensil-logo-target="admin-mobile"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-foreground hover:bg-muted lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 w-44 items-center gap-2 rounded-lg border border-border bg-canvas px-3 text-xs text-muted-foreground shadow-card transition-colors hover:border-[#a3a3a3] sm:w-64"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="truncate">Quick search products, bills...</span>
            </button>
          </div>

          <div
            className={cn(
              'flex items-center gap-2',
              introStage === 'splash' && 'kl-admin-hidden',
              introStage === 'revealing' && 'kl-admin-reveal-header',
            )}
          >
            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-foreground hover:bg-muted"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {lowStockItems.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                    {lowStockItems.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-border/80 bg-white/95 p-2 shadow-lg backdrop-blur-xl">
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="text-xs font-semibold">Low Stock Alerts</span>
                    <Link
                      to="/owner/inventory"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] font-medium text-accent hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="max-h-60 divide-y divide-border overflow-y-auto">
                    {lowStockItems.length === 0 ? (
                      <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                        All products are sufficiently stocked.
                      </p>
                    ) : (
                      lowStockItems.slice(0, 6).map((item) => (
                        <Link
                          key={item.id}
                          to={`/owner/products/${item.id}`}
                          onClick={() => setNotifOpen(false)}
                          className="flex items-center justify-between px-2 py-2 text-xs hover:bg-muted"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate font-medium text-foreground">{item.name}</div>
                            <div className="text-[11px] text-muted-foreground">{item.sku}</div>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium',
                              item.outOfStock
                                ? 'bg-destructive-soft text-destructive'
                                : 'bg-warning-soft text-warning',
                            )}
                          >
                            {item.currentStock} left
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs hover:bg-muted"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-sidebar text-[11px] font-semibold text-white">
                  {user?.fullName?.charAt(0).toUpperCase() ?? 'O'}
                </div>
                <span className="hidden max-w-[120px] truncate font-medium sm:inline">
                  {user?.fullName ?? 'Owner'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-border/80 bg-white/95 p-1.5 shadow-lg backdrop-blur-xl">
                  <div className="border-b border-border px-2.5 py-2">
                    <div className="truncate text-xs font-semibold text-foreground">
                      {user?.fullName}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {user?.email ?? user?.phone}
                    </div>
                  </div>
                  <Link
                    to="/owner/settings"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-foreground hover:bg-muted"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Shop Settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setPwOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-foreground hover:bg-muted"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Change Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      openCookiePreferences();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-foreground hover:bg-muted"
                  >
                    <Cookie className="h-3.5 w-3.5" />
                    Cookie Preferences
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-md border-t border-border px-2.5 py-2 text-xs text-destructive hover:bg-destructive-soft"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <div
            className={cn(
              'mx-auto max-w-[1400px]',
              introStage === 'splash' && 'kl-admin-hidden',
              introStage === 'revealing' && 'kl-admin-reveal-main',
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>

      {/* Global Search Dialog */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Quick Search</DialogTitle>
            <DialogDescription>Jump directly to matching catalog items, customers, or invoices.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGlobalSearchSubmit} className="space-y-3">
            <Input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Name, phone, SKU, barcode, or invoice #..."
            />
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/owner/products?search=${encodeURIComponent(searchQuery.trim())}`);
                }}
              >
                Search Products
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/owner/services?search=${encodeURIComponent(searchQuery.trim())}`);
                }}
              >
                Search Services
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/owner/customers?search=${encodeURIComponent(searchQuery.trim())}`);
                }}
              >
                Search Customers
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/owner/bills?search=${encodeURIComponent(searchQuery.trim())}`);
                }}
              >
                Search Bills
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Change Password Dialog */}
      <Dialog open={pwOpen} onOpenChange={setPwOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
            <DialogDescription>
              Changing your password signs out all active sessions for security.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleChangePassword} className="space-y-3">
            {pwError && <InlineAlert variant="error" message={pwError} />}
            {pwSuccess && <InlineAlert variant="success" message={pwSuccess} />}
            <FormField label="Current Password" required>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </FormField>
            <FormField
              label="New Password"
              hint="Minimum 8 characters with uppercase, lowercase, and a number."
              required
            >
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPwOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pwLoading}>
                {pwLoading ? 'Updating...' : 'Update Password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {introStage !== 'done' && (
        <LogoIntroOverlay
          mode="admin"
          targetSelector='aside.lg\:fixed [data-tensil-logo-target="admin"]'
          fallbackSelector='[data-tensil-logo-target="admin-mobile"]'
          subtitle={fromLogin ? 'Signing you in…' : 'Owner Admin Portal'}
          onLandingStart={() => setIntroStage('revealing')}
          onComplete={() => setIntroStage('done')}
        />
      )}
    </div>
  );
}
