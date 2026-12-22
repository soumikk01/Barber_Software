import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import {
  ALL_PERMISSIONS,
  PERMISSION_LABELS,
  Permission,
  TaxPricingMode,
  type ShopSettings,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import {
  ErrorBanner,
  FormField,
  InlineAlert,
  PageHeader,
  Skeleton,
} from '@/components/ui/common';

type SettingsTab = 'shop' | 'invoice' | 'tax' | 'business';

export function SettingsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<SettingsTab>('shop');
  const [form, setForm] = useState<ShopSettings | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery<ShopSettings>({
    queryKey: ['shop-settings'],
    queryFn: () => api.get<ShopSettings>('/settings'),
  });

  useEffect(() => {
    if (data && !form) {
      setForm(data);
    }
  }, [data, form]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!form) throw new Error('Settings not loaded');
      return api.patch<ShopSettings>('/settings', {
        shopName: form.shopName,
        logoUrl: form.logoUrl,
        phone: form.phone,
        email: form.email,
        address: form.address,
        gstin: form.gstin,
        invoice: form.invoice,
        tax: form.tax,
        discounts: form.discounts,
        business: form.business,
        defaultEmployeePermissions: form.defaultEmployeePermissions,
      });
    },
    onSuccess: (updated) => {
      setForm(updated);
      void qc.invalidateQueries({ queryKey: ['shop-settings'] });
      setStatusMsg({ type: 'success', text: 'Shop settings saved successfully.' });
    },
    onError: (err) => setStatusMsg({ type: 'error', text: (err as Error).message }),
  });

  const toggleDefaultPerm = (perm: Permission) => {
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.defaultEmployeePermissions.includes(perm);
      return {
        ...prev,
        defaultEmployeePermissions: exists
          ? prev.defaultEmployeePermissions.filter((p) => p !== perm)
          : [...prev.defaultEmployeePermissions, perm],
      };
    });
  };

  if (isLoading || (!form && !isError)) return <Skeleton className="h-96" />;
  if (isError || !form) {
    return (
      <ErrorBanner
        message={(error as Error)?.message ?? 'Failed to load settings'}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Shop Settings"
        description="Configure shop details, Indian financial-year invoices, tax mode, and business policies."
        actions={
          <Button
            onClick={() => {
              setStatusMsg(null);
              saveMutation.mutate();
            }}
            disabled={saveMutation.isPending}
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
          </Button>
        }
      />

      {statusMsg && (
        <div className="mb-4">
          <InlineAlert variant={statusMsg.type} message={statusMsg.text} />
        </div>
      )}

      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'shop' as const, label: 'Shop Info' },
          { id: 'invoice' as const, label: 'Invoice Settings' },
          { id: 'tax' as const, label: 'Tax & Discounts' },
          { id: 'business' as const, label: 'Business Rules & Permissions' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium',
              tab === t.id
                ? 'border-sidebar bg-sidebar text-white'
                : 'border-border bg-surface text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'shop' && (
        <Card>
          <CardHeader>
            <CardTitle>Shop Information</CardTitle>
            <CardDescription>Displayed on printed invoices, PDF receipts, and WhatsApp shares.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 max-w-2xl">
            <FormField label="Shop Name" required>
              <Input
                value={form.shopName}
                onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Phone">
                <Input
                  value={form.phone ?? ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </FormField>
              <FormField label="Email">
                <Input
                  type="email"
                  value={form.email ?? ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </FormField>
            </div>
            <FormField label="Address">
              <Textarea
                value={form.address ?? ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="GSTIN (optional)">
                <Input
                  value={form.gstin ?? ''}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                />
              </FormField>
              <FormField label="Logo URL (optional)">
                <Input
                  value={form.logoUrl ?? ''}
                  onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Currency">
                <Input value="INR (₹)" disabled />
              </FormField>
              <FormField label="Business Timezone">
                <Input value="Asia/Kolkata (IST)" disabled />
              </FormField>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'invoice' && (
        <Card>
          <CardHeader>
            <CardTitle>Invoice Configuration</CardTitle>
            <CardDescription>Format example: INV-2026-27-00001 (Indian April–March financial year).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 max-w-2xl">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Invoice Prefix" required>
                <Input
                  value={form.invoice.prefix}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      invoice: { ...form.invoice, prefix: e.target.value.toUpperCase() },
                    })
                  }
                />
              </FormField>
              <FormField label="Financial Year" required>
                <Input
                  value={form.invoice.financialYear}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      invoice: { ...form.invoice, financialYear: e.target.value },
                    })
                  }
                />
              </FormField>
              <FormField label="Starting Number" required>
                <Input
                  type="number"
                  min="1"
                  value={form.invoice.startingNumber}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      invoice: {
                        ...form.invoice,
                        startingNumber: Math.max(1, Number(e.target.value) || 1),
                      },
                    })
                  }
                />
              </FormField>
            </div>
            <FormField label="Invoice Footer Message">
              <Textarea
                value={form.invoice.footerMessage}
                onChange={(e) =>
                  setForm({
                    ...form,
                    invoice: { ...form.invoice, footerMessage: e.target.value },
                  })
                }
              />
            </FormField>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.invoice.showGstin}
                onChange={(e) =>
                  setForm({
                    ...form,
                    invoice: { ...form.invoice, showGstin: e.target.checked },
                  })
                }
              />
              Display GSTIN on customer receipts
            </label>
          </CardContent>
        </Card>
      )}

      {tab === 'tax' && (
        <Card>
          <CardHeader>
            <CardTitle>Tax &amp; Discount Rules</CardTitle>
            <CardDescription>
              Tax rates are never hardcoded—configure inclusive or exclusive pricing per your shop's registration.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 max-w-2xl">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.tax.enabled}
                onChange={(e) =>
                  setForm({ ...form, tax: { ...form.tax, enabled: e.target.checked } })
                }
              />
              Enable Tax Calculation on Bills
            </label>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Tax Label">
                <Input
                  value={form.tax.label}
                  onChange={(e) => setForm({ ...form, tax: { ...form.tax, label: e.target.value } })}
                />
              </FormField>
              <FormField label="Default Rate (%)">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={form.tax.defaultRatePercent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      tax: { ...form.tax, defaultRatePercent: Number(e.target.value) || 0 },
                    })
                  }
                />
              </FormField>
              <FormField label="Pricing Mode">
                <NativeSelect
                  value={form.tax.pricingMode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      tax: { ...form.tax, pricingMode: e.target.value as TaxPricingMode },
                    })
                  }
                >
                  <option value={TaxPricingMode.INCLUSIVE}>Tax Inclusive</option>
                  <option value={TaxPricingMode.EXCLUSIVE}>Tax Exclusive</option>
                </NativeSelect>
              </FormField>
            </div>

            <div className="border-t border-border pt-4 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.discounts.enabled}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      discounts: { ...form.discounts, enabled: e.target.checked },
                    })
                  }
                />
                Allow Discounts on Bills
              </label>
              <div className="max-w-xs">
                <FormField label="Max Employee Discount (%)">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={form.discounts.maxEmployeeDiscountPercent}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        discounts: {
                          ...form.discounts,
                          maxEmployeeDiscountPercent: Number(e.target.value) || 0,
                        },
                      })
                    }
                  />
                </FormField>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'business' && (
        <Card>
          <CardHeader>
            <CardTitle>Business Policies &amp; Default Employee Permissions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 max-w-2xl">
            <div className="space-y-2.5">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.business.enableServices}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      business: { ...form.business, enableServices: e.target.checked },
                    })
                  }
                />
                Enable Service Billing
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.business.enableProducts}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      business: { ...form.business, enableProducts: e.target.checked },
                    })
                  }
                />
                Enable Retail Product Sales
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.business.allowNegativeStock}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      business: { ...form.business, allowNegativeStock: e.target.checked },
                    })
                  }
                />
                Allow Negative Stock (not recommended unless intentionally needed)
              </label>
            </div>
            <div className="max-w-xs">
              <FormField label="Default Low-Stock Threshold">
                <Input
                  type="number"
                  min="0"
                  value={form.business.defaultLowStockThreshold}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      business: {
                        ...form.business,
                        defaultLowStockThreshold: Math.max(0, Number(e.target.value) || 0),
                      },
                    })
                  }
                />
              </FormField>
            </div>
            <div className="border-t border-border pt-4">
              <div className="mb-2 text-xs font-semibold text-foreground">
                Default Permissions for New Employees
              </div>
              <div className="grid gap-2 rounded-md border border-border bg-canvas p-3 sm:grid-cols-2">
                {ALL_PERMISSIONS.map((perm) => (
                  <label key={perm} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={form.defaultEmployeePermissions.includes(perm)}
                      onChange={() => toggleDefaultPerm(perm)}
                    />
                    {PERMISSION_LABELS[perm]}
                  </label>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
