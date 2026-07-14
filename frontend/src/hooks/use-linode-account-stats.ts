import * as React from 'react'
import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import {
  fetchLinodeCreateTypes,
  LINODE_CREATE_CATALOG_STALE_MS,
  shouldRetryLinodeCreateCatalogQuery,
} from '@/lib/linode-create-api'
import {
  buildLinodeAccountStats,
  planPriceByType,
  type LinodeAccountStats,
} from '@/lib/linode-account-stats'
import { formatMonthYear } from '@/lib/finance-calendar'

function regionForPricing(servers: Record<string, unknown>[]): string {
  for (const server of servers) {
    const region = String(server.region ?? '').trim()
    if (region) {
      return region
    }
  }
  return 'us-east'
}

function emptyStats(month = new Date()): LinodeAccountStats {
  return {
    serverCount: 0,
    billableServerCount: 0,
    monthlyEstimate: [],
    paidTotals: [],
    pricedServerCount: 0,
    monthLabel: formatMonthYear(month),
  }
}

export function useLinodeAccountStats(accountId: string, enabled = true) {
  const serversQuery = useQuery({
    queryKey: ['linode-account-stats-servers', accountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?linode_account_id=${encodeURIComponent(accountId)}`,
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

  const pricingRegion = React.useMemo(
    () => regionForPricing(servers),
    [servers],
  )

  const invoicesQuery = useQuery({
    queryKey: ['linode-account-stats-invoices', accountId],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/server-invoices'),
    enabled: enabled && Boolean(accountId),
    staleTime: 60_000,
  })

  const plansQuery = useQuery({
    queryKey: ['linode-account-stats-plans', accountId, pricingRegion],
    queryFn: () => fetchLinodeCreateTypes(accountId, pricingRegion),
    enabled: enabled && Boolean(accountId) && servers.length > 0,
    staleTime: LINODE_CREATE_CATALOG_STALE_MS,
    retry: shouldRetryLinodeCreateCatalogQuery,
  })

  const stats = React.useMemo(() => {
    if (servers.length === 0) {
      return buildLinodeAccountStats({
        servers: [],
        invoices: invoicesQuery.data ?? [],
        serverIds,
        planPrices: new Map(),
      })
    }

    return buildLinodeAccountStats({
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
    isError: serversQuery.isError || invoicesQuery.isError || plansQuery.isError,
    refetch: () => {
      void serversQuery.refetch()
      void invoicesQuery.refetch()
      void plansQuery.refetch()
    },
  }
}