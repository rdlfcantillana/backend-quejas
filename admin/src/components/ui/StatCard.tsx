import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from './Card';
import { cn } from '@/lib/cn';

export type StatCardTone = 'primary' | 'amber' | 'rose' | 'cyan' | 'success' | 'neutral';

const iconTones: Record<StatCardTone, string> = {
  primary: 'text-primary',
  amber: 'text-accent',
  rose: 'text-destructive',
  cyan: 'text-info',
  success: 'text-success',
  neutral: 'text-outline',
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
        'card-enter h-full p-4',
        to &&
          'transition-[border-color,box-shadow] group-hover:border-outline-variant group-hover:shadow-overlay motion-reduce:transition-none',
        className,
      )}
    >
      <div className="flex items-center gap-1.5">
        {Icon && (
          <Icon
            size={15}
            aria-hidden="true"
            className={cn('shrink-0', iconTones[tone])}
          />
        )}
        <p className="min-w-0 text-[0.8125rem] font-medium leading-tight text-muted-foreground">
          {label}
        </p>
      </div>
      {isLoading ? (
        <div aria-hidden="true" className="skeleton mt-2 h-7 w-20 rounded-sm bg-muted" />
      ) : (
        <p className="mt-1.5 break-words font-display text-[1.75rem] font-bold leading-none tracking-tight tabular-nums text-foreground">
          {value}
        </p>
      )}
      {hint && <p className="mt-2 text-xs leading-snug text-muted-foreground">{hint}</p>}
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
