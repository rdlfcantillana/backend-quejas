import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // El detalle técnico no se muestra en la interfaz para no filtrar stacks.
  }

  private reload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        role="alert"
        className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center text-foreground"
      >
        <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-destructive-soft text-destructive ring-4 ring-destructive/10">
          <AlertTriangle size={24} aria-hidden="true" />
        </span>
        <h1 className="text-balance font-display text-headline-lg text-foreground">
          Algo salió mal
        </h1>
        <p className="mt-2 max-w-sm text-pretty text-body-md text-muted-foreground">
          Ocurrió un error inesperado al mostrar esta pantalla. Recarga para
          intentarlo de nuevo.
        </p>
        <Button
          type="button"
          className="mt-6"
          onClick={this.reload}
          leftIcon={<RefreshCw size={16} aria-hidden="true" />}
        >
          Recargar
        </Button>
      </div>
    );
  }
}
