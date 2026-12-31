import apiClient from '@/api/client';
import type { ApiResponse, AuthPayload, AuthUser } from '@/types';

export async function login(input: {
  identifier: string;
  password: string;
}): Promise<AuthPayload> {
  const res = await apiClient.post<ApiResponse<AuthPayload>>(
    '/auth/login',
    { identifier: input.identifier, password: input.password, client: 'admin' },
    { silentError: true },
  );
  return res.data.data as AuthPayload;
}

export async function refresh(): Promise<AuthPayload> {
  const res = await apiClient.post<ApiResponse<AuthPayload>>(
    '/auth/refresh',
    {},
    { silentError: true },
  );
  return res.data.data as AuthPayload;
}

export async function logout(): Promise<void> {
  await apiClient.post<ApiResponse<void>>(
    '/auth/logout',
    {},
    { silentError: true },
  );
}

export async function getMe(): Promise<AuthUser> {
  const res = await apiClient.get<ApiResponse<AuthUser>>('/auth/me', {
    silentError: true,
  });
  return res.data.data as AuthUser;
}

export async function updateMe(input: {
  name: string;
  lastname: string;
  email: string;
}): Promise<AuthUser> {
  const res = await apiClient.patch<ApiResponse<AuthUser>>('/auth/me', input, {
    silentError: true,
  });
  return res.data.data as AuthUser;
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<AuthPayload> {
  // El backend revoca los refresh tokens y devuelve una sesión nueva;
  // la cookie HttpOnly ql_rt viene seteada en la respuesta.
  const res = await apiClient.patch<ApiResponse<AuthPayload>>(
    '/auth/change-password',
    input,
    { silentError: true },
  );
  return res.data.data as AuthPayload;
}

export async function forgotPassword(email: string): Promise<void> {
  await apiClient.post<ApiResponse<void>>(
    '/auth/forgot-password',
    { email },
    { silentError: true },
  );
}

export async function verifyResetCode(input: {
  email: string;
  code: string;
}): Promise<{ resetToken: string }> {
  const res = await apiClient.post<ApiResponse<{ resetToken: string }>>(
    '/auth/verify-reset-code',
    input,
    { silentError: true },
  );
  return res.data.data as { resetToken: string };
}

export async function resetPassword(input: {
  token: string;
  newPassword: string;
}): Promise<void> {
  await apiClient.post<ApiResponse<void>>('/auth/reset-password', input, {
    silentError: true,
  });
}

export const authApi = {
  login,
  refresh,
  logout,
  getMe,
  updateMe,
  changePassword,
  forgotPassword,
  verifyResetCode,
  resetPassword,
};
