import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { collectHetznerServerNames } from '@/lib/deploy-label'

export function useHetznerServerNames(accountId: string, enabled = true) {
  const query = useQuery({
    queryKey: ['hetzner-server-names', accountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?hetzner_account_id=${encodeURIComponent(accountId)}`,
      ),
    enabled: enabled && accountId.length > 0,
    staleTime: 30_000,
  })

  const names = collectHetznerServerNames(query.data ?? [])

  return {
    names,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}