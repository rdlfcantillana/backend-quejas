import { useRef, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';

export interface SegmentedOption {
  value: string;
  label: string;
  count?: number;
}

type Tone = 'surface' | 'primary';
type Size = 'sm' | 'md';

interface SegmentedControlProps {
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  tone?: Tone;
  size?: Size;
  className?: string;
}

const sizes: Record<Size, string> = {
  sm: 'min-h-7 px-2.5 text-[0.6875rem]',
  md: 'min-h-8 px-3 text-xs',
};

export function SegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
  tone = 'surface',
  size = 'md',
  className,
}: SegmentedControlProps) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const tabbableIndex = selectedIndex === -1 ? 0 : selectedIndex;

  const focusOption = (index: number) => {
    const next = (index + options.length) % options.length;
    const option = options[next];
    optionRefs.current[next]?.focus();
    if (option) onChange(option.value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        focusOption(index + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        focusOption(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        focusOption(0);
        break;
      case 'End':
        event.preventDefault();
        focusOption(options.length - 1);
        break;
      default:
        break;
    }
  };

  return (
    <div className={cn('max-w-full overflow-x-auto overscroll-contain', className)}>
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        className="inline-flex min-w-max items-center gap-1 rounded-full border border-border bg-muted/70 p-1 shadow-chip"
      >
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              ref={(el) => {
                optionRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={index === tabbableIndex ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                'motion-reduce:transition-none',
                sizes[size],
                selected
                  ? tone === 'primary'
                    ? 'bg-primary text-primary-foreground shadow-segment'
                    : 'bg-card text-foreground shadow-segment'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option.label}
              {typeof option.count === 'number' && (
                <span
                  className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums',
                    selected
                      ? tone === 'primary'
                        ? 'bg-primary-foreground/15 text-primary-foreground'
                        : 'bg-primary-soft text-primary-soft-foreground'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {option.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
