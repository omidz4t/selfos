import * as React from 'react'
import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { fetchDnsManagerDomains } from '@/lib/cloudflare-dns-api'
import {
  filterDomainsByManagerSearch,
  filterServersByManagerSearch,
} from '@/lib/manager-server-search'

type UseManagerSearchFallbackOptions = {
  query: string
  linodeAccountId?: string
  arvanAccountId?: string
}

export function useManagerSearchFallback({
  query,
  linodeAccountId,
  arvanAccountId,
}: UseManagerSearchFallbackOptions) {
  const searchActive = query.trim().length > 0
  const scopedAccountId = linodeAccountId ?? arvanAccountId
  const scopedAccountField = linodeAccountId
    ? 'linode_account_id'
    : arvanAccountId
      ? 'arvan_account_id'
      : null

  const { data: accountServers = [], isFetching: accountServersFetching } =
    useQuery({
      queryKey: [
        'servers',
        'manager-fallback',
        scopedAccountField,
        scopedAccountId,
      ],
      queryFn: () =>
        apiGet<Record<string, unknown>[]>(
          `/api/v1/servers?${scopedAccountField}=${encodeURIComponent(scopedAccountId!)}`,
        ),
      enabled: searchActive && Boolean(scopedAccountId && scopedAccountField),
      staleTime: 30_000,
    })

  const { data: allServers = [], isFetching: allServersFetching } = useQuery({
    queryKey: ['servers', 'manager-fallback', 'all'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/servers'),
    enabled: searchActive,
    staleTime: 30_000,
  })

  const { data: domains = [], isFetching: domainsFetching } = useQuery({
    queryKey: ['cloudflare-dns-domains', 'manager-fallback'],
    queryFn: fetchDnsManagerDomains,
    enabled: searchActive,
    staleTime: 30_000,
  })

  const accountScopedServers = React.useMemo(
    () => filterServersByManagerSearch(accountServers, query),
    [accountServers, query],
  )

  const globalServers = React.useMemo(
    () => filterServersByManagerSearch(allServers, query),
    [allServers, query],
  )

  const matchingServers = React.useMemo(() => {
    if (accountScopedServers.length > 0) {
      return accountScopedServers
    }
    return globalServers
  }, [accountScopedServers, globalServers])

  const matchingDomains = React.useMemo(
    () => filterDomainsByManagerSearch(domains, query),
    [domains, query],
  )

  const isFetching =
    (scopedAccountId ? accountServersFetching : false) ||
    allServersFetching ||
    domainsFetching

  return {
    matchingServers,
    matchingDomains,
    isFetching,
    hasResults: matchingServers.length > 0 || matchingDomains.length > 0,
  }
}