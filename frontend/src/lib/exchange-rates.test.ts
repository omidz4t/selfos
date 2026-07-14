import { describe, expect, it } from 'vitest'

import {
  buildUsdReferenceRows,
  formatExchangeRate,
  groupExchangeRates,
  inverseRate,
  pairKey,
} from '@/lib/exchange-rates'

describe('exchange-rates', () => {
  it('groups rates by pair and picks latest by date', () => {
    const groups = groupExchangeRates([
      {
        id: 'xrt_1',
        from_currency: 'EUR',
        to_currency: 'USD',
        rate: 1.05,
        rate_date: '2024-01-01',
      },
      {
        id: 'xrt_2',
        from_currency: 'EUR',
        to_currency: 'USD',
        rate: 1.08,
        rate_date: '2024-06-01',
      },
    ])

    expect(groups).toHaveLength(1)
    expect(groups[0]?.key).toBe(pairKey('EUR', 'USD'))
    expect(groups[0]?.latest.id).toBe('xrt_2')
    expect(groups[0]?.history).toHaveLength(2)
  })

  it('formats and inverts rates', () => {
    expect(formatExchangeRate(1.0842)).toBe('1.0842')
    expect(inverseRate(2)).toBe(0.5)
    expect(inverseRate(0)).toBeNull()
  })

  it('builds USD-reference rows only (direct + inverted)', () => {
    const groups = groupExchangeRates([
      {
        id: 'xrt_eur',
        from_currency: 'EUR',
        to_currency: 'USD',
        rate: 1.1,
        rate_date: '2024-06-01',
      },
      {
        id: 'xrt_btc_inv',
        from_currency: 'USD',
        to_currency: 'BTC',
        rate: 0.00002,
        rate_date: '2024-06-01',
      },
      {
        id: 'xrt_eur_pln',
        from_currency: 'EUR',
        to_currency: 'PLN',
        rate: 4.3,
        rate_date: '2024-06-01',
      },
    ])

    const rows = buildUsdReferenceRows(groups)
    expect(rows.map((r) => r.currency).sort()).toEqual(['BTC', 'EUR'])
    const eur = rows.find((r) => r.currency === 'EUR')
    const btc = rows.find((r) => r.currency === 'BTC')
    expect(eur?.rateUsd).toBe(1.1)
    expect(eur?.inverted).toBe(false)
    expect(btc?.inverted).toBe(true)
    expect(btc?.rateUsd).toBeCloseTo(1 / 0.00002)
  })
})