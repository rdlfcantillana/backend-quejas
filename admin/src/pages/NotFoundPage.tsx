import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { homePathForRole } from '@/lib/roles';
import { useAuthStore } from '@/stores/auth.store';

export function NotFoundPage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const target = isAuthenticated && user ? homePathForRole(user.role) : '/login';

  return (
    <div className="px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[60dvh] max-w-xl flex-col justify-center">
        <PageHeader
          title="Página no encontrada"
          description="La dirección que buscas no existe o cambió de lugar."
        />
        <div>
          <Button onClick={() => navigate(target)}>Volver al inicio</Button>
        </div>
      </div>
    </div>
  );
}
