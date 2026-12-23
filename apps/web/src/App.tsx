import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Role } from '@barber-pos/shared';
import { AuthProvider } from '@/stores/auth-context';
import { CookieConsentBanner } from '@/components/cookie-consent-banner';
import { ProtectedRoute } from '@/routes/protected-route';
import { OwnerLayout } from '@/layouts/owner-layout';
import { LoginPage } from '@/pages/login-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { EmployeesPage } from '@/pages/employees-page';
import { EmployeeDetailPage } from '@/pages/employee-detail-page';
import { ProductsPage } from '@/pages/products-page';
import { ProductDetailPage } from '@/pages/product-detail-page';
import { CategoriesPage } from '@/pages/categories-page';
import { ServicesPage } from '@/pages/services-page';
import { InventoryPage } from '@/pages/inventory-page';
import { SuppliersPage } from '@/pages/suppliers-page';
import { PurchasesPage } from '@/pages/purchases-page';
import { CustomersPage } from '@/pages/customers-page';
import { CustomerDetailPage } from '@/pages/customer-detail-page';
import { BillsPage } from '@/pages/bills-page';
import { BillDetailPage } from '@/pages/bill-detail-page';
import { ExpensesPage } from '@/pages/expenses-page';
import { ReportsPage } from '@/pages/reports-page';
import { SettingsPage } from '@/pages/settings-page';
import { AuditLogsPage } from '@/pages/audit-logs-page';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute allowedRoles={[Role.OWNER]} />}>
        <Route path="/owner" element={<OwnerLayout />}>
          <Route index element={<Navigate to="/owner/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="employees/:id" element={<EmployeeDetailPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/:id" element={<ProductDetailPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="suppliers" element={<SuppliersPage />} />
          <Route path="purchases" element={<PurchasesPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="customers/:id" element={<CustomerDetailPage />} />
          <Route path="bills" element={<BillsPage />} />
          <Route path="bills/:id" element={<BillDetailPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="audit-logs" element={<AuditLogsPage />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/owner/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/owner/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
          <CookieConsentBanner />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
