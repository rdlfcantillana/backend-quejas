import apiClient from '@/api/client';
import { userListParams, type UserFilterParams } from '@/lib/users';
import type {
  AdminUser,
  ApiResponse,
  EmployeeRole,
  PaginatedMeta,
  SeWorkloadAgent,
} from '@/types';

export interface UserListResult {
  data: AdminUser[];
  meta: PaginatedMeta;
}

function toQueryString(params: UserFilterParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(userListParams(params))) {
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export async function listUsers(
  params: UserFilterParams = {},
  options?: { silentError?: boolean },
): Promise<UserListResult> {
  const res = await apiClient.get<ApiResponse<AdminUser[]>>(
    `/users${toQueryString(params)}`,
    options?.silentError ? { silentError: true } : undefined,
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

export async function getUser(id: string): Promise<AdminUser> {
  const res = await apiClient.get<ApiResponse<AdminUser>>(`/users/${id}`);
  return res.data.data as AdminUser;
}

export interface CreateUserInput {
  name: string;
  lastname: string;
  ci: string;
  email: string;
  role: EmployeeRole;
  password: string;
}

export async function createUser(
  input: CreateUserInput,
  options?: { silentError?: boolean },
): Promise<AdminUser> {
  const res = await apiClient.post<ApiResponse<AdminUser>>(
    '/users',
    input,
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as AdminUser;
}

export type UpdateUserInput = Partial<{
  name: string;
  lastname: string;
  email: string;
  role: EmployeeRole;
  isActive: boolean;
}>;

export async function updateUser(
  id: string,
  input: UpdateUserInput,
  options?: { silentError?: boolean },
): Promise<AdminUser> {
  const res = await apiClient.patch<ApiResponse<AdminUser>>(
    `/users/${id}`,
    input,
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as AdminUser;
}

export async function deleteUser(
  id: string,
  options?: { silentError?: boolean },
): Promise<void> {
  await apiClient.delete<ApiResponse<void>>(
    `/users/${id}`,
    options?.silentError ? { silentError: true } : undefined,
  );
}

export async function restoreUser(id: string): Promise<AdminUser> {
  const res = await apiClient.post<ApiResponse<AdminUser>>(
    `/users/${id}/restore`,
  );
  return res.data.data as AdminUser;
}

export async function getSeWorkload(): Promise<SeWorkloadAgent[]> {
  const res = await apiClient.get<ApiResponse<SeWorkloadAgent[]>>('/users/se/workload');
  return res.data.data ?? [];
}

export async function revokeUserSessions(
  id: string,
  options?: { silentError?: boolean },
): Promise<void> {
  await apiClient.post<ApiResponse<void>>(
    `/users/${id}/revoke-sessions`,
    undefined,
    options?.silentError ? { silentError: true } : undefined,
  );
}

export async function forcePasswordChange(
  id: string,
  options?: { silentError?: boolean },
): Promise<void> {
  await apiClient.post<ApiResponse<void>>(
    `/users/${id}/force-password-change`,
    undefined,
    options?.silentError ? { silentError: true } : undefined,
  );
}

export async function exportUsersCsv(
  params: UserFilterParams = {},
): Promise<Blob> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(userListParams(params))) {
    if (key === 'page' || key === 'limit') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  const res = await apiClient.get<Blob>(
    `/users/export${query ? `?${query}` : ''}`,
    {
      responseType: 'blob',
      silentError: true,
    },
  );
  return res.data;
}
