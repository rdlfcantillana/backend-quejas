import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

function applyTheme(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const dark =
    mode === 'dark' ||
    (mode === 'system' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

const THEME_STORAGE_KEY = 'ql-theme';

/** Lee el modo persistido sin depender de zustand (se llama antes de montar). */
function readStoredMode(): ThemeMode | null {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: { mode?: unknown } };
    const mode = parsed?.state?.mode;
    return mode === 'light' || mode === 'dark' || mode === 'system'
      ? mode
      : null;
  } catch {
    return null;
  }
}

function initialMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  return readStoredMode() ?? 'system';
}

/**
 * Se aplica al importar el módulo, antes de renderizar React. La rehidratación
 * de `persist` es asíncrona según el navegador: si el tema solo se aplicara
 * ahí, Firefox podía pintar la app en claro con el sistema en oscuro (y
 * cualquier navegador vería un destello claro al cargar).
 */
applyTheme(initialMode());

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: initialMode(),
      setMode: (mode) => {
        set({ mode });
        applyTheme(mode);
      },
    }),
    {
      name: THEME_STORAGE_KEY,
      onRehydrateStorage: () => (state) => {
        if (state) applyTheme(state.mode);
      },
    },
  ),
);

if (typeof window !== 'undefined') {
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', (e) => {
      if (useThemeStore.getState().mode === 'system') {
        document.documentElement.classList.toggle('dark', e.matches);
      }
    });
}
