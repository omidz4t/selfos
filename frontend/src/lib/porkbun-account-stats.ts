import { formatAmount } from '@/lib/finance-calendar'
import {
  formatPaidInvoiceTotals,
  summarizePaidServerInvoices,
  type PaidInvoiceTotal,
} from '@/lib/server-invoice-totals'

export type CurrencyTotal = {
  currency: string
  amount: number
}

export type PorkbunAccountStats = {
  domainCount: number
  paidTotals: PaidInvoiceTotal[]
  pendingTotals: PaidInvoiceTotal[]
  paidInvoiceCount: number
  pendingInvoiceCount: number
  purchaseTotal: CurrencyTotal[]
  paidIsEstimated: boolean
  estimatedPaidDomainCount: number
}

function summarizeInvoicesByStatus(
  invoices: Iterable<Record<string, unknown>>,
  status: string,
): PaidInvoiceTotal[] {
  const byCurrency = new Map<string, { amount: number; count: number }>()

  for (const invoice of invoices) {
    const invoiceStatus = String(invoice.status ?? '')
      .trim()
      .toLowerCase()
    if (invoiceStatus !== status) {
      continue
    }

    const amount = Number(invoice.amount)
    if (!Number.isFinite(amount)) {
      continue
    }

    const currency =
      String(invoice.currency ?? 'USD').trim().toUpperCase() || 'USD'
    const entry = byCurrency.get(currency) ?? { amount: 0, count: 0 }
    entry.amount += amount
    entry.count += 1
    byCurrency.set(currency, entry)
  }

  return Array.from(byCurrency.entries())
    .map(([currency, { amount, count }]) => ({
      currency,
      amount,
      invoiceCount: count,
    }))
    .sort((left, right) => left.currency.localeCompare(right.currency))
}

export function summarizeDomainPurchaseTotals(
  domains: Iterable<Record<string, unknown>>,
): CurrencyTotal[] {
  const byCurrency = new Map<string, number>()

  for (const domain of domains) {
    const amount = Number(domain.purchase_price)
    if (!Number.isFinite(amount) || amount <= 0) {
      continue
    }

    const currency =
      String(domain.purchase_currency ?? 'USD').trim().toUpperCase() || 'USD'
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + amount)
  }

  return Array.from(byCurrency.entries())
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((left, right) => left.currency.localeCompare(right.currency))
}

function parseYear(value: unknown): number | null {
  const raw = String(value ?? '').trim()
  if (raw.length < 4) {
    return null
  }
  const year = Number(raw.slice(0, 4))
  return Number.isFinite(year) ? year : null
}

function billingPeriods(purchaseDate: unknown, expiryDate: unknown): number | null {
  const purchaseYear = parseYear(purchaseDate)
  if (!purchaseYear) {
    return null
  }
  const expiryYear = parseYear(expiryDate) ?? purchaseYear
  return Math.max(1, expiryYear - purchaseYear)
}

export function summarizeEstimatedLifetimeSpend(
  domains: Iterable<Record<string, unknown>>,
): { totals: CurrencyTotal[]; domainCount: number } {
  const byCurrency = new Map<string, number>()
  let domainCount = 0

  for (const domain of domains) {
    const renewalPrice = Number(domain.renewal_price)
    if (!Number.isFinite(renewalPrice) || renewalPrice <= 0) {
      continue
    }

    const periods = billingPeriods(domain.purchase_date, domain.expiry_date)
    if (!periods) {
      continue
    }

    const currency =
      String(domain.renewal_currency ?? 'USD').trim().toUpperCase() || 'USD'
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + renewalPrice * periods)
    domainCount += 1
  }

  return {
    domainCount,
    totals: Array.from(byCurrency.entries())
      .map(([currency, amount]) => ({ currency, amount }))
      .sort((left, right) => left.currency.localeCompare(right.currency)),
  }
}

function currencyTotalsToPaidTotals(totals: CurrencyTotal[]): PaidInvoiceTotal[] {
  return totals.map((total) => ({
    currency: total.currency,
    amount: total.amount,
    invoiceCount: 0,
  }))
}

function mergePaidTotals(
  invoices: PaidInvoiceTotal[],
  purchases: CurrencyTotal[],
): PaidInvoiceTotal[] {
  const byCurrency = new Map<string, { amount: number; count: number }>()

  for (const total of invoices) {
    byCurrency.set(total.currency, {
      amount: total.amount,
      count: total.invoiceCount,
    })
  }

  for (const purchase of purchases) {
    const entry = byCurrency.get(purchase.currency) ?? { amount: 0, count: 0 }
    entry.amount += purchase.amount
    byCurrency.set(purchase.currency, entry)
  }

  return Array.from(byCurrency.entries())
    .map(([currency, { amount, count }]) => ({
      currency,
      amount,
      invoiceCount: count,
    }))
    .sort((left, right) => left.currency.localeCompare(right.currency))
}

export function buildPorkbunAccountStats(input: {
  domains: Record<string, unknown>[]
  invoices: Record<string, unknown>[]
  domainIds: Set<string>
}): PorkbunAccountStats {
  const accountDomains = input.domains.filter((domain) => {
    const domainId = String(domain.id ?? '').trim()
    return domainId && input.domainIds.has(domainId)
  })

  const accountInvoices = input.invoices.filter((invoice) => {
    const domainId = String(invoice.domain_id ?? '').trim()
    return domainId && input.domainIds.has(domainId)
  })

  const paidInvoices = summarizePaidServerInvoices(accountInvoices)
  const pendingTotals = summarizeInvoicesByStatus(accountInvoices, 'pending')
  const purchaseTotal = summarizeDomainPurchaseTotals(accountDomains)
  const recordedPaidTotals = mergePaidTotals(paidInvoices, purchaseTotal)
  const estimatedSpend = summarizeEstimatedLifetimeSpend(accountDomains)
  const paidIsEstimated = recordedPaidTotals.length === 0 && estimatedSpend.totals.length > 0
  const paidTotals = paidIsEstimated
    ? currencyTotalsToPaidTotals(estimatedSpend.totals)
    : recordedPaidTotals

  return {
    domainCount: accountDomains.length,
    paidTotals,
    pendingTotals,
    paidInvoiceCount: paidInvoices.reduce(
      (sum, total) => sum + total.invoiceCount,
      0,
    ),
    pendingInvoiceCount: pendingTotals.reduce(
      (sum, total) => sum + total.invoiceCount,
      0,
    ),
    purchaseTotal,
    paidIsEstimated,
    estimatedPaidDomainCount: estimatedSpend.domainCount,
  }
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

export function formatPaidTillNowLabel(
  stats: Pick<PorkbunAccountStats, 'paidTotals'>,
): string | null {
  return formatPaidInvoiceTotals(stats.paidTotals)
}

export function formatUpcomingRenewalsLabel(
  stats: Pick<PorkbunAccountStats, 'pendingTotals'>,
): string | null {
  return formatPaidInvoiceTotals(stats.pendingTotals)
}