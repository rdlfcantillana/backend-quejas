import { refreshAccessToken } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';

const KEEP_ALIVE_MS = 10 * 60 * 1000; // antes de los 15 min de expiración del access token

let bootstrapPromise: Promise<void> | null = null;
let keepAliveTimer: number | null = null;

/**
 * Restaura la sesión al abrir la app.
 *
 * El access token no se persiste en localStorage: si no existe en memoria, se
 * pide uno nuevo con POST /auth/refresh usando la cookie HttpOnly ql_rt. Si no
 * hay cookie válida se limpia la sesión sin redirigir (la navegación la decide
 * el router). No bloquea el render: el gate vive en ProtectedRoute.
 */
export function bootstrapSession(): Promise<void> {
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    const state = useAuthStore.getState();
    if (state.accessToken) {
      state.setBootstrapping(false);
      return;
    }

    try {
      await refreshAccessToken();
    } catch {
      useAuthStore.getState().clearSession();
    } finally {
      useAuthStore.getState().setBootstrapping(false);
    }
  })();

  return bootstrapPromise;
}

/**
 * Refresca el token cada 10 minutos para que la sesión no expire en uso.
 * Debe llamarse después de `bootstrapSession()`.
 */
export function startSessionKeepAlive(): void {
  if (keepAliveTimer !== null) return;

  keepAliveTimer = window.setInterval(() => {
    const state = useAuthStore.getState();
    if (!state.isAuthenticated) return;
    refreshAccessToken().catch(() => {
      // El interceptor 401 de apiClient gestiona el cierre de sesión.
    });
  }, KEEP_ALIVE_MS);
}
