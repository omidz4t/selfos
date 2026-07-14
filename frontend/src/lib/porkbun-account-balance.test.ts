import { describe, expect, it } from 'bun:test'

import { porkbunAccountBalance } from '@/lib/porkbun-account-balance'

describe('porkbun-account-balance', () => {
  it('shows zero balance when synced', () => {
    const balance = porkbunAccountBalance({
      account_balance_cents: 0,
      account_balance_display: '$0.00',
      balance_synced_at: '2026-06-26T11:13:09Z',
    })

    expect(balance.display).toBe('$0.00')
    expect(balance.cents).toBe(0)
    expect(balance.isSynced).toBe(true)
  })

  it('derives display from cents when display is missing', () => {
    const balance = porkbunAccountBalance({
      account_balance_cents: 1234,
      balance_synced_at: '2026-06-26T11:13:09Z',
    })

    expect(balance.display).toBe('$12.34')
    expect(balance.cents).toBe(1234)
  })
})