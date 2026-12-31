import type { Role } from '../types';

export function homePathForRole(role?: Role | null): string {
  if (role === 'SE') return '/my-complaints';
  return '/dashboard';
}

export function canManageComplaints(role?: Role | null): boolean {
  return role === 'ADMIN' || role === 'SUPPORT';
}

export function isSe(role?: Role | null): boolean {
  return role === 'SE';
}

export function isAdminRole(role?: Role | null): boolean {
  return role === 'ADMIN';
}
