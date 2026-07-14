import { formatAmount, formatMonthYear } from '@/lib/finance-calendar'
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

export type OvhAccountMonthlyEstimate = CurrencyTotal & {
  pricedServerCount: number
}

export type OvhAccountStats = {
  serverCount: number
  billableServerCount: number
  monthlyEstimate: OvhAccountMonthlyEstimate[]
  paidTotals: PaidInvoiceTotal[]
  pricedServerCount: number
  monthLabel: string
}

export function isBillableOvhServer(record: Record<string, unknown>): boolean {
  const status = normalizeServerStatus(String(record.status ?? ''))
  return status !== 'deleted' && !isServerDeleting(status)
}

export function summarizeOvhMonthlyEstimate(
  servers: Iterable<Record<string, unknown>>,
  defaultCurrency = 'EUR',
): OvhAccountMonthlyEstimate[] {
  const byCurrency = new Map<string, { amount: number; pricedServerCount: number }>()

  for (const server of servers) {
    if (!isBillableOvhServer(server)) {
      continue
    }

    const currency =
      String(server.currency ?? defaultCurrency).trim().toUpperCase() ||
      defaultCurrency
    const storedMonthly = Number(server.monthly_cost)

    if (!Number.isFinite(storedMonthly) || storedMonthly <= 0) {
      continue
    }

    const entry = byCurrency.get(currency) ?? {
      amount: 0,
      pricedServerCount: 0,
    }
    entry.amount += storedMonthly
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

export function buildOvhAccountStats(input: {
  servers: Record<string, unknown>[]
  invoices: Record<string, unknown>[]
  serverIds: Set<string>
  month?: Date
}): OvhAccountStats {
  const { servers, invoices, serverIds } = input
  const month = input.month ?? new Date()

  const billableServers = servers.filter(isBillableOvhServer)
  const monthlyEstimate = summarizeOvhMonthlyEstimate(billableServers)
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
  stats: Pick<OvhAccountStats, 'monthlyEstimate' | 'pricedServerCount' | 'billableServerCount'>,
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

export function formatPaidTillNowLabel(stats: Pick<OvhAccountStats, 'paidTotals'>): string | null {
  return formatPaidInvoiceTotals(stats.paidTotals)
}