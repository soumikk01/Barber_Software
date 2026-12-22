import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  ReportPreset,
  paiseToRupees,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { exportReportTablePdf } from '@/lib/pdf';
import { cn, formatINR } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, NativeSelect } from '@/components/ui/input';
import { ErrorBanner, InlineAlert, PageHeader, Skeleton, StatCard } from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type ReportTab =
  | 'sales'
  | 'products'
  | 'services'
  | 'employees'
  | 'payments'
  | 'inventory'
  | 'expenses'
  | 'gross-profit';

const TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'sales', label: 'Sales' },
  { id: 'products', label: 'Products' },
  { id: 'services', label: 'Services' },
  { id: 'employees', label: 'Employees' },
  { id: 'payments', label: 'Payments' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'gross-profit', label: 'Est. Gross Profit' },
];

export function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>('sales');
  const [preset, setPreset] = useState<ReportPreset>(ReportPreset.LAST_30_DAYS);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [groupBy, setGroupBy] = useState<'day' | 'week' | 'month'>('day');

  const queryParams = {
    preset,
    from: preset === ReportPreset.CUSTOM ? customFrom || undefined : undefined,
    to: preset === ReportPreset.CUSTOM ? customTo || undefined : undefined,
    ...(tab === 'sales' ? { groupBy } : {}),
  };

  const { data, isLoading, isError, error, refetch } = useQuery<Record<string, unknown>>({
    queryKey: ['report', tab, preset, customFrom, customTo, groupBy],
    queryFn: () => api.get(`/reports/${tab}`, queryParams),
  });

  const handleExportPdf = () => {
    if (!data) return;
    const rows = (data.rows as Array<Record<string, unknown>> | undefined) ?? [];
    if (rows.length === 0) return;

    const headers = Object.keys(rows[0]);
    const body = rows.map((row) =>
      headers.map((h) => {
        const val = row[h];
        if (h.endsWith('Paise') && typeof val === 'number') {
          return formatINR(val);
        }
        return val === null || val === undefined ? 'N/A' : String(val);
      }),
    );

    exportReportTablePdf(
      `Tensil POS — ${TABS.find((t) => t.id === tab)?.label} Report`,
      `Period: ${preset}${customFrom ? ` (${customFrom} to ${customTo})` : ''} • Timezone: Asia/Kolkata`,
      headers,
      body,
      `${tab}-report.pdf`,
    );
  };

  return (
    <div>
      <PageHeader
        title="Reports & Analytics"
        description="Backend-aggregated financial reports aligned to Asia/Kolkata timezone."
        actions={
          <>
            {(tab === 'sales' || tab === 'products') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void api.downloadFile(`/reports/${tab}/csv`, `${tab}-report.csv`, queryParams)
                }
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export CSV
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handleExportPdf} disabled={!data}>
              <Download className="h-4 w-4" />
              Export PDF
            </Button>
          </>
        }
      />

      {/* Filter Bar */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <NativeSelect
            value={preset}
            onChange={(e) => setPreset(e.target.value as ReportPreset)}
            className="w-48"
          >
            <option value={ReportPreset.TODAY}>Today</option>
            <option value={ReportPreset.YESTERDAY}>Yesterday</option>
            <option value={ReportPreset.LAST_7_DAYS}>Last 7 Days</option>
            <option value={ReportPreset.LAST_30_DAYS}>Last 30 Days</option>
            <option value={ReportPreset.THIS_MONTH}>This Month</option>
            <option value={ReportPreset.PREVIOUS_MONTH}>Previous Month</option>
            <option value={ReportPreset.THIS_YEAR}>This Financial Year</option>
            <option value={ReportPreset.CUSTOM}>Custom Range</option>
          </NativeSelect>

          {preset === ReportPreset.CUSTOM && (
            <>
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="w-40" />
              <span className="text-xs text-muted-foreground">to</span>
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="w-40" />
            </>
          )}

          {tab === 'sales' && (
            <NativeSelect
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as 'day' | 'week' | 'month')}
              className="w-36"
            >
              <option value="day">By Day</option>
              <option value="week">By Week</option>
              <option value="month">By Month</option>
            </NativeSelect>
          )}
        </div>
      </Card>

      {/* Tabs */}
      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
              tab === t.id
                ? 'border-sidebar bg-sidebar text-white'
                : 'border-border bg-surface text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      {isLoading || !data ? (
        <Skeleton className="h-80" />
      ) : (
        <ReportBody tab={tab} data={data} />
      )}
    </div>
  );
}

function ReportBody({ tab, data }: { tab: ReportTab; data: Record<string, unknown> }) {
  if (tab === 'sales') {
    const totals = data.totals as {
      totalBills: number;
      subtotalPaise: number;
      discountPaise: number;
      taxPaise: number;
      revenuePaise: number;
      averageBillPaise: number;
    };
    const rows = (data.rows as Array<{
      period: string;
      billCount: number;
      subtotalPaise: number;
      discountPaise: number;
      taxPaise: number;
      revenuePaise: number;
    }>) ?? [];

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Revenue" value={formatINR(totals.revenuePaise, false)} />
          <StatCard label="Bills" value={totals.totalBills} />
          <StatCard label="Avg Bill Value" value={formatINR(totals.averageBillPaise, false)} />
          <StatCard label="Discounts Given" value={formatINR(totals.discountPaise, false)} />
        </div>
        {rows.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Sales Trend</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows.map((r) => ({ ...r, rev: paiseToRupees(r.revenuePaise) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip formatter={(v: number) => `₹${v.toFixed(2)}`} />
                  <Bar dataKey="rev" fill="#B45309" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead className="text-right">Bills</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
                <TableHead className="text-right">Discount</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-8">
                    No sales data in the selected range.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((r) => (
                  <TableRow key={r.period}>
                    <TableCell className="font-mono text-xs">{r.period}</TableCell>
                    <TableCell className="text-right">{r.billCount}</TableCell>
                    <TableCell className="text-right">{formatINR(r.subtotalPaise)}</TableCell>
                    <TableCell className="text-right">{formatINR(r.discountPaise)}</TableCell>
                    <TableCell className="text-right">{formatINR(r.taxPaise)}</TableCell>
                    <TableCell className="text-right font-semibold">{formatINR(r.revenuePaise)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </div>
    );
  }

  if (tab === 'gross-profit') {
    const gp = data as {
      productRevenuePaise: number;
      productCostPaise: number;
      serviceRevenuePaise: number;
      totalRevenuePaise: number;
      hasReliableProductCost: boolean;
      estimatedProductGrossProfitPaise: number | null;
      operatingExpensesPaise: number;
      estimatedNetAfterExpensesPaise: number | null;
      disclaimer: string;
    };
    return (
      <div className="space-y-4">
        <InlineAlert variant="info" message={gp.disclaimer} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label="Service Revenue" value={formatINR(gp.serviceRevenuePaise)} />
          <StatCard label="Product Revenue" value={formatINR(gp.productRevenuePaise)} />
          <StatCard label="Product Cost (COGS)" value={formatINR(gp.productCostPaise)} />
          <StatCard
            label="Est. Product Gross Profit"
            value={
              gp.estimatedProductGrossProfitPaise !== null
                ? formatINR(gp.estimatedProductGrossProfitPaise)
                : 'Cost data incomplete'
            }
          />
          <StatCard label="Operating Expenses" value={formatINR(gp.operatingExpensesPaise)} />
          <StatCard
            label="Est. Profit After Expenses"
            value={
              gp.estimatedNetAfterExpensesPaise !== null
                ? formatINR(gp.estimatedNetAfterExpensesPaise)
                : 'Cost data incomplete'
            }
            tone={
              gp.estimatedNetAfterExpensesPaise !== null && gp.estimatedNetAfterExpensesPaise >= 0
                ? 'success'
                : 'warning'
            }
          />
        </div>
      </div>
    );
  }

  if (tab === 'products') {
    const rows = (data.rows as Array<{
      productId: string;
      name: string;
      sku: string;
      quantitySold: number;
      avgCostPricePaise: number;
      avgSellingPricePaise: number;
      revenuePaise: number;
      estimatedGrossProfitPaise: number | null;
      estimatedMarginPercent: number | null;
    }>) ?? [];
    return (
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead className="text-right">Qty Sold</TableHead>
              <TableHead className="text-right">Avg Cost</TableHead>
              <TableHead className="text-right">Avg Price</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
              <TableHead className="text-right">Est. Margin</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                  No product sales in selected range.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.productId}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="font-mono text-xs">{r.sku}</TableCell>
                  <TableCell className="text-right">{r.quantitySold}</TableCell>
                  <TableCell className="text-right">{formatINR(r.avgCostPricePaise)}</TableCell>
                  <TableCell className="text-right">{formatINR(r.avgSellingPricePaise)}</TableCell>
                  <TableCell className="text-right font-semibold">{formatINR(r.revenuePaise)}</TableCell>
                  <TableCell className="text-right">
                    {r.estimatedMarginPercent !== null ? `${r.estimatedMarginPercent}%` : 'N/A'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    );
  }

  if (tab === 'services') {
    const rows = (data.rows as Array<{
      serviceId: string;
      name: string;
      salesCount: number;
      avgPricePaise: number;
      revenuePaise: number;
    }>) ?? [];
    return (
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Service</TableHead>
              <TableHead className="text-right">Sales Count</TableHead>
              <TableHead className="text-right">Avg Price</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                  No service sales in selected range.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.serviceId}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-right">{r.salesCount}</TableCell>
                  <TableCell className="text-right">{formatINR(r.avgPricePaise)}</TableCell>
                  <TableCell className="text-right font-semibold">{formatINR(r.revenuePaise)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    );
  }

  if (tab === 'employees') {
    const rows = (data.rows as Array<{
      employeeId: string;
      name: string;
      employeeCode?: string;
      billCount: number;
      revenuePaise: number;
      averageBillPaise: number;
    }>) ?? [];
    return (
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Code</TableHead>
              <TableHead className="text-right">Bills</TableHead>
              <TableHead className="text-right">Avg Bill</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  No employee billing data in selected range.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.employeeId}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="font-mono text-xs">{r.employeeCode ?? '—'}</TableCell>
                  <TableCell className="text-right">{r.billCount}</TableCell>
                  <TableCell className="text-right">{formatINR(r.averageBillPaise)}</TableCell>
                  <TableCell className="text-right font-semibold">{formatINR(r.revenuePaise)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    );
  }

  if (tab === 'payments') {
    const rows = (data.rows as Array<{
      method: PaymentMethod;
      transactionCount: number;
      collectedPaise: number;
      refundedPaise: number;
      netPaise: number;
    }>) ?? [];
    return (
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Payment Method</TableHead>
              <TableHead className="text-right">Transactions</TableHead>
              <TableHead className="text-right">Collected</TableHead>
              <TableHead className="text-right">Refunded</TableHead>
              <TableHead className="text-right">Net</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.method}>
                <TableCell className="font-medium">{PAYMENT_METHOD_LABELS[r.method]}</TableCell>
                <TableCell className="text-right">{r.transactionCount}</TableCell>
                <TableCell className="text-right">{formatINR(r.collectedPaise)}</TableCell>
                <TableCell className="text-right text-destructive">
                  {r.refundedPaise > 0 ? `− ${formatINR(r.refundedPaise)}` : '—'}
                </TableCell>
                <TableCell className="text-right font-semibold">{formatINR(r.netPaise)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    );
  }

  if (tab === 'inventory') {
    const summary = data.summary as {
      totalProducts: number;
      lowStockCount: number;
      outOfStockCount: number;
      totalCostValuePaise: number;
      totalRetailValuePaise: number;
    };
    const rows = (data.rows as Array<{
      productId: string;
      name: string;
      sku: string;
      currentStock: number;
      lowStockThreshold: number;
      costValuePaise: number;
      retailValuePaise: number;
      status: string;
    }>) ?? [];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Total SKUs" value={summary.totalProducts} />
          <StatCard label="Low Stock" value={summary.lowStockCount} tone={summary.lowStockCount > 0 ? 'warning' : 'success'} />
          <StatCard label="Cost Valuation" value={formatINR(summary.totalCostValuePaise, false)} />
          <StatCard label="Retail Valuation" value={formatINR(summary.totalRetailValuePaise, false)} />
        </div>
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Cost Value</TableHead>
                <TableHead className="text-right">Retail Value</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.productId}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="font-mono text-xs">{r.sku}</TableCell>
                  <TableCell className="text-right">{r.currentStock}</TableCell>
                  <TableCell className="text-right">{formatINR(r.costValuePaise)}</TableCell>
                  <TableCell className="text-right">{formatINR(r.retailValuePaise)}</TableCell>
                  <TableCell className="text-xs">{r.status}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    );
  }

  // expenses
  const expRows = (data.rows as Array<{ category: ExpenseCategory; count: number; totalAmountPaise: number }>) ?? [];
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <CardDescription>Total Expenses in Selected Range</CardDescription>
        <div className="mt-1 text-2xl font-semibold">
          {formatINR((data.totalExpensesPaise as number) ?? 0)}
        </div>
      </Card>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Entries</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-xs text-muted-foreground">
                  No expenses in selected range.
                </TableCell>
              </TableRow>
            ) : (
              expRows.map((r) => (
                <TableRow key={r.category}>
                  <TableCell className="font-medium">
                    {EXPENSE_CATEGORY_LABELS[r.category] ?? r.category}
                  </TableCell>
                  <TableCell className="text-right">{r.count}</TableCell>
                  <TableCell className="text-right font-semibold">{formatINR(r.totalAmountPaise)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
