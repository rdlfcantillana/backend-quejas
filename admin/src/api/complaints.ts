import apiClient from '@/api/client';
import { buildComplaintsQuery, buildExportParams } from '@/lib/complaints';
import type {
  ApiResponse,
  BulkResult,
  ComplaintAnalytics,
  ComplaintDetail,
  ComplaintHistoryItem,
  ComplaintListItem,
  ComplaintListParams,
  ComplaintMessageItem,
  ComplaintStats,
  ComplaintStatus,
  ComplaintType,
  CancelReason,
  PaginatedMeta,
  Priority,
} from '@/types';

export interface ComplaintListResult {
  data: ComplaintListItem[];
  meta: PaginatedMeta;
}

type AssignedListParams = Pick<
  ComplaintListParams,
  'page' | 'limit' | 'status' | 'priority' | 'overdue' | 'q' | 'sort' | 'order'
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
  options?: { silentError?: boolean },
): Promise<ComplaintListResult> {
  const res = await apiClient.get<ApiResponse<ComplaintListItem[]>>(
    `/complaints${buildComplaintsQuery(params)}`,
    options?.silentError ? { silentError: true } : undefined,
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

export interface AnalyticsParams {
  from?: string;
  to?: string;
}

function analyticsQuery(params: AnalyticsParams = {}): string {
  const search = new URLSearchParams();
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  const query = search.toString();
  return query ? `?${query}` : '';
}

export async function getComplaintAnalytics(
  params: AnalyticsParams = {},
): Promise<ComplaintAnalytics> {
  const res = await apiClient.get<ApiResponse<ComplaintAnalytics>>(
    `/complaints/analytics${analyticsQuery(params)}`,
  );
  return res.data.data as ComplaintAnalytics;
}

export async function exportAnalyticsCsv(
  params: AnalyticsParams = {},
): Promise<Blob> {
  const res = await apiClient.get<Blob>(
    `/complaints/analytics/export${analyticsQuery(params)}`,
    {
      responseType: 'blob',
      silentError: true,
    },
  );
  return res.data;
}

export interface CancelComplaintInput {
  reason: CancelReason;
  note?: string;
}

export async function cancelComplaint(
  id: string,
  input: CancelComplaintInput,
  options?: { silentError?: boolean },
): Promise<ComplaintDetail> {
  const res = await apiClient.post<ApiResponse<ComplaintDetail>>(
    `/complaints/${id}/cancel`,
    input,
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintDetail;
}

export interface UpdateComplaintInput {
  description?: string;
  typeId?: string;
  priority?: Priority;
}

export async function editComplaint(
  id: string,
  input: UpdateComplaintInput,
  options?: { silentError?: boolean },
): Promise<ComplaintDetail> {
  const res = await apiClient.patch<ApiResponse<ComplaintDetail>>(
    `/complaints/${id}`,
    input,
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintDetail;
}

export async function duplicateComplaint(
  id: string,
  duplicateOfId: string,
  options?: { silentError?: boolean },
): Promise<ComplaintDetail> {
  const res = await apiClient.post<ApiResponse<ComplaintDetail>>(
    `/complaints/${id}/duplicate`,
    { duplicateOfId },
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ComplaintDetail;
}

export async function bulkAssignComplaints(
  ids: string[],
  assignedToId: string,
  options?: { silentError?: boolean },
): Promise<BulkResult> {
  const res = await apiClient.post<ApiResponse<BulkResult>>(
    '/complaints/bulk-assign',
    { ids, assignedToId },
    options?.silentError ? { silentError: true } : undefined,
  );
  return {
    updated: res.data.data?.updated ?? 0,
    skipped: res.data.data?.skipped ?? 0,
  };
}

export async function bulkUnassignComplaints(
  ids: string[],
  options?: { silentError?: boolean },
): Promise<BulkResult> {
  const res = await apiClient.post<ApiResponse<BulkResult>>(
    '/complaints/bulk-unassign',
    { ids },
    options?.silentError ? { silentError: true } : undefined,
  );
  return {
    updated: res.data.data?.updated ?? 0,
    skipped: res.data.data?.skipped ?? 0,
  };
}

export async function bulkDeleteComplaints(
  ids: string[],
  options?: { silentError?: boolean },
): Promise<BulkResult> {
  const res = await apiClient.post<ApiResponse<BulkResult>>(
    '/complaints/bulk-delete',
    { ids },
    options?.silentError ? { silentError: true } : undefined,
  );
  return {
    updated: res.data.data?.updated ?? 0,
    skipped: res.data.data?.skipped ?? 0,
  };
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
