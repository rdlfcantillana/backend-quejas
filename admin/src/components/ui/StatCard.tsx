import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from './Card';
import { cn } from '@/lib/cn';

export type StatCardTone = 'primary' | 'amber' | 'rose' | 'cyan';

const iconTones: Record<StatCardTone, string> = {
  primary: 'bg-primary-soft text-primary-soft-foreground',
  amber: 'bg-accent-soft text-accent-soft-foreground',
  rose: 'bg-destructive-soft text-destructive-strong',
  cyan: 'bg-info-soft text-info-foreground',
};

interface StatCardProps {
  label: string;
  value: number | string;
  icon?: LucideIcon;
  tone?: StatCardTone;
  hint?: string;
  isLoading?: boolean;
  to?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'primary',
  hint,
  isLoading = false,
  to,
  className,
}: StatCardProps) {
  const card = (
    <Card
      className={cn(
        'card-enter p-4 sm:p-6',
        to &&
          'transition-shadow group-hover:shadow-overlay motion-reduce:transition-none',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.8125rem] font-medium leading-tight text-muted-foreground">
            {label}
          </p>
          {isLoading ? (
            <div aria-hidden="true" className="skeleton mt-2 h-8 w-24 rounded-md bg-muted" />
          ) : (
            <p className="mt-2 break-words font-display text-[2rem] font-bold leading-none tracking-tight tabular-nums text-foreground">
              {value}
            </p>
          )}
        </div>

        {Icon && (
          <span
            aria-hidden="true"
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
              iconTones[tone],
            )}
          >
            <Icon size={18} />
          </span>
        )}
      </div>

      {hint && <p className="mt-3.5 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {card}
      </Link>
    );
  }

  return card;
}
