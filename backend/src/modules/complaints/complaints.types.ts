import type {
  CancelReason,
  ComplaintStatus,
  Priority,
} from '../../../generated/client';

export interface ComplaintTypeItem {
  id: string;
  name: string;
  active: boolean;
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
  createdAt: Date;
  updatedAt: Date;
  priority: Priority;
  dueAt: Date | null;
  duplicateOfId: string | null;
  rating: number | null;
  ratingComment: string | null;
  ratedAt: Date | null;
  resolvedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: CancelReason | null;
  cancelNote: string | null;
  reopenedCount: number;
  responsesCount?: number;
}

export interface ComplaintResponseItem {
  id: string;
  response: string;
  createdAt: Date;
  createdBy: { id: string; name: string; lastname: string };
}

export interface ComplaintDetail extends ComplaintListItem {
  duplicateOf: { id: string; description: string } | null;
  responses: ComplaintResponseItem[];
}

export interface ComplaintMessageItem {
  id: string;
  body: string;
  author: { id: string; name: string; lastname: string };
  createdAt: Date;
}

export interface ComplaintHistoryItem {
  id: string;
  action: string;
  actor: { id: string; name: string; lastname: string } | null;
  details: Record<string, unknown> | null;
  createdAt: Date;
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
      dueAt: Date | null;
      createdAt: Date;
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

export interface MyResponseItem {
  id: string;
  response: string;
  createdAt: Date;
  createdBy: { id: string; name: string; lastname: string };
  complaint: {
    id: string;
    description: string;
    status: ComplaintStatus;
    type: { id: string; name: string };
  };
}

export interface ComplaintStats {
  total: number;
  porEstado: Record<ComplaintStatus, number>;
  sinAsignar: number;
  ultimas7Dias: number;
}

export const ALLOWED_SE_TRANSITIONS: Record<
  ComplaintStatus,
  ComplaintStatus[]
> = {
  PENDIENTE: ['EN_PROCESO'],
  EN_PROCESO: ['REALIZADO'],
  REALIZADO: [],
  ANULADA: [],
};
