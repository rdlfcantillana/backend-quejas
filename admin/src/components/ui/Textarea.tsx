import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { fieldBase } from './Input';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, 'aria-invalid': ariaInvalid, ...props }, ref) => (
    <textarea
      ref={ref}
      aria-invalid={error ? true : ariaInvalid}
      className={cn(
        fieldBase,
        'min-h-[84px] py-2 leading-relaxed',
        error
          ? 'border-destructive focus:border-destructive focus:ring-destructive/30'
          : 'border-input aria-invalid:border-destructive aria-invalid:focus:ring-destructive/30',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';
