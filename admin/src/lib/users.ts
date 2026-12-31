import type { UserListParams } from '../types';

export type UserStatusFilter = '' | 'active' | 'inactive' | 'deleted';

export interface UserFilterParams extends UserListParams {
  status?: UserStatusFilter;
}

export function userListParams(
  params: UserFilterParams,
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};

  if (typeof params.page === 'number') result.page = params.page;
  if (typeof params.limit === 'number') result.limit = params.limit;

  if (params.q !== undefined) {
    const q = String(params.q).trim();
    if (q !== '') result.q = q;
  }

  if (params.role !== undefined && String(params.role) !== '') {
    result.role = params.role;
  }

  if (typeof params.isActive === 'boolean') result.isActive = params.isActive;
  if (typeof params.deleted === 'boolean') result.deleted = params.deleted;

  switch (params.status) {
    case 'active':
      result.isActive = true;
      break;
    case 'inactive':
      result.isActive = false;
      break;
    case 'deleted':
      result.deleted = true;
      break;
    default:
      break;
  }

  return result;
}
