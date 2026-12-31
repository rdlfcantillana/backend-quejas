import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronLeft, Megaphone, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { fullName, initials } from '@/lib/format';
import { roleLabel } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth.store';
import { useOrgName } from '@/hooks/useOrgName';
import { getNavSections, type NavSection } from './nav-config';

const STORAGE_KEY = 'ql-sidebar-collapsed';

function readCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const orgName = useOrgName();
  const user = useAuthStore((state) => state.user);
  const isDesktop = useIsDesktop();
  const isMobile = !isDesktop;
  const rail = collapsed && !isMobile;

  const sections: NavSection[] = user?.mustChangePassword
    ? [
        {
          title: 'General',
          items: [{ to: '/profile', label: 'Mi perfil', icon: UserRound }],
        },
      ]
    : getNavSections(user?.role);

  useEffect(() => {
    if (!open || !isMobile) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, isMobile, onClose]);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* almacenamiento no disponible: el rail dura la sesión */
      }
      return next;
    });
  };

  return (
    <>
      <div
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-40 bg-overlay backdrop-blur-[1px] transition-opacity duration-200 motion-reduce:transition-none lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        aria-hidden="true"
      />

      <aside
        aria-label="Menú principal"
        className={cn(
          'flex flex-col border-r border-border bg-card pt-safe ps-safe text-card-foreground',
          'transition-[width,transform] duration-300 ease-out motion-reduce:transition-none',
          'lg:relative lg:z-auto lg:translate-x-0 lg:pointer-events-auto lg:visible',
          collapsed ? 'lg:w-[4.5rem]' : 'lg:w-64',
          'fixed bottom-0 left-0 top-0 z-50 w-72 max-w-[85vw] lg:static lg:max-w-none',
          open
            ? 'visible translate-x-0'
            : 'invisible -translate-x-full pointer-events-none',
        )}
      >
        <div
          className={cn(
            'flex min-h-16 items-center gap-2 border-b border-border px-4',
            rail && 'justify-center px-2',
          )}
        >
          {rail ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={`${orgName}. Expandir menú`}
              aria-expanded={false}
              title={orgName}
              className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              <Megaphone size={18} aria-hidden="true" />
            </button>
          ) : (
            <>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Megaphone size={18} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-lg font-bold leading-5 tracking-tight text-foreground">
                  {orgName}
                </span>
                <span className="mt-0.5 block truncate text-xs font-medium text-muted-foreground">
                  Panel administrativo
                </span>
              </span>
            </>
          )}

          {!rail && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => (isMobile ? onClose() : toggleCollapsed())}
              className="ml-auto shrink-0 text-muted-foreground"
              title={isMobile ? 'Cerrar menú' : 'Colapsar menú'}
              aria-label={isMobile ? 'Cerrar menú' : 'Colapsar menú'}
              aria-expanded={!collapsed}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </Button>
          )}
        </div>

        <nav
          className="flex flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-2 py-4"
          aria-label="Secciones"
        >
          {sections.map((section) => (
            <div key={section.title} className="space-y-1">
              {rail ? (
                <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden="true" />
              ) : (
                <p className="px-3 pb-1.5 text-label-caps uppercase text-muted-foreground">
                  {section.title}
                </p>
              )}
              {section.items.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={onClose}
                  title={rail ? link.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors lg:min-h-9',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      'motion-reduce:transition-none',
                      rail && 'justify-center px-0',
                      isActive
                        ? 'bg-primary-soft font-semibold text-primary-soft-foreground shadow-chip'
                        : 'font-medium text-muted-foreground hover:bg-surface-container-low hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <link.icon size={18} className="shrink-0" aria-hidden="true" />
                      {rail ? (
                        <span className="sr-only">{link.label}</span>
                      ) : (
                        <>
                          <span className="truncate">{link.label}</span>
                          {isActive && (
                            <span className="ml-auto flex shrink-0 items-center gap-1.5">
                              <span
                                className="size-1.5 shrink-0 rounded-full bg-primary"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <footer className="shrink-0 border-t border-border p-2 pb-[max(0.5rem,var(--safe-bottom))]">
          <div
            className={cn(
              'flex items-center gap-2 rounded-lg px-1.5 py-1',
              rail && 'justify-center px-0',
            )}
          >
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[0.6875rem] font-bold text-primary-soft-foreground"
              aria-hidden="true"
            >
              {initials(fullName(user))}
            </span>
            {rail ? (
              <span className="sr-only">
                {fullName(user)} · {roleLabel(user?.role)}
              </span>
            ) : (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-foreground">
                  {fullName(user)}
                </p>
                <p className="truncate text-[0.6875rem] text-muted-foreground">
                  {roleLabel(user?.role)}
                </p>
              </div>
            )}
          </div>
        </footer>
      </aside>
    </>
  );
}
