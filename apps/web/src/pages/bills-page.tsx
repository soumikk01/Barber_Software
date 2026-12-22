import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Barcode, Eye, Plus, Search, Trash2 } from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  SaleItemType,
  SaleStatus,
  type CustomerRecord,
  type ProductRecord,
  type SaleRecord,
  type ServiceRecord,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { formatDateIST, formatINR, parseRupeesInputToPaise } from '@/lib/utils';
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
} from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface BillCartLine {
  itemType: SaleItemType;
  itemId: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  discountRupees: string;
}

interface PaymentLine {
  method: PaymentMethod;
  amountRupees: string;
  reference: string;
}

export function BillsPage() {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState(searchParams.get('from') ?? '');
  const [toDate, setToDate] = useState(searchParams.get('to') ?? '');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const paramFrom = searchParams.get('from') ?? '';
    const paramTo = searchParams.get('to') ?? '';
    setFromDate(paramFrom);
    setToDate(paramTo);
    setPage(1);
  }, [searchParams]);

  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [cart, setCart] = useState<BillCartLine[]>([]);
  const [barcodeScan, setBarcodeScan] = useState('');
  const [payments, setPayments] = useState<PaymentLine[]>([
    { method: PaymentMethod.CASH, amountRupees: '', reference: '' },
  ]);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const { data: productsData } = useQuery({
    queryKey: ['products-billing'],
    queryFn: () => api.getPaginated<ProductRecord>('/products', { limit: 100 }),
    enabled: createOpen,
  });

  const { data: servicesData } = useQuery({
    queryKey: ['services-billing'],
    queryFn: () => api.getPaginated<ServiceRecord>('/services', { limit: 100 }),
    enabled: createOpen,
  });

  const { data: customersData } = useQuery({
    queryKey: ['customers-billing'],
    queryFn: () => api.getPaginated<CustomerRecord>('/customers', { limit: 100 }),
    enabled: createOpen,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['bills', search, statusFilter, fromDate, toDate, page],
    queryFn: () =>
      api.getPaginated<SaleRecord>('/billing', {
        search: search || undefined,
        status: statusFilter || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        limit: 20,
      }),
  });

  const estimatedTotalPaise = useMemo(() => {
    return cart.reduce((sum, line) => {
      const gross = line.unitPricePaise * line.quantity;
      const disc = Math.min(parseRupeesInputToPaise(line.discountRupees), gross);
      return sum + (gross - disc);
    }, 0);
  }, [cart]);

  const createBillMutation = useMutation({
    mutationFn: () =>
      api.post<SaleRecord>('/billing', {
        idempotencyKey: crypto.randomUUID(),
        customerId: customerId || undefined,
        walkInCustomerName: !customerId && walkInName.trim() ? walkInName.trim() : undefined,
        items: cart.map((c) => ({
          itemType: c.itemType,
          itemId: c.itemId,
          quantity: c.quantity,
          discountPaise: parseRupeesInputToPaise(c.discountRupees),
        })),
        payments: payments.map((p) => ({
          method: p.method,
          amountPaise: p.amountRupees
            ? parseRupeesInputToPaise(p.amountRupees)
            : estimatedTotalPaise,
          reference: p.reference.trim() || undefined,
        })),
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bills'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      setCreateOpen(false);
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const openCreate = () => {
    setCustomerId('');
    setWalkInName('');
    setCart([]);
    setBarcodeScan('');
    setPayments([{ method: PaymentMethod.CASH, amountRupees: '', reference: '' }]);
    setNotes('');
    setFormError('');
    setCreateOpen(true);
  };

  const addService = (s: ServiceRecord) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.itemType === SaleItemType.SERVICE && i.itemId === s.id);
      if (idx >= 0) {
        return prev.map((i, k) => (k === idx ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          itemType: SaleItemType.SERVICE,
          itemId: s.id,
          name: s.name,
          unitPricePaise: s.pricePaise,
          quantity: 1,
          discountRupees: '0',
        },
      ];
    });
  };

  const addProduct = (p: ProductRecord) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.itemType === SaleItemType.PRODUCT && i.itemId === p.id);
      if (idx >= 0) {
        return prev.map((i, k) => (k === idx ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          itemType: SaleItemType.PRODUCT,
          itemId: p.id,
          name: p.name,
          unitPricePaise: p.sellingPricePaise,
          quantity: 1,
          discountRupees: '0',
        },
      ];
    });
  };

  const handleBarcodeAdd = async () => {
    const code = barcodeScan.trim();
    if (!code) return;
    setFormError('');
    try {
      const product = await api.get<ProductRecord>(`/products/barcode/${encodeURIComponent(code)}`);
      addProduct(product);
      setBarcodeScan('');
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const bills = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Bills & Sales"
        description="View invoices, generate transaction-safe bills, and manage controlled reversals."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Create Bill
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="relative flex-1 lg:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search invoice, customer, staff..."
            className="pl-8"
          />
        </div>
        <NativeSelect
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="lg:w-44"
        >
          <option value="">All Statuses</option>
          <option value={SaleStatus.COMPLETED}>Completed</option>
          <option value={SaleStatus.CANCELLED}>Cancelled</option>
        </NativeSelect>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              const next = e.target.value;
              setFromDate(next);
              setPage(1);
              const updated = new URLSearchParams(searchParams);
              if (next) updated.set('from', next);
              else updated.delete('from');
              setSearchParams(updated, { replace: true });
            }}
            className="w-40"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              const next = e.target.value;
              setToDate(next);
              setPage(1);
              const updated = new URLSearchParams(searchParams);
              if (next) updated.set('to', next);
              else updated.delete('to');
              setSearchParams(updated, { replace: true });
            }}
            className="w-40"
          />
          {(fromDate || toDate) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setPage(1);
                const updated = new URLSearchParams(searchParams);
                updated.delete('from');
                updated.delete('to');
                setSearchParams(updated, { replace: true });
              }}
            >
              Clear dates
            </Button>
          )}
        </div>
      </div>

      {(fromDate || toDate) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-warning-soft px-3 py-2 text-xs text-warning">
          <span>
            Showing bills &amp; sales{' '}
            {fromDate && toDate && fromDate === toDate ? (
              <>
                for <strong>{fromDate}</strong>
              </>
            ) : (
              <>
                from <strong>{fromDate || 'start'}</strong> to <strong>{toDate || 'today'}</strong>
              </>
            )}{' '}
            ({data?.meta?.total ?? bills.length}{' '}
            {(data?.meta?.total ?? bills.length) === 1 ? 'bill' : 'bills'})
          </span>
          {bills.length > 0 && (
            <span className="font-semibold">
              Page total:{' '}
              {formatINR(
                bills
                  .filter((b) => b.status === SaleStatus.COMPLETED)
                  .reduce((sum, b) => sum + b.grandTotalPaise, 0),
              )}
            </span>
          )}
        </div>
      )}

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading bills...</div>
        ) : bills.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No bills recorded yet"
              description="Generate a service, product, or mixed invoice to test the transaction-safe billing engine."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Create First Bill
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">View</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bills.map((bill) => (
                  <TableRow key={bill.id}>
                    <TableCell>
                      <Link
                        to={`/owner/bills/${bill.id}`}
                        className="font-medium text-accent hover:underline"
                      >
                        {bill.invoiceNumber}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs">{bill.saleType}</TableCell>
                    <TableCell>{bill.customerSnapshot?.name ?? 'Walk-in'}</TableCell>
                    <TableCell>{bill.employeeSnapshot.name}</TableCell>
                    <TableCell>{PAYMENT_METHOD_LABELS[bill.primaryPaymentMethod]}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateIST(bill.createdAt, true)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatINR(bill.grandTotalPaise)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={bill.status === SaleStatus.COMPLETED ? 'success' : 'destructive'}>
                        {bill.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="ghost" size="icon" aria-label="Open invoice">
                        <Link to={`/owner/bills/${bill.id}`}>
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {data?.meta && (
              <PaginationBar
                page={data.meta.page}
                totalPages={data.meta.totalPages}
                total={data.meta.total}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </Card>

      {/* Create Bill Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Create New Bill</DialogTitle>
            <DialogDescription>
              Totals, taxes, invoice number, and stock deductions are calculated &amp; validated atomically by the backend.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (cart.length === 0) return setFormError('Add at least one service or product');
              createBillMutation.mutate();
            }}
            className="space-y-4"
          >
            {formError && <InlineAlert variant="error" message={formError} />}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Customer (optional)">
                <NativeSelect value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">Walk-in Customer</option>
                  {(customersData?.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              {!customerId && (
                <FormField label="Walk-in Name (optional)">
                  <Input
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Walk-in Customer"
                  />
                </FormField>
              )}
            </div>

            {/* Barcode quick add */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={barcodeScan}
                  onChange={(e) => setBarcodeScan(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleBarcodeAdd();
                    }
                  }}
                  placeholder="Scan product barcode to add..."
                  className="pl-8"
                />
              </div>
              <Button type="button" variant="outline" onClick={() => void handleBarcodeAdd()}>
                Add by Barcode
              </Button>
            </div>

            {/* Pickers */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-border p-3">
                <div className="mb-2 text-xs font-semibold">Services</div>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                  {(servicesData?.data ?? []).map((s) => (
                    <Button
                      key={s.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addService(s)}
                    >
                      {s.name} ({formatINR(s.pricePaise, false)})
                    </Button>
                  ))}
                </div>
              </div>
              <div className="rounded-md border border-border p-3">
                <div className="mb-2 text-xs font-semibold">Products</div>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                  {(productsData?.data ?? []).map((p) => (
                    <Button
                      key={p.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addProduct(p)}
                    >
                      {p.name} ({formatINR(p.sellingPricePaise, false)}) [{p.currentStock}]
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            {/* Cart Items */}
            {cart.length > 0 && (
              <div className="rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="w-20">Qty</TableHead>
                      <TableHead className="w-28">Discount ₹</TableHead>
                      <TableHead className="text-right">Est. Line</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cart.map((line, idx) => {
                      const gross = line.unitPricePaise * line.quantity;
                      const net = Math.max(0, gross - parseRupeesInputToPaise(line.discountRupees));
                      return (
                        <TableRow key={`${line.itemType}-${line.itemId}`}>
                          <TableCell>
                            <div className="font-medium">{line.name}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {line.itemType} • {formatINR(line.unitPricePaise)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="1"
                              className="h-8"
                              value={line.quantity}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, quantity: Math.max(1, Number(e.target.value) || 1) } : l,
                                  ),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              className="h-8"
                              value={line.discountRupees}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, discountRupees: e.target.value } : l,
                                  ),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell className="text-right font-medium">{formatINR(net)}</TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <div className="flex justify-end border-t border-border bg-canvas px-4 py-2 text-sm font-semibold">
                  Est. Pre-tax Total: {formatINR(estimatedTotalPaise)}
                </div>
              </div>
            )}

            {/* Payments (supports split payments) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Payment (supports split)</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPayments((prev) => [
                      ...prev,
                      { method: PaymentMethod.UPI, amountRupees: '', reference: '' },
                    ])
                  }
                >
                  + Add Split Payment
                </Button>
              </div>
              {payments.map((pm, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <div className="col-span-4">
                    <NativeSelect
                      value={pm.method}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, method: e.target.value as PaymentMethod } : p,
                          ),
                        )
                      }
                    >
                      {Object.values(PaymentMethod).map((m) => (
                        <option key={m} value={m}>
                          {PAYMENT_METHOD_LABELS[m]}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="col-span-4">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={
                        payments.length === 1
                          ? `Full amount (${(estimatedTotalPaise / 100).toFixed(2)})`
                          : 'Amount ₹'
                      }
                      value={pm.amountRupees}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, amountRupees: e.target.value } : p)),
                        )
                      }
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      placeholder="Ref (optional)"
                      value={pm.reference}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, reference: e.target.value } : p)),
                        )
                      }
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={payments.length === 1}
                      onClick={() => setPayments((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <FormField label="Notes (optional)">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createBillMutation.isPending}>
                {createBillMutation.isPending ? 'Generating Invoice...' : 'Generate Invoice'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
