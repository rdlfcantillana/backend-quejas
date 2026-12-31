import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from './Card';
import { Skeleton } from '@/components/shared/Skeleton';
import { cn } from '@/lib/cn';

export type StatCardTone = 'primary' | 'amber' | 'rose' | 'cyan' | 'success' | 'neutral';
export type StatCardVariant = 'card' | 'cell';

const iconTones: Record<StatCardTone, string> = {
  primary: 'text-primary',
  amber: 'text-accent',
  rose: 'text-destructive',
  cyan: 'text-info',
  success: 'text-success',
  neutral: 'text-muted-foreground',
};

interface StatCardProps {
  label: string;
  value: number | string;
  icon?: LucideIcon;
  tone?: StatCardTone;
  hint?: string;
  isLoading?: boolean;
  to?: string;
  /** `cell` quita la tarjeta y deja una celda plana para tiras de métricas. */
  variant?: StatCardVariant;
  className?: string;
}

function StatContent({
  label,
  value,
  icon: Icon,
  tone = 'primary',
  hint,
  isLoading = false,
  variant = 'card',
}: StatCardProps) {
  const cell = variant === 'cell';
  return (
    <>
      <div className="flex items-center gap-1.5">
        {Icon && (
          <Icon
            size={cell ? 14 : 15}
            aria-hidden="true"
            className={cn('shrink-0', iconTones[tone])}
          />
        )}
        <p
          className={cn(
            'min-w-0 font-medium leading-tight text-muted-foreground',
            cell ? 'text-xs' : 'text-[0.8125rem]',
          )}
        >
          {label}
        </p>
      </div>
      {isLoading ? (
        <Skeleton
          className={cn(
            'rounded-sm bg-muted',
            cell ? 'mt-2 h-6 w-14' : 'mt-2 h-7 w-20',
          )}
        />
      ) : (
        <p
          className={cn(
            'break-words font-display font-bold leading-none tracking-tight tabular-nums text-foreground',
            cell ? 'mt-2 text-[1.625rem]' : 'mt-1.5 text-[1.75rem]',
          )}
        >
          {value}
        </p>
      )}
      {hint && (
        <p className={cn('leading-snug text-muted-foreground', cell ? 'mt-1.5 text-[0.6875rem]' : 'mt-2 text-xs')}>
          {hint}
        </p>
      )}
    </>
  );
}

export function StatCard(props: StatCardProps) {
  const { to, variant = 'card', className } = props;

  if (variant === 'cell') {
    const cellClass = cn(
      'group flex h-full min-w-0 flex-col justify-start bg-card p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:p-4',
      to && 'hover:bg-surface-container-low/70 motion-reduce:transition-none',
    );
    if (to) {
      return (
        <Link to={to} className={cn(cellClass, className)}>
          <StatContent {...props} />
        </Link>
      );
    }
    return (
      <div className={cn(cellClass, className)}>
        <StatContent {...props} />
      </div>
    );
  }

  const card = (
    <Card
      className={cn(
        'card-enter h-full p-4',
        to &&
          'transition-[border-color,box-shadow] group-hover:border-outline-variant group-hover:shadow-overlay motion-reduce:transition-none',
        className,
      )}
    >
      <StatContent {...props} />
    </Card>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="group block h-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {card}
      </Link>
    );
  }

  return card;
}
