import { describe, expect, it } from 'vitest'

import {
  inspectWalletTxToken,
  isDustTransfer,
  isTxIgnored,
  shouldExcludeFromCashflow,
} from '@/lib/wallet-tx-token'

const trc10Raw = JSON.stringify({
  raw_data: {
    contract: [
      {
        type: 'TransferAssetContract',
        parameter: {
          value: {
            amount: 4444444444,
            asset_name: '1005168',
            owner_address: '41aa',
            to_address: '41bb',
          },
        },
      },
    ],
  },
})

describe('wallet-tx-token', () => {
  it('detects TRC-10 spam mislabeled as TRX', () => {
    const info = inspectWalletTxToken({
      asset_symbol: 'TRX',
      direction: 'in',
      raw_json: trc10Raw,
    })
    expect(info.isNative).toBe(false)
    expect(info.kind).toBe('trc10')
    expect(info.tokenId).toBe('1005168')
    expect(info.badge).toMatch(/Not native TRX/)
    expect(info.likelySpam).toBe(true)
    expect(
      shouldExcludeFromCashflow({
        asset_symbol: 'TRX',
        direction: 'in',
        raw_json: trc10Raw,
      }),
    ).toBe(true)
  })

  it('keeps native TransferContract as native', () => {
    const info = inspectWalletTxToken({
      asset_symbol: 'TRX',
      direction: 'in',
      raw_json: JSON.stringify({
        raw_data: {
          contract: [{ type: 'TransferContract', parameter: { value: {} } }],
        },
      }),
    })
    expect(info.isNative).toBe(true)
    expect(info.badge).toBeNull()
    expect(
      shouldExcludeFromCashflow({
        asset_symbol: 'TRX',
        direction: 'in',
        raw_json: JSON.stringify({
          raw_data: {
            contract: [{ type: 'TransferContract', parameter: { value: {} } }],
          },
        }),
      }),
    ).toBe(false)
  })

  it('excludes ignored txs from cashflow', () => {
    expect(isTxIgnored({ ignored: true })).toBe(true)
    expect(isTxIgnored({ ignored: 1 })).toBe(true)
    expect(isTxIgnored({ ignored: false })).toBe(false)
    expect(
      shouldExcludeFromCashflow({
        ignored: true,
        asset_symbol: 'TRX',
        raw_json: JSON.stringify({
          raw_data: {
            contract: [{ type: 'TransferContract', parameter: { value: {} } }],
          },
        }),
      }),
    ).toBe(true)
  })

  it('treats tiny TRX as dust (not fees)', () => {
    expect(
      isDustTransfer({ amount: '0.000001', asset_symbol: 'TRX' }),
    ).toBe(true)
    expect(
      isDustTransfer({ amount: '0.000008', asset_symbol: 'TRX' }),
    ).toBe(true)
    expect(isDustTransfer({ amount: '515.67', asset_symbol: 'TRX' })).toBe(
      false,
    )
    expect(
      shouldExcludeFromCashflow({
        amount: '0.000008',
        asset_symbol: 'TRX',
        amount_usd: 0.000002,
        raw_json: JSON.stringify({
          raw_data: {
            contract: [{ type: 'TransferContract', parameter: { value: {} } }],
          },
        }),
      }),
    ).toBe(true)
  })
})
