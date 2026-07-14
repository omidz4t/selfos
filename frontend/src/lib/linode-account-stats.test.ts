import { describe, expect, it } from 'vitest'

import {
  buildLinodeAccountStats,
  summarizeLinodeMonthlyEstimate,
} from '@/lib/linode-account-stats'

describe('linode-account-stats', () => {
  it('sums plan pricing for billable servers', () => {
    const servers = [
      {
        id: 'srv_1',
        status: 'active',
        server_type: 'g6-nanode-1',
        currency: 'USD',
      },
      {
        id: 'srv_2',
        status: 'deleted',
        server_type: 'g6-nanode-1',
        currency: 'USD',
      },
    ]

    const totals = summarizeLinodeMonthlyEstimate(
      servers,
      new Map([['g6-nanode-1', 5]]),
    )

    expect(totals).toEqual([
      { currency: 'USD', amount: 5, pricedServerCount: 1 },
    ])
  })

  it('aggregates paid invoices for linked servers only', () => {
    const stats = buildLinodeAccountStats({
      servers: [{ id: 'srv_1', status: 'active', server_type: 'g6-standard-1' }],
      invoices: [
        {
          server_id: 'srv_1',
          status: 'paid',
          amount: 12.5,
          currency: 'USD',
        },
        {
          server_id: 'srv_other',
          status: 'paid',
          amount: 99,
          currency: 'USD',
        },
      ],
      serverIds: new Set(['srv_1']),
      planPrices: new Map([['g6-standard-1', 12]]),
      month: new Date(2026, 5, 1),
    })

    expect(stats.serverCount).toBe(1)
    expect(stats.monthlyEstimate).toEqual([
      { currency: 'USD', amount: 12, pricedServerCount: 1 },
    ])
    expect(stats.paidTotals).toEqual([
      { currency: 'USD', amount: 12.5, invoiceCount: 1 },
    ])
    expect(stats.monthLabel).toBe('June 2026')
  })
})