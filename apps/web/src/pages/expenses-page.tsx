import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  paiseToRupees,
  type ExpenseRecord,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { formatDateIST, formatINR, parseRupeesInputToPaise } from '@/lib/utils';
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
  StatCard,
} from '@/components/ui/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function ExpensesPage() {
  const qc = useQueryClient();
  const [category, setCategory] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [title, setTitle] = useState('');
  const [formCategory, setFormCategory] = useState<ExpenseCategory>(ExpenseCategory.RENT);
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.UPI);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['expenses', category, from, to, page],
    queryFn: () =>
      api.getPaginated<ExpenseRecord>('/expenses', {
        category: category || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        limit: 20,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        category: formCategory,
        amountPaise: parseRupeesInputToPaise(amountRupees),
        paymentMethod,
        expenseDate: new Date(expenseDate).toISOString(),
        description: description.trim() || undefined,
      };
      return editing ? api.patch(`/expenses/${editing.id}`, payload) : api.post('/expenses', payload);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['expenses'] });
      setModalOpen(false);
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/expenses/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['expenses'] }),
  });

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setFormCategory(ExpenseCategory.RENT);
    setAmountRupees('');
    setPaymentMethod(PaymentMethod.UPI);
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (e: ExpenseRecord) => {
    setEditing(e);
    setTitle(e.title);
    setFormCategory(e.category);
    setAmountRupees(String(paiseToRupees(e.amountPaise)));
    setPaymentMethod(e.paymentMethod);
    setExpenseDate(new Date(e.expenseDate).toISOString().slice(0, 10));
    setDescription(e.description ?? '');
    setFormError('');
    setModalOpen(true);
  };

  const expenses = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Expenses"
        description="Track operating expenses separately from inventory purchases to avoid double-counting."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                void api.downloadFile('/expenses/export', 'expenses-report.csv', {
                  category: category || undefined,
                  from: from || undefined,
                  to: to || undefined,
                })
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Matching Expenses"
          value={formatINR(data?.meta.totalAmountPaise ?? 0)}
          subtext={`${data?.meta.total ?? 0} entries`}
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <NativeSelect
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="w-44"
        >
          <option value="">All Categories</option>
          {Object.values(ExpenseCategory).map((c) => (
            <option key={c} value={c}>
              {EXPENSE_CATEGORY_LABELS[c]}
            </option>
          ))}
        </NativeSelect>
        <Input
          type="date"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
          className="w-40"
        />
        <Input
          type="date"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
          className="w-40"
        />
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading expenses...</div>
        ) : expenses.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No expenses recorded"
              description="Record shop rent, electricity, salaries, equipment, and other operating costs."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Expense
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Recorded By</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateIST(e.expenseDate)}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{e.title}</div>
                      {e.description && (
                        <div className="max-w-xs truncate text-xs text-muted-foreground">
                          {e.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="neutral">{EXPENSE_CATEGORY_LABELS[e.category]}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{PAYMENT_METHOD_LABELS[e.paymentMethod]}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{e.recordedByName}</TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatINR(e.amountPaise)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(e)} aria-label="Edit expense">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteMutation.mutate(e.id)}
                          aria-label="Delete expense"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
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
            <DialogTitle>{editing ? 'Edit Expense' : 'Record Expense'}</DialogTitle>
            <DialogDescription>
              Do not enter received inventory stock purchases here—track those in Purchases to avoid double-counting.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (!title.trim() || !amountRupees || Number(amountRupees) <= 0) {
                return setFormError('Title and positive amount are required');
              }
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            {formError && <InlineAlert variant="error" message={formError} />}
            <FormField label="Expense Title" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Electricity Bill" />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Category" required>
                <NativeSelect
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as ExpenseCategory)}
                >
                  {Object.values(ExpenseCategory).map((c) => (
                    <option key={c} value={c}>
                      {EXPENSE_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField label="Amount (₹)" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Payment Method" required>
                <NativeSelect
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  {Object.values(PaymentMethod).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField label="Date" required>
                <Input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
              </FormField>
            </div>
            <FormField label="Description">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                Save Expense
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
