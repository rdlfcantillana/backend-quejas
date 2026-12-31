import type { AdminUser, ComplaintListItem } from '../types';
import { fullName, truncate } from './format.ts';
import { priorityLabel, roleLabel } from './labels.ts';

export interface PalettePage {
  to: string;
  label: string;
}

export interface PaletteItem {
  id: string;
  kind: 'page' | 'complaint' | 'user';
  section: 'Ir a' | 'Quejas' | 'Usuarios';
  label: string;
  description: string;
  to: string;
  status?: ComplaintListItem['status'];
  priority?: ComplaintListItem['priority'];
}

export interface PaletteSection {
  title: 'Ir a' | 'Quejas' | 'Usuarios';
  items: PaletteItem[];
}

export function normalizePaletteText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function paletteUsersPath(email: string): string {
  return `/users?q=${encodeURIComponent(email)}`;
}

export function buildPageItems(
  pages: PalettePage[],
  query: string,
): PaletteItem[] {
  const needle = normalizePaletteText(query);
  return pages
    .filter((page) => !needle || normalizePaletteText(page.label).includes(needle))
    .map((page) => ({
      id: `page:${page.to}`,
      kind: 'page',
      section: 'Ir a',
      label: page.label,
      description: 'Página',
      to: page.to,
    }));
}

export function buildComplaintItems(
  complaints: Pick<
    ComplaintListItem,
    'id' | 'description' | 'status' | 'priority' | 'type'
  >[],
): PaletteItem[] {
  return complaints.map((complaint) => ({
    id: `complaint:${complaint.id}`,
    kind: 'complaint',
    section: 'Quejas',
    label: truncate(complaint.description, 70),
    description: `${complaint.type?.name ?? 'Queja'} · Prioridad ${priorityLabel(complaint.priority)}`,
    to: `/complaints/${complaint.id}`,
    status: complaint.status,
    priority: complaint.priority,
  }));
}

export function buildUserItems(
  users: Pick<AdminUser, 'id' | 'name' | 'lastname' | 'email' | 'role'>[],
): PaletteItem[] {
  return users.map((user) => ({
    id: `user:${user.id}`,
    kind: 'user',
    section: 'Usuarios',
    label: fullName(user),
    description: `${user.email} · ${roleLabel(user.role)}`,
    to: paletteUsersPath(user.email),
  }));
}

export interface PaletteInput {
  pages: PalettePage[];
  complaints?: Parameters<typeof buildComplaintItems>[0];
  users?: Parameters<typeof buildUserItems>[0];
  query: string;
}

export function buildPaletteSections(input: PaletteInput): PaletteSection[] {
  const sections: PaletteSection[] = [];
  const pages = buildPageItems(input.pages, input.query);
  if (pages.length > 0) sections.push({ title: 'Ir a', items: pages });

  const complaints = buildComplaintItems(input.complaints ?? []);
  if (complaints.length > 0) sections.push({ title: 'Quejas', items: complaints });

  const users = buildUserItems(input.users ?? []);
  if (users.length > 0) sections.push({ title: 'Usuarios', items: users });

  return sections;
}

export function flattenPaletteSections(sections: PaletteSection[]): PaletteItem[] {
  return sections.flatMap((section) => section.items);
}

export function movePaletteIndex(
  current: number,
  delta: number,
  length: number,
): number {
  if (length <= 0) return -1;
  const base = current < 0 ? 0 : current;
  return (((base + delta) % length) + length) % length;
}

export function isCommandPaletteShortcut(event: {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey?: boolean;
}): boolean {
  return (
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    event.key.toLowerCase() === 'k'
  );
}
