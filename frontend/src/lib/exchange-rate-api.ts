import { apiPost } from '@/lib/api'

export type CryptoRateRow = {
  symbol: string
  rate: number
  action: string
}

export type SyncCryptoRatesResult = {
  updated: number
  created: number
  failed: number
  /** Historical day rates created for wallet-tx timestamps. */
  historical_created?: number
  historical_skipped?: number
  historical_failed?: number
  /** Wallet txs that received amount_usd after the refresh. */
  txs_repriced?: number
  rate_date: string
  rates: CryptoRateRow[]
  message: string
}

/**
 * Pull live crypto→USD prices, backfill missing historical day rates for
 * wallet transaction dates, and re-price txs lacking amount_usd.
 */
export function syncCryptoExchangeRates() {
  return apiPost<SyncCryptoRatesResult>('/api/v1/exchange-rates/sync-crypto', {})
}
