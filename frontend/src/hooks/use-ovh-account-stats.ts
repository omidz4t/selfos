import * as React from 'react'
import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import {
  buildOvhAccountStats,
  type OvhAccountStats,
} from '@/lib/ovh-account-stats'
import { formatMonthYear } from '@/lib/finance-calendar'

function emptyStats(month = new Date()): OvhAccountStats {
  return {
    serverCount: 0,
    billableServerCount: 0,
    monthlyEstimate: [],
    paidTotals: [],
    pricedServerCount: 0,
    monthLabel: formatMonthYear(month),
  }
}

export function useOvhAccountStats(accountId: string, enabled = true) {
  const serversQuery = useQuery({
    queryKey: ['ovh-account-stats-servers', accountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?ovh_account_id=${encodeURIComponent(accountId)}`,
      ),
    enabled: enabled && Boolean(accountId),
    staleTime: 30_000,
  })

  const servers = serversQuery.data ?? []

  const serverIds = React.useMemo(() => {
    const ids = new Set<string>()
    for (const server of servers) {
      const id = entityIdFrom(server.id)
      if (id) {
        ids.add(id)
      }
    }
    return ids
  }, [servers])

  const invoicesQuery = useQuery({
    queryKey: ['ovh-account-stats-invoices', accountId],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/server-invoices'),
    enabled: enabled && Boolean(accountId),
    staleTime: 60_000,
  })

  const stats = React.useMemo(() => {
    return buildOvhAccountStats({
      servers,
      invoices: invoicesQuery.data ?? [],
      serverIds,
    })
  }, [invoicesQuery.data, serverIds, servers])

  return {
    stats: serversQuery.isLoading ? emptyStats() : stats,
    isLoading: serversQuery.isLoading || invoicesQuery.isLoading,
    isError: serversQuery.isError || invoicesQuery.isError,
    refetch: () => {
      void serversQuery.refetch()
      void invoicesQuery.refetch()
    },
  }
}