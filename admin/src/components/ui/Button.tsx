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
    'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover shadow-card hover:-translate-y-px motion-reduce:hover:translate-y-0',
  secondary:
    'bg-card text-foreground border border-border hover:bg-muted active:bg-muted',
  soft: 'bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft/80 active:bg-primary-soft/70',
  ghost: 'bg-transparent text-foreground hover:bg-muted active:bg-muted',
  destructive:
    'bg-destructive text-destructive-foreground hover:brightness-95 active:brightness-90',
  outline:
    'border border-input bg-transparent text-foreground hover:bg-muted active:bg-muted',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-11 sm:min-h-9 px-3.5 text-sm gap-1.5 rounded-md',
  md: 'min-h-11 sm:min-h-[2.625rem] px-5 text-sm gap-2 rounded-md',
  lg: 'min-h-12 px-6 text-[0.9375rem] gap-2 rounded-md',
  icon: 'min-h-11 sm:min-h-[2.625rem] w-11 sm:w-[2.625rem] rounded-md',
  'icon-sm': 'min-h-11 sm:min-h-9 w-11 sm:w-9 rounded-md',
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
        'transition-[background-color,color,border-color,transform,box-shadow] duration-150',
        'motion-reduce:transition-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'active:scale-[0.99] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none',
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
