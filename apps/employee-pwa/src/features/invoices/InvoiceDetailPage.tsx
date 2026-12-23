import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  MessageCircle,
  Printer,
  Share2,
} from 'lucide-react';
import { PAYMENT_METHOD_LABELS, SaleStatus } from '@barber-pos/shared';
import { billingApi } from '@/services/pos-api';
import { downloadReceiptPdf } from '@/lib/pdf';
import { shareReceipt } from '@/lib/share';
import { toast } from '@/stores/toast-store';
import { formatINR } from '@/lib/utils';
import { Badge, Button, Card, ErrorState, Skeleton } from '@/components/common/ui';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['receipt', id],
    queryFn: ({ signal }) => billingApi.receipt(id!, signal),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        message={(error as Error)?.message || 'Could not load invoice receipt.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const { shop, sale, payments, dateLabel, whatsappShare } = data;
  const isCompleted = sale.status === SaleStatus.COMPLETED;

  const handleShare = async () => {
    setSharing(true);
    try {
      const outcome = await shareReceipt({
        shop,
        sale,
        dateLabel,
        payments,
        whatsappUrl: whatsappShare.url,
        whatsappMessage: whatsappShare.message,
      });
      if (outcome === 'opened-whatsapp') {
        toast.info('Opened WhatsApp — please confirm sending the message.');
      } else if (outcome === 'downloaded') {
        toast.success('Receipt downloaded as PDF.');
      }
    } finally {
      setSharing(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadReceiptPdf(shop, sale, dateLabel, payments);
      toast.success('PDF receipt saved.');
    } catch (err) {
      toast.error((err as Error).message || 'Could not generate PDF');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link to="/history">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            History
          </Button>
        </Link>
        <Link to="/bill">
          <Button variant="copper" size="sm">
            New Bill
          </Button>
        </Link>
      </div>

      {/* Confirmation Banner */}
      {isCompleted && (
        <div className="no-print flex items-center gap-2.5 rounded-2xl border border-success/25 bg-success-soft px-4 py-3 text-xs font-medium text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Invoice {sale.invoiceNumber} saved and inventory updated.</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="no-print grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button variant="primary" size="sm" onClick={() => void handleShare()} disabled={sharing}>
          {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
          Share Receipt
        </Button>
        <a
          href={whatsappShare.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => toast.info('Opened WhatsApp — confirm send inside WhatsApp.')}
        >
          <Button variant="outline" size="sm" className="w-full text-success">
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </Button>
        </a>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleDownload()}
          disabled={downloading}
        >
          {downloading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          PDF Receipt
        </Button>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Print
        </Button>
      </div>

      {/* Authoritative Receipt Card */}
      <Card className="print-receipt bg-white p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-start gap-3">
            {shop.logoUrl && (
              <img
                src={shop.logoUrl}
                alt={shop.shopName}
                className="h-12 w-12 shrink-0 rounded-xl border border-line bg-white object-contain p-1"
              />
            )}
            <div>
              <h1 className="text-lg font-bold tracking-tight text-charcoal">{shop.shopName}</h1>
              {shop.address && <p className="mt-0.5 text-xs text-neutral-500">{shop.address}</p>}
              {(shop.phone || shop.email) && (
                <p className="text-xs text-neutral-500">
                  {[shop.phone, shop.email].filter(Boolean).join(' • ')}
                </p>
              )}
              {shop.gstin && (
                <p className="mt-0.5 font-mono text-[11px] text-neutral-500">
                  GSTIN: {shop.gstin}
                </p>
              )}
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-neutral-500">
              {shop.gstin || sale.taxPaise > 0 ? 'Tax Invoice' : 'Invoice'}
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-charcoal">
              {sale.invoiceNumber}
            </div>
            <div className="text-xs text-neutral-500">{dateLabel}</div>
            <div className="mt-1.5">
              <Badge variant={isCompleted ? 'success' : 'error'}>{sale.status}</Badge>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-b border-line py-4 text-xs">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Customer
            </div>
            <div className="mt-0.5 font-semibold text-charcoal">
              {sale.customerSnapshot?.name ?? 'Walk-in Customer'}
            </div>
            {sale.customerSnapshot?.phone && (
              <div className="text-neutral-500">{sale.customerSnapshot.phone}</div>
            )}
          </div>
          <div className="text-right">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Served By
            </div>
            <div className="mt-0.5 font-semibold text-charcoal">{sale.employeeSnapshot.name}</div>
            <div className="text-neutral-500">{sale.saleType}</div>
          </div>
        </div>

        {/* Items */}
        <div className="divide-y divide-line py-2">
          {sale.items.map((item, idx) => (
            <div key={idx} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <div className="font-semibold text-charcoal">{item.name}</div>
                <div className="text-xs text-neutral-500">
                  {item.quantity} × {formatINR(item.unitPricePaise)}
                  {item.discountPaise > 0 && ` • Disc ${formatINR(item.discountPaise)}`}
                  {item.taxRatePercent > 0 && ` • ${item.taxRatePercent}% ${item.taxMode}`}
                </div>
              </div>
              <div className="shrink-0 font-semibold tabular-nums text-charcoal">
                {formatINR(item.lineTotalPaise)}
              </div>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div className="space-y-1.5 border-t border-line pt-4 text-sm">
          <div className="flex justify-between text-xs text-neutral-600">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatINR(sale.subtotalPaise)}</span>
          </div>
          {sale.discountPaise > 0 && (
            <div className="flex justify-between text-xs text-success">
              <span>Discount</span>
              <span className="tabular-nums">− {formatINR(sale.discountPaise)}</span>
            </div>
          )}
          {(sale.taxPaise > 0 || Boolean(shop.gstin)) && (
            <div className="flex justify-between text-xs text-neutral-600">
              <span>{shop.taxLabel ?? 'Tax'}</span>
              <span className="tabular-nums">{formatINR(sale.taxPaise)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-line pt-2.5 text-base font-bold text-charcoal">
            <span>Grand Total</span>
            <span className="tabular-nums">{formatINR(sale.grandTotalPaise)}</span>
          </div>
        </div>

        {/* Payments */}
        <div className="mt-5 border-t border-line pt-4">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            Payment Details
          </div>
          <div className="space-y-1 text-xs">
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between">
                <span className="text-neutral-600">
                  {p.type === 'REFUND' ? 'Refund' : 'Payment'} • {PAYMENT_METHOD_LABELS[p.method]}
                  {p.reference ? ` (${p.reference})` : ''}
                </span>
                <span
                  className={
                    p.type === 'REFUND'
                      ? 'font-semibold tabular-nums text-error'
                      : 'font-semibold tabular-nums text-charcoal'
                  }
                >
                  {p.type === 'REFUND' ? `− ${formatINR(p.amountPaise)}` : formatINR(p.amountPaise)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {shop.footerMessage && (
          <p className="mt-6 border-t border-line pt-4 text-center text-xs text-neutral-500">
            {shop.footerMessage}
          </p>
        )}
      </Card>
    </div>
  );
}
