import { describe, expect, it } from 'vitest'

import {
  formatPaidInvoiceTotals,
  paidInvoiceCount,
  summarizePaidServerInvoices,
} from '@/lib/server-invoice-totals'

describe('server-invoice-totals', () => {
  it('sums paid invoices by currency', () => {
    const totals = summarizePaidServerInvoices([
      { amount: 5, currency: 'USD', status: 'paid' },
      { amount: 5, currency: 'USD', status: 'paid' },
      { amount: 10, currency: 'EUR', status: 'paid' },
      { amount: 99, currency: 'USD', status: 'pending' },
    ])

    expect(totals).toEqual([
      { currency: 'EUR', amount: 10, invoiceCount: 1 },
      { currency: 'USD', amount: 10, invoiceCount: 2 },
    ])
    expect(formatPaidInvoiceTotals(totals)).toContain('$10.00')
    expect(paidInvoiceCount(totals)).toBe(3)
  })
})