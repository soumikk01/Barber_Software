import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImageIcon, Save, Trash2, Upload } from 'lucide-react';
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

const MAX_LOGO_FILE_BYTES = 5 * 1024 * 1024;
const MAX_SVG_BYTES = 128 * 1024;
const MAX_LOGO_DIMENSION = 256;

function fileToLogoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WebP, or SVG).'));
      return;
    }
    if (file.size > MAX_LOGO_FILE_BYTES) {
      reject(new Error('Logo file is too large. Please choose an image smaller than 5 MB.'));
      return;
    }

    if (file.type === 'image/svg+xml') {
      if (file.size > MAX_SVG_BYTES) {
        reject(new Error('SVG logo must be smaller than 128 KB.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read SVG file.'));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        const scale = Math.min(
          1,
          MAX_LOGO_DIMENSION / Math.max(img.width || 1, img.height || 1),
        );
        const width = Math.max(1, Math.round((img.width || MAX_LOGO_DIMENSION) * scale));
        const height = Math.max(1, Math.round((img.height || MAX_LOGO_DIMENSION) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to process image in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const webpUrl = canvas.toDataURL('image/webp', 0.9);
        resolve(webpUrl.startsWith('data:image/webp') ? webpUrl : canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsPage() {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<SettingsTab>('shop');
  const [form, setForm] = useState<ShopSettings | null>(null);
  const [logoDirty, setLogoDirty] = useState(false);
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
      setLogoDirty(false);
      void qc.invalidateQueries({ queryKey: ['shop-settings'] });
      void qc.invalidateQueries({ queryKey: ['bill-receipt'] });
      setStatusMsg({ type: 'success', text: 'Shop settings saved successfully.' });
    },
    onError: (err) => setStatusMsg({ type: 'error', text: (err as Error).message }),
  });

  const logoMutation = useMutation({
    mutationFn: (logoUrl: string) => api.patch<ShopSettings>('/settings', { logoUrl }),
    onSuccess: (updated, submittedLogoUrl) => {
      setForm((prev) => (prev ? { ...prev, logoUrl: updated.logoUrl ?? '' } : updated));
      setLogoDirty(false);
      void qc.invalidateQueries({ queryKey: ['shop-settings'] });
      void qc.invalidateQueries({ queryKey: ['bill-receipt'] });
      setStatusMsg({
        type: 'success',
        text: submittedLogoUrl
          ? 'Shop logo saved! It now appears in the sidebar and on all invoices.'
          : 'Shop logo removed.',
      });
    },
    onError: (err) => {
      setLogoDirty(true);
      setStatusMsg({ type: 'error', text: (err as Error).message });
    },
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

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    try {
      const dataUrl = await fileToLogoDataUrl(file);
      setForm((prev) => (prev ? { ...prev, logoUrl: dataUrl } : prev));
      logoMutation.mutate(dataUrl);
    } catch (err) {
      setStatusMsg({ type: 'error', text: (err as Error).message });
    }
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
            <FormField
              label="Shop Logo"
              hint={
                logoMutation.isPending
                  ? 'Saving shop logo...'
                  : logoDirty
                    ? 'Logo URL changed — click Save Settings to apply.'
                    : 'Upload PNG, JPG, WebP, or SVG (auto-saved immediately & shown on sidebar and invoices) or paste a direct image URL.'
              }
            >
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-canvas/70 p-3.5 sm:flex-row sm:items-center">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface shadow-card">
                  {form.logoUrl ? (
                    <img
                      src={form.logoUrl}
                      alt={form.shopName || 'Shop logo preview'}
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-muted-foreground/60" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="sr-only"
                      onChange={(e) => void handleLogoFileChange(e)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={logoMutation.isPending}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {logoMutation.isPending
                        ? 'Saving...'
                        : form.logoUrl
                          ? 'Change Logo'
                          : 'Upload Logo'}
                    </Button>
                    {form.logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={logoMutation.isPending}
                        className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                        onClick={() => {
                          setStatusMsg(null);
                          setForm({ ...form, logoUrl: '' });
                          logoMutation.mutate('');
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                  <Input
                    value={form.logoUrl?.startsWith('data:') ? '' : (form.logoUrl ?? '')}
                    placeholder={
                      form.logoUrl?.startsWith('data:')
                        ? 'Uploaded logo saved'
                        : 'Or paste logo URL (https://...)'
                    }
                    onChange={(e) => {
                      setForm({ ...form, logoUrl: e.target.value });
                      setLogoDirty(true);
                    }}
                  />
                </div>
              </div>
            </FormField>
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
            <FormField label="GSTIN (optional)">
              <Input
                value={form.gstin ?? ''}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
              />
            </FormField>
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
