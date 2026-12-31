import apiClient from '@/api/client';
import { buildAuditQuery } from '@/lib/audit';
import type {
  ApiResponse,
  AuditItem,
  AuditListParams,
  PaginatedMeta,
} from '@/types';

export interface AuditListResult {
  data: AuditItem[];
  meta: PaginatedMeta;
}

export async function listAudit(
  params: AuditListParams = {},
): Promise<AuditListResult> {
  const res = await apiClient.get<ApiResponse<AuditItem[]>>(
    `/audit${buildAuditQuery(params)}`,
  );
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
