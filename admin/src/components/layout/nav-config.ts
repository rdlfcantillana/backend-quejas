import {
  Bell,
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  Map as MapIcon,
  Settings,
  Tags,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

const ADMIN_SECTIONS: NavSection[] = [
  {
    title: 'General',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/complaints', label: 'Quejas', icon: ClipboardList },
      { to: '/map', label: 'Mapa', icon: MapIcon },
      { to: '/complaint-types', label: 'Tipos de queja', icon: Tags },
      { to: '/notifications', label: 'Notificaciones', icon: Bell },
    ],
  },
  {
    title: 'Administración',
    items: [
      { to: '/users', label: 'Usuarios', icon: Users },
      { to: '/response-templates', label: 'Plantillas de respuesta', icon: FileText },
      { to: '/audit', label: 'Auditoría', icon: History },
      { to: '/settings', label: 'Ajustes', icon: Settings },
      { to: '/profile', label: 'Mi perfil', icon: UserRound },
    ],
  },
];

const SUPPORT_SECTIONS: NavSection[] = [
  {
    title: 'General',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/complaints', label: 'Quejas', icon: ClipboardList },
      { to: '/map', label: 'Mapa', icon: MapIcon },
      { to: '/notifications', label: 'Notificaciones', icon: Bell },
      { to: '/profile', label: 'Mi perfil', icon: UserRound },
    ],
  },
];

const SE_SECTIONS: NavSection[] = [
  {
    title: 'General',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/my-complaints', label: 'Mis quejas', icon: ClipboardList },
      { to: '/notifications', label: 'Notificaciones', icon: Bell },
      { to: '/profile', label: 'Mi perfil', icon: UserRound },
    ],
  },
];

export function getNavSections(role?: Role | null): NavSection[] {
  if (role === 'ADMIN') return ADMIN_SECTIONS;
  if (role === 'SUPPORT') return SUPPORT_SECTIONS;
  if (role === 'SE') return SE_SECTIONS;
  return [];
}

export const PAGE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: '/dashboard', title: 'Dashboard' },
  { prefix: '/complaints', title: 'Quejas' },
  { prefix: '/map', title: 'Mapa' },
  { prefix: '/my-complaints', title: 'Mis quejas' },
  { prefix: '/users', title: 'Usuarios' },
  { prefix: '/complaint-types', title: 'Tipos de queja' },
  { prefix: '/notifications', title: 'Notificaciones' },
  { prefix: '/response-templates', title: 'Plantillas de respuesta' },
  { prefix: '/audit', title: 'Auditoría' },
  { prefix: '/settings', title: 'Ajustes' },
  { prefix: '/profile', title: 'Mi perfil' },
];

export function getPageTitle(pathname: string, role?: Role | null): string {
  const match = PAGE_TITLES.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  );
  if (match) return match.title;
  if (role === 'ADMIN' || role === 'SUPPORT') return 'Panel administrativo';
  if (role === 'SE') return 'Mis quejas';
  return 'Línea de Quejas';
}
