import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'soft'
  | 'ghost'
  | 'destructive'
  | 'outline';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover shadow-card',
  secondary:
    'bg-card text-foreground border border-outline-variant hover:bg-muted active:bg-surface-container',
  soft: 'bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft/80 active:bg-primary-soft/70',
  ghost: 'bg-transparent text-foreground hover:bg-muted active:bg-surface-container',
  destructive:
    'bg-destructive text-destructive-foreground hover:brightness-95 active:brightness-90',
  outline:
    'border border-input bg-transparent text-foreground hover:bg-muted active:bg-surface-container',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-11 sm:min-h-8 px-3 text-[0.8125rem] gap-1.5 rounded-md',
  md: 'min-h-11 sm:min-h-[2.375rem] px-4 text-sm gap-2 rounded-md',
  lg: 'min-h-12 px-5 text-[0.9375rem] gap-2 rounded-md',
  icon: 'min-h-11 sm:min-h-[2.375rem] w-11 sm:w-[2.375rem] rounded-md',
  'icon-sm': 'min-h-11 sm:min-h-8 w-11 sm:w-8 rounded-md',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      type = 'button',
      isLoading = false,
      leftIcon,
      rightIcon,
      disabled,
      children,
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center font-semibold whitespace-nowrap',
        'transition-[background-color,color,border-color,transform,box-shadow,filter] duration-150',
        'motion-reduce:transition-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'active:translate-y-px disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      {children}
      {!isLoading && rightIcon}
    </button>
  ),
);
Button.displayName = 'Button';
