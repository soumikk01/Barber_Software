import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { PERMISSION_LABELS, type AuthUser } from '@barber-pos/shared';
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

interface EmployeeDetailResponse {
  employee: AuthUser;
  stats: { totalBills: number; totalRevenuePaise: number; averageBillPaise: number };
  recentBills: Array<{
    id: string;
    invoiceNumber: string;
    grandTotalPaise: number;
    primaryPaymentMethod: string;
    status: string;
    customerName: string;
    createdAt: string;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    actorName: string;
    entityType: string;
    createdAt: string;
  }>;
}

export function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading, isError, error, refetch } = useQuery<EmployeeDetailResponse>({
    queryKey: ['employee', id],
    queryFn: () => api.get(`/employees/${id}`),
    enabled: !!id,
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (isError || !data) {
    return <ErrorBanner message={(error as Error)?.message ?? 'Employee not found'} onRetry={() => void refetch()} />;
  }

  const { employee, stats, recentBills, recentActivity } = data;

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/owner/employees">
          <ArrowLeft className="h-4 w-4" />
          Back to Employees
        </Link>
      </Button>

      <PageHeader
        title={employee.fullName}
        description={`${employee.jobRole ?? 'Barber'} • ${employee.phone}${employee.employeeCode ? ` • ${employee.employeeCode}` : ''}`}
        actions={<Badge variant={employee.status === 'ACTIVE' ? 'success' : 'neutral'}>{employee.status}</Badge>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Total Bills</div>
          <div className="mt-1 text-2xl font-semibold">{stats.totalBills}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Total Revenue</div>
          <div className="mt-1 text-2xl font-semibold">{formatINR(stats.totalRevenuePaise, false)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Average Bill Value</div>
          <div className="mt-1 text-2xl font-semibold">{formatINR(stats.averageBillPaise, false)}</div>
        </Card>
      </div>

      <div className="mb-6">
        <Card className="p-4">
          <div className="mb-2 text-xs font-semibold text-foreground">Assigned Permissions</div>
          <div className="flex flex-wrap gap-1.5">
            {employee.permissions.length === 0 ? (
              <span className="text-xs text-muted-foreground">No permissions assigned.</span>
            ) : (
              employee.permissions.map((p) => (
                <Badge key={p} variant="accent">
                  {PERMISSION_LABELS[p]}
                </Badge>
              ))
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Sales</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {recentBills.length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">No bills generated yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentBills.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell>
                        <Link to={`/owner/bills/${b.id}`} className="font-medium text-accent hover:underline">
                          {b.invoiceNumber}
                        </Link>
                      </TableCell>
                      <TableCell>{b.customerName}</TableCell>
                      <TableCell className="text-right">{formatINR(b.grandTotalPaise)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatDateIST(b.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {recentActivity.length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">No recent audit events.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentActivity.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono text-xs">{a.action}</TableCell>
                      <TableCell className="text-xs">{a.entityType}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateIST(a.createdAt, true)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
