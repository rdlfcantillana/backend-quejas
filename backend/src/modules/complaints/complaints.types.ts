import type { ComplaintStatus } from '../../../generated/client';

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
  responsesCount?: number;
}

export interface ComplaintResponseItem {
  id: string;
  response: string;
  createdAt: Date;
  createdBy: { id: string; name: string; lastname: string };
}

export interface ComplaintDetail extends ComplaintListItem {
  responses: ComplaintResponseItem[];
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
};
