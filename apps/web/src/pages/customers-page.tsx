import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Pencil, Plus, Search } from 'lucide-react';
import type { CustomerRecord } from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { formatDateIST, formatINR } from '@/lib/utils';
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
import { Input, Textarea } from '@/components/ui/input';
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

export function CustomersPage() {
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['customers', search, page],
    queryFn: () =>
      api.getPaginated<CustomerRecord>('/customers', {
        search: search || undefined,
        page,
        limit: 20,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
      };
      return editing
        ? api.patch(`/customers/${editing.id}`, payload)
        : api.post('/customers', payload);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers'] });
      setModalOpen(false);
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone ?? '');
    setEmail(c.email ?? '');
    setAddress(c.address ?? '');
    setNotes(c.notes ?? '');
    setFormError('');
    setModalOpen(true);
  };

  const customers = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Search customers by phone or name. Phone is optional for walk-in customers."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Customer
          </Button>
        }
      />

      <div className="mb-4 relative max-w-xs">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name or phone..."
          className="pl-8"
        />
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading customers...</div>
        ) : customers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No customers found"
              description="Add customer profiles to track visit history, favorite services, and spending."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Customer
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="text-right">Visits</TableHead>
                  <TableHead className="text-right">Total Spent</TableHead>
                  <TableHead>Last Visit</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link
                        to={`/owner/customers/${c.id}`}
                        className="font-medium text-foreground hover:text-accent hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.isWalkIn && (
                        <Badge variant="neutral" className="ml-2">
                          Walk-in
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{c.phone || 'Not shared'}</TableCell>
                    <TableCell className="text-right">{c.totalVisits}</TableCell>
                    <TableCell className="text-right font-medium">
                      {formatINR(c.totalSpentPaise, false)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateIST(c.lastVisitAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button asChild variant="ghost" size="icon" aria-label="View profile">
                          <Link to={`/owner/customers/${c.id}`}>
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(c)} aria-label="Edit customer">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </div>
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

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Customer' : 'Add Customer'}</DialogTitle>
            <DialogDescription>
              Indian 10-digit numbers are automatically normalized to +91 format.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (!name.trim()) return setFormError('Customer name is required');
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            {formError && <InlineAlert variant="error" message={formError} />}
            <FormField label="Customer Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Arjun Verma" />
            </FormField>
            <FormField label="Phone Number (optional)">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" />
            </FormField>
            <FormField label="Email (optional)">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </FormField>
            <FormField label="Address (optional)">
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </FormField>
            <FormField label="Notes">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                Save Customer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
