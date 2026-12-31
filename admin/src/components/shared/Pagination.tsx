import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';

interface Props {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
  summary?: ReactNode;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
}

function pageWindow(page: number, totalPages: number): number[] {
  const nums: number[] = [];
  if (totalPages < 1) return nums;
  let start: number;
  if (totalPages <= 5) {
    start = 1;
  } else if (page <= 3) {
    start = 1;
  } else if (page >= totalPages - 2) {
    start = totalPages - 4;
  } else {
    start = page - 2;
  }
  for (let i = start; i <= Math.min(start + 4, totalPages); i++) nums.push(i);
  return nums;
}

export function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
  summary,
  pageSize,
  pageSizeOptions = [20, 50],
  onPageSizeChange,
}: Props) {
  if (totalPages <= 1 && !summary) return null;

  const pages = pageWindow(page, totalPages);
  const showPager = totalPages > 1;
  const safeTotalPages = Math.max(totalPages, 1);

  const numberButton = (num: number) => (
    <button
      key={num}
      type="button"
      onClick={() => onPageChange(num)}
      aria-label={`Página ${num}`}
      aria-current={num === page ? 'page' : undefined}
      className={cn(
        'min-h-11 min-w-11 rounded-md font-semibold tabular-nums transition-colors sm:h-10 sm:w-10 sm:min-h-0 sm:min-w-0',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
        num === page
          ? 'bg-primary text-primary-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {num}
    </button>
  );

  const pageSizeControl =
    pageSize != null && onPageSizeChange ? (
      <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <span className="whitespace-nowrap">Por página</span>
        <Select
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className="h-11 w-auto py-0 pr-8 text-sm sm:h-9"
          aria-label="Registros por página"
        >
          {pageSizeOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </label>
    ) : null;

  const totalLabel = total === 1 ? 'registro' : 'registros';

  return (
    <nav
      aria-label="Paginación"
      className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-between"
    >
      {summary ? (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-muted-foreground sm:justify-start">
          <p className="tabular-nums">{summary}</p>
          {pageSizeControl}
        </div>
      ) : (
        <>
          <p className="hidden text-sm text-muted-foreground sm:block">
            <span className="tabular-nums">{total}</span> {totalLabel} · Página{' '}
            <span className="tabular-nums">{page}</span> de{' '}
            <span className="tabular-nums">{safeTotalPages}</span>
          </p>
          <div className="hidden sm:block">{pageSizeControl}</div>
        </>
      )}

      {showPager && (
        <>
          <div className="flex items-center gap-1 sm:hidden">
            <Button
              variant="outline"
              size="icon"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              aria-label="Página anterior"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </Button>
            <span className="px-2 text-sm tabular-nums text-muted-foreground">
              Página {page} de {safeTotalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              aria-label="Página siguiente"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </Button>
          </div>

          <div className="hidden items-center gap-1.5 sm:flex">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              leftIcon={<ChevronLeft size={16} aria-hidden="true" />}
            >
              Anterior
            </Button>
            {pages.map(numberButton)}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              rightIcon={<ChevronRight size={16} aria-hidden="true" />}
            >
              Siguiente
            </Button>
          </div>
        </>
      )}
    </nav>
  );
}
