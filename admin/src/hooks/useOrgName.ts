import { useQuery } from '@tanstack/react-query';
import { getSettings } from '@/api/settings';
import { orgNameOrDefault } from '@/lib/settings';

/** Nombre de la entidad con fallback mientras carga o si la query falla. */
export function useOrgName(): string {
  const query = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return orgNameOrDefault(query.data);
}
