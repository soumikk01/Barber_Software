import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import {
  STOCK_MOVEMENT_LABELS,
  type ProductRecord,
  type StockMovementRecord,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { formatDateIST, formatINR } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorBanner, PageHeader, Skeleton } from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading, isError, error, refetch } = useQuery<{
    product: ProductRecord;
    movements: StockMovementRecord[];
  }>({
    queryKey: ['product', id],
    queryFn: () => api.get(`/products/${id}`),
    enabled: !!id,
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (isError || !data) {
    return <ErrorBanner message={(error as Error)?.message ?? 'Product not found'} onRetry={() => void refetch()} />;
  }

  const { product, movements } = data;

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/owner/products">
          <ArrowLeft className="h-4 w-4" />
          Back to Products
        </Link>
      </Button>

      <PageHeader
        title={product.name}
        description={`SKU: ${product.sku}${product.barcode ? ` • Barcode: ${product.barcode}` : ''}`}
        actions={
          <Button asChild variant="outline">
            <Link to="/owner/inventory">Adjust Stock</Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Selling Price</div>
          <div className="mt-1 text-xl font-semibold">{formatINR(product.sellingPricePaise)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Purchase Cost</div>
          <div className="mt-1 text-xl font-semibold">{formatINR(product.purchasePricePaise)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Current Stock</div>
          <div className="mt-1 text-xl font-semibold">
            {product.currentStock} {product.unit}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Category</div>
          <div className="mt-1 text-xl font-semibold">{product.categoryName ?? '—'}</div>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stock Movement History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {movements.length === 0 ? (
            <p className="p-5 text-xs text-muted-foreground">No stock movements recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Previous</TableHead>
                  <TableHead className="text-right">Change</TableHead>
                  <TableHead className="text-right">New</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateIST(m.createdAt, true)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={m.quantityChanged > 0 ? 'success' : 'warning'}>
                        {STOCK_MOVEMENT_LABELS[m.type]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">{m.previousStock}</TableCell>
                    <TableCell
                      className={`text-right font-medium ${m.quantityChanged > 0 ? 'text-success' : 'text-destructive'}`}
                    >
                      {m.quantityChanged > 0 ? `+${m.quantityChanged}` : m.quantityChanged}
                    </TableCell>
                    <TableCell className="text-right font-medium">{m.newStock}</TableCell>
                    <TableCell className="text-xs">{m.reason}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m.performedByName}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
