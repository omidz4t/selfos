import { describe, expect, it } from 'vitest'

import {
  buildHistoricalRateIndex,
  buildMonthlyCosts,
  buildWalletCashflow,
  buildWalletWealth,
  monthlyEquivalent,
  rateOnOrBefore,
  resolveTxUsdAtMoment,
  summarizeAssetDashboard,
} from '@/lib/finance-asset-dashboard'

describe('finance-asset-dashboard', () => {
  it('normalizes billing cycles to monthly', () => {
    expect(monthlyEquivalent(120, 'yearly')).toBe(10)
    expect(monthlyEquivalent(30, 'monthly')).toBe(30)
    expect(monthlyEquivalent(10, 'weekly')).toBeCloseTo((10 * 52) / 12)
  })

  it('prices wallet balances with exchange rates', () => {
    const { rows, totalUsd, priced } = buildWalletWealth(
      [
        {
          id: 'wal_1',
          name: 'Cold',
          network: 'bitcoin',
          native_balance: '2',
          native_symbol: 'BTC',
        },
        {
          id: 'wal_2',
          name: 'Hot',
          network: 'ethereum',
          native_balance: '10',
          native_symbol: 'ETH',
        },
      ],
      [
        {
          id: 'x1',
          from_currency: 'BTC',
          to_currency: 'USD',
          rate: 50000,
          rate_date: '2026-07-01',
        },
        {
          id: 'x2',
          from_currency: 'ETH',
          to_currency: 'USD',
          rate: 2000,
          rate_date: '2026-07-01',
        },
      ],
    )

    expect(priced).toBe(2)
    expect(totalUsd).toBe(2 * 50000 + 10 * 2000)
    expect(rows[0]?.walletId).toBe('wal_1')
  })

  it('values wallet wealth at end of selected month, not live now', () => {
    // Current balance 3 BTC; after June there was +1 BTC in, so EOM June = 2.
    const { totalUsd, rows } = buildWalletWealth(
      [
        {
          id: 'wal_1',
          name: 'Cold',
          network: 'bitcoin',
          native_balance: '3',
          native_symbol: 'BTC',
        },
      ],
      [
        {
          from_currency: 'BTC',
          to_currency: 'USD',
          rate: 50_000,
          rate_date: '2026-06-30',
        },
        {
          from_currency: 'BTC',
          to_currency: 'USD',
          rate: 90_000,
          rate_date: '2026-07-11',
        },
      ],
      {
        monthKey: '2026-06',
        asOf: new Date(2026, 6, 11), // July 11, 2026
        transactions: [
          {
            wallet_id: 'wal_1',
            direction: 'in',
            amount: '1',
            asset_symbol: 'BTC',
            tx_timestamp: '2026-07-05T00:00:00Z',
            status: 'confirmed',
            raw_json: JSON.stringify({
              raw_data: {
                contract: [
                  { type: 'TransferContract', parameter: { value: {} } },
                ],
              },
            }),
          },
        ],
      },
    )

    expect(rows[0]?.balance).toBe(2)
    // Priced at end-of-June rate 50k, not live 90k.
    expect(totalUsd).toBe(2 * 50_000)
  })

  it('sums active subscription and server monthly costs', () => {
    const costs = buildMonthlyCosts(
      [
        {
          id: 's1',
          amount: 120,
          billing_cycle: 'yearly',
          status: 'active',
          currency: 'USD',
        },
        {
          id: 's2',
          amount: 20,
          billing_cycle: 'monthly',
          status: 'cancelled',
          currency: 'USD',
        },
      ],
      [
        {
          id: 'srv1',
          monthly_cost: 50,
          status: 'active',
          billing_period: 'monthly',
        },
      ],
    )

    expect(costs.subscriptionMonthly).toBe(10)
    expect(costs.serverMonthly).toBe(50)
    expect(costs.payoutMonthly).toBe(0)
    expect(costs.total).toBe(60)
    expect(costs.activeSubscriptions).toBe(1)
    expect(costs.billableServers).toBe(1)
  })

  it('includes active people payouts in monthly costs', () => {
    const costs = buildMonthlyCosts(
      [],
      [],
      [],
      { amountUsd: 0, count: 0 },
      [
        {
          id: 'pay1',
          name: 'Monthly payout',
          amount: 2000,
          frequency: 'monthly',
          status: 'active',
          payment_day: 6,
        },
        {
          id: 'pay2',
          name: 'One-off bonus',
          amount: 500,
          frequency: 'one_time',
          status: 'active',
          next_payment_date: '2026-07-15',
        },
        {
          id: 'pay3',
          name: 'Paused',
          amount: 1000,
          frequency: 'monthly',
          status: 'paused',
        },
        {
          id: 'pay4',
          name: 'Future one-time',
          amount: 300,
          frequency: 'one_time',
          status: 'active',
          next_payment_date: '2026-08-01',
        },
      ],
      '2026-07',
    )

    expect(costs.payoutMonthly).toBe(2500)
    expect(costs.activePayouts).toBe(2)
    // Recurring runway excludes one-time
    expect(costs.recurringTotal).toBe(2000)
    expect(costs.total).toBe(2500)
    expect(costs.buckets.some((b) => b.key === 'payouts')).toBe(true)
  })

  it('falls back to paid invoices and nearest prebill for server cost', () => {
    const costs = buildMonthlyCosts(
      [],
      [
        { id: 'srv1', status: 'active', monthly_cost: null },
        { id: 'srv2', status: 'active', monthly_cost: null },
        { id: 'srv3', status: 'active', monthly_cost: null },
      ],
      [
        {
          id: 'i1',
          server_id: 'srv1',
          amount: 5,
          status: 'paid',
          period_start: '2026-05-01',
        },
        {
          id: 'i2',
          server_id: 'srv1',
          amount: 3.5,
          status: 'paid',
          period_start: '2026-04-01',
        },
        {
          id: 'pre1',
          server_id: 'srv1',
          amount: 30,
          status: 'prebill',
          period_start: '2026-07-01',
        },
        {
          id: 'pre2',
          server_id: 'srv1',
          amount: 30,
          status: 'prebill',
          period_start: '2026-08-01',
        },
      ],
    )

    // Per-server paid history only covers srv1 ($5), but nearest prebill is $30.
    expect(costs.serverMonthly).toBe(30)
    expect(costs.total).toBe(30)
  })

  it('counts wallet in as income and out as costs', () => {
    const flow = buildWalletCashflow(
      [
        {
          id: 'a',
          direction: 'in',
          amount: '1',
          asset_symbol: 'BTC',
          amount_usd: 100,
          tx_timestamp: '2026-07-05T00:00:00Z',
          status: 'confirmed',
        },
        {
          id: 'b',
          direction: 'out',
          amount: '0.5',
          asset_symbol: 'BTC',
          amount_usd: 50,
          tx_timestamp: '2026-07-06T00:00:00Z',
          status: 'confirmed',
        },
        {
          id: 'c',
          direction: 'in',
          amount: '2',
          asset_symbol: 'BTC',
          amount_usd: 200,
          tx_timestamp: '2026-06-01T00:00:00Z',
          status: 'confirmed',
        },
        {
          id: 'd',
          direction: 'unknown',
          amount: '9',
          asset_symbol: 'BTC',
          amount_usd: 900,
          tx_timestamp: '2026-07-01T00:00:00Z',
          status: 'confirmed',
        },
      ],
      [],
      new Date('2026-07-11T12:00:00Z'),
    )

    expect(flow.monthKey).toBe('2026-07')
    expect(flow.monthIncomeUsd).toBe(100)
    expect(flow.monthCostUsd).toBe(50)
    expect(flow.monthIncomeCount).toBe(1)
    expect(flow.monthCostCount).toBe(1)
    expect(flow.allTimeIncomeUsd).toBe(300)
    expect(flow.allTimeCostUsd).toBe(50)
  })

  it('prices cashflow at historical day rates, not live now', () => {
    const historical = buildHistoricalRateIndex([
      {
        from_currency: 'TRX',
        to_currency: 'USD',
        rate: 0.20,
        rate_date: '2026-06-21',
      },
      {
        from_currency: 'TRX',
        to_currency: 'USD',
        rate: 0.99,
        rate_date: '2026-07-11',
      },
    ])
    expect(rateOnOrBefore(historical, 'TRX', '2026-06-21')).toBe(0.2)
    expect(rateOnOrBefore(historical, 'TRX', '2026-06-25')).toBe(0.2)

    // No amount_usd stored — must use June historical rate, not July live 0.99
    const priced = resolveTxUsdAtMoment(
      {
        amount: '100',
        asset_symbol: 'TRX',
        tx_timestamp: '2026-06-21T16:40:00Z',
      },
      historical,
    )
    expect(priced?.usd).toBeCloseTo(20)
    expect(priced?.rate).toBeCloseTo(0.2)

    const flow = buildWalletCashflow(
      [
        {
          direction: 'in',
          amount: '100',
          asset_symbol: 'TRX',
          tx_timestamp: '2026-06-21T16:40:00Z',
          status: 'confirmed',
          raw_json: JSON.stringify({
            raw_data: {
              contract: [{ type: 'TransferContract', parameter: { value: {} } }],
            },
          }),
        },
      ],
      [
        {
          from_currency: 'TRX',
          to_currency: 'USD',
          rate: 0.2,
          rate_date: '2026-06-21',
        },
        {
          from_currency: 'TRX',
          to_currency: 'USD',
          rate: 0.99,
          rate_date: '2026-07-11',
        },
      ],
      new Date('2026-06-15T12:00:00Z'),
    )
    expect(flow.monthIncomeUsd).toBeCloseTo(20)
  })

  it('summarizes full dashboard with recent transactions', () => {
    const summary = summarizeAssetDashboard({
      wallets: [
        {
          id: 'wal_1',
          name: 'W',
          network: 'bitcoin',
          native_balance: '1',
          native_symbol: 'BTC',
        },
      ],
      rates: [
        {
          id: 'x',
          from_currency: 'BTC',
          to_currency: 'USD',
          rate: 100,
          rate_date: '2026-01-01',
        },
      ],
      subscriptions: [
        {
          id: 'sub',
          amount: 12,
          billing_cycle: 'monthly',
          status: 'active',
        },
      ],
      payouts: [
        {
          id: 'pay',
          amount: 100,
          frequency: 'monthly',
          status: 'active',
        },
      ],
      servers: [],
      transactions: [
        {
          id: 'wtx_old',
          wallet_id: 'wal_1',
          direction: 'in',
          amount: '0.1',
          asset_symbol: 'BTC',
          amount_usd: 10,
          tx_timestamp: '2020-01-01T00:00:00Z',
          notes: '',
        },
        {
          id: 'wtx_new',
          wallet_id: 'wal_1',
          direction: 'out',
          amount: '0.2',
          asset_symbol: 'BTC',
          amount_usd: 20,
          tx_timestamp: '2026-07-01T12:00:00Z',
          notes: 'rent',
        },
        {
          id: 'wtx_in',
          wallet_id: 'wal_1',
          direction: 'in',
          amount: '0.3',
          asset_symbol: 'BTC',
          amount_usd: 30,
          tx_timestamp: '2026-07-02T12:00:00Z',
          notes: 'pay',
        },
      ],
      now: new Date('2026-07-11T12:00:00Z'),
    })

    expect(summary.totalWealthUsd).toBe(100)
    // recurring $12 sub + $100 payout + wallet out $20 this month
    expect(summary.recurringMonthlyUsd).toBe(112)
    expect(summary.payoutMonthlyUsd).toBe(100)
    expect(summary.monthlyTotalUsd).toBe(132)
    expect(summary.monthIncomeUsd).toBe(30)
    expect(summary.walletMonthCostUsd).toBe(20)
    expect(summary.allTimeIncomeUsd).toBe(40)
    expect(summary.allTimeCostUsd).toBe(20)
    expect(summary.recentTransactions[0]?.id).toBe('wtx_in')
    expect(summary.recentTransactions.find((t) => t.id === 'wtx_new')?.notes).toBe(
      'rent',
    )
    // Selected month filters the list — 2020 income is excluded.
    expect(summary.recentTransactions.some((t) => t.id === 'wtx_old')).toBe(false)
    expect(summary.recentTransactions[0]?.walletName).toBe('W')
  })
})


