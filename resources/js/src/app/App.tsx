import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/app/AuthContext';
import { AccessibilityProvider } from '@/app/AccessibilityContext';
import { StayScreenProvider } from '@/app/StayScreenContext';
import { OfflineSyncProvider } from '@/offline/useOfflineSync';
import { ToastProvider } from '@/components/native/ToastProvider';
import { AppLayout } from '@/layouts/AppLayout';
import { LoginPage } from '@/modules/auth/LoginPage';
import { RegisterPage } from '@/modules/auth/RegisterPage';
import { GoogleCallbackPage } from '@/modules/auth/GoogleCallbackPage';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { FarmsPage } from '@/modules/farms/FarmsPage';
import { FarmDetailPage } from '@/modules/farms/FarmDetailPage';
import { CropCyclesPage } from '@/modules/crops/CropCyclesPage';
import { CropCycleDetailPage } from '@/modules/crops/CropCycleDetailPage';
import { CropCatalogPage } from '@/modules/crops/CropCatalogPage';
import { OrganizationsPage } from '@/modules/organizations/OrganizationsPage';
import { OfflineQueuePage } from '@/modules/offline/OfflineQueuePage';
import { SettingsPage } from '@/modules/settings/SettingsPage';
import { IoTMonitoringPage } from '@/modules/monitoring/IoTMonitoringPage';
import { AutomationPage } from '@/modules/automation/AutomationPage';
import { AiAssistantPage } from '@/modules/ai-assistant/AiAssistantPage';
import { RecommendationsPage } from '@/modules/recommendations/RecommendationsPage';
import { MentoringPage } from '@/modules/mentoring/MentoringPage';
import { EducationPage } from '@/modules/education/EducationPage';
import { FieldDecisionPage } from '@/modules/decision/FieldDecisionPage';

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
        Memuat ruang kerja Platform TERRA...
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
      <ToastProvider>
        <AuthProvider>
          <OfflineSyncProvider>
            <BrowserRouter>
              <AccessibilityProvider>
                <StayScreenProvider>
                  <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />

                    <Route element={<ProtectedRoutes />}>
                      <Route path="/" element={<DashboardPage />} />
                      <Route path="/farms" element={<FarmsPage />} />
                      <Route path="/farms/:farmId" element={<FarmDetailPage />} />
                      <Route path="/crop-cycles" element={<CropCyclesPage />} />
                      <Route path="/crop-cycles/:cycleId" element={<CropCycleDetailPage />} />
                      <Route path="/monitoring" element={<IoTMonitoringPage />} />
                      <Route path="/automation" element={<AutomationPage />} />
                      <Route path="/recommendations" element={<RecommendationsPage />} />
                      <Route path="/field-decision" element={<FieldDecisionPage />} />
                      <Route path="/ai-assistant" element={<AiAssistantPage />} />
                      <Route path="/mentoring" element={<MentoringPage />} />
                      <Route path="/academy" element={<EducationPage />} />
                      <Route path="/crops" element={<CropCatalogPage />} />
                      <Route path="/organizations" element={<OrganizationsPage />} />
                      <Route path="/offline-queue" element={<OfflineQueuePage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </StayScreenProvider>
              </AccessibilityProvider>
            </BrowserRouter>
          </OfflineSyncProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

