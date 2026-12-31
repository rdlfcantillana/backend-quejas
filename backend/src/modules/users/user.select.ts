import type { Prisma, Role } from '../../../generated/client';

export const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  lastname: true,
  ci: true,
  email: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  lockedUntil: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export interface UserPublic {
  id: string;
  name: string;
  lastname: string;
  ci: string;
  email: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  lockedUntil: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
