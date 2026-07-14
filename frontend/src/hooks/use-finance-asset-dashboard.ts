import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'

import { apiGet, apiPut } from '@/lib/api'
import type { AssetDashboardSummary } from '@/lib/finance-asset-dashboard'
import { summarizeAssetDashboard } from '@/lib/finance-asset-dashboard'

export const FINANCE_ASSET_DASHBOARD_QUERY_KEY = [
  'finance-asset-dashboard',
] as const

/** Raw payload used to re-summarize for any selected month client-side. */
export type FinanceAssetDashboardPayload = {
  wallets: Record<string, unknown>[]
  rates: Record<string, unknown>[]
  subscriptions: Record<string, unknown>[]
  servers: Record<string, unknown>[]
  transactions: Record<string, unknown>[]
  invoices: Record<string, unknown>[]
  payouts: Record<string, unknown>[]
}

async function loadFinanceAssetDashboard(): Promise<FinanceAssetDashboardPayload> {
  const [
    wallets,
    rates,
    subscriptions,
    servers,
    transactions,
    invoices,
    payouts,
  ] = await Promise.all([
    apiGet<Record<string, unknown>[]>('/api/v1/wallets'),
    apiGet<Record<string, unknown>[]>('/api/v1/exchange-rates'),
    apiGet<Record<string, unknown>[]>('/api/v1/subscriptions'),
    apiGet<Record<string, unknown>[]>('/api/v1/servers'),
    apiGet<Record<string, unknown>[]>('/api/v1/wallet-transactions'),
    apiGet<Record<string, unknown>[]>('/api/v1/server-invoices'),
    apiGet<Record<string, unknown>[]>('/api/v1/payouts'),
  ])

  return {
    wallets: Array.isArray(wallets) ? wallets : [],
    rates: Array.isArray(rates) ? rates : [],
    subscriptions: Array.isArray(subscriptions) ? subscriptions : [],
    servers: Array.isArray(servers) ? servers : [],
    transactions: Array.isArray(transactions) ? transactions : [],
    invoices: Array.isArray(invoices) ? invoices : [],
    payouts: Array.isArray(payouts) ? payouts : [],
  }
}

export function summarizePayloadForMonth(
  payload: FinanceAssetDashboardPayload,
  month: Date,
): AssetDashboardSummary {
  return summarizeAssetDashboard({
    ...payload,
    now: month,
  })
}

/**
 * Invalidate finance dashboard + related wallet queries after sync / edits.
 */
export function invalidateFinanceAssetQueries(queryClient: QueryClient) {
  void queryClient.invalidateQueries({
    queryKey: FINANCE_ASSET_DASHBOARD_QUERY_KEY,
  })
  void queryClient.invalidateQueries({
    queryKey: ['section-list', 'wallets'],
  })
  void queryClient.invalidateQueries({
    queryKey: ['section-list', 'wallet-transactions'],
  })
  void queryClient.invalidateQueries({
    queryKey: ['section-list', 'payouts'],
  })
  void queryClient.invalidateQueries({
    queryKey: ['section-list', 'exchange-rates'],
  })
  void queryClient.invalidateQueries({ queryKey: ['entity-detail'] })
}

export function useFinanceAssetDashboard() {
  return useQuery({
    queryKey: FINANCE_ASSET_DASHBOARD_QUERY_KEY,
    queryFn: loadFinanceAssetDashboard,
    // Keep numbers fresh while the dashboard is open and when returning to it.
    staleTime: 10_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
    refetchOnReconnect: true,
  })
}

function invalidateWalletTxQueries(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  invalidateFinanceAssetQueries(queryClient)
}

/** Update wallet transaction notes/description from the asset dashboard. */
export function useUpdateTransactionNotes() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      notes,
    }: {
      id: string
      notes: string
    }) => {
      return apiPut<Record<string, unknown>>(
        `/api/v1/wallet-transactions/${encodeURIComponent(id)}`,
        { notes },
      )
    },
    onSuccess: () => {
      invalidateWalletTxQueries(queryClient)
    },
  })
}

/** Set or clear a transaction category (empty string clears). */
export function useUpdateTransactionCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      category,
    }: {
      id: string
      category: string | null
    }) => {
      return apiPut<Record<string, unknown>>(
        `/api/v1/wallet-transactions/${encodeURIComponent(id)}`,
        { category: category?.trim() ?? '' },
      )
    },
    onSuccess: () => {
      invalidateWalletTxQueries(queryClient)
    },
  })
}

/**
 * Mark a wallet transaction as scam/spam (ignored in finance totals)
 * or restore it. Optionally sets category to "Scam".
 */
export function useUpdateTransactionIgnored() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      ignored,
      setScamCategory = true,
    }: {
      id: string
      ignored: boolean
      setScamCategory?: boolean
    }) => {
      const body: Record<string, unknown> = { ignored }
      if (ignored && setScamCategory) {
        body.category = 'Scam'
      }
      if (!ignored && setScamCategory) {
        // Clear scam label when un-ignoring if it was only Scam.
        body.category = ''
      }
      return apiPut<Record<string, unknown>>(
        `/api/v1/wallet-transactions/${encodeURIComponent(id)}`,
        body,
      )
    },
    onSuccess: () => {
      invalidateWalletTxQueries(queryClient)
    },
  })
}
