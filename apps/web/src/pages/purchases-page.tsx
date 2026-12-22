import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  PurchasePaymentStatus,
  PurchaseStatus,
  type ProductRecord,
  type PurchaseRecord,
  type SupplierRecord,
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

interface DraftLine {
  productId: string;
  quantity: string;
  unitCostRupees: string;
}

export function PurchasesPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);

  const [supplierId, setSupplierId] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PurchasePaymentStatus>(
    PurchasePaymentStatus.UNPAID,
  );
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([{ productId: '', quantity: '1', unitCostRupees: '' }]);
  const [formError, setFormError] = useState('');

  const { data: suppliersData } = useQuery({
    queryKey: ['suppliers-all'],
    queryFn: () => api.getPaginated<SupplierRecord>('/suppliers', { limit: 100 }),
  });

  const { data: productsData } = useQuery({
    queryKey: ['products-all'],
    queryFn: () => api.getPaginated<ProductRecord>('/products', { limit: 100 }),
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['purchases', statusFilter, page],
    queryFn: () =>
      api.getPaginated<PurchaseRecord>('/purchases', {
        status: statusFilter || undefined,
        page,
        limit: 20,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post<PurchaseRecord>('/purchases', {
        supplierId,
        invoiceReference: invoiceRef.trim() || undefined,
        paymentStatus,
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({
          productId: l.productId,
          quantity: Number(l.quantity),
          unitCostPaise: parseRupeesInputToPaise(l.unitCostRupees),
        })),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['purchases'] });
      setModalOpen(false);
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const receiveMutation = useMutation({
    mutationFn: (id: string) => api.post(`/purchases/${id}/receive`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['purchases'] });
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['low-stock-alerts'] });
    },
  });

  const openCreate = () => {
    setSupplierId(suppliersData?.data[0]?.id ?? '');
    setInvoiceRef('');
    setPaymentStatus(PurchasePaymentStatus.UNPAID);
    setNotes('');
    setLines([{ productId: productsData?.data[0]?.id ?? '', quantity: '1', unitCostRupees: '' }]);
    setFormError('');
    setModalOpen(true);
  };

  const purchases = data?.data ?? [];
  const suppliers = suppliersData?.data ?? [];
  const products = productsData?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Draft purchases never affect inventory. Stock increases only when marked Received."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Draft Purchase
          </Button>
        }
      />

      <div className="mb-4">
        <NativeSelect
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="w-48"
        >
          <option value="">All Statuses</option>
          <option value={PurchaseStatus.DRAFT}>Draft</option>
          <option value={PurchaseStatus.RECEIVED}>Received</option>
          <option value={PurchaseStatus.CANCELLED}>Cancelled</option>
        </NativeSelect>
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading purchases...</div>
        ) : purchases.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No purchase orders yet"
              description="Create a draft purchase from a supplier, then click Receive when goods arrive."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  New Draft Purchase
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Invoice Ref</TableHead>
                  <TableHead className="text-right">Items</TableHead>
                  <TableHead className="text-right">Total Cost</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchases.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateIST(p.purchaseDate)}
                    </TableCell>
                    <TableCell className="font-medium">{p.supplierNameSnapshot}</TableCell>
                    <TableCell className="font-mono text-xs">{p.invoiceReference || '—'}</TableCell>
                    <TableCell className="text-right">{p.items.length}</TableCell>
                    <TableCell className="text-right font-medium">{formatINR(p.totalCostPaise)}</TableCell>
                    <TableCell>
                      <Badge variant={p.paymentStatus === 'PAID' ? 'success' : 'warning'}>
                        {p.paymentStatus}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          p.status === PurchaseStatus.RECEIVED
                            ? 'success'
                            : p.status === PurchaseStatus.DRAFT
                              ? 'neutral'
                              : 'destructive'
                        }
                      >
                        {p.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {p.status === PurchaseStatus.DRAFT ? (
                        <Button
                          size="sm"
                          disabled={receiveMutation.isPending}
                          onClick={() => receiveMutation.mutate(p.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Receive Stock
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {p.receivedAt ? `Received ${formatDateIST(p.receivedAt)}` : '—'}
                        </span>
                      )}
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

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Draft Purchase</DialogTitle>
            <DialogDescription>
              Stock is only added once you confirm goods received.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (!supplierId) return setFormError('Please select a supplier');
              if (lines.some((l) => !l.productId || Number(l.quantity) < 1 || !l.unitCostRupees)) {
                return setFormError('Fill out every product row with valid quantity and cost');
              }
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            {formError && <InlineAlert variant="error" message={formError} />}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Supplier" required>
                <NativeSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">Select supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField label="Supplier Invoice Ref">
                <Input value={invoiceRef} onChange={(e) => setInvoiceRef(e.target.value)} placeholder="SUP-2026-14" />
              </FormField>
              <FormField label="Payment Status">
                <NativeSelect
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PurchasePaymentStatus)}
                >
                  <option value={PurchasePaymentStatus.UNPAID}>Unpaid</option>
                  <option value={PurchasePaymentStatus.PARTIAL}>Partial</option>
                  <option value={PurchasePaymentStatus.PAID}>Paid</option>
                </NativeSelect>
              </FormField>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium">Products</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      { productId: products[0]?.id ?? '', quantity: '1', unitCostRupees: '' },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </Button>
              </div>
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <NativeSelect
                      value={line.productId}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, productId: e.target.value } : l)),
                        )
                      }
                    >
                      <option value="">Select product...</option>
                      {products.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.name} ({pr.sku})
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                        )
                      }
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Unit Cost ₹"
                      value={line.unitCostRupees}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, unitCostRupees: e.target.value } : l,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={lines.length === 1}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <FormField label="Notes">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                Create Draft
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
