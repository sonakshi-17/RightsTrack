import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { type User, useSession, useSessionExpiry } from './auth/auth';
import { Login } from './auth/Login';
import { Layout } from './components/Layout';
import { ErrorNotice, Loading } from './components/States';
const catalog = () => import('./pages/CatalogPages');
const royalties = () => import('./pages/RoyaltiesPages');
const TitlesPage = lazy(() =>
  catalog().then((pages) => ({ default: pages.TitlesPage })),
);
const RightsPage = lazy(() =>
  catalog().then((pages) => ({ default: pages.RightsPage })),
);
const HoldersPage = lazy(() =>
  catalog().then((pages) => ({ default: pages.HoldersPage })),
);
const LicenseesPage = lazy(() =>
  catalog().then((pages) => ({ default: pages.LicenseesPage })),
);
const DashboardPage = lazy(() =>
  royalties().then((pages) => ({ default: pages.DashboardPage })),
);
const SalesPage = lazy(() =>
  royalties().then((pages) => ({ default: pages.SalesPage })),
);
const ReportPage = lazy(() =>
  royalties().then((pages) => ({ default: pages.ReportPage })),
);

function RequireSession({ user }: { user: User | null }) {
  const location = useLocation();
  return user ? (
    <Layout user={user} />
  ) : (
    <Navigate to="/login" replace state={{ from: location.pathname }} />
  );
}

function LoginRoute({ user }: { user: User | null }) {
  const location = useLocation();
  const from: unknown = location.state?.from;
  if (user) {
    const destination =
      typeof from === 'string' &&
      from.startsWith('/') &&
      !from.startsWith('//') &&
      from !== '/login'
        ? from
        : '/';
    return <Navigate replace to={destination} />;
  }
  return <Login />;
}

export function App() {
  const session = useSession();
  useSessionExpiry();
  if (session.isPending) return <Loading label="Checking your session…" />;
  if (session.error)
    return (
      <div className="content">
        <ErrorNotice
          error={session.error}
          retry={() => void session.refetch()}
        />
      </div>
    );

  const user = session.data ?? null;
  return (
    <Suspense fallback={<Loading label="Loading workspace page…" />}>
      <Routes>
        <Route path="/login" element={<LoginRoute user={user} />} />
        <Route element={<RequireSession user={user} />}>
          <Route index element={<DashboardPage />} />
          <Route path="/titles" element={<TitlesPage />} />
          <Route path="/rights" element={<RightsPage />} />
          <Route path="/rights-holders" element={<HoldersPage />} />
          <Route path="/licensees" element={<LicenseesPage />} />
          <Route path="/sales" element={<SalesPage />} />
          <Route path="/report" element={<ReportPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
