import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { LoadingState } from '@/components/shared/LoadingState';
import { useAuthStore } from '@/stores/auth.store';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { useOrgName } from '@/hooks/useOrgName';
import { getPageTitle } from './nav-config';

export function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const role = useAuthStore((state) => state.user?.role);
  const orgName = useOrgName();

  useEffect(() => {
    document.title = `${getPageTitle(location.pathname, role)} — ${orgName}`;
  }, [location.pathname, role, orgName]);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground supports-[height:100dvh]:h-[100dvh]">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header onOpenMenu={() => setMenuOpen(true)} />
        <main
          data-scroll-region
          className="surface-glow flex-1 overflow-y-auto px-4 pb-8 pt-5 sm:px-6 lg:px-8"
        >
          <div key={location.pathname} className="page-enter">
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
