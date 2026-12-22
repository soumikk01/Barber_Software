import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CreditCard,
  IndianRupee,
  Package,
  Receipt,
  Scissors,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardResponse } from '@barber-pos/shared';
import { getIstDateParts, PAYMENT_METHOD_LABELS, paiseToRupees } from '@barber-pos/shared';
import {
  HeatCalendar,
  HeatCalendarGrid,
  HeatCalendarLegend,
  HeatCalendarTooltip,
} from '@/components/charts/heat-calendar';
import { addDays, mondayOf } from '@/components/charts/heat-calendar/utils';
import { NumberTicker } from '@/components/motion/number-ticker';
import { api } from '@/lib/api-client';
import { useAuth } from '@/stores/auth-context';
import { formatDateIST, formatINR } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorBanner, Skeleton, StatCard } from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const PAYMENT_COLORS = ['#B45309', '#18181B', '#71717A', '#D6D3D1'];
const HEATMAP_WEEKS = 52;

function toUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useQuery<DashboardResponse>({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardResponse>('/reports/dashboard'),
  });

  const heatmap = useMemo(() => {
    const todayIst = getIstDateParts(data ? new Date(data.generatedAt) : new Date());
    const endDate = new Date(Date.UTC(todayIst.year, todayIst.month - 1, todayIst.day));
    const startDate = addDays(mondayOf(endDate), -(HEATMAP_WEEKS - 1) * 7);

    const byDate = new Map<string, { revenuePaise: number; billCount: number }>();
    let maxRevenuePaise = 0;
    let totalRevenuePaise = 0;
    let totalBills = 0;

    for (const entry of data?.revenueHeatmap ?? []) {
      byDate.set(entry.date, { revenuePaise: entry.revenuePaise, billCount: entry.billCount });
      if (entry.revenuePaise > maxRevenuePaise) maxRevenuePaise = entry.revenuePaise;
      totalRevenuePaise += entry.revenuePaise;
      totalBills += entry.billCount;
    }

    const values: number[][] = Array.from({ length: HEATMAP_WEEKS }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const key = toUtcDateKey(addDays(startDate, w * 7 + d));
        const rev = byDate.get(key)?.revenuePaise ?? 0;
        if (rev <= 0 || maxRevenuePaise <= 0) return 0;
        return Math.max(0.22, rev / maxRevenuePaise);
      }),
    );

    return {
      endDate,
      byDate,
      values,
      maxCount: Math.max(1, Math.round(maxRevenuePaise / 100)),
      totalRevenuePaise,
      totalBills,
    };
  }, [data]);

  const dateDayFmt = useMemo(
    () =>
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'UTC',
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    [],
  );
  const dateRangeFmt = useMemo(
    () =>
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'UTC',
        month: 'short',
        day: 'numeric',
      }),
    [],
  );

  const todayDisplay = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorBanner
        message={(error as Error)?.message || 'Failed to load dashboard metrics.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const { summary } = data;
  const dailyChartData = data.dailySales.map((d) => ({
    ...d,
    revenue: paiseToRupees(d.revenuePaise),
  }));
  const activePaymentSlices = data.paymentMethods
    .filter((p) => p.amountPaise > 0)
    .map((p) => ({
      name: PAYMENT_METHOD_LABELS[p.method],
      value: paiseToRupees(p.amountPaise),
      amountPaise: p.amountPaise,
      count: p.count,
    }));

  return (
    <div className="space-y-6">
      {/* Top Welcome Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Welcome back, {user?.fullName?.split(' ')[0] ?? 'Owner'}
          </h1>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>{todayDisplay}</span>
            <span>•</span>
            <span>IST (Asia/Kolkata)</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/owner/reports">View Full Reports</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/owner/bills">Create Bill</Link>
          </Button>
        </div>
      </div>

      {/* Onboarding Empty Banner when DB has zero records */}
      {!data.hasAnyData && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardHeader>
            <CardTitle>Set up your barber shop</CardTitle>
            <CardDescription>
              Your database is connected and ready. No sales or fabricated statistics are shown.
              Complete these quick steps to start tracking real business data.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: '1. Configure shop', desc: 'Name, GST, invoice prefix', to: '/owner/settings', icon: Scissors },
              { title: '2. Add categories', desc: 'Hair Care, Cuts, Styling', to: '/owner/categories', icon: Package },
              { title: '3. Add services & products', desc: 'Prices, SKUs, barcodes', to: '/owner/services', icon: Receipt },
              { title: '4. Add employees', desc: 'Staff accounts & permissions', to: '/owner/employees', icon: UserCheck },
            ].map((step) => (
              <Link
                key={step.to}
                to={step.to}
                className="flex items-start justify-between rounded-md border border-amber-200/80 bg-surface p-3 hover:border-accent"
              >
                <div>
                  <div className="text-xs font-semibold text-foreground">{step.title}</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{step.desc}</div>
                </div>
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 text-accent" />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 8 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's Revenue"
          value={formatINR(summary.todayRevenuePaise.value, false)}
          changePercent={summary.todayRevenuePaise.changePercent}
          subtext="vs yesterday"
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <StatCard
          label="Weekly Revenue"
          value={formatINR(summary.weeklyRevenuePaise.value, false)}
          changePercent={summary.weeklyRevenuePaise.changePercent}
          subtext="last 7 days vs prior"
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <StatCard
          label="Monthly Revenue"
          value={formatINR(summary.monthlyRevenuePaise.value, false)}
          changePercent={summary.monthlyRevenuePaise.changePercent}
          subtext="this month vs last"
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <StatCard
          label="Total Bills"
          value={summary.totalBills}
          subtext="completed invoices"
          icon={<Receipt className="h-4 w-4" />}
        />
        <StatCard
          label="Total Customers"
          value={summary.totalCustomers}
          subtext="registered profiles"
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Active Employees"
          value={summary.totalEmployees}
          subtext="staff accounts"
          icon={<UserCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Total Products"
          value={summary.totalProducts}
          subtext="active retail SKUs"
          icon={<Package className="h-4 w-4" />}
        />
        <StatCard
          label="Low Stock Products"
          value={summary.lowStockProducts}
          subtext={summary.lowStockProducts > 0 ? 'needs restock' : 'all stocked'}
          tone={summary.lowStockProducts > 0 ? 'warning' : 'success'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Daily Sales (Last 7 Days)</CardTitle>
            <CardDescription>Completed revenue in INR by day (Asia/Kolkata)</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717A' }} />
                <YAxis tick={{ fontSize: 11, fill: '#71717A' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name === 'revenue' ? [`₹${value.toFixed(2)}`, 'Revenue'] : [value, 'Bills']
                  }
                />
                <Bar dataKey="revenue" fill="#B45309" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment Methods (This Month)</CardTitle>
            <CardDescription>Net collected by method</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {activePaymentSlices.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-muted-foreground">
                <CreditCard className="mb-2 h-6 w-6 text-stone-300" />
                <span>No payments recorded this month yet.</span>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between">
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={activePaymentSlices}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={42}
                        outerRadius={68}
                        paddingAngle={2}
                      >
                        {activePaymentSlices.map((entry, idx) => (
                          <Cell key={entry.name} fill={PAYMENT_COLORS[idx % PAYMENT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => `₹${value.toFixed(2)}`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 text-xs">
                  {activePaymentSlices.map((slice, idx) => (
                    <div key={slice.name} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-foreground">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PAYMENT_COLORS[idx % PAYMENT_COLORS.length] }}
                        />
                        {slice.name} ({slice.count})
                      </span>
                      <span className="font-medium">{formatINR(slice.amountPaise, false)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Monthly Revenue Heatmap (Last 12 Months) */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
          <div>
            <CardTitle>Monthly Revenue (Last 12 Months)</CardTitle>
            <CardDescription>
              Daily revenue activity over the past 12 months • Hover for details, double-click any
              date to view its bills &amp; sales
            </CardDescription>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-lg font-semibold tracking-tight text-foreground">
              {formatINR(heatmap.totalRevenuePaise, false)}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {heatmap.totalBills} {heatmap.totalBills === 1 ? 'bill' : 'bills'} in 12 months
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto pb-1">
            <HeatCalendar
              unit="INR"
              weeks={HEATMAP_WEEKS}
              endDate={heatmap.endDate}
              maxCount={heatmap.maxCount}
              values={heatmap.values}
              color="var(--accent)"
              onCellDoubleClick={(_cell, date) => {
                const dateKey = toUtcDateKey(date);
                navigate(`/owner/bills?from=${dateKey}&to=${dateKey}`);
              }}
              labels={{
                less: 'Low',
                more: 'High',
              }}
            >
              <HeatCalendarGrid>
                <HeatCalendarTooltip className="min-w-[200px]">
                  {(tip) => {
                    let revPaise = 0;
                    let bills = 0;
                    const cursor = new Date(tip.startDate);
                    while (cursor <= tip.endDate) {
                      const entry = heatmap.byDate.get(toUtcDateKey(cursor));
                      if (entry) {
                        revPaise += entry.revenuePaise;
                        bills += entry.billCount;
                      }
                      cursor.setUTCDate(cursor.getUTCDate() + 1);
                    }
                    return (
                      <div className="space-y-1.5 text-left">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tip.days > 1
                              ? `${dateRangeFmt.format(tip.startDate)} – ${dateRangeFmt.format(tip.endDate)} (${tip.days} days)`
                              : dateDayFmt.format(tip.date)}
                          </span>
                          {revPaise > 0 && (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent shadow-[0_0_0_3px_rgba(180,83,9,0.16)]"
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center font-mono text-sm font-semibold tracking-tight tabular-nums text-foreground">
                            <NumberTicker
                              value={paiseToRupees(revPaise)}
                              prefix="₹"
                              decimals={2}
                              locale="en-IN"
                              duration={0.3}
                              startOnView={false}
                            />
                          </span>
                          <span className="inline-flex items-center rounded-full bg-zinc-900/[0.06] px-2 py-0.5 text-[11px] font-medium text-foreground">
                            {bills} {bills === 1 ? 'bill' : 'bills'}
                          </span>
                        </div>
                        {tip.days === 1 && (
                          <div className="border-t border-zinc-900/[0.06] pt-1 text-[10px] font-medium text-accent">
                            Double-click to view bills &amp; sales →
                          </div>
                        )}
                      </div>
                    );
                  }}
                </HeatCalendarTooltip>
              </HeatCalendarGrid>
              <HeatCalendarLegend />
            </HeatCalendar>
          </div>
        </CardContent>
      </Card>

      {/* Performance Tables */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Best Selling Products</CardTitle>
            <CardDescription>Top 5 by revenue</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {data.bestSellingProducts.length === 0 ? (
              <p className="px-5 pb-5 text-xs text-muted-foreground">No product sales yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.bestSellingProducts.map((p) => (
                    <TableRow key={p.productId}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-right">{p.quantitySold}</TableCell>
                      <TableCell className="text-right">{formatINR(p.revenuePaise, false)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Most Popular Services</CardTitle>
            <CardDescription>Top 5 by count</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {data.popularServices.length === 0 ? (
              <p className="px-5 pb-5 text-xs text-muted-foreground">No service sales yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Service</TableHead>
                    <TableHead className="text-right">Sales</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.popularServices.map((s) => (
                    <TableRow key={s.serviceId}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="text-right">{s.count}</TableCell>
                      <TableCell className="text-right">{formatINR(s.revenuePaise, false)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Employee Performance</CardTitle>
            <CardDescription>Top 5 by revenue</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {data.employeePerformance.length === 0 ? (
              <p className="px-5 pb-5 text-xs text-muted-foreground">No staff billing data yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead className="text-right">Bills</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.employeePerformance.map((e) => (
                    <TableRow key={e.employeeId}>
                      <TableCell className="font-medium">{e.name}</TableCell>
                      <TableCell className="text-right">{e.billCount}</TableCell>
                      <TableCell className="text-right">{formatINR(e.revenuePaise, false)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Recent Transactions</CardTitle>
            <CardDescription>Latest invoices generated in your shop</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/owner/bills">All Bills</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {data.recentTransactions.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No transactions yet"
                description="Completed bills will appear here automatically."
                action={
                  <Button asChild size="sm">
                    <Link to="/owner/bills">Create first bill</Link>
                  </Button>
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentTransactions.map((sale) => (
                  <TableRow key={sale.id}>
                    <TableCell>
                      <Link
                        to={`/owner/bills/${sale.id}`}
                        className="font-medium text-accent hover:underline"
                      >
                        {sale.invoiceNumber}
                      </Link>
                    </TableCell>
                    <TableCell>{sale.customerSnapshot?.name ?? 'Walk-in'}</TableCell>
                    <TableCell>{sale.employeeSnapshot.name}</TableCell>
                    <TableCell>{PAYMENT_METHOD_LABELS[sale.primaryPaymentMethod]}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateIST(sale.createdAt, true)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatINR(sale.grandTotalPaise)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={sale.status === 'COMPLETED' ? 'success' : 'destructive'}>
                        {sale.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
