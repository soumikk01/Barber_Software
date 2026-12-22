import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { CategoryType, type CategoryRecord } from '@barber-pos/shared';
import { api } from '@/lib/api-client';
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
import { EmptyState, ErrorBanner, FormField, InlineAlert, PageHeader } from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export function CategoriesPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<CategoryType>(CategoryType.PRODUCT);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const { data: categories = [], isLoading, isError, error, refetch } = useQuery<CategoryRecord[]>({
    queryKey: ['categories', activeTab, search],
    queryFn: () =>
      api.get<CategoryRecord[]>('/categories', {
        type: activeTab,
        includeInactive: 'true',
        search: search || undefined,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.patch<CategoryRecord>(`/categories/${editing.id}`, {
            type: activeTab,
            name,
            description,
          })
        : api.post<CategoryRecord>('/categories', {
            type: activeTab,
            name,
            description,
          }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['categories'] });
      setModalOpen(false);
      setEditing(null);
      setName('');
      setDescription('');
      setFormError('');
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const toggleMutation = useMutation({
    mutationFn: (cat: CategoryRecord) =>
      api.patch<CategoryRecord>(`/categories/${cat.id}`, {
        type: activeTab,
        isActive: !cat.isActive,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['categories'] }),
    onError: (err) => setActionError((err as Error).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (cat: CategoryRecord) =>
      api.delete(`/categories/${cat.id}?type=${activeTab}`),
    onSuccess: () => {
      setActionError('');
      void qc.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err) => setActionError((err as Error).message),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (cat: CategoryRecord) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description ?? '');
    setFormError('');
    setModalOpen(true);
  };

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Organize your retail products and barber shop services."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add {activeTab === CategoryType.PRODUCT ? 'Product' : 'Service'} Category
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-md border border-border bg-surface p-1">
          {[
            { value: CategoryType.PRODUCT, label: 'Product Categories' },
            { value: CategoryType.SERVICE, label: 'Service Categories' },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setActiveTab(tab.value);
                setActionError('');
              }}
              className={cn(
                'rounded px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === tab.value
                  ? 'bg-sidebar text-white'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="pl-8"
          />
        </div>
      </div>

      {actionError && (
        <div className="mb-4">
          <InlineAlert variant="error" message={actionError} />
        </div>
      )}

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading categories...</div>
        ) : categories.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No categories found"
              description={`Create your first ${activeTab} category to start organizing your catalog.`}
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Create Category
                </Button>
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">
                  {activeTab === CategoryType.PRODUCT ? 'Products' : 'Services'}
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((cat) => (
                <TableRow key={cat.id}>
                  <TableCell className="font-medium">{cat.name}</TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">
                    {cat.description || '—'}
                  </TableCell>
                  <TableCell className="text-right font-medium">{cat.itemCount}</TableCell>
                  <TableCell>
                    <Badge variant={cat.isActive ? 'success' : 'neutral'}>
                      {cat.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => toggleMutation.mutate(cat)}>
                        {cat.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(cat)} aria-label="Edit">
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteMutation.mutate(cat)}
                        aria-label="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Edit' : 'Add'}{' '}
              {activeTab === CategoryType.PRODUCT ? 'Product' : 'Service'} Category
            </DialogTitle>
            <DialogDescription>
              Categories linked to active items cannot be deleted until reassigned.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (!name.trim()) {
                setFormError('Category name is required');
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            {formError && <InlineAlert variant="error" message={formError} />}
            <FormField label="Category Name" required>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={activeTab === CategoryType.PRODUCT ? 'Hair Care' : 'Haircuts'}
              />
            </FormField>
            <FormField label="Description">
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description"
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
