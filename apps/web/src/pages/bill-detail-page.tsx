import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, ImagePlus, MessageCircle, Printer, XCircle } from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  SaleStatus,
  SaleType,
  type PaymentRecord,
  type SaleRecord,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { downloadReceiptPdf } from '@/lib/pdf';
import { cn, formatDateIST, formatINR } from '@/lib/utils';
import { Button } from '@/components/ui/button';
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

interface ReceiptPayload {
  shop: {
    shopName: string;
    logoUrl?: string;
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

function formatSaleType(type: SaleType): string {
  switch (type) {
    case SaleType.SERVICE:
      return 'Service';
    case SaleType.PRODUCT:
      return 'Retail Product';
    case SaleType.MIXED:
      return 'Service & Product';
    default:
      return type;
  }
}

export function BillDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [logoError, setLogoError] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery<ReceiptPayload>({
    queryKey: ['bill-receipt', id],
    queryFn: () => api.get(`/billing/${id}/receipt`),
    enabled: !!id,
  });

  const { data: shopSettings } = useQuery<{ shopName: string; logoUrl?: string }>({
    queryKey: ['shop-settings'],
    queryFn: () => api.get<{ shopName: string; logoUrl?: string }>('/settings'),
  });

  const resolvedLogoUrl = data?.shop.logoUrl || shopSettings?.logoUrl;

  useEffect(() => {
    setLogoError(false);
  }, [resolvedLogoUrl]);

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
  const resolvedShop = {
    ...shop,
    logoUrl: shop.logoUrl || shopSettings?.logoUrl,
  };
  const isCompleted = sale.status === SaleStatus.COMPLETED;
  const isTaxInvoice = Boolean(resolvedShop.gstin || sale.taxPaise > 0);
  const showTaxRow = sale.taxPaise > 0 || Boolean(resolvedShop.gstin);
  const contactParts = [resolvedShop.phone, resolvedShop.email].filter(Boolean) as string[];
  const methodList = Array.from(
    new Set(sale.paymentSummary.map((p) => PAYMENT_METHOD_LABELS[p.method])),
  ).join(', ');
  const shopInitial = resolvedShop.shopName?.trim()?.charAt(0)?.toUpperCase() || 'S';

  return (
    <div>
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print mx-auto mb-5 flex max-w-[740px] flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/owner/bills">
            <ArrowLeft className="h-4 w-4" />
            Back to Bills
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {!resolvedShop.logoUrl && (
            <Button asChild variant="outline" size="sm">
              <Link to="/owner/settings">
                <ImagePlus className="h-4 w-4" />
                Set Shop Logo
              </Link>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void downloadReceiptPdf(resolvedShop, sale, dateLabel, payments)}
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
          {isCompleted && (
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

      {/* Minimalist Pure-White Professional Invoice Sheet */}
      <article className="print-receipt mx-auto max-w-[740px] rounded-2xl border border-[#e5e5e5] bg-white p-7 text-[#030712] shadow-[0_1px_3px_rgba(3,7,18,0.04),0_16px_40px_-20px_rgba(3,7,18,0.10)] sm:p-11">
        {/* Header: Shop Identity (left) + Invoice Metadata (right) */}
        <header className="flex flex-col justify-between gap-6 border-b border-[#ececec] pb-7 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            {resolvedShop.logoUrl && !logoError ? (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#ececec] bg-white p-1">
                <img
                  src={resolvedShop.logoUrl}
                  alt={resolvedShop.shopName}
                  onError={() => setLogoError(true)}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#030712] text-lg font-semibold tracking-tight text-white">
                {shopInitial}
              </div>
            )}

            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-[-0.025em] text-[#030712]">
                {resolvedShop.shopName}
              </h1>
              {resolvedShop.address && (
                <p className="mt-1 max-w-xs whitespace-pre-line text-xs leading-relaxed text-[#52525b]">
                  {resolvedShop.address}
                </p>
              )}
              {contactParts.length > 0 && (
                <p className="mt-0.5 text-xs leading-relaxed text-[#52525b]">
                  {contactParts.join('  •  ')}
                </p>
              )}
              {resolvedShop.gstin && (
                <p className="mt-1 font-mono text-[11px] tracking-wide text-[#71717a]">
                  GSTIN: {resolvedShop.gstin}
                </p>
              )}
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#71717a]">
              {isTaxInvoice ? 'Tax Invoice' : 'Invoice'}
            </div>
            <div className="mt-1 font-mono text-base font-semibold tracking-tight text-[#030712]">
              {sale.invoiceNumber}
            </div>
            <div className="mt-0.5 text-xs text-[#71717a]">{dateLabel}</div>
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isCompleted ? 'bg-emerald-600' : 'bg-red-600',
                )}
              />
              <span className={isCompleted ? 'text-emerald-700' : 'text-red-700'}>
                {sale.status}
              </span>
            </div>
          </div>
        </header>

        {/* 3-Column Metadata Strip */}
        <section className="grid gap-5 border-b border-[#ececec] py-5 text-xs sm:grid-cols-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">
              Billed To
            </div>
            <div className="mt-1 text-sm font-medium text-[#030712]">
              {sale.customerSnapshot?.name ?? 'Walk-in Customer'}
            </div>
            {sale.customerSnapshot?.phone && (
              <div className="mt-0.5 text-xs text-[#71717a]">{sale.customerSnapshot.phone}</div>
            )}
          </div>

          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">
              Served By
            </div>
            <div className="mt-1 text-sm font-medium text-[#030712]">
              {sale.employeeSnapshot.name}
            </div>
            <div className="mt-0.5 text-xs text-[#71717a]">{formatSaleType(sale.saleType)}</div>
          </div>

          <div className="sm:text-right">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">
              Payment
            </div>
            <div className="mt-1 text-sm font-medium text-[#030712]">
              {methodList || PAYMENT_METHOD_LABELS[sale.primaryPaymentMethod]}
            </div>
            <div className="mt-0.5 text-xs text-[#71717a]">
              {isCompleted ? 'Paid in full' : 'Reversed / Refunded'}
            </div>
          </div>
        </section>

        {/* Minimalist Line-Items Table */}
        <section className="pt-6">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#030712]/15 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">
                  <th className="pb-3 pr-4">Description</th>
                  <th className="pb-3 px-3 text-right">Qty</th>
                  <th className="pb-3 px-3 text-right">Rate</th>
                  <th className="pb-3 px-3 text-right">Disc</th>
                  <th className="pb-3 pl-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f1f1] text-sm">
                {sale.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-3.5 pr-4 align-top">
                      <div className="font-medium text-[#030712]">{item.name}</div>
                      <div className="mt-0.5 text-[11px] text-[#71717a]">
                        {item.itemType}
                        {item.sku ? ` • ${item.sku}` : ''}
                        {item.taxRatePercent > 0
                          ? ` • ${item.taxRatePercent}% ${item.taxMode}`
                          : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-right align-top tabular-nums text-[#52525b]">
                      {item.quantity}
                    </td>
                    <td className="py-3.5 px-3 text-right align-top tabular-nums text-[#52525b]">
                      {formatINR(item.unitPricePaise)}
                    </td>
                    <td className="py-3.5 px-3 text-right align-top tabular-nums text-[#71717a]">
                      {item.discountPaise > 0 ? `− ${formatINR(item.discountPaise)}` : '—'}
                    </td>
                    <td className="py-3.5 pl-3 text-right align-top font-medium tabular-nums text-[#030712]">
                      {formatINR(item.lineTotalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom 2-Column Summary: Payment Ledger (left) + Totals (right) */}
        <section className="mt-4 grid gap-8 border-t border-[#ececec] pt-6 sm:grid-cols-2">
          <div className="space-y-4">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">
                Payment Ledger
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3">
                    <span className="text-[#52525b]">
                      {p.type === 'REFUND' ? 'Refund' : 'Payment'} •{' '}
                      {PAYMENT_METHOD_LABELS[p.method]}
                      {p.reference ? ` (${p.reference})` : ''}
                    </span>
                    <span
                      className={cn(
                        'font-medium tabular-nums',
                        p.type === 'REFUND' ? 'text-red-700' : 'text-[#030712]',
                      )}
                    >
                      {p.type === 'REFUND'
                        ? `− ${formatINR(p.amountPaise)}`
                        : formatINR(p.amountPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {sale.notes && (
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">
                  Notes
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#52525b]">{sale.notes}</p>
              </div>
            )}
          </div>

          <div className="sm:pl-6">
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#52525b]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(sale.subtotalPaise)}</span>
              </div>
              {sale.discountPaise > 0 && (
                <div className="flex items-center justify-between text-[#52525b]">
                  <span>Discount</span>
                  <span className="tabular-nums">− {formatINR(sale.discountPaise)}</span>
                </div>
              )}
              {showTaxRow && (
                <div className="flex items-center justify-between text-[#52525b]">
                  <span>{shop.taxLabel ?? 'Tax'}</span>
                  <span className="tabular-nums">{formatINR(sale.taxPaise)}</span>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-baseline justify-between border-t border-[#030712]/15 pt-3">
              <span className="text-sm font-semibold text-[#030712]">Total Amount</span>
              <span className="text-lg font-semibold tracking-tight tabular-nums text-[#030712]">
                {formatINR(sale.grandTotalPaise)}
              </span>
            </div>

            {isCompleted && methodList && (
              <p className="mt-1.5 text-right text-[11px] text-[#71717a]">
                Paid via {methodList}
              </p>
            )}
          </div>
        </section>

        {/* Cancellation Notice */}
        {sale.cancellation && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50/60 px-4 py-3 text-xs text-red-800">
            <strong className="font-semibold">
              Cancelled on {formatDateIST(sale.cancellation.cancelledAt, true)}
            </strong>{' '}
            by {sale.cancellation.cancelledByName}. Reason: {sale.cancellation.reason}
          </div>
        )}

        {/* Footer */}
        <footer className="mt-8 border-t border-[#ececec] pt-5 text-center">
          {shop.footerMessage && (
            <p className="text-xs font-medium text-[#52525b]">{shop.footerMessage}</p>
          )}
          <p className="mt-1 text-[10px] tracking-wide text-[#a1a1aa]">
            Computer-generated invoice • Currency: INR (₹)
          </p>
        </footer>
      </article>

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
