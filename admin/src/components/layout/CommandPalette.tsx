import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { listComplaints } from '@/api/complaints';
import { listUsers } from '@/api/users';
import { Badge } from '@/components/ui/Badge';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  flattenPaletteSections,
  movePaletteIndex,
  buildPaletteSections,
  type PaletteItem,
} from '@/lib/commandPalette';
import { statusBadgeTone, statusLabel } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth.store';
import { getNavSections } from './nav-config';

const FOCUSABLE = 'input:not([disabled]), button:not([disabled])';
const PALETTE_QUERY_LIMIT = 5;

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

export function CommandPalette({ open, onClose, triggerRef }: CommandPaletteProps) {
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role);
  const listboxId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [activeState, setActiveState] = useState<{ key: string; index: number }>({
    key: '',
    index: 0,
  });
  const debouncedQuery = useDebouncedValue(query, 200).trim();
  const trimmedQuery = query.trim();

  const canSearchComplaints = role === 'ADMIN' || role === 'SUPPORT';
  const canSearchUsers = role === 'ADMIN';

  const pages = useMemo(
    () =>
      getNavSections(role).flatMap((section) =>
        section.items.map((item) => ({ to: item.to, label: item.label })),
      ),
    [role],
  );

  const complaintsQuery = useQuery({
    queryKey: ['command-palette', 'complaints', debouncedQuery],
    queryFn: () =>
      listComplaints(
        { q: debouncedQuery, limit: PALETTE_QUERY_LIMIT },
        { silentError: true },
      ),
    enabled: open && canSearchComplaints && debouncedQuery.length > 0,
    staleTime: 30_000,
  });

  const usersQuery = useQuery({
    queryKey: ['command-palette', 'users', debouncedQuery],
    queryFn: () =>
      listUsers(
        { q: debouncedQuery, limit: PALETTE_QUERY_LIMIT },
        { silentError: true },
      ),
    enabled: open && canSearchUsers && debouncedQuery.length > 0,
    staleTime: 30_000,
  });

  const searching =
    open &&
    trimmedQuery.length > 0 &&
    ((canSearchComplaints && (trimmedQuery !== debouncedQuery || complaintsQuery.isFetching)) ||
      (canSearchUsers && (trimmedQuery !== debouncedQuery || usersQuery.isFetching)));

  const sections = buildPaletteSections({
    pages,
    complaints:
      open && canSearchComplaints && debouncedQuery.length > 0
        ? (complaintsQuery.data?.data ?? [])
        : [],
    users:
      open && canSearchUsers && debouncedQuery.length > 0
        ? (usersQuery.data?.data ?? [])
        : [],
    query,
  });
  const flatItems = flattenPaletteSections(sections);
  const listKey = `${debouncedQuery}|${flatItems.map((item) => item.id).join('|')}`;
  const rawActiveIndex = activeState.key === listKey ? activeState.index : 0;
  const activeIndex =
    rawActiveIndex >= 0 && rawActiveIndex < flatItems.length ? rawActiveIndex : 0;
  const activeItem = flatItems[activeIndex] ?? null;
  const setActiveIndex = (next: number | ((current: number) => number)) => {
    setActiveState((previous) => {
      const current = previous.key === listKey ? previous.index : 0;
      return {
        key: listKey,
        index: typeof next === 'function' ? next(current) : next,
      };
    });
  };

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const trigger = triggerRef?.current;
    document.body.style.overflow = 'hidden';
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [open, triggerRef]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const option = document.getElementById(`command-palette-option-${activeIndex}`);
    option?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  if (!open) return null;

  const selectItem = (item: PaletteItem) => {
    onClose();
    navigate(item.to);
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) =>
        movePaletteIndex(current, 1, flatItems.length),
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) =>
        movePaletteIndex(current, -1, flatItems.length),
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (activeItem) selectItem(activeItem);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(FOCUSABLE),
    ).filter((element) => !element.hasAttribute('disabled'));
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  const sectionOffsets = sections.map((_, sectionIndex) =>
    sections
      .slice(0, sectionIndex)
      .reduce((total, section) => total + section.items.length, 0),
  );

  return (
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-start justify-center bg-overlay p-4 pt-[10vh] backdrop-blur-[2px] sm:pt-[14vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Búsqueda rápida"
        onKeyDown={handlePanelKeyDown}
        className="modal-panel flex max-h-[70vh] w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-modal"
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search
            size={18}
            aria-hidden="true"
            className="shrink-0 text-muted-foreground"
          />
          <label htmlFor={`${listboxId}-input`} className="sr-only">
            Buscar quejas, usuarios o páginas
          </label>
          <input
            ref={inputRef}
            id={`${listboxId}-input`}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              activeItem ? `command-palette-option-${activeIndex}` : undefined
            }
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscar quejas, usuarios o páginas…"
            autoComplete="off"
            spellCheck={false}
            className="h-12 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar búsqueda rápida"
            title="Cerrar (Esc)"
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {searching && (
            <p
              role="status"
              className="px-2.5 py-1.5 text-xs text-muted-foreground"
            >
              Buscando…
            </p>
          )}
          <div
            id={listboxId}
            role="listbox"
            aria-label="Resultados de búsqueda"
            className="space-y-2"
          >
            {sections.map((section, sectionIndex) => {
              const headingId = `${listboxId}-${section.title}`;
              const startIndex = sectionOffsets[sectionIndex] ?? 0;
              return (
                <div
                  key={section.title}
                  role="group"
                  aria-labelledby={headingId}
                  className="space-y-0.5"
                >
                  <p
                    id={headingId}
                    className="px-2.5 pb-1 pt-2 text-xs font-semibold text-muted-foreground"
                  >
                    {section.title}
                  </p>
                  {section.items.map((item, itemIndex) => {
                    const index = startIndex + itemIndex;
                    const active = index === activeIndex;
                    return (
                      <div
                        key={item.id}
                        id={`command-palette-option-${index}`}
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setActiveIndex(index)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectItem(item)}
                        className={
                          active
                            ? 'flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-primary-soft px-2.5 py-2 text-sm text-primary-soft-foreground transition-colors motion-reduce:transition-none'
                            : 'flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-muted motion-reduce:transition-none'
                        }
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {item.label}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {item.description}
                          </span>
                        </span>
                        {item.kind === 'complaint' && item.status && (
                          <Badge tone={statusBadgeTone(item.status)}>
                            {statusLabel(item.status)}
                          </Badge>
                        )}
                        {item.kind === 'user' && (
                          <Badge tone="primary">Usuario</Badge>
                        )}
                        {active && (
                          <CornerDownLeft
                            size={14}
                            aria-hidden="true"
                            className="shrink-0 text-muted-foreground"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          {flatItems.length === 0 && !searching && (
            <p className="px-2.5 py-6 text-center text-sm text-muted-foreground">
              {trimmedQuery
                ? `Sin resultados para «${trimmedQuery}»`
                : 'Escribe para buscar o elige una página.'}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-3 py-2 text-xs text-muted-foreground">
          <span>
            <kbd className="rounded border border-border bg-muted px-1 font-sans">↑</kbd>{' '}
            <kbd className="rounded border border-border bg-muted px-1 font-sans">↓</kbd>{' '}
            navegar
          </span>
          <span>
            <kbd className="rounded border border-border bg-muted px-1 font-sans">Enter</kbd>{' '}
            abrir
          </span>
          <span>
            <kbd className="rounded border border-border bg-muted px-1 font-sans">Esc</kbd>{' '}
            cerrar
          </span>
        </div>
      </div>
    </div>
  );
}
