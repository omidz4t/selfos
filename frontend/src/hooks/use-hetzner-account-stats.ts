import * as React from 'react'
import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import { fetchHetznerCreateTypes } from '@/lib/hetzner-create-api'
import {
  buildHetznerAccountStats,
  planPriceByType,
  type HetznerAccountStats,
} from '@/lib/hetzner-account-stats'
import { formatMonthYear } from '@/lib/finance-calendar'

function locationForPricing(servers: Record<string, unknown>[]): string {
  for (const server of servers) {
    const region = String(server.region ?? '').trim()
    if (region) {
      return region
    }
  }
  return 'fsn1'
}

function emptyStats(month = new Date()): HetznerAccountStats {
  return {
    serverCount: 0,
    billableServerCount: 0,
    monthlyEstimate: [],
    paidTotals: [],
    pricedServerCount: 0,
    monthLabel: formatMonthYear(month),
  }
}

export function useHetznerAccountStats(accountId: string, enabled = true) {
  const serversQuery = useQuery({
    queryKey: ['hetzner-account-stats-servers', accountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?hetzner_account_id=${encodeURIComponent(accountId)}`,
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

  const pricingLocation = React.useMemo(
    () => locationForPricing(servers),
    [servers],
  )

  const invoicesQuery = useQuery({
    queryKey: ['hetzner-account-stats-invoices', accountId],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/server-invoices'),
    enabled: enabled && Boolean(accountId),
    staleTime: 60_000,
  })

  const plansQuery = useQuery({
    queryKey: ['hetzner-account-stats-plans', accountId, pricingLocation],
    queryFn: () => fetchHetznerCreateTypes(accountId, pricingLocation),
    enabled: enabled && Boolean(accountId) && servers.length > 0,
    staleTime: 5 * 60_000,
  })

  const stats = React.useMemo(() => {
    if (servers.length === 0) {
      return buildHetznerAccountStats({
        servers: [],
        invoices: invoicesQuery.data ?? [],
        serverIds,
        planPrices: new Map(),
      })
    }

    return buildHetznerAccountStats({
      servers,
      invoices: invoicesQuery.data ?? [],
      serverIds,
      planPrices: planPriceByType(plansQuery.data ?? []),
    })
  }, [invoicesQuery.data, plansQuery.data, serverIds, servers])

  const isLoading =
    serversQuery.isLoading ||
    invoicesQuery.isLoading ||
    (servers.length > 0 && plansQuery.isLoading)

  return {
    stats: serversQuery.isLoading ? emptyStats() : stats,
    isLoading,
    isError:
      serversQuery.isError || invoicesQuery.isError || plansQuery.isError,
    refetch: () => {
      void serversQuery.refetch()
      void invoicesQuery.refetch()
      void plansQuery.refetch()
    },
  }
}