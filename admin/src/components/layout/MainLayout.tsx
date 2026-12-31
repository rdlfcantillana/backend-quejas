import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { LoadingState } from '@/components/shared/LoadingState';
import { useAuthStore } from '@/stores/auth.store';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { useOrgName } from '@/hooks/useOrgName';
import { getPageTitle } from './nav-config';
import { CommandPalette } from './CommandPalette';
import { isCommandPaletteShortcut } from '@/lib/commandPalette';

export function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const paletteTriggerRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const role = useAuthStore((state) => state.user?.role);
  const orgName = useOrgName();

  useEffect(() => {
    document.title = `${getPageTitle(location.pathname, role)} · ${orgName}`;
  }, [location.pathname, role, orgName]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isCommandPaletteShortcut(event)) return;
      event.preventDefault();
      setPaletteOpen((current) => !current);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground supports-[height:100dvh]:h-[100dvh]">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:outline-2 focus:outline-offset-2 focus:outline-ring"
      >
        Saltar al contenido
      </a>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          onOpenMenu={() => setMenuOpen(true)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          commandPaletteTriggerRef={paletteTriggerRef}
        />
        <main
          id="contenido-principal"
          tabIndex={-1}
          data-scroll-region
          className="flex-1 overflow-y-auto px-4 pb-8 pt-5 focus-visible:outline-none sm:px-6 lg:px-8"
        >
          <div key={location.pathname} className="page-enter mx-auto w-full max-w-[1500px]">
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      {paletteOpen && (
        <CommandPalette
          open
          onClose={() => setPaletteOpen(false)}
          triggerRef={paletteTriggerRef}
        />
      )}
    </div>
  );
}
