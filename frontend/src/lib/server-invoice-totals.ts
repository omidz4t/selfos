import { formatAmount } from '@/lib/finance-calendar'

export type PaidInvoiceTotal = {
  currency: string
  amount: number
  invoiceCount: number
}

export function summarizePaidServerInvoices(
  invoices: Iterable<Record<string, unknown>>,
): PaidInvoiceTotal[] {
  const byCurrency = new Map<string, { amount: number; count: number }>()

  for (const invoice of invoices) {
    const status = String(invoice.status ?? '')
      .trim()
      .toLowerCase()
    if (status !== 'paid') {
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

export function formatPaidInvoiceTotals(totals: PaidInvoiceTotal[]): string | null {
  if (totals.length === 0) {
    return null
  }

  return totals
    .map((total) => formatAmount(total.amount, total.currency))
    .filter((value): value is string => Boolean(value))
    .join(' · ')
}

export function paidInvoiceCount(totals: PaidInvoiceTotal[]): number {
  return totals.reduce((sum, total) => sum + total.invoiceCount, 0)
}