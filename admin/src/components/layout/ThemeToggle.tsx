import { Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useThemeStore, type ThemeMode } from '@/stores/theme.store';

const THEME_ORDER: ThemeMode[] = ['light', 'dark', 'system'];

const THEME_ICONS: Record<ThemeMode, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const THEME_LABELS: Record<ThemeMode, string> = {
  light: 'Tema claro',
  dark: 'Tema oscuro',
  system: 'Tema del sistema',
};

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const mode = useThemeStore((state) => state.mode);
  const setMode = useThemeStore((state) => state.setMode);
  const Icon = THEME_ICONS[mode] ?? Monitor;
  const nextMode = THEME_ORDER[(THEME_ORDER.indexOf(mode) + 1) % THEME_ORDER.length];
  const label = THEME_LABELS[mode] ?? THEME_LABELS.system;

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setMode(nextMode)}
      className={className}
      title={label}
      aria-label={label}
    >
      <Icon size={18} aria-hidden="true" />
    </Button>
  );
}
