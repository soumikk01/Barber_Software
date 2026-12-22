import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import type { CustomerRecord } from '@barber-pos/shared';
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

interface CustomerHistoryResponse {
  customer: CustomerRecord;
  bills: Array<{
    id: string;
    invoiceNumber: string;
    saleType: string;
    grandTotalPaise: number;
    primaryPaymentMethod: string;
    status: string;
    employeeName: string;
    createdAt: string;
  }>;
  previousServices: Array<{
    serviceId: string;
    name: string;
    count: number;
    totalSpentPaise: number;
    lastDate: string;
  }>;
  previousProducts: Array<{
    productId: string;
    name: string;
    quantity: number;
    totalSpentPaise: number;
    lastDate: string;
  }>;
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading, isError, error, refetch } = useQuery<CustomerHistoryResponse>({
    queryKey: ['customer-history', id],
    queryFn: () => api.get(`/customers/${id}/history`),
    enabled: !!id,
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (isError || !data) {
    return <ErrorBanner message={(error as Error)?.message ?? 'Customer not found'} onRetry={() => void refetch()} />;
  }

  const { customer, bills, previousServices, previousProducts } = data;

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/owner/customers">
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>
      </Button>

      <PageHeader
        title={customer.name}
        description={`${customer.phone ?? 'No phone shared'}${customer.email ? ` • ${customer.email}` : ''}`}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Total Visits</div>
          <div className="mt-1 text-2xl font-semibold">{customer.totalVisits}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Total Spending</div>
          <div className="mt-1 text-2xl font-semibold">{formatINR(customer.totalSpentPaise, false)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Last Visit</div>
          <div className="mt-1 text-lg font-semibold">{formatDateIST(customer.lastVisitAt)}</div>
        </Card>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Previous Services</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {previousServices.length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">No services purchased yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Service</TableHead>
                    <TableHead className="text-right">Count</TableHead>
                    <TableHead className="text-right">Spent</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previousServices.map((s) => (
                    <TableRow key={s.serviceId}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="text-right">{s.count}</TableCell>
                      <TableCell className="text-right">{formatINR(s.totalSpentPaise)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Previous Products</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {previousProducts.length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">No retail products purchased yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Spent</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previousProducts.map((p) => (
                    <TableRow key={p.productId}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-right">{p.quantity}</TableCell>
                      <TableCell className="text-right">{formatINR(p.totalSpentPaise)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Purchase & Invoice History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {bills.length === 0 ? (
            <p className="p-5 text-xs text-muted-foreground">No invoices linked to this customer.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bills.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>
                      <Link to={`/owner/bills/${b.id}`} className="font-medium text-accent hover:underline">
                        {b.invoiceNumber}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs">{b.saleType}</TableCell>
                    <TableCell>{b.employeeName}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDateIST(b.createdAt, true)}</TableCell>
                    <TableCell className="text-right font-medium">{formatINR(b.grandTotalPaise)}</TableCell>
                    <TableCell>
                      <Badge variant={b.status === 'COMPLETED' ? 'success' : 'destructive'}>
                        {b.status}
                      </Badge>
                    </TableCell>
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
