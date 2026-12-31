export type Role = 'ADMIN' | 'SUPPORT' | 'SE' | 'CIUDADANO';

export type EmployeeRole = 'ADMIN' | 'SUPPORT' | 'SE';

export type ComplaintStatus = 'PENDIENTE' | 'EN_PROCESO' | 'REALIZADO' | 'ANULADA';

export type CancelReason =
  | 'DUPLICADA'
  | 'NO_PROCEDE'
  | 'FUERA_DE_ALCANCE'
  | 'RETIRADA_POR_CIUDADANO'
  | 'OTRO';

export type Priority = 'BAJA' | 'MEDIA' | 'ALTA';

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
  priority: Priority;
  dueAt: string | null;
  duplicateOfId: string | null;
  rating: number | null;
  ratingComment: string | null;
  ratedAt: string | null;
  resolvedAt: string | null;
  reopenedCount: number;
  responsesCount?: number;
  cancelledAt: string | null;
  cancelReason: CancelReason | null;
  cancelNote: string | null;
}

export interface ComplaintResponseItem {
  id?: string;
  response: string;
  createdBy: { id?: string; name: string; lastname: string };
  createdAt: string;
}

export interface ComplaintDetail extends ComplaintListItem {
  duplicateOf: { id: string; description: string } | null;
  responses: ComplaintResponseItem[];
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
  porPrioridad: Record<Priority, number>;
  porTipo: Array<{ id: string; name: string; count: number }>;
  promedioResolucionHoras: number | null;
  promedioCalificacion: number | null;
  totalCalificadas: number;
  anuladas: number;
  reabiertas: number;
  vencidas: number;
  sinAsignar: {
    total: number;
    masAntiguas: Array<{
      id: string;
      description: string;
      priority: Priority;
      dueAt: string | null;
      createdAt: string;
    }>;
  };
  topCiudadanos: Array<{
    id: string;
    name: string;
    lastname: string;
    count: number;
  }>;
  porAgente: Array<{
    id: string;
    name: string;
    lastname: string;
    asignadas: number;
    resueltas: number;
    vencidas: number;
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
  lastLoginAt: string | null;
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

export type ComplaintSortField =
  | 'createdAt'
  | 'updatedAt'
  | 'priority'
  | 'dueAt'
  | 'status';

export interface ComplaintListParams {
  page?: number;
  limit?: number;
  status?: ComplaintStatus;
  typeId?: string;
  assignedToId?: string;
  createdById?: string;
  priority?: Priority;
  unassigned?: boolean;
  overdue?: boolean;
  q?: string;
  from?: string;
  to?: string;
  sort?: ComplaintSortField;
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

export interface ResponseTemplate {
  id: string;
  title: string;
  body: string;
  active: boolean;
}

export interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actor: { id: string; name: string; lastname: string } | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditListParams {
  page?: number;
  limit?: number;
  actorId?: string;
  action?: string;
  entityType?: string;
  from?: string;
  to?: string;
}

export interface Settings {
  orgName: string;
  supportEmail: string;
}

export interface BulkResult {
  updated: number;
  skipped: number;
}
