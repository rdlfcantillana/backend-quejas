import apiClient from '@/api/client';
import { buildComplaintsQuery, buildExportParams } from '@/lib/complaints';
import type {
  ApiResponse,
  ComplaintAnalytics,
  ComplaintDetail,
  ComplaintHistoryItem,
  ComplaintListItem,
  ComplaintListParams,
  ComplaintMessageItem,
  ComplaintStats,
  ComplaintStatus,
  ComplaintType,
  PaginatedMeta,
} from '@/types';

export interface ComplaintListResult {
  data: ComplaintListItem[];
  meta: PaginatedMeta;
}

type AssignedListParams = Pick<
  ComplaintListParams,
  'page' | 'limit' | 'status' | 'q' | 'sort' | 'order'
>;

function paginatedResult(
  res: { data: ApiResponse<ComplaintListItem[]> },
  params: ComplaintListParams,
): ComplaintListResult {
  return {
    data: res.data.data ?? [],
    meta: res.data.meta ?? {
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      total: 0,
      totalPages: 0,
    },
  };
}

export async function getComplaintStats(): Promise<ComplaintStats> {
  const res = await apiClient.get<ApiResponse<ComplaintStats>>('/complaints/stats');
  return res.data.data as ComplaintStats;
}

export async function listComplaints(
  params: ComplaintListParams = {},
): Promise<ComplaintListResult> {
  const res = await apiClient.get<ApiResponse<ComplaintListItem[]>>(
    `/complaints${buildComplaintsQuery(params)}`,
  );
  return paginatedResult(res, params);
}

export async function listAssignedComplaints(
  params: AssignedListParams = {},
): Promise<ComplaintListResult> {
  const res = await apiClient.get<ApiResponse<ComplaintListItem[]>>(
    `/complaints/assigned${buildComplaintsQuery(params)}`,
  );
  return paginatedResult(res, params);
}

export async function getComplaintTypes(
  includeInactive = false,
): Promise<ComplaintType[]> {
  const res = await apiClient.get<ApiResponse<ComplaintType[]>>(
    `/complaints/types${includeInactive ? '?includeInactive=true' : ''}`,
  );
  return res.data.data ?? [];
}

export async function createComplaintType(
  name: string,
  options?: { silentError?: boolean },
): Promise<ComplaintType> {
  const res = await apiClient.post<ApiResponse<ComplaintType>>(
    '/complaints/types',
    { name },
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintType;
}

export async function updateComplaintType(
  id: string,
  input: { name?: string; active?: boolean },
  options?: { silentError?: boolean },
): Promise<ComplaintType> {
  const res = await apiClient.patch<ApiResponse<ComplaintType>>(
    `/complaints/types/${id}`,
    input,
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintType;
}

export async function deleteComplaintType(
  id: string,
  options?: { silentError?: boolean },
): Promise<void> {
  await apiClient.delete<ApiResponse<void>>(
    `/complaints/types/${id}`,
    options?.silentError ? { silentError: true } : undefined,
  );
}

export async function getComplaint(id: string): Promise<ComplaintDetail> {
  const res = await apiClient.get<ApiResponse<ComplaintDetail>>(`/complaints/${id}`);
  return res.data.data as ComplaintDetail;
}

export async function assignComplaint(
  id: string,
  assignedToId: string,
  options?: { silentError?: boolean },
): Promise<ComplaintDetail> {
  const res = await apiClient.patch<ApiResponse<ComplaintDetail>>(
    `/complaints/${id}/assign`,
    { assignedToId },
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintDetail;
}

export async function unassignComplaint(id: string): Promise<ComplaintDetail> {
  const res = await apiClient.patch<ApiResponse<ComplaintDetail>>(
    `/complaints/${id}/unassign`,
  );
  return res.data.data as ComplaintDetail;
}

export async function updateComplaintStatus(
  id: string,
  status: ComplaintStatus,
  options?: { silentError?: boolean },
): Promise<ComplaintDetail> {
  const res = await apiClient.patch<ApiResponse<ComplaintDetail>>(
    `/complaints/${id}/status`,
    { status },
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintDetail;
}

export async function addComplaintResponse(
  id: string,
  response: string,
  options?: { silentError?: boolean },
): Promise<ComplaintDetail> {
  const res = await apiClient.post<ApiResponse<ComplaintDetail>>(
    `/complaints/${id}/responses`,
    { response },
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintDetail;
}

export async function deleteComplaint(id: string): Promise<void> {
  await apiClient.delete<ApiResponse<void>>(`/complaints/${id}`);
}

export async function getComplaintHistory(
  id: string,
): Promise<ComplaintHistoryItem[]> {
  const res = await apiClient.get<ApiResponse<ComplaintHistoryItem[]>>(
    `/complaints/${id}/history`,
  );
  return res.data.data ?? [];
}

export async function getComplaintMessages(
  id: string,
): Promise<ComplaintMessageItem[]> {
  const res = await apiClient.get<ApiResponse<ComplaintMessageItem[]>>(
    `/complaints/${id}/messages`,
  );
  return res.data.data ?? [];
}

export async function getComplaintAnalytics(): Promise<ComplaintAnalytics> {
  const res = await apiClient.get<ApiResponse<ComplaintAnalytics>>(
    '/complaints/analytics',
  );
  return res.data.data as ComplaintAnalytics;
}

export async function exportComplaintsCsv(
  params: ComplaintListParams = {},
): Promise<Blob> {
  const res = await apiClient.get<Blob>('/complaints/export', {
    params: buildExportParams(params),
    responseType: 'blob',
    silentError: true,
  });
  return res.data;
}
