export type Role = 'ADMIN' | 'SUPPORT' | 'SE' | 'CIUDADANO';

export type EmployeeRole = 'ADMIN' | 'SUPPORT' | 'SE';

export type ComplaintStatus = 'PENDIENTE' | 'EN_PROCESO' | 'REALIZADO';

export interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: PaginatedMeta;
}

export interface AuthUser {
  id: string;
  name: string;
  lastname: string;
  ci: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

export interface AuthPayload {
  accessToken: string;
  refreshToken?: string;
  user: AuthUser;
}

export interface ComplaintType {
  id: string;
  name: string;
  active?: boolean;
}

export interface ComplaintListItem {
  id: string;
  description: string;
  status: ComplaintStatus;
  type: { id: string; name: string };
  createdBy: { id: string; name: string; lastname: string };
  assignedTo: { id: string; name: string; lastname: string } | null;
  locationLat: number | null;
  locationLon: number | null;
  createdAt: string;
  updatedAt: string;
  responsesCount?: number;
}

export interface ComplaintResponseItem {
  id?: string;
  response: string;
  createdBy: { id?: string; name: string; lastname: string };
  createdAt: string;
}

export interface ComplaintDetail extends ComplaintListItem {
  responses: ComplaintResponseItem[];
  rating: number | null;
  ratingComment: string | null;
  ratedAt: string | null;
  resolvedAt: string | null;
  reopenedCount: number;
}

export interface ComplaintHistoryItem {
  id: string;
  action: string;
  actor: { id: string; name: string; lastname: string } | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface ComplaintMessageItem {
  id: string;
  body: string;
  author: { id: string; name: string; lastname: string };
  createdAt: string;
}

export interface ComplaintAnalytics {
  total: number;
  porEstado: Record<ComplaintStatus, number>;
  porTipo: Array<{ id: string; name: string; count: number }>;
  promedioResolucionHoras: number | null;
  promedioCalificacion: number | null;
  totalCalificadas: number;
  reabiertas: number;
  porAgente: Array<{
    id: string;
    name: string;
    lastname: string;
    asignadas: number;
    resueltas: number;
  }>;
  serieUltimos14Dias: Array<{ date: string; count: number }>;
}

export interface ComplaintStats {
  total: number;
  porEstado: Record<ComplaintStatus, number>;
  sinAsignar: number;
  ultimas7Dias: number;
}

export interface AdminUser {
  id: string;
  name: string;
  lastname: string;
  ci: string;
  email: string;
  role: Role;
  isActive: boolean;
  mustChangePassword?: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface SeWorkloadAgent {
  id: string;
  name: string;
  lastname: string;
  email: string;
  counts: Record<ComplaintStatus, number>;
  total: number;
}

export interface ComplaintListParams {
  page?: number;
  limit?: number;
  status?: ComplaintStatus;
  typeId?: string;
  assignedToId?: string;
  q?: string;
  from?: string;
  to?: string;
  sort?: 'createdAt' | 'updatedAt';
  order?: 'asc' | 'desc';
}

export interface NotificationItem {
  id: string;
  message: string;
  read: boolean;
  complaintId: string | null;
  createdAt: string;
}

export interface UserListParams {
  page?: number;
  limit?: number;
  q?: string;
  role?: Role;
  isActive?: boolean;
  deleted?: boolean;
}
