import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, MessageCircle, Printer, XCircle } from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  SaleStatus,
  type PaymentRecord,
  type SaleRecord,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { downloadReceiptPdf } from '@/lib/pdf';
import { formatDateIST, formatINR } from '@/lib/utils';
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
import { Textarea } from '@/components/ui/input';
import { ErrorBanner, FormField, InlineAlert, Skeleton } from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface ReceiptPayload {
  shop: {
    shopName: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    taxLabel?: string;
    footerMessage?: string;
  };
  sale: SaleRecord;
  payments: PaymentRecord[];
  dateLabel: string;
  whatsappShare: { channel: string; url: string; message: string };
}

export function BillDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery<ReceiptPayload>({
    queryKey: ['bill-receipt', id],
    queryFn: () => api.get(`/billing/${id}/receipt`),
    enabled: !!id,
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.post(`/billing/${id}/cancel`, { reason: reason.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bill-receipt', id] });
      void qc.invalidateQueries({ queryKey: ['bills'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      setCancelOpen(false);
      setReason('');
    },
    onError: (err) => setCancelError((err as Error).message),
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (isError || !data) {
    return (
      <ErrorBanner
        message={(error as Error)?.message ?? 'Invoice not found'}
        onRetry={() => void refetch()}
      />
    );
  }

  const { shop, sale, payments, dateLabel, whatsappShare } = data;

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/owner/bills">
            <ArrowLeft className="h-4 w-4" />
            Back to Bills
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadReceiptPdf(shop, sale, dateLabel)}
          >
            <Download className="h-4 w-4" />
            PDF Receipt
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={whatsappShare.url} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4 text-success" />
              Share on WhatsApp
            </a>
          </Button>
          {sale.status === SaleStatus.COMPLETED && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setReason('');
                setCancelError('');
                setCancelOpen(true);
              }}
            >
              <XCircle className="h-4 w-4" />
              Cancel Invoice
            </Button>
          )}
        </div>
      </div>

      {/* Printable Invoice Card */}
      <Card className="print-receipt mx-auto max-w-2xl p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <h1 className="text-xl font-bold text-foreground">{shop.shopName}</h1>
            {shop.address && <p className="mt-0.5 text-xs text-muted-foreground">{shop.address}</p>}
            {shop.phone && <p className="text-xs text-muted-foreground">Phone: {shop.phone}</p>}
            {shop.gstin && <p className="text-xs text-muted-foreground">GSTIN: {shop.gstin}</p>}
          </div>
          <div className="text-right">
            <div className="font-mono text-sm font-bold text-foreground">{sale.invoiceNumber}</div>
            <div className="mt-0.5 text-xs text-muted-foreground">{dateLabel}</div>
            <div className="mt-2">
              <Badge variant={sale.status === SaleStatus.COMPLETED ? 'success' : 'destructive'}>
                {sale.status}
              </Badge>
            </div>
          </div>
        </div>

        <div className="grid gap-3 border-b border-border py-4 text-xs sm:grid-cols-2">
          <div>
            <div className="text-muted-foreground">Customer</div>
            <div className="font-medium text-foreground">
              {sale.customerSnapshot?.name ?? 'Walk-in Customer'}
            </div>
            {sale.customerSnapshot?.phone && (
              <div className="text-muted-foreground">{sale.customerSnapshot.phone}</div>
            )}
          </div>
          <div className="sm:text-right">
            <div className="text-muted-foreground">Served By</div>
            <div className="font-medium text-foreground">{sale.employeeSnapshot.name}</div>
            <div className="text-muted-foreground">Type: {sale.saleType}</div>
          </div>
        </div>

        <div className="py-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Disc</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sale.items.map((item, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <div className="font-medium">{item.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {item.itemType}
                      {item.taxRatePercent > 0 ? ` • ${item.taxRatePercent}% ${item.taxMode}` : ''}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">{item.quantity}</TableCell>
                  <TableCell className="text-right">{formatINR(item.unitPricePaise)}</TableCell>
                  <TableCell className="text-right">
                    {item.discountPaise > 0 ? formatINR(item.discountPaise) : '—'}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {formatINR(item.lineTotalPaise)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="ml-auto max-w-xs space-y-1.5 border-t border-border pt-4 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span>{formatINR(sale.subtotalPaise)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Discount</span>
            <span>− {formatINR(sale.discountPaise)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>{shop.taxLabel ?? 'Tax'}</span>
            <span>{formatINR(sale.taxPaise)}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-foreground">
            <span>Grand Total</span>
            <span>{formatINR(sale.grandTotalPaise)}</span>
          </div>
        </div>

        {sale.cancellation && (
          <div className="mt-5 rounded-md border border-red-200 bg-destructive-soft p-3 text-xs text-destructive">
            <strong>Cancelled on {formatDateIST(sale.cancellation.cancelledAt, true)}</strong> by{' '}
            {sale.cancellation.cancelledByName}. Reason: {sale.cancellation.reason}
          </div>
        )}

        <div className="mt-6 border-t border-border pt-4">
          <div className="mb-2 text-xs font-semibold text-foreground">Payment Ledger</div>
          <div className="space-y-1 text-xs">
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between text-muted-foreground">
                <span>
                  {p.type === 'REFUND' ? 'REFUND' : 'PAYMENT'} • {PAYMENT_METHOD_LABELS[p.method]}
                  {p.reference ? ` (${p.reference})` : ''}
                </span>
                <span className={p.type === 'REFUND' ? 'font-medium text-destructive' : 'font-medium text-foreground'}>
                  {p.type === 'REFUND' ? `− ${formatINR(p.amountPaise)}` : formatINR(p.amountPaise)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {shop.footerMessage && (
          <p className="mt-6 text-center text-xs text-muted-foreground">{shop.footerMessage}</p>
        )}
      </Card>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Invoice {sale.invoiceNumber}</DialogTitle>
            <DialogDescription>
              This preserves the invoice record, marks it CANCELLED, restores product stock via
              STOCK_RETURNED, and records refund ledger entries.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCancelError('');
              if (!reason.trim()) return setCancelError('Cancellation reason is required');
              cancelMutation.mutate();
            }}
            className="space-y-3"
          >
            {cancelError && <InlineAlert variant="error" message={cancelError} />}
            <FormField label="Reason for cancellation" required>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Duplicate bill or returned unopened item"
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>
                Keep Invoice
              </Button>
              <Button type="submit" variant="destructive" disabled={cancelMutation.isPending}>
                {cancelMutation.isPending ? 'Reversing...' : 'Confirm Cancellation'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
