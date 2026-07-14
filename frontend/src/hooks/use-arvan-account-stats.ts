import { useQuery } from '@tanstack/react-query'

import { fetchArvanAccountStats } from '@/lib/arvan-wizard-api'

export function useArvanAccountStats(accountId: string, enabled = true) {
  const query = useQuery({
    queryKey: ['arvan-account-stats', accountId],
    queryFn: () => fetchArvanAccountStats(accountId),
    enabled: enabled && Boolean(accountId),
    staleTime: 30_000,
  })

  return {
    stats: query.data,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}