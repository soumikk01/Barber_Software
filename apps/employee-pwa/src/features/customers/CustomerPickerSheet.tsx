import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Search, UserPlus, UserRound } from 'lucide-react';
import { Permission } from '@barber-pos/shared';
import { customersApi } from '@/services/pos-api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { useDebounce } from '@/hooks/use-debounce';
import { toast } from '@/stores/toast-store';
import { formatDateIST, formatINR } from '@/lib/utils';
import { BottomSheet } from '@/components/common/BottomSheet';
import { Button, Input, Label } from '@/components/common/ui';

interface CustomerPickerSheetProps {
  open: boolean;
  onClose: () => void;
}

export function CustomerPickerSheet({ open, onClose }: CustomerPickerSheetProps) {
  const qc = useQueryClient();
  const canView = useAuthStore((s) => s.hasPermission(Permission.VIEW_CUSTOMERS));
  const canManage = useAuthStore((s) => s.hasPermission(Permission.MANAGE_CUSTOMERS));

  const customer = useCartStore((s) => s.customer);
  const walkInName = useCartStore((s) => s.walkInName);
  const setCustomer = useCartStore((s) => s.setCustomer);
  const setWalkInName = useCartStore((s) => s.setWalkInName);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [formError, setFormError] = useState('');
  const [historyId, setHistoryId] = useState<string | null>(null);

  const { data: customerPage, isLoading } = useQuery({
    queryKey: ['customers', debouncedSearch],
    queryFn: ({ signal }) => customersApi.list({ search: debouncedSearch || undefined }, signal),
    enabled: open && canView,
  });

  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: ['customer-history', historyId],
    queryFn: ({ signal }) => customersApi.history(historyId!, signal),
    enabled: open && canView && Boolean(historyId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      customersApi.create({
        name: newName.trim(),
        phone: newPhone.trim() || undefined,
        email: newEmail.trim() || undefined,
      }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['customers'] });
      setCustomer({ id: created.id, name: created.name, phone: created.phone });
      toast.success(`Selected ${created.name}`);
      setShowAddForm(false);
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      onClose();
    },
    onError: (err) => setFormError((err as Error).message),
  });

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Select Customer"
      subtitle="Optional — continue as walk-in or search by phone number"
    >
      <div className="space-y-4">
        {/* Walk-in Option */}
        <div className="rounded-2xl border border-line bg-canvas p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-charcoal">
              <UserRound className="h-4 w-4 text-copper" />
              <span>Walk-in Customer</span>
            </div>
            <Button
              variant={!customer ? 'primary' : 'outline'}
              size="sm"
              onClick={() => {
                setCustomer(null);
                onClose();
              }}
            >
              {!customer ? <Check className="h-3.5 w-3.5" /> : null}
              Use Walk-in
            </Button>
          </div>
          <div className="mt-2.5">
            <Input
              value={walkInName}
              onChange={(e) => setWalkInName(e.target.value)}
              placeholder="Optional walk-in name for receipt…"
            />
          </div>
        </div>

        {/* Registered Customer Search */}
        {canView && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search phone or name…"
                  className="pl-9"
                />
              </div>
              {canManage && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setFormError('');
                    setShowAddForm((prev) => !prev);
                  }}
                >
                  <UserPlus className="h-4 w-4" />
                  New
                </Button>
              )}
            </div>

            {showAddForm && canManage && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setFormError('');
                  if (!newName.trim()) {
                    setFormError('Customer name is required.');
                    return;
                  }
                  createMutation.mutate();
                }}
                className="space-y-2.5 rounded-2xl border border-copper/30 bg-copper-soft/50 p-3.5"
              >
                {formError && <p className="text-xs font-medium text-error">{formError}</p>}
                <div>
                  <Label htmlFor="cust-name" required>
                    Customer Name
                  </Label>
                  <Input
                    id="cust-name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Arjun Verma"
                  />
                </div>
                <div>
                  <Label htmlFor="cust-phone">Phone (optional)</Label>
                  <Input
                    id="cust-phone"
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <Label htmlFor="cust-email">Email (optional)</Label>
                  <Input
                    id="cust-email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <Button type="submit" variant="copper" className="w-full" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Saving…' : 'Save & Select Customer'}
                </Button>
              </form>
            )}

            {isLoading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-copper" />
              </div>
            ) : (
              <div className="space-y-2">
                {(customerPage?.data ?? []).map((c) => {
                  const selected = customer?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-line bg-white p-3 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-charcoal">
                            {c.name}
                          </div>
                          <div className="text-xs text-neutral-500">
                            {c.phone ?? 'No phone'} • {c.totalVisits} visits •{' '}
                            {formatINR(c.totalSpentPaise, false)}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setHistoryId(historyId === c.id ? null : c.id)}
                          >
                            History
                          </Button>
                          <Button
                            variant={selected ? 'primary' : 'outline'}
                            size="sm"
                            onClick={() => {
                              setCustomer({ id: c.id, name: c.name, phone: c.phone });
                              onClose();
                            }}
                          >
                            {selected ? 'Selected' : 'Select'}
                          </Button>
                        </div>
                      </div>

                      {historyId === c.id && (
                        <div className="mt-2.5 border-t border-line pt-2 text-xs text-neutral-600">
                          {historyLoading ? (
                            <p>Loading purchase history…</p>
                          ) : historyData && historyData.bills.length > 0 ? (
                            <div className="space-y-1">
                              {historyData.bills.slice(0, 4).map((bill) => (
                                <div key={bill.id} className="flex justify-between">
                                  <span>
                                    {bill.invoiceNumber} • {formatDateIST(bill.createdAt)}
                                  </span>
                                  <span className="font-semibold text-charcoal">
                                    {formatINR(bill.grandTotalPaise)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p>No previous bills recorded yet.</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {customerPage && customerPage.data.length === 0 && (
                  <p className="py-4 text-center text-xs text-neutral-500">
                    No matching customers found. Continue as walk-in or add a new customer.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
