import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Smartphone,
  Split,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  PaymentMethod,
  Permission,
  SaleItemType,
  type SaleRecord,
  type ShopSettings,
} from '@barber-pos/shared';
import { billingApi } from '@/services/pos-api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { toast } from '@/stores/toast-store';
import { cn, formatINR, parseRupeesToPaise } from '@/lib/utils';
import { BottomSheet } from '@/components/common/BottomSheet';
import { Button, Input, Label } from '@/components/common/ui';

type CheckoutMode = 'CASH' | 'UPI' | 'CARD' | 'SPLIT';

interface SplitRow {
  id: string;
  method: PaymentMethod;
  amount: string;
  reference: string;
}

interface CartCheckoutContentProps {
  settings?: ShopSettings;
  onSuccess: (sale: SaleRecord) => void;
}

export function CartCheckoutContent({ settings, onSuccess }: CartCheckoutContentProps) {
  const qc = useQueryClient();
  const isOnline = useOnlineStatus();
  const canApplyDiscounts = useAuthStore((s) => s.hasPermission(Permission.APPLY_DISCOUNTS));

  const items = useCartStore((s) => s.items);
  const customer = useCartStore((s) => s.customer);
  const walkInName = useCartStore((s) => s.walkInName);
  const notes = useCartStore((s) => s.notes);
  const setNotes = useCartStore((s) => s.setNotes);
  const incrementItem = useCartStore((s) => s.incrementItem);
  const decrementItem = useCartStore((s) => s.decrementItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const setItemDiscountPaise = useCartStore((s) => s.setItemDiscountPaise);
  const ensureIdempotencyKey = useCartStore((s) => s.ensureIdempotencyKey);
  const clearCart = useCartStore((s) => s.clearCart);
  const getEstimatedTotals = useCartStore((s) => s.getEstimatedTotals);

  const [mode, setMode] = useState<CheckoutMode>('CASH');
  const [reference, setReference] = useState('');
  const [splitRows, setSplitRows] = useState<SplitRow[]>([
    { id: 'sp-1', method: PaymentMethod.CASH, amount: '', reference: '' },
    { id: 'sp-2', method: PaymentMethod.UPI, amount: '', reference: '' },
  ]);
  const [checkoutError, setCheckoutError] = useState('');

  const totals = useMemo(
    () => getEstimatedTotals(settings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, settings],
  );

  const discountsAllowed = Boolean(settings?.discounts.enabled && canApplyDiscounts);
  const maxDiscPct = settings?.discounts.maxEmployeeDiscountPercent ?? 10;

  useEffect(() => {
    if (mode === 'SPLIT' && splitRows.length === 2 && !splitRows[0].amount && !splitRows[1].amount) {
      const half = Math.floor(totals.grandTotalPaise / 2);
      const rest = totals.grandTotalPaise - half;
      setSplitRows([
        { id: 'sp-1', method: PaymentMethod.CASH, amount: (half / 100).toFixed(2), reference: '' },
        { id: 'sp-2', method: PaymentMethod.UPI, amount: (rest / 100).toFixed(2), reference: '' },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const splitSumPaise = splitRows.reduce((sum, r) => sum + parseRupeesToPaise(r.amount), 0);
  const splitRemainingPaise = totals.grandTotalPaise - splitSumPaise;

  const checkoutMutation = useMutation({
    mutationFn: () => {
      const idempotencyKey = ensureIdempotencyKey();
      const payments =
        mode === 'SPLIT'
          ? splitRows
              .map((r) => ({
                method: r.method,
                amountPaise: parseRupeesToPaise(r.amount),
                reference: r.reference.trim() || undefined,
              }))
              .filter((p) => p.amountPaise > 0)
          : [
              {
                method: mode as PaymentMethod,
                amountPaise: totals.grandTotalPaise,
                reference: reference.trim() || undefined,
              },
            ];

      return billingApi.createSale({
        idempotencyKey,
        customerId: customer?.id,
        walkInCustomerName: !customer && walkInName.trim() ? walkInName.trim() : undefined,
        items: items.map((i) => ({
          itemType: i.itemType,
          itemId: i.itemId,
          quantity: i.quantity,
          discountPaise: i.discountPaise || 0,
        })),
        payments,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: (sale) => {
      clearCart();
      void qc.invalidateQueries({ queryKey: ['my-dashboard'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['sales-history'] });
      toast.success(`Invoice ${sale.invoiceNumber} created!`);
      onSuccess(sale);
    },
    onError: (err) => {
      setCheckoutError((err as Error).message || 'Checkout failed. Please retry.');
    },
  });

  const handleConfirm = () => {
    setCheckoutError('');
    if (!isOnline) {
      setCheckoutError('You are offline. Reconnect before confirming payment.');
      return;
    }
    if (items.length === 0) {
      setCheckoutError('Add at least one service or product to the bill.');
      return;
    }
    if (mode === 'SPLIT') {
      const nonZero = splitRows.filter((r) => parseRupeesToPaise(r.amount) > 0);
      if (nonZero.length < 1) {
        setCheckoutError('Enter split payment amounts.');
        return;
      }
      if (Math.abs(splitRemainingPaise) > 0) {
        setCheckoutError(
          `Split payments must match total (${formatINR(totals.grandTotalPaise)}). Difference: ${formatINR(Math.abs(splitRemainingPaise))}.`,
        );
        return;
      }
    }
    checkoutMutation.mutate();
  };

  if (items.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-neutral-500">
        Your bill is empty. Tap services, products, or scan a barcode to add items.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Cart Line Items */}
      <div className="space-y-2.5">
        {items.map((item) => {
          const lineGross = item.unitPricePaise * item.quantity;
          const lineMaxDisc = discountsAllowed
            ? Math.floor((lineGross * maxDiscPct) / 100)
            : 0;
          return (
            <div key={item.key} className="rounded-2xl border border-line bg-canvas p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-charcoal">{item.name}</div>
                  <div className="text-[11px] text-neutral-500">
                    {item.itemType === SaleItemType.SERVICE ? 'Service' : 'Product'} •{' '}
                    {formatINR(item.unitPricePaise)} each
                    {item.maxStock !== undefined && ` • ${item.maxStock} in stock`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.key)}
                  aria-label={`Remove ${item.name}`}
                  className="rounded-lg p-1.5 text-neutral-400 hover:bg-error-soft hover:text-error"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-white p-0.5">
                  <button
                    type="button"
                    aria-label={`Decrease quantity of ${item.name}`}
                    onClick={() => decrementItem(item.key)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-charcoal hover:bg-canvas"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[28px] text-center text-sm font-semibold tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase quantity of ${item.name}`}
                    onClick={() => {
                      const res = incrementItem(item.key);
                      if (!res.updated && res.reason) toast.warning(res.reason);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-charcoal hover:bg-canvas"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="text-right">
                  {item.discountPaise > 0 && (
                    <div className="text-[11px] text-success">
                      − {formatINR(item.discountPaise)} disc
                    </div>
                  )}
                  <div className="text-sm font-bold tabular-nums text-charcoal">
                    {formatINR(lineGross - item.discountPaise)}
                  </div>
                </div>
              </div>

              {discountsAllowed && (
                <div className="mt-2.5 flex items-center gap-2 border-t border-line pt-2">
                  <span className="text-[11px] text-neutral-500">
                    Discount (max {maxDiscPct}% = {formatINR(lineMaxDisc)}):
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    aria-label={`Discount in rupees for ${item.name}`}
                    value={item.discountPaise ? item.discountPaise / 100 : ''}
                    onChange={(e) => {
                      const paise = parseRupeesToPaise(e.target.value);
                      setItemDiscountPaise(item.key, Math.min(paise, lineMaxDisc));
                    }}
                    placeholder="₹0"
                    className="ml-auto h-8 w-24 rounded-lg border border-line bg-white px-2 text-right text-xs tabular-nums focus:border-copper focus:outline-none"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Estimated Totals (Server recalculates authoritatively) */}
      <div className="space-y-1.5 rounded-2xl border border-line bg-white p-3.5 text-sm">
        <div className="flex justify-between text-xs text-neutral-600">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatINR(totals.subtotalPaise)}</span>
        </div>
        {totals.discountPaise > 0 && (
          <div className="flex justify-between text-xs text-success">
            <span>Discount</span>
            <span className="tabular-nums">− {formatINR(totals.discountPaise)}</span>
          </div>
        )}
        {settings?.tax.enabled && (
          <div className="flex justify-between text-xs text-neutral-600">
            <span>Est. {settings.tax.label}</span>
            <span className="tabular-nums">{formatINR(totals.taxPaise)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <span className="font-semibold text-charcoal">Total Payable</span>
          <span className="text-lg font-bold tabular-nums text-charcoal">
            {formatINR(totals.grandTotalPaise)}
          </span>
        </div>
        <p className="text-[10px] text-neutral-400">
          Final prices, taxes, and stock are verified on the server upon checkout.
        </p>
      </div>

      {/* Payment Method Selector */}
      <div>
        <Label>Payment Method</Label>
        <div className="grid grid-cols-4 gap-2">
          {[
            { id: 'CASH' as const, label: 'Cash', icon: Banknote },
            { id: 'UPI' as const, label: 'UPI', icon: Smartphone },
            { id: 'CARD' as const, label: 'Card', icon: CreditCard },
            { id: 'SPLIT' as const, label: 'Split', icon: Split },
          ].map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCheckoutError('');
                  setMode(m.id);
                }}
                className={cn(
                  'flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors',
                  active
                    ? 'border-charcoal bg-charcoal text-white'
                    : 'border-line bg-white text-neutral-600 hover:border-copper',
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {mode !== 'SPLIT' && (mode === 'UPI' || mode === 'CARD') && (
        <div>
          <Label htmlFor="pay-ref">Reference / Transaction ID (optional)</Label>
          <Input
            id="pay-ref"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={mode === 'UPI' ? 'UPI ref number' : 'Last 4 digits / auth code'}
          />
        </div>
      )}

      {mode === 'SPLIT' && (
        <div className="space-y-2.5 rounded-2xl border border-line bg-canvas p-3">
          {splitRows.map((row, idx) => (
            <div key={row.id} className="flex items-center gap-2">
              <select
                value={row.method}
                aria-label={`Split payment ${idx + 1} method`}
                onChange={(e) =>
                  setSplitRows((prev) =>
                    prev.map((r) =>
                      r.id === row.id ? { ...r, method: e.target.value as PaymentMethod } : r,
                    ),
                  )
                }
                className="h-10 rounded-xl border border-line bg-white px-2.5 text-xs font-medium"
              >
                {Object.values(PaymentMethod).map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min="0"
                step="0.01"
                aria-label={`Split payment ${idx + 1} amount`}
                value={row.amount}
                onChange={(e) =>
                  setSplitRows((prev) =>
                    prev.map((r) => (r.id === row.id ? { ...r, amount: e.target.value } : r)),
                  )
                }
                placeholder="₹ Amount"
                className="min-h-[40px] flex-1 text-right tabular-nums"
              />
              {splitRows.length > 2 && (
                <button
                  type="button"
                  onClick={() => setSplitRows((prev) => prev.filter((r) => r.id !== row.id))}
                  aria-label="Remove split row"
                  className="rounded-lg p-2 text-neutral-400 hover:text-error"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={() =>
                setSplitRows((prev) => [
                  ...prev,
                  { id: `sp-${Date.now()}`, method: PaymentMethod.CARD, amount: '', reference: '' },
                ])
              }
              className="font-semibold text-copper hover:underline"
            >
              + Add method
            </button>
            <span
              className={
                splitRemainingPaise === 0 ? 'font-semibold text-success' : 'font-semibold text-error'
              }
            >
              {splitRemainingPaise === 0
                ? 'Balanced'
                : `Remaining: ${formatINR(splitRemainingPaise)}`}
            </span>
          </div>
        </div>
      )}

      <div>
        <Label htmlFor="bill-notes">Notes (optional)</Label>
        <Input
          id="bill-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note on invoice…"
        />
      </div>

      {checkoutError && (
        <div
          role="alert"
          className="rounded-xl border border-error/25 bg-error-soft px-3.5 py-2.5 text-xs font-medium text-error"
        >
          {checkoutError}
        </div>
      )}

      <Button
        variant="copper"
        size="lg"
        className="w-full"
        disabled={!isOnline || checkoutMutation.isPending || items.length === 0}
        onClick={handleConfirm}
      >
        {!isOnline ? (
          <>
            <WifiOff className="h-4 w-4" />
            Offline — Checkout Disabled
          </>
        ) : checkoutMutation.isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Processing Payment…
          </>
        ) : (
          <>Confirm Payment • {formatINR(totals.grandTotalPaise)}</>
        )}
      </Button>
    </div>
  );
}

export function CartCheckoutSheet({
  open,
  onClose,
  settings,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  settings?: ShopSettings;
  onSuccess: (sale: SaleRecord) => void;
}) {
  const count = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Current Bill (${count})`}
      subtitle="Review items, apply allowed discounts & confirm payment"
    >
      <CartCheckoutContent settings={settings} onSuccess={onSuccess} />
    </BottomSheet>
  );
}
