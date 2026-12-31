import { ArrowLeft, Megaphone } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useOrgName } from '@/hooks/useOrgName';
import { homePathForRole } from '@/lib/roles';
import { useAuthStore } from '@/stores/auth.store';

export function NotFoundPage() {
  const navigate = useNavigate();
  const orgName = useOrgName();
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const target = isAuthenticated && user ? homePathForRole(user.role) : '/login';

  return (
    <div className="flex min-h-dvh flex-col bg-background px-5 py-6 text-foreground sm:px-8">
      <header className="flex items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Megaphone size={17} aria-hidden="true" />
        </span>
        <span className="font-display text-base font-bold leading-none tracking-tight text-foreground">
          {orgName}
        </span>
      </header>
      <main className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-xl">
          <p className="font-mono text-xs font-medium tabular-nums text-muted-foreground">404</p>
          <h1 className="mt-2 text-balance font-display text-headline-xl text-foreground">
            Página no encontrada
          </h1>
          <p className="mt-2 max-w-md text-pretty text-body-md text-muted-foreground">
            La dirección que buscas no existe o cambió de lugar.
          </p>
          <div className="mt-6">
            <Button
              onClick={() => navigate(target)}
              leftIcon={<ArrowLeft size={16} aria-hidden="true" />}
            >
              Volver al inicio
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
