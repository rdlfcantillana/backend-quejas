import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Label } from './Label';

interface FormFieldProps {
  label?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}

interface ControlProps {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false';
}

export function FormField({ label, required, error, hint, className, children }: FormFieldProps) {
  const generatedId = useId();
  const items = Children.toArray(children);
  const firstElement = items.find(isValidElement);
  const firstProps = firstElement?.props as ControlProps | undefined;
  const controlId = firstProps?.id ?? generatedId;
  const errorId = `${controlId}-error`;
  const hintId = `${controlId}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  const control = items.map((child) => {
    if (!isValidElement(child)) return child;

    const props = child.props as ControlProps;
    const mergedDescribedBy = [props['aria-describedby'], describedBy]
      .filter(Boolean)
      .join(' ');

    return cloneElement(child as ReactElement<ControlProps>, {
      id: props.id ?? controlId,
      'aria-describedby': mergedDescribedBy || undefined,
      ...(error ? { 'aria-invalid': true as const } : {}),
    });
  });

  return (
    <div className={className}>
      {label && (
        <Label htmlFor={controlId}>
          {label}
          {required && (
            <>
              <span aria-hidden="true" className="text-destructive"> *</span>
              <span className="sr-only"> (requerido)</span>
            </>
          )}
        </Label>
      )}
      {control}
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
