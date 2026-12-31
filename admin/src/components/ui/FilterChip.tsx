import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

type DotTone = 'primary' | 'amber' | 'rose' | 'cyan' | 'neutral';
type Size = 'sm' | 'md';

const dotTones: Record<DotTone, string> = {
  primary: 'bg-success',
  amber: 'bg-warning',
  rose: 'bg-destructive',
  cyan: 'bg-info',
  neutral: 'bg-muted-foreground',
};

const sizes: Record<Size, string> = {
  sm: 'min-h-7 gap-1.5 px-2.5 text-[0.6875rem]',
  md: 'min-h-8 gap-1.5 px-3 text-xs',
};

export interface FilterChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  count?: number;
  dot?: DotTone;
  icon?: LucideIcon;
  size?: Size;
}

export function FilterChip({
  active = false,
  count,
  dot,
  icon: Icon,
  size = 'md',
  className,
  children,
  ...props
}: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border font-semibold transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'motion-reduce:transition-none',
        sizes[size],
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-chip'
          : 'border-border bg-card text-muted-foreground hover:bg-surface-container-low hover:text-foreground',
        className,
      )}
      {...props}
    >
      {dot && (
        <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', dotTones[dot])} />
      )}
      {Icon && <Icon size={13} aria-hidden="true" className="shrink-0" />}
      {children}
      {typeof count === 'number' && <span className="tabular-nums opacity-80">({count})</span>}
    </button>
  );
}
