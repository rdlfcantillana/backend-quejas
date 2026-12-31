import { create } from 'zustand';
import { persist, type PersistOptions } from 'zustand/middleware';
import type { AuthUser } from '@/types';

interface AuthState {
  user: AuthUser | null;
  /** Vive SOLO en memoria: nunca se escribe en localStorage (riesgo XSS). */
  accessToken: string | null;
  isAuthenticated: boolean;
  /** El estado persistido ya se rehidrató desde localStorage. */
  hasHydrated: boolean;
  /** Hay un refresh silencioso en curso restaurando la sesión. */
  isBootstrapping: boolean;
  setAuth: (user: AuthUser, accessToken: string) => void;
  setTokens: (accessToken: string) => void;
  setUser: (user: AuthUser) => void;
  setBootstrapping: (value: boolean) => void;
  clearSession: () => void;
  logout: () => void;
}

type PersistedAuth = Pick<AuthState, 'user'>;

const clearedSession = {
  user: null,
  accessToken: null,
  isAuthenticated: false,
} as const;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      ...clearedSession,
      hasHydrated: false,
      // Arranca en true: el bootstrap pide el access token con la cookie HttpOnly.
      isBootstrapping: true,

      setAuth: (user, accessToken) => {
        set({ user, accessToken, isAuthenticated: true });
      },
      // Solo se invoca tras un refresh exitoso: la sesión está viva.
      setTokens: (accessToken) => {
        set({ accessToken, isAuthenticated: true });
      },
      setUser: (user) => {
        set({ user });
      },
      setBootstrapping: (isBootstrapping) => {
        set({ isBootstrapping });
      },
      clearSession: () => {
        set({ ...clearedSession });
      },
      logout: () => {
        get().clearSession();
        window.location.replace('/login');
      },
    }),
    {
      name: 'ql-auth',
      version: 1,
      // Solo el perfil. El access token se restaura vía cookie HttpOnly ql_rt.
      partialize: (state) => ({ user: state.user }),
    } as PersistOptions<AuthState, PersistedAuth>,
  ),
);

if (useAuthStore.persist.hasHydrated()) {
  useAuthStore.setState({ hasHydrated: true });
} else {
  useAuthStore.persist.onFinishHydration(() => {
    useAuthStore.setState({ hasHydrated: true });
  });
}
