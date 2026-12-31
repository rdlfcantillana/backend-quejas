import { lazy, Suspense, useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { MainLayout } from '@/components/layout/MainLayout';
import { LoginPage } from '@/pages/login/LoginPage';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { RouteFallback } from '@/components/shared/RouteFallback';
import { homePathForRole } from '@/lib/roles';
import { bootstrapSession, startSessionKeepAlive } from '@/lib/session';
import { connectRealtime } from '@/api/realtime';
import { useAuthStore } from '@/stores/auth.store';

const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

const DashboardPage = lazy(() =>
  import('@/pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);

const ComplaintsPage = lazy(() =>
  import('@/pages/complaints/ComplaintsPage').then((m) => ({ default: m.ComplaintsPage })),
);

const ComplaintDetailPage = lazy(() =>
  import('@/pages/complaints/ComplaintDetailPage').then((m) => ({
    default: m.ComplaintDetailPage,
  })),
);

const MapPage = lazy(() =>
  import('@/pages/map/MapPage').then((m) => ({ default: m.MapPage })),
);

const UsersPage = lazy(() =>
  import('@/pages/users/UsersPage').then((m) => ({ default: m.UsersPage })),
);

const ComplaintTypesPage = lazy(() =>
  import('@/pages/complaint-types/ComplaintTypesPage').then((m) => ({
    default: m.ComplaintTypesPage,
  })),
);

const ProfilePage = lazy(() =>
  import('@/pages/profile/ProfilePage').then((m) => ({
    default: m.ProfilePage,
  })),
);

const NotificationsPage = lazy(() =>
  import('@/pages/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);

const ResponseTemplatesPage = lazy(() =>
  import('@/pages/templates/ResponseTemplatesPage').then((m) => ({
    default: m.ResponseTemplatesPage,
  })),
);

const AuditPage = lazy(() =>
  import('@/pages/audit/AuditPage').then((m) => ({ default: m.AuditPage })),
);

const SettingsPage = lazy(() =>
  import('@/pages/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

function RealtimeBridge() {
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    if (!accessToken) return;
    const connection = connectRealtime({
      getToken: () => useAuthStore.getState().accessToken,
      queryClient,
    });
    return () => connection.disconnect();
  }, [accessToken]);

  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.querySelector('[data-scroll-region]')?.scrollTo({ top: 0 });
  }, [pathname]);

  return null;
}

function SessionRedirect() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!isAuthenticated || !user) return;

    if (user.mustChangePassword) {
      if (location.pathname !== '/profile') {
        navigate('/profile', { replace: true });
      }
      return;
    }

    if (location.pathname === '/login' || location.pathname === '/') {
      navigate(homePathForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, location.pathname, navigate]);

  return null;
}

function HomeRedirect() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);

  if (isAuthenticated && user) {
    if (user.mustChangePassword) {
      return <Navigate to="/profile" replace />;
    }
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  return <Navigate to="/login" replace />;
}

export default function App() {
  useEffect(() => {
    void bootstrapSession().then(() => startSessionKeepAlive());
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster position="bottom-right" richColors closeButton duration={5000} />
      <RealtimeBridge />
      <BrowserRouter>
        <ScrollToTop />
        <SessionRedirect />
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
            <Route path='/login' element={<LoginPage />} />
            <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
              <Route path='/dashboard' element={<DashboardPage />} />
              <Route
                path='/complaints'
                element={
                  <ProtectedRoute roles={['ADMIN', 'SUPPORT']}>
                    <ComplaintsPage mode="all" />
                  </ProtectedRoute>
                }
              />
              <Route
                path='/complaints/:id'
                element={
                  <ProtectedRoute roles={['ADMIN', 'SUPPORT', 'SE']}>
                    <ComplaintDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path='/my-complaints'
                element={
                  <ProtectedRoute roles={['SE']}>
                    <ComplaintsPage mode="assigned" />
                  </ProtectedRoute>
                }
              />
              <Route
                path='/map'
                element={
                  <ProtectedRoute roles={['ADMIN', 'SUPPORT']}>
                    <MapPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path='/users'
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path='/complaint-types'
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <ComplaintTypesPage />
                  </ProtectedRoute>
                }
              />
              <Route path='/profile' element={<ProfilePage />} />
              <Route path='/notifications' element={<NotificationsPage />} />
              <Route
                path='/response-templates'
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <ResponseTemplatesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path='/audit'
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <AuditPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path='/settings'
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path='/' element={<HomeRedirect />} />
            <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
