import * as React from 'react'
import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import {
  buildPorkbunAccountStats,
  type PorkbunAccountStats,
} from '@/lib/porkbun-account-stats'

const emptyStats: PorkbunAccountStats = {
  domainCount: 0,
  paidTotals: [],
  pendingTotals: [],
  paidInvoiceCount: 0,
  pendingInvoiceCount: 0,
  purchaseTotal: [],
  paidIsEstimated: false,
  estimatedPaidDomainCount: 0,
}

export function usePorkbunAccountStats(accountId: string, enabled = true) {
  const domainsQuery = useQuery({
    queryKey: ['porkbun-account-stats-domains', accountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/domains?porkbun_account_id=${encodeURIComponent(accountId)}`,
      ),
    enabled: enabled && Boolean(accountId),
    staleTime: 30_000,
  })

  const domains = domainsQuery.data ?? []

  const domainIds = React.useMemo(() => {
    const ids = new Set<string>()
    for (const domain of domains) {
      const id = entityIdFrom(domain.id)
      if (id) {
        ids.add(id)
      }
    }
    return ids
  }, [domains])

  const invoicesQuery = useQuery({
    queryKey: ['porkbun-account-stats-invoices', accountId],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/domain-invoices'),
    enabled: enabled && Boolean(accountId),
    staleTime: 60_000,
  })

  const stats = React.useMemo(() => {
    if (domains.length === 0) {
      return emptyStats
    }

    return buildPorkbunAccountStats({
      domains,
      invoices: invoicesQuery.data ?? [],
      domainIds,
    })
  }, [domainIds, domains, invoicesQuery.data])

  const isLoading = domainsQuery.isLoading || invoicesQuery.isLoading

  return {
    stats: domainsQuery.isLoading ? emptyStats : stats,
    isLoading,
    isError: domainsQuery.isError || invoicesQuery.isError,
    refetch: () => {
      void domainsQuery.refetch()
      void invoicesQuery.refetch()
    },
  }
}