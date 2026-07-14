import { useQuery } from '@tanstack/react-query'

import {
  fetchArvanManagerAccounts,
  fetchLiveArvanServers,
} from '@/lib/arvan-manager-api'

export function useArvanManagerAccounts() {
  return useQuery({
    queryKey: ['arvan-manager-accounts'],
    queryFn: fetchArvanManagerAccounts,
  })
}

export function useArvanManagerServers(accountId: string | undefined) {
  return useQuery({
    queryKey: ['arvan-manager-servers', accountId ?? ''],
    queryFn: () => fetchLiveArvanServers(accountId!),
    enabled: Boolean(accountId),
  })
}