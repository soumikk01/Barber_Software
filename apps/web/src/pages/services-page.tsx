import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Pencil, Plus, Search } from 'lucide-react';
import { CategoryType, type CategoryRecord, type ServiceRecord, paiseToRupees } from '@barber-pos/shared';
import { api } from '@/lib/api-client';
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

export function ServicesPage() {
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formCatId, setFormCatId] = useState('');
  const [priceRupees, setPriceRupees] = useState('');
  const [duration, setDuration] = useState('30');
  const [taxable, setTaxable] = useState(false);
  const [taxRate, setTaxRate] = useState('0');
  const [formError, setFormError] = useState('');

  const { data: categories = [] } = useQuery<CategoryRecord[]>({
    queryKey: ['categories', CategoryType.SERVICE],
    queryFn: () => api.get<CategoryRecord[]>('/categories', { type: CategoryType.SERVICE }),
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['services', search, categoryId, page],
    queryFn: () =>
      api.getPaginated<ServiceRecord>('/services', {
        search: search || undefined,
        categoryId: categoryId || undefined,
        page,
        limit: 20,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        categoryId: formCatId,
        pricePaise: parseRupeesInputToPaise(priceRupees),
        durationMinutes: Number(duration) || 30,
        taxConfig: { taxable, ratePercent: taxable ? Number(taxRate) || 0 : 0 },
      };
      return editing
        ? api.patch<ServiceRecord>(`/services/${editing.id}`, payload)
        : api.post<ServiceRecord>('/services', payload);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['services'] });
      setModalOpen(false);
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/services/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['services'] }),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setFormCatId(categories[0]?.id ?? '');
    setPriceRupees('');
    setDuration('30');
    setTaxable(false);
    setTaxRate('0');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (svc: ServiceRecord) => {
    setEditing(svc);
    setName(svc.name);
    setDescription(svc.description ?? '');
    setFormCatId(svc.categoryId);
    setPriceRupees(String(paiseToRupees(svc.pricePaise)));
    setDuration(String(svc.durationMinutes));
    setTaxable(svc.taxConfig?.taxable ?? false);
    setTaxRate(String(svc.taxConfig?.ratePercent ?? 0));
    setFormError('');
    setModalOpen(true);
  };

  const services = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Services"
        description="Manage haircuts, beard trims, facials, and pricing. Updating prices never alters historical invoices."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Service
          </Button>
        }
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
            placeholder="Search services..."
            className="pl-8"
          />
        </div>
        <NativeSelect
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="sm:w-52"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading services...</div>
        ) : services.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No services yet"
              description="Add barber services like Normal Haircut, Beard Trim, or Facial to begin billing."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Service
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.map((svc) => (
                  <TableRow key={svc.id}>
                    <TableCell>
                      <div className="font-medium">{svc.name}</div>
                      {svc.description && (
                        <div className="max-w-xs truncate text-xs text-muted-foreground">
                          {svc.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{svc.categoryName ?? '—'}</TableCell>
                    <TableCell className="text-right">{svc.durationMinutes} min</TableCell>
                    <TableCell className="text-right font-medium">
                      {formatINR(svc.pricePaise)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={svc.isActive ? 'success' : 'neutral'}>
                        {svc.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(svc)} aria-label="Edit service">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => archiveMutation.mutate(svc.id)}
                          aria-label="Archive service"
                        >
                          <Archive className="h-3.5 w-3.5 text-muted-foreground" />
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
            <DialogTitle>{editing ? 'Edit Service' : 'Add Service'}</DialogTitle>
            <DialogDescription>
              Historical invoices retain their original price snapshot even when updated.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (!name.trim()) return setFormError('Service name is required');
              if (!formCatId) return setFormError('Please create and select a service category first');
              if (!priceRupees || Number(priceRupees) < 0) return setFormError('Enter a valid price');
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            {formError && <InlineAlert variant="error" message={formError} />}
            <FormField label="Service Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Premium Haircut" />
            </FormField>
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
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Price (₹)" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={priceRupees}
                  onChange={(e) => setPriceRupees(e.target.value)}
                  placeholder="250.00"
                />
              </FormField>
              <FormField label="Duration (minutes)" required>
                <Input
                  type="number"
                  min="1"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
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
                {saveMutation.isPending ? 'Saving...' : 'Save Service'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
