import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format, subDays } from 'date-fns';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { PaymentMethod, PAYMENT_METHOD_LABELS, SaleStatus } from '@barber-pos/shared';
import { billingApi } from '@/services/pos-api';
import { useDebounce } from '@/hooks/use-debounce';
import { cn, formatDateIST, formatINR } from '@/lib/utils';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Skeleton } from '@/components/common/ui';

type DatePreset = 'all' | 'today' | '7d' | '30d';

function getDateBounds(preset: DatePreset): { from?: string; to?: string } {
  const today = new Date();
  const toStr = format(today, 'yyyy-MM-dd');
  if (preset === 'today') return { from: toStr, to: toStr };
  if (preset === '7d') return { from: format(subDays(today, 6), 'yyyy-MM-dd'), to: toStr };
  if (preset === '30d') return { from: format(subDays(today, 29), 'yyyy-MM-dd'), to: toStr };
  return {};
}

export function HistoryPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [preset, setPreset] = useState<DatePreset>('7d');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [page, setPage] = useState(1);

  const bounds = getDateBounds(preset);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['sales-history', page, debouncedSearch, preset, paymentMethod],
    queryFn: ({ signal }) =>
      billingApi.listSales(
        {
          page,
          limit: 20,
          search: debouncedSearch || undefined,
          from: bounds.from,
          to: bounds.to,
          paymentMethod: paymentMethod || undefined,
        },
        signal,
      ),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-charcoal">Sales History</h1>
        <p className="text-xs text-neutral-500">
          Your completed and reversed bills — tap any invoice to view, download, or share.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search invoice # or customer…"
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {[
              { id: 'today' as const, label: 'Today' },
              { id: '7d' as const, label: '7 Days' },
              { id: '30d' as const, label: '30 Days' },
              { id: 'all' as const, label: 'All' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPreset(p.id);
                  setPage(1);
                }}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                  preset === p.id
                    ? 'border-charcoal bg-charcoal text-white'
                    : 'border-line bg-white text-neutral-600',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by payment method"
            value={paymentMethod}
            onChange={(e) => {
              setPaymentMethod(e.target.value as PaymentMethod | '');
              setPage(1);
            }}
            className="ml-auto h-9 rounded-full border border-line bg-white px-3 text-xs font-semibold text-charcoal focus:border-copper focus:outline-none"
          >
            <option value="">All Payments</option>
            {Object.values(PaymentMethod).map((pm) => (
              <option key={pm} value={pm}>
                {PAYMENT_METHOD_LABELS[pm]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results */}
      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : isError || !data ? (
        <ErrorState
          message={(error as Error)?.message || 'Failed to load sales history.'}
          onRetry={() => void refetch()}
        />
      ) : data.data.length === 0 ? (
        <EmptyState
          title="No invoices found"
          description="Try widening your date filter or create a new bill."
          action={
            <Link to="/bill">
              <Button variant="copper" size="sm">
                New Bill
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="space-y-2.5">
            {data.data.map((sale) => (
              <Link key={sale.id} to={`/invoices/${sale.id}`} className="block">
                <Card className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:border-copper/60">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono text-xs font-bold text-charcoal">
                        {sale.invoiceNumber}
                      </span>
                      <Badge variant={sale.status === SaleStatus.COMPLETED ? 'success' : 'error'}>
                        {sale.status}
                      </Badge>
                    </div>
                    <div className="mt-1 truncate text-xs text-neutral-500">
                      {sale.customerSnapshot?.name ?? 'Walk-in'} •{' '}
                      {PAYMENT_METHOD_LABELS[sale.primaryPaymentMethod]}
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      {formatDateIST(sale.createdAt, true)}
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

          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-neutral-600">
              <span>
                Page {data.meta.page} of {data.meta.totalPages} ({data.meta.total} bills)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
