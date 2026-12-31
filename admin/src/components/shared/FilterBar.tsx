import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/cn';

interface FilterBarProps {
  search?: ReactNode;
  filters?: ReactNode;
  /** Segunda fila: rangos de fecha, metadatos y acciones. */
  secondary?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}

export function FilterBar({
  search,
  filters,
  secondary,
  trailing,
  className,
}: FilterBarProps) {
  return (
    <Card
      className={cn(
        'mb-5 flex flex-col gap-2.5 border-border p-3',
        className,
      )}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        {search && <div className="w-full min-w-0 sm:max-w-md sm:flex-1">{search}</div>}
        {filters && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {filters}
          </div>
        )}
        {trailing && (
          <div className="flex flex-wrap items-center justify-between gap-2 sm:ml-auto">
            {trailing}
          </div>
        )}
      </div>
      {secondary && (
        <div className="flex flex-col gap-2.5 border-t border-border pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
          {secondary}
        </div>
      )}
    </Card>
  );
}

interface SearchFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}

export function SearchField({
  id,
  value,
  onChange,
  placeholder,
  label,
  className,
}: SearchFieldProps) {
  return (
    <div role="search" aria-label={label} className={cn('relative w-full', className)}>
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
      />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-11 pl-9 pr-11 sm:h-[2.375rem] [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpiar búsqueda"
          title="Limpiar búsqueda"
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
        >
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

interface FilterCountProps {
  children: ReactNode;
  className?: string;
}

export function FilterCount({ children, className }: FilterCountProps) {
  return (
    <p
      className={cn('whitespace-nowrap text-xs tabular-nums text-muted-foreground', className)}
      aria-live="polite"
    >
      {children}
    </p>
  );
}
