import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronRight,
  IndianRupee,
  Package,
  Plus,
  Receipt,
  Scissors,
  Users,
} from 'lucide-react';
import { PAYMENT_METHOD_LABELS, SaleStatus } from '@barber-pos/shared';
import { billingApi } from '@/services/pos-api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { formatINR, formatTimeIST } from '@/lib/utils';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '@/components/common/ui';

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const cartItemCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const isOnline = useOnlineStatus();

  const { data, isLoading, isError, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['my-dashboard'],
    queryFn: ({ signal }) => billingApi.myDashboard(signal),
  });

  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(new Date());

  return (
    <div className="space-y-5">
      {/* Greeting + Primary CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-charcoal">
            Hi, {user?.fullName?.split(' ')[0] ?? 'Team'}
          </h1>
          <p className="text-xs text-neutral-500">{todayLabel} • Your personal shift summary</p>
        </div>

        <Link to="/bill" className="w-full sm:w-auto">
          <Button variant="copper" size="lg" className="w-full sm:w-auto">
            <Plus className="h-5 w-5" />
            {cartItemCount > 0 ? `Resume Bill (${cartItemCount})` : 'New Bill'}
          </Button>
        </Link>
      </div>

      {!isOnline && dataUpdatedAt > 0 && (
        <div className="rounded-xl border border-copper/30 bg-copper-soft px-3.5 py-2 text-xs text-charcoal">
          Showing last loaded data from {formatTimeIST(new Date(dataUpdatedAt))}. Reconnect to sync
          live sales.
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="col-span-2 h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-44" />
        </div>
      ) : isError || !data ? (
        <ErrorState
          message={(error as Error)?.message || 'Failed to load today’s summary.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="col-span-2 bg-charcoal p-4 text-white sm:col-span-2">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Today’s Personal Sales</span>
                <IndianRupee className="h-4 w-4 text-copper" />
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight">
                {formatINR(data.summary.todaySalesPaise, false)}
              </div>
              <p className="mt-1 text-[11px] text-neutral-400">
                {data.summary.todayCompletedBills} completed{' '}
                {data.summary.todayCompletedBills === 1 ? 'bill' : 'bills'} today
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Bills</span>
                <Receipt className="h-4 w-4 text-copper" />
              </div>
              <div className="mt-2 text-2xl font-bold text-charcoal">
                {data.summary.todayCompletedBills}
              </div>
              <p className="mt-0.5 text-[11px] text-neutral-500">Completed</p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Customers</span>
                <Users className="h-4 w-4 text-copper" />
              </div>
              <div className="mt-2 text-2xl font-bold text-charcoal">
                {data.summary.customersServedToday}
              </div>
              <p className="mt-0.5 text-[11px] text-neutral-500">Served today</p>
            </Card>

            <Card className="p-4 sm:col-span-2">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Services Sold</span>
                <Scissors className="h-4 w-4 text-copper" />
              </div>
              <div className="mt-2 text-2xl font-bold text-charcoal">
                {data.summary.servicesSoldToday}
              </div>
            </Card>

            <Card className="p-4 sm:col-span-2">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Products Sold</span>
                <Package className="h-4 w-4 text-copper" />
              </div>
              <div className="mt-2 text-2xl font-bold text-charcoal">
                {data.summary.productsSoldToday}
              </div>
            </Card>
          </div>

          {/* Recent Transactions */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-charcoal">Recent Transactions</h2>
              <Link to="/history" className="text-xs font-semibold text-copper hover:underline">
                View all
              </Link>
            </div>

            {data.recentTransactions.length === 0 ? (
              <EmptyState
                title="No bills created yet"
                description="Tap New Bill to ring up your first haircut or product sale today."
                action={
                  <Link to="/bill">
                    <Button variant="copper" size="sm">
                      Start Billing
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2">
                {data.recentTransactions.map((sale) => (
                  <Link key={sale.id} to={`/invoices/${sale.id}`} className="block">
                    <Card className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:border-copper/50">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-mono text-xs font-semibold text-charcoal">
                            {sale.invoiceNumber}
                          </span>
                          <Badge variant={sale.status === SaleStatus.COMPLETED ? 'success' : 'error'}>
                            {sale.status}
                          </Badge>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-neutral-500">
                          {sale.customerSnapshot?.name ?? 'Walk-in'} •{' '}
                          {PAYMENT_METHOD_LABELS[sale.primaryPaymentMethod]} •{' '}
                          {formatTimeIST(sale.createdAt)}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-sm font-bold tabular-nums text-charcoal">
                          {formatINR(sale.grandTotalPaise)}
                        </span>
                        <ChevronRight className="h-4 w-4 text-neutral-400" />
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
