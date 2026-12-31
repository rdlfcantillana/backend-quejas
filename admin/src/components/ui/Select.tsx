import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { fieldBase } from './Input';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, error, 'aria-invalid': ariaInvalid, children, ...props }, ref) => (
    <select
      ref={ref}
      aria-invalid={error ? true : ariaInvalid}
      className={cn(
        fieldBase,
        'h-[2.625rem] cursor-pointer py-2 pr-8',
        error
          ? 'border-destructive focus:border-destructive focus:ring-destructive/30'
          : 'border-input aria-invalid:border-destructive aria-invalid:focus:ring-destructive/30',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';
