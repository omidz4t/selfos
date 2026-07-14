import {
  groupExchangeRates,
  pairKey,
  type ExchangeRateRecord,
} from '@/lib/exchange-rates'
import { formatAmount } from '@/lib/finance-calendar'

export type WalletTxSummary = {
  currentBalance: number
  currentBalanceSource: 'synced' | 'computed' | 'unknown'
  allTimeReceived: number
  allTimeSent: number
  symbol: string
  txCount: number
}

function str(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  return typeof value === 'string' ? value.trim() : ''
}

export function parseCryptoAmount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim()
    const num = Number(cleaned)
    return Number.isFinite(num) ? num : 0
  }
  return 0
}

/**
 * Compact display for balances (card-friendly):
 *   12640.05 → "12.64k"
 *   1_500_000 → "1.5M"
 * Smaller amounts keep a short fixed precision (no endless decimals).
 */
export function formatCryptoAmount(value: number, symbol?: string): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  let text: string

  if (abs >= 1_000_000_000) {
    text = `${sign}${trimCompact(abs / 1_000_000_000)}B`
  } else if (abs >= 1_000_000) {
    text = `${sign}${trimCompact(abs / 1_000_000)}M`
  } else if (abs >= 1_000) {
    text = `${sign}${trimCompact(abs / 1_000)}k`
  } else if (abs === 0) {
    text = '0'
  } else if (abs >= 1) {
    text = `${sign}${abs.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    })}`
  } else {
    // Sub-unit dust: keep enough digits without flooding the card
    text = `${sign}${abs.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    })}`
  }
  return symbol ? `${text} ${symbol}` : text
}

function trimCompact(n: number): string {
  // Prefer 12.64k / 1.5M over 12.6400k
  const fixed = n >= 100 ? n.toFixed(1) : n.toFixed(2)
  return fixed.replace(/\.?0+$/, '')
}

function storedUsdAmount(tx: Record<string, unknown>): number | null {
  const raw = tx.amount_usd
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw
  }
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw)
    return Number.isFinite(n) ? n : null
  }
  return null
}

export function summarizeWalletBalances(
  wallet: Record<string, unknown>,
  transactions: Record<string, unknown>[],
): WalletTxSummary & {
  allTimeReceivedUsd: number | null
  allTimeSentUsd: number | null
  currentBalanceUsdHint: number | null
} {
  const symbol =
    str(wallet, 'native_symbol') ||
    transactions.map((tx) => str(tx, 'asset_symbol')).find(Boolean) ||
    ''

  let allTimeReceived = 0
  let allTimeSent = 0
  let allTimeReceivedUsd = 0
  let allTimeSentUsd = 0
  let hasReceivedUsd = false
  let hasSentUsd = false

  for (const tx of transactions) {
    const amount = parseCryptoAmount(tx.amount)
    const direction = str(tx, 'direction').toLowerCase()
    const asset = str(tx, 'asset_symbol') || symbol
    // Only roll native/same-symbol amounts into primary balances.
    if (symbol && asset && asset.toUpperCase() !== symbol.toUpperCase()) {
      continue
    }
    const usd = storedUsdAmount(tx)
    if (direction === 'in') {
      allTimeReceived += amount
      if (usd !== null) {
        allTimeReceivedUsd += usd
        hasReceivedUsd = true
      }
    } else if (direction === 'out') {
      allTimeSent += amount
      if (usd !== null) {
        allTimeSentUsd += usd
        hasSentUsd = true
      }
    }
  }

  const syncedRaw = str(wallet, 'native_balance')
  const synced = syncedRaw ? parseCryptoAmount(syncedRaw) : null
  const computed = allTimeReceived - allTimeSent

  const base =
    synced !== null && Number.isFinite(synced)
      ? {
          currentBalance: synced,
          currentBalanceSource: 'synced' as const,
          allTimeReceived,
          allTimeSent,
          symbol,
          txCount: transactions.length,
        }
      : transactions.length > 0
        ? {
            currentBalance: computed,
            currentBalanceSource: 'computed' as const,
            allTimeReceived,
            allTimeSent,
            symbol,
            txCount: transactions.length,
          }
        : {
            currentBalance: 0,
            currentBalanceSource: 'unknown' as const,
            allTimeReceived: 0,
            allTimeSent: 0,
            symbol,
            txCount: 0,
          }

  return {
    ...base,
    allTimeReceivedUsd: hasReceivedUsd ? allTimeReceivedUsd : null,
    allTimeSentUsd: hasSentUsd ? allTimeSentUsd : null,
    currentBalanceUsdHint:
      hasReceivedUsd || hasSentUsd
        ? (hasReceivedUsd ? allTimeReceivedUsd : 0) -
          (hasSentUsd ? allTimeSentUsd : 0)
        : null,
  }
}

/** Map of ASSET -> USD price (1 unit of asset in USD). */
export function buildUsdPriceMap(
  rateRows: Record<string, unknown>[],
): Map<string, number> {
  const groups = groupExchangeRates(rateRows)
  const prices = new Map<string, number>()
  prices.set('USD', 1)
  prices.set('USDT', 1)
  prices.set('USDC', 1)
  prices.set('DAI', 1)

  for (const group of groups) {
    const from = group.fromCurrency.toUpperCase()
    const to = group.toCurrency.toUpperCase()
    const rate = group.latest.rate
    if (!Number.isFinite(rate) || rate <= 0) {
      continue
    }
    if (to === 'USD' || to === 'USDT' || to === 'USDC') {
      prices.set(from, rate)
    } else if (from === 'USD' || from === 'USDT' || from === 'USDC') {
      prices.set(to, 1 / rate)
    }
  }

  // Invert via USD bridge when only inverse pairs exist (already handled).
  // Cross-fill via common pairs: if we have BTC/EUR and EUR/USD later - skip for now.
  return prices
}

export function toUsd(
  amount: number,
  symbol: string,
  prices: Map<string, number>,
): number | null {
  if (!Number.isFinite(amount)) {
    return null
  }
  const code = symbol.trim().toUpperCase()
  if (!code) {
    return null
  }
  const price = prices.get(code)
  if (price === undefined || !Number.isFinite(price) || price <= 0) {
    return null
  }
  return amount * price
}

export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—'
  }
  return (
    formatAmount(value, 'USD') ??
    `$${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  )
}

export function latestRateHint(
  symbol: string,
  rates: ExchangeRateRecord[],
): string | null {
  const code = symbol.trim().toUpperCase()
  if (!code || code === 'USD') {
    return null
  }
  const direct = rates.find(
    (rate) =>
      rate.from_currency === code &&
      (rate.to_currency === 'USD' ||
        rate.to_currency === 'USDT' ||
        rate.to_currency === 'USDC'),
  )
  if (direct) {
    return `1 ${code} ≈ ${formatUsd(direct.rate)} (${direct.rate_date})`
  }
  return null
}

export { pairKey }
