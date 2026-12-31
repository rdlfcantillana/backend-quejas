import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const fieldBase =
  'flex w-full rounded-md border bg-card px-3 text-sm text-foreground ' +
  'transition-[border-color,box-shadow,background-color] duration-150 motion-reduce:transition-none ' +
  'placeholder:text-muted-foreground ' +
  'hover:border-outline ' +
  'focus:border-primary focus:ring-2 focus:ring-ring-halo ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
  'disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-50';

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, 'aria-invalid': ariaInvalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={error ? true : ariaInvalid}
      className={cn(
        fieldBase,
        'h-11 py-2 sm:h-[2.375rem]',
        error
          ? 'border-destructive focus:border-destructive focus:ring-destructive/30'
          : 'border-input aria-invalid:border-destructive aria-invalid:focus:ring-destructive/30',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
