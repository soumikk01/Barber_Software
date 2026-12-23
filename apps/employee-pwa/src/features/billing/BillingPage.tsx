import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Barcode,
  Package,
  Plus,
  Scissors,
  Search,
  ShoppingBag,
  UserRound,
} from 'lucide-react';
import {
  CategoryType,
  Permission,
  SaleItemType,
  type ProductRecord,
  type ServiceRecord,
} from '@barber-pos/shared';
import { catalogApi, settingsApi } from '@/services/pos-api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { useDebounce } from '@/hooks/use-debounce';
import { useHardwareBarcodeScanner } from '@/hooks/use-hardware-barcode';
import { toast } from '@/stores/toast-store';
import { cn, formatINR } from '@/lib/utils';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Skeleton } from '@/components/common/ui';
import { BarcodeScannerSheet } from '@/features/barcode/BarcodeScannerSheet';
import { CustomerPickerSheet } from '@/features/customers/CustomerPickerSheet';
import { CartCheckoutContent, CartCheckoutSheet } from '@/features/payments/CartCheckoutSheet';

type CatalogTab = 'services' | 'products';

export function BillingPage() {
  const navigate = useNavigate();
  const canViewProducts = useAuthStore((s) => s.hasPermission(Permission.VIEW_PRODUCTS));

  const items = useCartStore((s) => s.items);
  const customer = useCartStore((s) => s.customer);
  const walkInName = useCartStore((s) => s.walkInName);
  const addService = useCartStore((s) => s.addService);
  const addProduct = useCartStore((s) => s.addProduct);
  const getEstimatedTotals = useCartStore((s) => s.getEstimatedTotals);

  const [tab, setTab] = useState<CatalogTab>('services');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['shop-settings'],
    queryFn: ({ signal }) => settingsApi.get(signal),
  });

  const servicesEnabled = settings?.business.enableServices ?? true;
  const productsEnabled = (settings?.business.enableProducts ?? true) && canViewProducts;
  const effectiveTab: CatalogTab =
    tab === 'products' && productsEnabled ? 'products' : servicesEnabled ? 'services' : 'products';

  const { data: categories = [] } = useQuery({
    queryKey: [
      'categories',
      effectiveTab === 'services' ? CategoryType.SERVICE : CategoryType.PRODUCT,
    ],
    queryFn: ({ signal }) =>
      catalogApi.categories(
        effectiveTab === 'services' ? CategoryType.SERVICE : CategoryType.PRODUCT,
        signal,
      ),
  });

  const servicesQuery = useQuery({
    queryKey: ['services', debouncedSearch, selectedCategoryId],
    queryFn: ({ signal }) =>
      catalogApi.services(
        {
          search: debouncedSearch || undefined,
          categoryId: selectedCategoryId || undefined,
        },
        signal,
      ),
    enabled: effectiveTab === 'services' && servicesEnabled,
  });

  const productsQuery = useQuery({
    queryKey: ['products', debouncedSearch, selectedCategoryId],
    queryFn: ({ signal }) =>
      catalogApi.products(
        {
          search: debouncedSearch || undefined,
          categoryId: selectedCategoryId || undefined,
        },
        signal,
      ),
    enabled: effectiveTab === 'products' && productsEnabled,
  });

  // USB / Bluetooth HID barcode scanner listener
  useHardwareBarcodeScanner(productsEnabled && !scannerOpen && !customerOpen && !cartOpen, (code) => {
    setScannedCode(code);
    setScannerOpen(true);
  });

  const qtyByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) map.set(item.key, item.quantity);
    return map;
  }, [items]);

  const totals = useMemo(
    () => getEstimatedTotals(settings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, settings],
  );

  const handleAddService = (service: ServiceRecord) => {
    addService(service);
    toast.success(`Added ${service.name}`);
  };

  const handleAddProduct = (product: ProductRecord) => {
    const res = addProduct(product);
    if (res.added) {
      toast.success(`Added ${product.name}`);
    } else if (res.reason) {
      toast.warning(res.reason);
    }
  };

  const handleSaleCreated = (saleId: string) => {
    setCartOpen(false);
    navigate(`/invoices/${saleId}`, { replace: true });
  };

  const activeQuery = effectiveTab === 'services' ? servicesQuery : productsQuery;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      {/* Left: Catalog Column */}
      <div className="space-y-4">
        {/* Customer & Scan Action Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCustomerOpen(true)}
            className="flex min-h-[44px] flex-1 items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-xs shadow-card transition-colors hover:border-copper"
          >
            <UserRound className="h-4 w-4 shrink-0 text-copper" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-charcoal">
                {customer?.name || walkInName.trim() || 'Walk-in Customer'}
              </div>
              <div className="truncate text-[11px] text-neutral-500">
                {customer?.phone || 'Tap to select or add customer'}
              </div>
            </div>
          </button>

          {productsEnabled && (
            <Button
              variant="primary"
              onClick={() => {
                setScannedCode(null);
                setScannerOpen(true);
              }}
              aria-label="Scan barcode"
            >
              <Barcode className="h-4 w-4 text-copper" />
              Scan
            </Button>
          )}
        </div>

        {/* Services / Products Segmented Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setTab('services');
              setSelectedCategoryId('');
            }}
            disabled={!servicesEnabled}
            className={cn(
              'flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-40',
              effectiveTab === 'services'
                ? 'bg-charcoal text-white'
                : 'text-neutral-600 hover:bg-canvas',
            )}
          >
            <Scissors className="h-4 w-4" />
            Services
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('products');
              setSelectedCategoryId('');
            }}
            disabled={!productsEnabled}
            className={cn(
              'flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-40',
              effectiveTab === 'products'
                ? 'bg-charcoal text-white'
                : 'text-neutral-600 hover:bg-canvas',
            )}
          >
            <Package className="h-4 w-4" />
            Products
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              effectiveTab === 'services'
                ? 'Search haircut, beard trim, facial…'
                : 'Search product name, SKU, or barcode…'
            }
            className="pl-10"
          />
        </div>

        {/* Category Filter Pills */}
        {categories.length > 0 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('')}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                selectedCategoryId === ''
                  ? 'border-charcoal bg-charcoal text-white'
                  : 'border-line bg-white text-neutral-600',
              )}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  selectedCategoryId === cat.id
                    ? 'border-copper bg-copper text-white'
                    : 'border-line bg-white text-neutral-600',
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {/* Catalog Grid */}
        {activeQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-28" />
            ))}
          </div>
        ) : activeQuery.isError ? (
          <ErrorState
            message={(activeQuery.error as Error)?.message || 'Failed to load catalog.'}
            onRetry={() => void activeQuery.refetch()}
          />
        ) : effectiveTab === 'services' ? (
          (servicesQuery.data?.data ?? []).length === 0 ? (
            <EmptyState
              title="No services found"
              description="Try a different search term or ask the shop owner to add services."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(servicesQuery.data?.data ?? []).map((service) => {
                const qty = qtyByKey.get(`${SaleItemType.SERVICE}:${service.id}`) ?? 0;
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => handleAddService(service)}
                    className={cn(
                      'flex min-h-[112px] flex-col justify-between rounded-2xl border bg-white p-3.5 text-left shadow-card transition-all active:scale-[0.98]',
                      qty > 0 ? 'border-copper ring-1 ring-copper/30' : 'border-line hover:border-copper/60',
                    )}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 text-sm font-semibold leading-snug text-charcoal">
                          {service.name}
                        </span>
                        {qty > 0 && (
                          <Badge variant="copper" className="shrink-0">
                            ×{qty}
                          </Badge>
                        )}
                      </div>
                      <span className="mt-1 block text-[11px] text-neutral-500">
                        {service.durationMinutes} min
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-sm font-bold tabular-nums text-charcoal">
                        {formatINR(service.pricePaise, false)}
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-canvas text-charcoal">
                        <Plus className="h-4 w-4" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : (productsQuery.data?.data ?? []).length === 0 ? (
          <EmptyState
            title="No products found"
            description="Try a different search, scan a barcode, or check product permissions."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(productsQuery.data?.data ?? []).map((product) => {
              const qty = qtyByKey.get(`${SaleItemType.PRODUCT}:${product.id}`) ?? 0;
              const outOfStock = product.currentStock <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => handleAddProduct(product)}
                  className={cn(
                    'flex min-h-[120px] flex-col justify-between rounded-2xl border bg-white p-3.5 text-left shadow-card transition-all active:scale-[0.98] disabled:opacity-50',
                    qty > 0 ? 'border-copper ring-1 ring-copper/30' : 'border-line hover:border-copper/60',
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 text-sm font-semibold leading-snug text-charcoal">
                        {product.name}
                      </span>
                      {qty > 0 && (
                        <Badge variant="copper" className="shrink-0">
                          ×{qty}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1">
                      <Badge
                        variant={
                          outOfStock
                            ? 'error'
                            : product.currentStock <= product.lowStockThreshold
                              ? 'copper'
                              : 'success'
                        }
                      >
                        {outOfStock ? 'Out of stock' : `${product.currentStock} in stock`}
                      </Badge>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm font-bold tabular-nums text-charcoal">
                      {formatINR(product.sellingPricePaise, false)}
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-canvas text-charcoal">
                      <Plus className="h-4 w-4" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Desktop / Tablet Persistent Cart Column */}
      <aside className="hidden lg:block">
        <Card className="sticky top-[72px] max-h-[calc(100dvh-96px)] overflow-y-auto p-4">
          <div className="mb-3 flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-sm font-bold text-charcoal">Current Bill ({totals.itemCount})</h2>
            <span className="text-xs font-semibold tabular-nums text-copper">
              {formatINR(totals.grandTotalPaise)}
            </span>
          </div>
          <CartCheckoutContent
            settings={settings}
            onSuccess={(sale) => handleSaleCreated(sale.id)}
          />
        </Card>
      </aside>

      {/* Mobile Floating Cart Checkout Bar */}
      {totals.itemCount > 0 && (
        <div className="no-print fixed inset-x-3 bottom-[76px] z-20 lg:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-[54px] w-full items-center justify-between rounded-2xl bg-charcoal px-4 text-white shadow-xl active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-copper text-xs font-bold">
                {totals.itemCount}
              </span>
              Review &amp; Pay
            </span>
            <span className="text-base font-bold tabular-nums">
              {formatINR(totals.grandTotalPaise)}
            </span>
          </button>
        </div>
      )}

      {totals.itemCount === 0 && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="sr-only"
          aria-label="Open empty cart"
        >
          <ShoppingBag className="h-4 w-4" />
        </button>
      )}

      <BarcodeScannerSheet
        open={scannerOpen}
        initialCode={scannedCode}
        onClose={() => {
          setScannerOpen(false);
          setScannedCode(null);
        }}
      />
      <CustomerPickerSheet open={customerOpen} onClose={() => setCustomerOpen(false)} />
      <CartCheckoutSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        settings={settings}
        onSuccess={(sale) => handleSaleCreated(sale.id)}
      />
    </div>
  );
}
