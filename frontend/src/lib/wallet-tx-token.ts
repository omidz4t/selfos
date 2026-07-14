/**
 * Detect non-native token transfers (esp. TRON TRC-10 spam mislabeled as TRX).
 */

export type WalletTxTokenKind = 'native' | 'trc10' | 'trc20' | 'token' | 'unknown'

export type WalletTxTokenInfo = {
  kind: WalletTxTokenKind
  /** True when this is the chain's native currency transfer. */
  isNative: boolean
  /** Short badge text, e.g. "Not native TRX · TRC-10". */
  badge: string | null
  /** Longer description for tooltips. */
  detail: string | null
  /** TRC-10 asset id or contract when known. */
  tokenId: string | null
  /** Likely spam/scam airdrop pattern (non-native inbound token). */
  likelySpam: boolean
}

function str(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  return typeof value === 'string' ? value.trim() : ''
}

function parseRaw(record: Record<string, unknown>): Record<string, unknown> | null {
  const raw = record.raw_json
  if (!raw) return null
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    return null
  }
  return null
}

function contractTypeFromRaw(raw: Record<string, unknown>): string {
  const contracts = (raw.raw_data as Record<string, unknown> | undefined)?.contract
  if (!Array.isArray(contracts) || contracts.length === 0) return ''
  const first = contracts[0] as Record<string, unknown> | undefined
  return typeof first?.type === 'string' ? first.type : ''
}

function trc10AssetId(raw: Record<string, unknown>): string | null {
  const contracts = (raw.raw_data as Record<string, unknown> | undefined)?.contract
  if (!Array.isArray(contracts) || contracts.length === 0) return null
  const first = contracts[0] as Record<string, unknown> | undefined
  const value = (first?.parameter as Record<string, unknown> | undefined)?.value as
    | Record<string, unknown>
    | undefined
  const asset = value?.asset_name
  if (typeof asset === 'string' && asset.trim()) return asset.trim()
  if (typeof asset === 'number' && Number.isFinite(asset)) return String(asset)
  return null
}

export function isTxIgnored(record: Record<string, unknown>): boolean {
  const v = record.ignored
  if (v === true || v === 1 || v === '1') return true
  if (typeof v === 'string' && v.toLowerCase() === 'true') return true
  return false
}

/**
 * Inspect a wallet transaction record for native vs token transfer.
 * Historical TRON spam often has asset_symbol=TRX but TransferAssetContract in raw_json.
 */
export function inspectWalletTxToken(
  record: Record<string, unknown>,
): WalletTxTokenInfo {
  const symbol = str(record, 'asset_symbol').toUpperCase()
  const contract = str(record, 'asset_contract')
  const direction = str(record, 'direction').toLowerCase()
  const raw = parseRaw(record)
  const contractType = raw ? contractTypeFromRaw(raw) : ''

  if (contractType === 'TransferAssetContract') {
    const tokenId = trc10AssetId(raw!)
    return {
      kind: 'trc10',
      isNative: false,
      badge: symbol === 'TRX' ? 'Not native TRX · TRC-10' : `TRC-10 · ${symbol || 'token'}`,
      detail: tokenId
        ? `TRC-10 token transfer (asset id ${tokenId}), not native TRX. Often unsolicited spam.`
        : 'TRC-10 token transfer, not native TRX. Often unsolicited spam.',
      tokenId,
      likelySpam: direction === 'in' || direction === 'unknown',
    }
  }

  if (
    contractType === 'TriggerSmartContract' ||
    contractType === 'TransferTRC20Contract'
  ) {
    return {
      kind: 'trc20',
      isNative: false,
      badge: contract
        ? `TRC-20 · ${symbol || 'token'}`
        : `Not native · TRC-20`,
      detail: 'TRC-20 token transfer (smart contract), not native TRX.',
      tokenId: contract || null,
      likelySpam: direction === 'in',
    }
  }

  // Native TRON transfer
  if (contractType === 'TransferContract') {
    return {
      kind: 'native',
      isNative: true,
      badge: null,
      detail: null,
      tokenId: null,
      likelySpam: false,
    }
  }

  // Explicit contract address on a "native" symbol → token
  if (contract && (symbol === 'TRX' || symbol === 'ETH' || !symbol)) {
    return {
      kind: 'token',
      isNative: false,
      badge: `Token · ${symbol || 'unknown'}`,
      detail: `Token transfer via contract ${contract.slice(0, 10)}… — not the chain native asset.`,
      tokenId: contract,
      likelySpam: direction === 'in',
    }
  }

  if (contract) {
    return {
      kind: 'token',
      isNative: false,
      badge: `${symbol || 'Token'} (contract)`,
      detail: `Asset contract ${contract}`,
      tokenId: contract,
      likelySpam: false,
    }
  }

  return {
    kind: symbol ? 'native' : 'unknown',
    isNative: true,
    badge: null,
    detail: null,
    tokenId: null,
    likelySpam: false,
  }
}

/**
 * Tiny native transfers (e.g. 0.000001–0.000008 TRX) — not network fees, but
 * dust/spam often left after larger moves. Hide from finance dashboard noise.
 */
export function isDustTransfer(record: Record<string, unknown>): boolean {
  const amountRaw = record.amount
  let amount = 0
  if (typeof amountRaw === 'number' && Number.isFinite(amountRaw)) {
    amount = Math.abs(amountRaw)
  } else if (typeof amountRaw === 'string' && amountRaw.trim()) {
    const n = Number(amountRaw.replace(/,/g, '').trim())
    amount = Number.isFinite(n) ? Math.abs(n) : 0
  }
  if (amount <= 0) return false

  const symbol = str(record, 'asset_symbol').toUpperCase()
  // TRON dust is almost always well below 0.001 TRX (1000 sun).
  if (symbol === 'TRX' || symbol === 'ETH' || symbol === 'BNB' || symbol === 'TON') {
    return amount < 0.001
  }
  // Generic fallback: sub-cent USD and tiny quantity.
  const usd = record.amount_usd
  const usdN =
    typeof usd === 'number' && Number.isFinite(usd)
      ? Math.abs(usd)
      : typeof usd === 'string' && usd.trim()
        ? Math.abs(Number(usd))
        : null
  if (usdN !== null && Number.isFinite(usdN) && usdN > 0 && usdN < 0.01 && amount < 0.01) {
    return true
  }
  return false
}

/** Exclude from income/cost USD totals. */
export function shouldExcludeFromCashflow(
  record: Record<string, unknown>,
): boolean {
  if (isTxIgnored(record)) return true
  if (isDustTransfer(record)) return true
  const info = inspectWalletTxToken(record)
  // Non-native tokens must not inflate TRX/native cashflow.
  if (!info.isNative) return true
  return false
}
