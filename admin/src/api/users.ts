import apiClient from '@/api/client';
import type { ApiResponse, SeWorkloadAgent } from '@/types';

export async function getSeWorkload(): Promise<SeWorkloadAgent[]> {
  const res = await apiClient.get<ApiResponse<SeWorkloadAgent[]>>('/users/se/workload');
  return res.data.data ?? [];
}
