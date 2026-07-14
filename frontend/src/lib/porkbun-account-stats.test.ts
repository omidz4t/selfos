import { describe, expect, it } from 'bun:test'

import {
  buildPorkbunAccountStats,
  formatPaidTillNowLabel,
  formatUpcomingRenewalsLabel,
} from '@/lib/porkbun-account-stats'

describe('porkbun-account-stats', () => {
  it('sums paid invoices, purchases, and pending renewals', () => {
    const stats = buildPorkbunAccountStats({
      domains: [
        {
          id: 'dom_1',
          purchase_price: 9.73,
          purchase_currency: 'USD',
        },
      ],
      invoices: [
        {
          domain_id: 'dom_1',
          status: 'paid',
          amount: 21.11,
          currency: 'USD',
        },
        {
          domain_id: 'dom_1',
          status: 'pending',
          amount: 21.11,
          currency: 'USD',
        },
      ],
      domainIds: new Set(['dom_1']),
    })

    expect(stats.domainCount).toBe(1)
    expect(formatPaidTillNowLabel(stats)).toBe('$30.84')
    expect(formatUpcomingRenewalsLabel(stats)).toBe('$21.11')
    expect(stats.paidInvoiceCount).toBe(1)
    expect(stats.pendingInvoiceCount).toBe(1)
    expect(stats.paidIsEstimated).toBe(false)
  })

  it('estimates paid spend from domain ownership when no invoices exist', () => {
    const stats = buildPorkbunAccountStats({
      domains: [
        {
          id: 'dom_1',
          purchase_date: '2023-06-20',
          expiry_date: '2026-06-20',
          renewal_price: 21.09,
          renewal_currency: 'USD',
        },
        {
          id: 'dom_2',
          purchase_date: '2025-07-01',
          expiry_date: '2026-07-01',
          renewal_price: 11.08,
          renewal_currency: 'USD',
        },
      ],
      invoices: [],
      domainIds: new Set(['dom_1', 'dom_2']),
    })

    expect(stats.paidIsEstimated).toBe(true)
    expect(formatPaidTillNowLabel(stats)).toBe('$74.35')
    expect(stats.estimatedPaidDomainCount).toBe(2)
  })
})