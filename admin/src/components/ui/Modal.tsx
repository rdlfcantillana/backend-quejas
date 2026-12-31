import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ModalIconTone = 'primary' | 'danger' | 'warning' | 'info' | 'success';
export type ModalSize = 'sm' | 'md' | 'lg' | 'full';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  icon?: ReactNode;
  iconTone?: ModalIconTone;
  size?: ModalSize;
  children: ReactNode;
  footer?: ReactNode;
  footerHint?: string;
  submitOnModifier?: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  dismissible?: boolean;
}

const sizes: Record<ModalSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  full: 'sm:max-w-2xl',
};

const iconTones: Record<ModalIconTone, string> = {
  primary: 'bg-primary-soft text-primary-soft-foreground',
  danger: 'bg-destructive-soft text-destructive-strong',
  warning: 'bg-warning-soft text-warning-foreground',
  info: 'bg-info-soft text-info-foreground',
  success: 'bg-success-soft text-success-foreground',
};

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  iconTone = 'primary',
  size = 'md',
  children,
  footer,
  footerHint,
  submitOnModifier,
  initialFocusRef,
  dismissible = true,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  const submitRef = useRef(submitOnModifier);
  const dismissibleRef = useRef(dismissible);
  const titleId = useId();
  const descriptionId = useId();

  const [scrolled, setScrolled] = useState(false);
  const [moreBelow, setMoreBelow] = useState(false);

  useEffect(() => {
    closeRef.current = onClose;
    submitRef.current = submitOnModifier;
    dismissibleRef.current = dismissible;
  }, [onClose, submitOnModifier, dismissible]);

  const syncScrollState = useCallback(() => {
    const el = bodyRef.current;
    if (!el) return;
    setScrolled(el.scrollTop > 4);
    setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, []);

  useEffect(() => {
    if (!open) return;
    const el = bodyRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => syncScrollState());
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [open, syncScrollState]);

  const trapTab = useCallback((event: KeyboardEvent) => {
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (focusable.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    let focusFrame: number | undefined;
    if (panel) {
      const target =
        initialFocusRef?.current ??
        bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE) ??
        panel.querySelector<HTMLElement>(FOCUSABLE) ??
        panel;
      focusFrame = requestAnimationFrame(() => target.focus());
    }

    const onKey = (event: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('.modal-panel');
      if (dialogs[dialogs.length - 1] !== panel) return;

      if (event.key === 'Escape') {
        if (!dismissibleRef.current) return;
        event.stopPropagation();
        closeRef.current();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && submitRef.current) {
        if (panelRef.current?.querySelector('[aria-busy="true"]')) return;
        event.preventDefault();
        submitRef.current();
        return;
      }

      if (event.key === 'Tab') trapTab(event);
    };

    document.addEventListener('keydown', onKey);
    return () => {
      if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
  }, [open, trapTab, initialFocusRef]);

  if (!open) return null;

  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
  const showModifierHint = Boolean(submitOnModifier);

  return createPortal(
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-end justify-center bg-overlay p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={() => {
        if (dismissible) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={cn(
          'modal-panel flex max-h-[90dvh] min-h-0 w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-modal sm:max-h-[85dvh] sm:rounded-xl',
          sizes[size],
        )}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        aria-label={title ? undefined : 'Diálogo'}
        tabIndex={-1}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-border sm:hidden"
        />

        {title && (
          <div className="sticky top-0 z-10 flex shrink-0 items-start gap-3 border-b border-border bg-card px-5 pb-4 pt-3 sm:px-6 sm:py-4">
            {icon && (
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                  iconTones[iconTone],
                )}
              >
                {icon}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h3
                id={titleId}
                className="font-display text-headline-sm text-foreground sm:text-headline-md"
              >
                {title}
              </h3>
              {description && (
                <p
                  id={descriptionId}
                  className="mt-1 text-sm leading-relaxed text-muted-foreground"
                >
                  {description}
                </p>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:h-9 sm:w-9"
                aria-label="Cerrar"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={bodyRef}
            onScroll={syncScrollState}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
          >
            {children}
          </div>
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-card to-transparent transition-opacity duration-150 motion-reduce:transition-none',
              scrolled ? 'opacity-100' : 'opacity-0',
            )}
          />
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-card to-transparent transition-opacity duration-150 motion-reduce:transition-none',
              moreBelow ? 'opacity-100' : 'opacity-0',
            )}
          />
        </div>

        {footer && (
          <div className="flex shrink-0 flex-col gap-2.5 border-t border-border bg-muted/40 px-5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3.5 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-4 sm:gap-y-2 sm:px-6 sm:py-4">
            {(footerHint || showModifierHint) && (
              <div className="flex min-w-0 items-start gap-2 text-xs leading-snug text-muted-foreground">
                {footerHint && <span className="min-w-0">{footerHint}</span>}
                {showModifierHint && (
                  <span className="hidden shrink-0 sm:block">
                    <kbd
                      className="rounded-sm border border-border bg-card px-1.5 py-0.5 font-sans text-[0.6875rem] font-semibold text-muted-foreground"
                      title={`Atajo: ${isMac ? 'Cmd' : 'Ctrl'} + Enter`}
                    >
                      {isMac ? '⌘↵' : 'Ctrl+↵'}
                    </kbd>
                  </span>
                )}
              </div>
            )}
            <div className="flex flex-wrap-reverse gap-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:basis-[calc(50%-0.25rem)] max-sm:[&>*:last-child]:basis-full sm:col-start-2 sm:flex-nowrap sm:items-center sm:justify-end sm:[&>*]:shrink-0">
              {footer}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
