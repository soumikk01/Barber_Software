import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import type { AuditLogRecord } from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { formatDateIST } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input, NativeSelect } from '@/components/ui/input';
import { EmptyState, ErrorBanner, PageHeader, PaginationBar } from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['audit-logs', search, entityType, page],
    queryFn: () =>
      api.getPaginated<AuditLogRecord>('/audit-logs', {
        search: search || undefined,
        entityType: entityType || undefined,
        page,
        limit: 25,
      }),
  });

  const logs = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Immutable security and operational activity trail across the shop."
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search action, actor, ID..."
            className="pl-8"
          />
        </div>
        <NativeSelect
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="sm:w-48"
        >
          <option value="">All Entities</option>
          <option value="User">Auth / User</option>
          <option value="Employee">Employee</option>
          <option value="Product">Product / Stock</option>
          <option value="Service">Service</option>
          <option value="Customer">Customer</option>
          <option value="Sale">Sale / Invoice</option>
          <option value="Payment">Payment</option>
          <option value="Purchase">Purchase</option>
          <option value="Expense">Expense</option>
          <option value="ShopSettings">Settings</option>
        </NativeSelect>
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No audit events found"
              description="Logins, edits, stock adjustments, cancellations, and settings changes are recorded automatically."
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp (IST)</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateIST(log.createdAt, true)}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-medium">{log.actorName}</div>
                      <Badge variant="neutral" className="mt-0.5 text-[10px]">
                        {log.actorRole}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">{log.action}</TableCell>
                    <TableCell className="text-xs">{log.entityType}</TableCell>
                    <TableCell className="max-w-xs truncate font-mono text-[11px] text-muted-foreground">
                      {log.metadata ? JSON.stringify(log.metadata) : '—'}
                    </TableCell>
                  </TableRow>
                ))}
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
    </div>
  );
}
