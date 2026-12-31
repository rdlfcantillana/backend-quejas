import apiClient from '@/api/client';
import type { ApiResponse, Settings } from '@/types';

export async function getSettings(): Promise<Settings> {
  const res = await apiClient.get<ApiResponse<Settings>>('/settings', {
    silentError: true,
    skipAuthRefresh: true,
  });
  return res.data.data as Settings;
}

export async function updateSettings(
  input: Partial<Settings>,
): Promise<Settings> {
  const res = await apiClient.patch<ApiResponse<Settings>>('/settings', input, {
    silentError: true,
  });
  return res.data.data as Settings;
}
