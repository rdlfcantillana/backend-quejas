import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export interface RowAction {
  id: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  hint?: string;
}

interface Props {
  label: string;
  actions: RowAction[];
  className?: string;
}

const ITEM =
  'flex min-h-11 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none';

export function RowActionsMenu({ label, actions, className }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const first = menuRef.current?.querySelector<HTMLElement>(
      '[role="menuitem"]:not([disabled])',
    );
    const frame = requestAnimationFrame(() => first?.focus());

    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (actions.length === 0) return null;

  const move = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled])',
      ) ?? [],
    );
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : event.key === 'ArrowDown'
            ? (index + 1) % items.length
            : (index - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <Button
        ref={triggerRef}
        variant="ghost"
        size="icon-sm"
        aria-label={`Acciones para ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="text-muted-foreground"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </Button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Acciones para ${label}`}
          onKeyDown={move}
          className="absolute right-0 top-[calc(100%+0.25rem)] z-30 w-60 rounded-lg border border-border bg-card p-1 shadow-overlay"
        >
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                title={action.hint}
                className={cn(
                  ITEM,
                  action.hint ? 'items-start' : 'items-center',
                  action.tone === 'danger'
                    ? 'text-destructive hover:bg-destructive-soft'
                    : 'text-foreground hover:bg-muted',
                )}
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                  action.onSelect();
                }}
              >
                {Icon && (
                  <Icon
                    size={15}
                    aria-hidden="true"
                    className={
                      action.hint
                        ? 'mt-0.5 shrink-0'
                        : action.tone === 'danger'
                          ? 'text-destructive'
                          : 'text-muted-foreground'
                    }
                  />
                )}
                <span className="flex min-w-0 flex-col">
                  <span>{action.label}</span>
                  {action.hint && (
                    <span className="mt-0.5 text-xs font-normal leading-snug text-muted-foreground">
                      {action.hint}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
