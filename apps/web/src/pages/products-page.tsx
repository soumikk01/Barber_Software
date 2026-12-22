import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Barcode, Eye, Pencil, Plus, Search } from 'lucide-react';
import { CategoryType, type CategoryRecord, type ProductRecord, paiseToRupees } from '@barber-pos/shared';
import { api, ApiError } from '@/lib/api-client';
import { formatINR, parseRupeesInputToPaise } from '@/lib/utils';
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

export function ProductsPage() {
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeResult, setBarcodeResult] = useState<{
    found?: ProductRecord;
    notFoundCode?: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [formCatId, setFormCatId] = useState('');
  const [purchaseRupees, setPurchaseRupees] = useState('');
  const [sellingRupees, setSellingRupees] = useState('');
  const [initialStock, setInitialStock] = useState('0');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [unit, setUnit] = useState('pcs');
  const [taxable, setTaxable] = useState(false);
  const [taxRate, setTaxRate] = useState('0');
  const [formError, setFormError] = useState('');

  const { data: categories = [] } = useQuery<CategoryRecord[]>({
    queryKey: ['categories', CategoryType.PRODUCT],
    queryFn: () => api.get<CategoryRecord[]>('/categories', { type: CategoryType.PRODUCT }),
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['products', search, categoryId, lowStockOnly, sortBy, sortOrder, page],
    queryFn: () =>
      api.getPaginated<ProductRecord>('/products', {
        search: search || undefined,
        categoryId: categoryId || undefined,
        lowStock: lowStockOnly ? 'true' : undefined,
        sortBy,
        sortOrder,
        page,
        limit: 20,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const base = {
        name: name.trim(),
        description: description.trim() || undefined,
        sku: sku.trim().toUpperCase(),
        barcode: barcode.trim() || undefined,
        categoryId: formCatId,
        purchasePricePaise: parseRupeesInputToPaise(purchaseRupees),
        sellingPricePaise: parseRupeesInputToPaise(sellingRupees),
        lowStockThreshold: Number(lowStockThreshold) || 0,
        unit: unit.trim() || 'pcs',
        taxConfig: { taxable, ratePercent: taxable ? Number(taxRate) || 0 : 0 },
      };
      return editing
        ? api.patch<ProductRecord>(`/products/${editing.id}`, base)
        : api.post<ProductRecord>('/products', {
            ...base,
            initialStock: Number(initialStock) || 0,
          });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['low-stock-alerts'] });
      setModalOpen(false);
      setBarcodeResult(null);
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['products'] }),
  });

  const handleBarcodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    try {
      const product = await api.get<ProductRecord>(`/products/barcode/${encodeURIComponent(code)}`);
      setBarcodeResult({ found: product });
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 404) {
        setBarcodeResult({ notFoundCode: code });
      } else {
        setBarcodeResult(null);
      }
    }
  };

  const openCreate = (prefillBarcode?: string) => {
    setEditing(null);
    setName('');
    setDescription('');
    setSku('');
    setBarcode(prefillBarcode ?? '');
    setFormCatId(categories[0]?.id ?? '');
    setPurchaseRupees('');
    setSellingRupees('');
    setInitialStock('0');
    setLowStockThreshold('5');
    setUnit('pcs');
    setTaxable(false);
    setTaxRate('0');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: ProductRecord) => {
    setEditing(p);
    setName(p.name);
    setDescription(p.description ?? '');
    setSku(p.sku);
    setBarcode(p.barcode ?? '');
    setFormCatId(p.categoryId);
    setPurchaseRupees(String(paiseToRupees(p.purchasePricePaise)));
    setSellingRupees(String(paiseToRupees(p.sellingPricePaise)));
    setLowStockThreshold(String(p.lowStockThreshold));
    setUnit(p.unit);
    setTaxable(p.taxConfig?.taxable ?? false);
    setTaxRate(String(p.taxConfig?.ratePercent ?? 0));
    setFormError('');
    setModalOpen(true);
  };

  const products = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Products"
        description="Manage retail grooming products, SKUs, barcodes, and pricing."
        actions={
          <Button onClick={() => openCreate()}>
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        }
      />

      {/* Barcode Lookup Bar (ready for POS scanner) */}
      <Card className="mb-4 p-4">
        <form onSubmit={handleBarcodeLookup} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <Barcode className="h-4 w-4 text-accent" />
            <span>Barcode Lookup</span>
          </div>
          <div className="flex flex-1 gap-2">
            <Input
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Scan or type barcode number..."
              className="sm:max-w-xs"
            />
            <Button type="submit" variant="outline" size="sm">
              Check
            </Button>
          </div>
        </form>
        {barcodeResult?.found && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-green-200 bg-success-soft px-3 py-2 text-xs text-success">
            <span>
              Found: <strong>{barcodeResult.found.name}</strong> ({barcodeResult.found.sku}) —{' '}
              {formatINR(barcodeResult.found.sellingPricePaise)} • Stock:{' '}
              {barcodeResult.found.currentStock}
            </span>
            <Link
              to={`/owner/products/${barcodeResult.found.id}`}
              className="font-semibold underline"
            >
              View Details
            </Link>
          </div>
        )}
        {barcodeResult?.notFoundCode && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-warning-soft px-3 py-2 text-xs text-warning">
            <span>
              No product registered for barcode <strong>{barcodeResult.notFoundCode}</strong>.
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => openCreate(barcodeResult.notFoundCode)}
            >
              Register This Barcode
            </Button>
          </div>
        )}
      </Card>

      {/* Filters */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1 lg:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, SKU, barcode..."
            className="pl-8"
          />
        </div>
        <NativeSelect
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="lg:w-48"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [field, ord] = e.target.value.split(':');
            setSortBy(field);
            setSortOrder(ord as 'asc' | 'desc');
          }}
          className="lg:w-48"
        >
          <option value="createdAt:desc">Newest First</option>
          <option value="sellingPricePaise:asc">Price: Low to High</option>
          <option value="sellingPricePaise:desc">Price: High to Low</option>
          <option value="currentStock:asc">Stock: Low to High</option>
          <option value="currentStock:desc">Stock: High to Low</option>
        </NativeSelect>
        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => {
              setLowStockOnly(e.target.checked);
              setPage(1);
            }}
          />
          Low stock only
        </label>
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading products...</div>
        ) : products.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No products found"
              description="Add retail grooming products like shampoo, wax, beard oil, or facewash."
              action={
                <Button size="sm" onClick={() => openCreate()}>
                  <Plus className="h-4 w-4" />
                  Add Product
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU / Barcode</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p) => {
                  const isOut = p.currentStock <= 0;
                  const isLow = !isOut && p.currentStock <= p.lowStockThreshold;
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <Link
                          to={`/owner/products/${p.id}`}
                          className="font-medium text-foreground hover:text-accent hover:underline"
                        >
                          {p.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-mono font-medium">{p.sku}</div>
                        <div className="text-muted-foreground">{p.barcode || 'No barcode'}</div>
                      </TableCell>
                      <TableCell>{p.categoryName ?? '—'}</TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {formatINR(p.purchasePricePaise)}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatINR(p.sellingPricePaise)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant={isOut ? 'destructive' : isLow ? 'warning' : 'success'}>
                          {p.currentStock} {p.unit}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button asChild variant="ghost" size="icon" aria-label="View product">
                            <Link to={`/owner/products/${p.id}`}>
                              <Eye className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => openEdit(p)} aria-label="Edit product">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => archiveMutation.mutate(p.id)}
                            aria-label="Archive product"
                          >
                            <Archive className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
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
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Product' : 'Add Product'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Stock levels are updated exclusively via Inventory Adjustments, Purchases, and Sales.'
                : 'If you enter an initial stock > 0, an opening STOCK_IN movement is recorded automatically.'}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (!name.trim()) return setFormError('Product name is required');
              if (!sku.trim()) return setFormError('SKU is required');
              if (!formCatId) return setFormError('Please create and select a product category first');
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            {formError && <InlineAlert variant="error" message={formError} />}
            <FormField label="Product Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Matte Hair Wax 100g" />
            </FormField>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="SKU" required>
                <Input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="WAX-100G" />
              </FormField>
              <FormField label="Barcode (optional, must be unique)">
                <Input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="8901234567890" />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Category" required>
                <NativeSelect value={formCatId} onChange={(e) => setFormCatId(e.target.value)}>
                  <option value="">Select category...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField label="Unit">
                <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="pcs / bottle" />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Purchase Cost (₹)" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={purchaseRupees}
                  onChange={(e) => setPurchaseRupees(e.target.value)}
                />
              </FormField>
              <FormField label="Selling Price (₹)" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={sellingRupees}
                  onChange={(e) => setSellingRupees(e.target.value)}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {!editing && (
                <FormField label="Opening Stock">
                  <Input
                    type="number"
                    min="0"
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                  />
                </FormField>
              )}
              <FormField label="Low Stock Threshold">
                <Input
                  type="number"
                  min="0"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Description">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
            </FormField>
            <div className="flex items-center gap-4 rounded-md border border-border bg-canvas p-3">
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={taxable}
                  onChange={(e) => setTaxable(e.target.checked)}
                />
                Apply Tax
              </label>
              {taxable && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Rate %</span>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    className="h-8 w-20"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                  />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save Product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
