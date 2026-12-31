import { cn } from '@/lib/cn';
import { formatUpdatedAgo } from '@/lib/date';

interface UpdatedAgoProps {
  timestamp?: number | null;
  className?: string;
}

export function UpdatedAgo({ timestamp, className }: UpdatedAgoProps) {
  const label = formatUpdatedAgo(timestamp);
  if (!label) return null;
  return (
    <span
      className={cn('text-xs text-muted-foreground', className)}
      aria-live="polite"
    >
      {label}
    </span>
  );
}
