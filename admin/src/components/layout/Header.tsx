import { useEffect, useRef, useState, type RefObject } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, KeyRound, LogOut, Menu, Search, UserRound } from 'lucide-react';
import { authApi } from '@/api/auth';
import { ChangePasswordModal } from '@/components/auth/ChangePasswordModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { fullName, initials } from '@/lib/format';
import { roleLabel } from '@/lib/labels';
import { cn } from '@/lib/cn';
import { useRealtimeStatus } from '@/hooks/useRealtimeStatus';
import { offlineIndicatorDelayMs } from '@/lib/realtime';
import { useAuthStore } from '@/stores/auth.store';
import { getPageTitle } from './nav-config';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';

const OFFLINE_INDICATOR_DELAY_MS = 3000;

interface HeaderProps {
  onOpenMenu?: () => void;
  onOpenCommandPalette?: () => void;
  commandPaletteTriggerRef?: RefObject<HTMLButtonElement | null>;
}

export function Header({
  onOpenMenu,
  onOpenCommandPalette,
  commandPaletteTriggerRef,
}: HeaderProps) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const title = getPageTitle(location.pathname, user?.role);

  const [menuOpen, setMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [showOffline, setShowOffline] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const realtimeConnected = useRealtimeStatus();
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onOffline = () => setBrowserOffline(true);
    const onOnline = () => setBrowserOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    if (realtimeConnected) {
      const resetTimer = window.setTimeout(() => setShowOffline(false), 0);
      return () => window.clearTimeout(resetTimer);
    }
    const delay = offlineIndicatorDelayMs(!browserOffline, OFFLINE_INDICATOR_DELAY_MS);
    const timer = window.setTimeout(() => setShowOffline(true), delay);
    return () => window.clearTimeout(timer);
  }, [realtimeConnected, browserOffline]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const openProfile = () => {
    setMenuOpen(false);
    navigate('/profile');
  };

  const openChangePassword = () => {
    setMenuOpen(false);
    setChangePasswordOpen(true);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await authApi.logout();
    } catch {
      /* la sesión local se limpia igual */
    } finally {
      logout();
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex min-h-14 items-center gap-2 border-b border-border bg-card px-3 pt-safe sm:px-6">
      {onOpenMenu && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenMenu}
          className="shrink-0 lg:hidden"
          title="Abrir menú"
          aria-label="Abrir menú"
        >
          <Menu size={20} aria-hidden="true" />
        </Button>
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.9375rem] font-semibold leading-5 text-foreground">
          {title}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        <div role="status" aria-live="polite" className="flex items-center">
          {!realtimeConnected && showOffline && (
            <span className="inline-flex min-h-6 items-center gap-1.5 rounded-full bg-warning-soft px-2 py-1 text-label-md text-warning-foreground">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warning" />
              <span className="sr-only sm:not-sr-only">Sin conexión en vivo</span>
            </span>
          )}
        </div>

        {onOpenCommandPalette && (
          <button
            ref={commandPaletteTriggerRef}
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Abrir búsqueda rápida"
            title="Buscar o ir a (⌘K)"
            aria-keyshortcuts="Meta+K Control+K"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-outline-variant bg-card px-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:min-h-8 sm:px-3"
          >
            <Search size={15} aria-hidden="true" />
            <span className="hidden text-[0.8125rem] font-medium sm:inline">Buscar</span>
            <kbd className="hidden rounded-sm border border-border bg-surface-container-low px-1 font-sans text-[0.6875rem] font-semibold text-muted-foreground md:inline">
              ⌘K
            </kbd>
          </button>
        )}

        <NotificationBell />
        <ThemeToggle />

        <div className="relative" ref={menuRef}>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="ml-0.5 flex min-h-11 items-center gap-1.5 rounded-md border border-transparent py-1 pl-1 pr-1.5 transition-colors hover:border-border hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:min-h-9 sm:pl-1.5"
          >
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-[0.6875rem] font-bold text-primary-soft-foreground"
            >
              {initials(fullName(user))}
            </span>
            <span className="hidden min-w-0 text-left lg:block">
              <span className="block max-w-32 truncate text-xs font-semibold leading-tight text-foreground">
                {fullName(user)}
              </span>
              <span className="block max-w-32 truncate text-[0.6875rem] leading-tight text-muted-foreground">
                {roleLabel(user?.role)}
              </span>
            </span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={cn(
                'shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                menuOpen && 'rotate-180',
              )}
            />
            <span className="sr-only">Menú de cuenta</span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Cuenta"
              className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 overflow-hidden rounded-lg border border-border bg-card shadow-overlay"
            >
              <div className="border-b border-border px-3.5 py-3">
                <p className="truncate text-sm font-semibold text-foreground">{fullName(user)}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                <Badge tone="primary" className="mt-1.5">
                  {roleLabel(user?.role)}
                </Badge>
              </div>

              <div className="p-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={openProfile}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:min-h-8"
                >
                  <UserRound size={16} aria-hidden="true" className="text-muted-foreground" />
                  Mi perfil
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={openChangePassword}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:min-h-8"
                >
                  <KeyRound size={16} aria-hidden="true" className="text-muted-foreground" />
                  Cambiar contraseña
                </button>
              </div>

              <div className="border-t border-border p-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleLogout()}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-destructive transition-colors hover:bg-destructive-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:min-h-8"
                >
                  <LogOut size={16} aria-hidden="true" />
                  Cerrar sesión
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      </header>

      <ChangePasswordModal
        open={changePasswordOpen}
        forced={false}
        onClose={() => setChangePasswordOpen(false)}
      />
    </>
  );
}
