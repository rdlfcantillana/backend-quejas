import type { ComplaintStatus, Priority } from '../../../generated/client';
import type {
  ComplaintListItem,
  ComplaintMessageItem,
  ComplaintResponseItem,
} from '../complaints/complaints.types';

export const REALTIME_EVENTS = {
  complaintCreated: 'complaint.created',
  complaintUpdated: 'complaint.updated',
  complaintResponseCreated: 'complaint.response.created',
  complaintMessageCreated: 'complaint.message.created',
  complaintTypeChanged: 'complaint-type.changed',
  notificationCreated: 'notification.created',
} as const;

export type RealtimeEvent =
  (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];

export interface RealtimeEventPayloads {
  'complaint.created': {
    complaint: ComplaintListItem;
  };
  'complaint.updated': {
    complaintId: string;
    status?: ComplaintStatus;
    assignedToId?: string | null;
    deleted?: boolean;
    priority?: Priority;
    dueAt?: Date | null;
    duplicateOfId?: string | null;
  };
  'complaint.response.created': {
    complaintId: string;
    response: ComplaintResponseItem;
  };
  'complaint.message.created': {
    complaintId: string;
    message: ComplaintMessageItem;
  };
  'complaint-type.changed': {
    typeId: string;
    action: 'created' | 'updated' | 'deleted';
  };
  'notification.created': {
    notification: {
      id: string;
      complaintId: string | null;
      message: string;
      createdAt: Date;
    };
  };
}

export type RealtimeEnvelope<K extends RealtimeEvent> = {
  event: K;
  at: string;
} & RealtimeEventPayloads[K];

export interface RealtimeSocketUser {
  id: string;
  role: string;
}

export const STAFF_ROOM = 'staff';

export function userRoom(userId: string): string {
  return `user:${userId}`;
}
