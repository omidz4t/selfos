import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { collectLinodeInstanceLabels } from '@/lib/deploy-label'

export function useLinodeInstanceLabels(accountId: string, enabled = true) {
  const query = useQuery({
    queryKey: ['linode-instance-labels', accountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?linode_account_id=${encodeURIComponent(accountId)}`,
      ),
    enabled: enabled && accountId.length > 0,
    staleTime: 30_000,
  })

  const labels = collectLinodeInstanceLabels(query.data ?? [])

  return {
    labels,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}