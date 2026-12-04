import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/app/AuthContext';
import { OfflineSyncProvider } from '@/offline/useOfflineSync';
import { AppLayout } from '@/layouts/AppLayout';
import { LoginPage } from '@/modules/auth/LoginPage';
import { RegisterPage } from '@/modules/auth/RegisterPage';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { FarmsPage } from '@/modules/farms/FarmsPage';
import { FarmDetailPage } from '@/modules/farms/FarmDetailPage';
import { CropCyclesPage } from '@/modules/crops/CropCyclesPage';
import { CropCycleDetailPage } from '@/modules/crops/CropCycleDetailPage';
import { CropCatalogPage } from '@/modules/crops/CropCatalogPage';
import { OrganizationsPage } from '@/modules/organizations/OrganizationsPage';
import { OfflineQueuePage } from '@/modules/offline/OfflineQueuePage';
import { SettingsPage } from '@/modules/settings/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function ProtectedRoutes() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Memuat ruang kerja AGRONEX...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <AppLayout />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <OfflineSyncProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route element={<ProtectedRoutes />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/farms" element={<FarmsPage />} />
                <Route path="/farms/:farmId" element={<FarmDetailPage />} />
                <Route path="/crop-cycles" element={<CropCyclesPage />} />
                <Route path="/crop-cycles/:cycleId" element={<CropCycleDetailPage />} />
                <Route path="/crops" element={<CropCatalogPage />} />
                <Route path="/organizations" element={<OrganizationsPage />} />
                <Route path="/offline-queue" element={<OfflineQueuePage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </OfflineSyncProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

