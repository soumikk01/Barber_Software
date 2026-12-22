import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpDown, Search } from 'lucide-react';
import {
  STOCK_MOVEMENT_LABELS,
  StockMovementType,
  type StockMovementRecord,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { cn, formatDateIST, formatINR } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import {
  EmptyState,
  ErrorBanner,
  FormField,
  InlineAlert,
  PageHeader,
  PaginationBar,
  StatCard,
} from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface InventoryOverview {
  summary: {
    totalSkus: number;
    totalUnits: number;
    costValuePaise: number;
    retailValuePaise: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  items: Array<{
    id: string;
    name: string;
    sku: string;
    barcode?: string;
    currentStock: number;
    lowStockThreshold: number;
    unit: string;
    purchasePricePaise: number;
    sellingPricePaise: number;
  }>;
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export function InventoryPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'stock' | 'movements'>('stock');
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [adjustTarget, setAdjustTarget] = useState<{ id: string; name: string; currentStock: number } | null>(null);
  const [adjType, setAdjType] = useState<StockMovementType>(StockMovementType.STOCK_IN);
  const [adjQty, setAdjQty] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjError, setAdjError] = useState('');

  const { data: overview, isLoading, isError, error, refetch } = useQuery<InventoryOverview>({
    queryKey: ['inventory', filter, search, page],
    queryFn: () =>
      api.get<InventoryOverview>('/inventory', {
        filter,
        search: search || undefined,
        page,
        limit: 20,
      }),
    enabled: tab === 'stock',
  });

  const { data: movementsData, isLoading: movementsLoading } = useQuery({
    queryKey: ['inventory-movements', search, page],
    queryFn: () =>
      api.getPaginated<StockMovementRecord>('/inventory/movements', {
        search: search || undefined,
        page,
        limit: 25,
      }),
    enabled: tab === 'movements',
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      api.post('/inventory/adjustments', {
        productId: adjustTarget?.id,
        type: adjType,
        quantity: Number(adjQty),
        reason: adjReason.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['inventory-movements'] });
      void qc.invalidateQueries({ queryKey: ['low-stock-alerts'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      setAdjustTarget(null);
      setAdjQty('');
      setAdjReason('');
      setAdjError('');
    },
    onError: (err) => setAdjError((err as Error).message),
  });

  const summary = overview?.summary;

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Every stock change creates an immutable movement record with user and reason."
        actions={
          <Button asChild variant="outline">
            <Link to="/owner/purchases">Record Purchase</Link>
          </Button>
        }
      />

      {summary && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Total Active SKUs" value={summary.totalSkus} subtext={`${summary.totalUnits} total units`} />
          <StatCard
            label="Low Stock"
            value={summary.lowStockCount}
            tone={summary.lowStockCount > 0 ? 'warning' : 'success'}
          />
          <StatCard
            label="Out of Stock"
            value={summary.outOfStockCount}
            tone={summary.outOfStockCount > 0 ? 'danger' : 'success'}
          />
          <StatCard
            label="Inventory Cost Value"
            value={formatINR(summary.costValuePaise, false)}
            subtext={`Retail: ${formatINR(summary.retailValuePaise, false)}`}
          />
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-surface p-1">
            {[
              { id: 'stock' as const, label: 'Current Stock' },
              { id: 'movements' as const, label: 'Movement History' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setPage(1);
                }}
                className={cn(
                  'rounded px-3 py-1.5 text-xs font-medium',
                  tab === t.id ? 'bg-sidebar text-white' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'stock' && (
            <NativeSelect
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as 'all' | 'low' | 'out');
                setPage(1);
              }}
              className="w-40"
            >
              <option value="all">All Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </NativeSelect>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search product, SKU, reason..."
            className="pl-8"
          />
        </div>
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      {tab === 'stock' ? (
        <Card>
          {isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading inventory...</div>
          ) : !overview || overview.items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No inventory items found"
                description="Add products first or change your stock filter."
                action={
                  <Button asChild size="sm">
                    <Link to="/owner/products">Go to Products</Link>
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead className="text-right">Threshold</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.items.map((item) => {
                    const isOut = item.currentStock <= 0;
                    const isLow = !isOut && item.currentStock <= item.lowStockThreshold;
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Link
                            to={`/owner/products/${item.id}`}
                            className="font-medium hover:text-accent hover:underline"
                          >
                            {item.name}
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{item.sku}</TableCell>
                        <TableCell className="text-right font-semibold">
                          {item.currentStock} {item.unit}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {item.lowStockThreshold}
                        </TableCell>
                        <TableCell className="text-right">{formatINR(item.purchasePricePaise)}</TableCell>
                        <TableCell>
                          <Badge variant={isOut ? 'destructive' : isLow ? 'warning' : 'success'}>
                            {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAdjustTarget({
                                id: item.id,
                                name: item.name,
                                currentStock: item.currentStock,
                              });
                              setAdjType(StockMovementType.STOCK_IN);
                              setAdjQty('');
                              setAdjReason('');
                              setAdjError('');
                            }}
                          >
                            <ArrowUpDown className="h-3.5 w-3.5" />
                            Adjust
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <PaginationBar
                page={overview.meta.page}
                totalPages={overview.meta.totalPages}
                total={overview.meta.total}
                onPageChange={setPage}
              />
            </>
          )}
        </Card>
      ) : (
        <Card>
          {movementsLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading movements...</div>
          ) : !movementsData || movementsData.data.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No stock movements yet"
                description="All opening stock, purchases, sales, returns, and adjustments appear here."
              />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Prev</TableHead>
                    <TableHead className="text-right">Change</TableHead>
                    <TableHead className="text-right">New</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>User</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movementsData.data.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateIST(m.createdAt, true)}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{m.productNameSnapshot}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{m.skuSnapshot}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.quantityChanged > 0 ? 'success' : 'warning'}>
                          {STOCK_MOVEMENT_LABELS[m.type]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">{m.previousStock}</TableCell>
                      <TableCell
                        className={`text-right font-semibold ${m.quantityChanged > 0 ? 'text-success' : 'text-destructive'}`}
                      >
                        {m.quantityChanged > 0 ? `+${m.quantityChanged}` : m.quantityChanged}
                      </TableCell>
                      <TableCell className="text-right font-medium">{m.newStock}</TableCell>
                      <TableCell className="max-w-xs text-xs">{m.reason}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.performedByName}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PaginationBar
                page={movementsData.meta.page}
                totalPages={movementsData.meta.totalPages}
                total={movementsData.meta.total}
                onPageChange={setPage}
              />
            </>
          )}
        </Card>
      )}

      {/* Adjust Stock Modal */}
      <Dialog open={!!adjustTarget} onOpenChange={(o) => !o && setAdjustTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adjust Stock — {adjustTarget?.name}</DialogTitle>
            <DialogDescription>
              Current stock: {adjustTarget?.currentStock}. Negative stock is blocked unless allowed in Settings.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAdjError('');
              if (!adjQty || Number(adjQty) === 0) return setAdjError('Enter a non-zero integer quantity');
              if (!adjReason.trim()) return setAdjError('Reason is required');
              adjustMutation.mutate();
            }}
            className="space-y-3"
          >
            {adjError && <InlineAlert variant="error" message={adjError} />}
            <FormField label="Movement Type" required>
              <NativeSelect
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as StockMovementType)}
              >
                <option value={StockMovementType.STOCK_IN}>Stock In (+)</option>
                <option value={StockMovementType.STOCK_RETURNED}>Stock Returned (+)</option>
                <option value={StockMovementType.STOCK_DAMAGED}>Damaged Goods (−)</option>
                <option value={StockMovementType.STOCK_ADJUSTED}>Manual Adjustment (+/−)</option>
              </NativeSelect>
            </FormField>
            <FormField
              label="Quantity"
              hint={
                adjType === StockMovementType.STOCK_ADJUSTED
                  ? 'Use negative (e.g. -2) to deduct or positive (e.g. 5) to add.'
                  : 'Enter a positive integer.'
              }
              required
            >
              <Input
                type="number"
                step="1"
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
              />
            </FormField>
            <FormField label="Reason" required>
              <Textarea
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="e.g. Physical count correction or damaged bottle"
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={adjustMutation.isPending}>
                {adjustMutation.isPending ? 'Recording...' : 'Record Movement'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
