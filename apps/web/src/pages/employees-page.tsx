import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, KeyRound, Pencil, Plus, Search } from 'lucide-react';
import {
  ALL_PERMISSIONS,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  PERMISSION_LABELS,
  Permission,
  UserStatus,
  type AuthUser,
} from '@barber-pos/shared';
import { api } from '@/lib/api-client';
import { formatDateIST } from '@/lib/utils';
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
import { Input, NativeSelect } from '@/components/ui/input';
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

export function EmployeesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AuthUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [jobRole, setJobRole] = useState('Barber');
  const [password, setPassword] = useState('');
  const [permissions, setPermissions] = useState<Permission[]>(DEFAULT_EMPLOYEE_PERMISSIONS);
  const [formError, setFormError] = useState('');

  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['employees', search, statusFilter, page],
    queryFn: () =>
      api.getPaginated<AuthUser>('/employees', {
        search: search || undefined,
        status: statusFilter || undefined,
        page,
        limit: 20,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return api.patch<AuthUser>(`/employees/${editing.id}`, {
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          employeeCode: employeeCode.trim() || undefined,
          jobRole: jobRole.trim() || undefined,
          permissions,
        });
      }
      return api.post<AuthUser>('/employees', {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        employeeCode: employeeCode.trim() || undefined,
        jobRole: jobRole.trim() || undefined,
        password,
        permissions,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['employees'] });
      setModalOpen(false);
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const statusMutation = useMutation({
    mutationFn: (emp: AuthUser) =>
      api.patch(`/employees/${emp.id}/status`, {
        status: emp.status === UserStatus.ACTIVE ? UserStatus.INACTIVE : UserStatus.ACTIVE,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['employees'] }),
  });

  const resetMutation = useMutation({
    mutationFn: () =>
      api.post(`/employees/${resetTarget?.id}/reset-password`, { newPassword }),
    onSuccess: () => {
      setResetTarget(null);
      setNewPassword('');
      setResetError('');
    },
    onError: (err) => setResetError((err as Error).message),
  });

  const togglePermission = (perm: Permission) => {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setEmployeeCode('');
    setJobRole('Barber');
    setPassword('');
    setPermissions([...DEFAULT_EMPLOYEE_PERMISSIONS]);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (emp: AuthUser) => {
    setEditing(emp);
    setFullName(emp.fullName);
    setPhone(emp.phone);
    setEmail(emp.email ?? '');
    setEmployeeCode(emp.employeeCode ?? '');
    setJobRole(emp.jobRole ?? 'Barber');
    setPermissions(emp.permissions ?? []);
    setFormError('');
    setModalOpen(true);
  };

  const employees = data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Employees"
        description="Manage barber shop staff accounts, status, and backend-enforced permissions."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Employee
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
            placeholder="Search name, phone, code..."
            className="pl-8"
          />
        </div>
        <NativeSelect
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="sm:w-44"
        >
          <option value="">All Statuses</option>
          <option value={UserStatus.ACTIVE}>Active</option>
          <option value={UserStatus.INACTIVE}>Inactive</option>
        </NativeSelect>
      </div>

      {isError && (
        <ErrorBanner message={(error as Error).message} onRetry={() => void refetch()} />
      )}

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading employees...</div>
        ) : employees.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No employees yet"
              description="Create employee accounts so your barbers can sign in to the future POS."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Employee
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((emp) => (
                  <TableRow key={emp.id}>
                    <TableCell>
                      <Link
                        to={`/owner/employees/${emp.id}`}
                        className="font-medium text-foreground hover:text-accent hover:underline"
                      >
                        {emp.fullName}
                      </Link>
                      <div className="text-xs text-muted-foreground">{emp.jobRole ?? 'Barber'}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{emp.employeeCode ?? '—'}</TableCell>
                    <TableCell className="text-xs">{emp.phone}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {emp.permissions.length} granted
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateIST(emp.joiningDate)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={emp.status === UserStatus.ACTIVE ? 'success' : 'neutral'}>
                        {emp.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => statusMutation.mutate(emp)}>
                          {emp.status === UserStatus.ACTIVE ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button asChild variant="ghost" size="icon" aria-label="View employee">
                          <Link to={`/owner/employees/${emp.id}`}>
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(emp)} aria-label="Edit employee">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setResetTarget(emp);
                            setNewPassword('');
                            setResetError('');
                          }}
                          aria-label="Reset password"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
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

      {/* Add / Edit Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Employee' : 'Add Employee'}</DialogTitle>
            <DialogDescription>
              All permissions are enforced server-side by NestJS guards.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError('');
              if (!fullName.trim() || !phone.trim()) {
                return setFormError('Full name and phone number are required');
              }
              if (!editing && password.length < 8) {
                return setFormError('Password must be at least 8 characters with A-Z, a-z, and a number');
              }
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            {formError && <InlineAlert variant="error" message={formError} />}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Full Name" required>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Rohan Sharma" />
              </FormField>
              <FormField label="Phone Number" required>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Email (optional)">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </FormField>
              <FormField label="Employee Code">
                <Input value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} placeholder="EMP-001" />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Job Role">
                <Input value={jobRole} onChange={(e) => setJobRole(e.target.value)} placeholder="Senior Barber" />
              </FormField>
              {!editing && (
                <FormField label="Initial Password" required hint="Min 8 chars, A-Z, a-z, 0-9">
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </FormField>
              )}
            </div>
            <div>
              <div className="mb-2 text-xs font-medium text-foreground">Permissions</div>
              <div className="grid grid-cols-1 gap-2 rounded-md border border-border bg-canvas p-3 sm:grid-cols-2">
                {ALL_PERMISSIONS.map((perm) => (
                  <label key={perm} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={permissions.includes(perm)}
                      onChange={() => togglePermission(perm)}
                    />
                    {PERMISSION_LABELS[perm]}
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save Employee'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new password for {resetTarget?.fullName}. Active sessions will be revoked.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              resetMutation.mutate();
            }}
            className="space-y-3"
          >
            {resetError && <InlineAlert variant="error" message={resetError} />}
            <FormField label="New Password" required hint="Min 8 chars, A-Z, a-z, 0-9">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={resetMutation.isPending}>
                Reset Password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
