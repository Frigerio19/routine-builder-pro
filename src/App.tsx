import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useSearchParams, useParams } from "react-router-dom";
import { lazy, Suspense } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { BrandProvider } from "@/contexts/BrandContext";

// Páginas livianas que necesitan estar disponibles de inmediato
// (entrada del cliente y login del admin)
import LoginPage from "@/pages/LoginPage";
import PortalLoginPage from "@/pages/PortalLoginPage";
import InstallPage from "@/pages/InstallPage";
import LandingPage from "@/pages/LandingPage";
import SignupPage from "@/pages/SignupPage";
import ThanksPage from "@/pages/ThanksPage";
import OpenClientPortal from "@/pages/OpenClientPortal";

// Resto en bundles separados → la app del cliente no descarga el panel admin
const ForgotPasswordPage = lazy(() => import("@/pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@/pages/ResetPasswordPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const ClientsPage = lazy(() => import("@/pages/ClientsPage"));
const ClientDetailPage = lazy(() => import("@/pages/ClientDetailPage"));
const ExercisesPage = lazy(() => import("@/pages/ExercisesPage"));
const RoutineBuilderPage = lazy(() => import("@/pages/RoutineBuilderPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const TemplatesPage = lazy(() => import("@/pages/TemplatesPage"));
const TemplateBuilderPage = lazy(() => import("@/pages/TemplateBuilderPage"));
const PreviewClientePage = lazy(() => import("@/pages/PreviewClientePage"));
const AppLayout = lazy(() => import("@/components/AppLayout"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const ClientPortalPage = lazy(() => import("@/pages/ClientPortalPage"));

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/studio" replace />;
  return <>{children}</>;
}

// Root: landing for visitors, dashboard for the logged-in coach
function RootRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  if (user) return <Navigate to="/studio" replace />;
  return <LandingPage />;
}

// Backwards-compat redirect that preserves the dynamic :id/:programId segment
function RedirectWithParams({ base }: { base: string }) {
  const { id, programId } = useParams();
  return <Navigate to={`${base}/${id ?? programId ?? ""}`} replace />;
}

function RoutineBuilderWrapper() {
  const [searchParams] = useSearchParams();
  const key = searchParams.get("template") || searchParams.get("client") || "new";
  return <RoutineBuilderPage key={key} />;
}

const PageFallback = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <BrandProvider>
          <Sonner position="top-center" />
          <BrowserRouter>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<RootRoute />} />
                <Route path="/registro" element={<SignupPage />} />
                <Route path="/gracias" element={<ThanksPage />} />
                <Route path="/login" element={<AuthRoute><LoginPage /></AuthRoute>} />
                <Route path="/forgot-password" element={<AuthRoute><ForgotPasswordPage /></AuthRoute>} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/open/:token" element={<OpenClientPortal />} />
                <Route path="/portal-login" element={<PortalLoginPage />} />
                <Route path="/descargar" element={<InstallPage />} />
                <Route path="/instalar" element={<InstallPage />} />
                <Route path="/c/:token" element={<ClientPortalPage />} />
                <Route path="/studio" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                  <Route path="preview-cliente/:programId" element={<PreviewClientePage />} />
                  <Route index element={<DashboardPage />} />
                  <Route path="clients" element={<ClientsPage />} />
                  <Route path="clients/:id" element={<ClientDetailPage />} />
                  <Route path="exercises" element={<ExercisesPage />} />
                  <Route path="routines/new" element={<RoutineBuilderWrapper />} />
                  <Route path="routines/:id" element={<RoutineBuilderPage />} />
                  <Route path="templates" element={<TemplatesPage />} />
                  <Route path="templates/new" element={<TemplateBuilderPage />} />
                  <Route path="templates/:id" element={<TemplateBuilderPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>
                {/* Backwards compat: old admin URLs (/clients, /routines/..., etc.) → redirect under /studio */}
                <Route path="/clients" element={<Navigate to="/studio/clients" replace />} />
                <Route path="/clients/:id" element={<RedirectWithParams base="/studio/clients" />} />
                <Route path="/exercises" element={<Navigate to="/studio/exercises" replace />} />
                <Route path="/routines/new" element={<Navigate to="/studio/routines/new" replace />} />
                <Route path="/routines/:id" element={<RedirectWithParams base="/studio/routines" />} />
                <Route path="/templates" element={<Navigate to="/studio/templates" replace />} />
                <Route path="/templates/new" element={<Navigate to="/studio/templates/new" replace />} />
                <Route path="/templates/:id" element={<RedirectWithParams base="/studio/templates" />} />
                <Route path="/settings" element={<Navigate to="/studio/settings" replace />} />
                <Route path="/preview-cliente/:programId" element={<RedirectWithParams base="/studio/preview-cliente" />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </BrandProvider>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
