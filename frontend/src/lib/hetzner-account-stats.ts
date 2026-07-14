import { formatAmount, formatMonthYear } from '@/lib/finance-calendar'
import type { HetznerType } from '@/lib/hetzner-create-api'
import {
  formatPaidInvoiceTotals,
  summarizePaidServerInvoices,
  type PaidInvoiceTotal,
} from '@/lib/server-invoice-totals'
import { isServerDeleting, normalizeServerStatus } from '@/lib/server-status'

export type CurrencyTotal = {
  currency: string
  amount: number
}

export type HetznerAccountMonthlyEstimate = CurrencyTotal & {
  pricedServerCount: number
}

export type HetznerAccountStats = {
  serverCount: number
  billableServerCount: number
  monthlyEstimate: HetznerAccountMonthlyEstimate[]
  paidTotals: PaidInvoiceTotal[]
  pricedServerCount: number
  monthLabel: string
}

export function isBillableHetznerServer(record: Record<string, unknown>): boolean {
  const status = normalizeServerStatus(String(record.status ?? ''))
  return status !== 'deleted' && !isServerDeleting(status)
}

export function planPriceByType(plans: HetznerType[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const plan of plans) {
    const monthly = Number(plan.price?.monthly)
    if (!Number.isFinite(monthly) || monthly <= 0) {
      continue
    }
    map.set(plan.name, monthly)
  }
  return map
}

export function summarizeHetznerMonthlyEstimate(
  servers: Iterable<Record<string, unknown>>,
  planPrices: Map<string, number>,
  defaultCurrency = 'USD',
): HetznerAccountMonthlyEstimate[] {
  const byCurrency = new Map<string, { amount: number; pricedServerCount: number }>()

  for (const server of servers) {
    if (!isBillableHetznerServer(server)) {
      continue
    }

    const currency =
      String(server.currency ?? defaultCurrency).trim().toUpperCase() ||
      defaultCurrency

    const storedMonthly = Number(server.monthly_cost)
    const serverType = String(server.server_type ?? '').trim()
    const planMonthly = serverType ? planPrices.get(serverType) : undefined

    const amount =
      Number.isFinite(storedMonthly) && storedMonthly > 0
        ? storedMonthly
        : planMonthly

    if (amount === undefined || !Number.isFinite(amount) || amount <= 0) {
      continue
    }

    const entry = byCurrency.get(currency) ?? {
      amount: 0,
      pricedServerCount: 0,
    }
    entry.amount += amount
    entry.pricedServerCount += 1
    byCurrency.set(currency, entry)
  }

  return Array.from(byCurrency.entries())
    .map(([currency, { amount, pricedServerCount }]) => ({
      currency,
      amount,
      pricedServerCount,
    }))
    .sort((left, right) => left.currency.localeCompare(right.currency))
}

export function formatCurrencyTotals(totals: CurrencyTotal[]): string | null {
  if (totals.length === 0) {
    return null
  }

  return totals
    .map((total) => formatAmount(total.amount, total.currency))
    .filter((value): value is string => Boolean(value))
    .join(' · ')
}

export function buildHetznerAccountStats(input: {
  servers: Record<string, unknown>[]
  invoices: Record<string, unknown>[]
  serverIds: Set<string>
  planPrices: Map<string, number>
  month?: Date
}): HetznerAccountStats {
  const { servers, invoices, serverIds, planPrices } = input
  const month = input.month ?? new Date()

  const billableServers = servers.filter(isBillableHetznerServer)
  const monthlyEstimate = summarizeHetznerMonthlyEstimate(
    billableServers,
    planPrices,
  )
  const pricedServerCount = monthlyEstimate.reduce(
    (sum, total) => sum + total.pricedServerCount,
    0,
  )

  const accountInvoices = invoices.filter((invoice) => {
    const serverId = String(invoice.server_id ?? '').trim()
    return serverId && serverIds.has(serverId)
  })

  const paidTotals = summarizePaidServerInvoices(accountInvoices)

  return {
    serverCount: billableServers.length,
    billableServerCount: billableServers.length,
    monthlyEstimate,
    paidTotals,
    pricedServerCount,
    monthLabel: formatMonthYear(month),
  }
}

export function formatMonthlyEstimateLabel(
  stats: Pick<HetznerAccountStats, 'monthlyEstimate' | 'pricedServerCount' | 'billableServerCount'>,
): string | null {
  const formatted = formatCurrencyTotals(stats.monthlyEstimate)
  if (!formatted) {
    return null
  }

  if (
    stats.pricedServerCount > 0 &&
    stats.pricedServerCount < stats.billableServerCount
  ) {
    return `${formatted} (${stats.pricedServerCount}/${stats.billableServerCount} servers priced)`
  }

  return formatted
}

export function formatPaidTillNowLabel(stats: Pick<HetznerAccountStats, 'paidTotals'>): string | null {
  return formatPaidInvoiceTotals(stats.paidTotals)
}