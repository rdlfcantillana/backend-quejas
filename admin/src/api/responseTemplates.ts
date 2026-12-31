import apiClient from '@/api/client';
import type { ApiResponse, ResponseTemplate } from '@/types';

export interface ResponseTemplateInput {
  title: string;
  body: string;
  active?: boolean;
}

export async function listResponseTemplates(
  includeInactive = false,
): Promise<ResponseTemplate[]> {
  const res = await apiClient.get<ApiResponse<ResponseTemplate[]>>(
    `/response-templates${includeInactive ? '?includeInactive=true' : ''}`,
  );
  return res.data.data ?? [];
}

export async function createResponseTemplate(
  input: ResponseTemplateInput,
  options?: { silentError?: boolean },
): Promise<ResponseTemplate> {
  const res = await apiClient.post<ApiResponse<ResponseTemplate>>(
    '/response-templates',
    { title: input.title, body: input.body },
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ResponseTemplate;
}

export async function updateResponseTemplate(
  id: string,
  input: Partial<ResponseTemplateInput>,
  options?: { silentError?: boolean },
): Promise<ResponseTemplate> {
  const res = await apiClient.patch<ApiResponse<ResponseTemplate>>(
    `/response-templates/${id}`,
    input,
    options?.silentError ? { silentError: true } : undefined,
  );
  return res.data.data as ResponseTemplate;
}

export async function deleteResponseTemplate(
  id: string,
  options?: { silentError?: boolean },
): Promise<void> {
  await apiClient.delete<ApiResponse<void>>(
    `/response-templates/${id}`,
    options?.silentError ? { silentError: true } : undefined,
  );
}
