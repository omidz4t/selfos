/**
 * Crypto/fiat icon helpers for exchange-rate UI.
 * Crypto logos: cryptocurrency-icons (SVG color) via jsDelivr CDN.
 * Fiat: local SVG data URIs (no network dependency for USD/EUR/…).
 */

/** Symbol → cryptocurrency-icons slug (lowercase file stem). */
const CRYPTO_SLUGS: Record<string, string> = {
  BTC: 'btc',
  ETH: 'eth',
  SOL: 'sol',
  BNB: 'bnb',
  POL: 'matic',
  MATIC: 'matic',
  AVAX: 'avax',
  TRX: 'trx',
  TON: 'ton',
  SUI: 'sui',
  ATOM: 'atom',
  NEAR: 'near',
  LTC: 'ltc',
  DOGE: 'doge',
  USDT: 'usdt',
  USDC: 'usdc',
  DAI: 'dai',
  XRP: 'xrp',
  ADA: 'ada',
  DOT: 'dot',
  LINK: 'link',
  BCH: 'bch',
  XMR: 'xmr',
  UNI: 'uni',
  AAVE: 'aave',
  SHIB: 'shib',
  PEPE: 'pepe',
  APT: 'apt',
  ARB: 'arb',
  OP: 'op',
  FIL: 'fil',
  ICP: 'icp',
  HBAR: 'hbar',
  VET: 'vet',
  ALGO: 'algo',
  ETC: 'etc',
  XLM: 'xlm',
  SAND: 'sand',
  MANA: 'mana',
  APE: 'ape',
  CRO: 'cro',
  FTM: 'ftm',
  GRT: 'grt',
  IMX: 'imx',
  INJ: 'inj',
  MKR: 'mkr',
  RNDR: 'rndr',
  STX: 'stx',
  THETA: 'theta',
  WLD: 'wld',
  SEI: 'sei',
  TIA: 'tia',
  RUNE: 'rune',
  EOS: 'eos',
  XTZ: 'xtz',
  FLOW: 'flow',
  KAVA: 'kava',
  ZEC: 'zec',
  DASH: 'dash',
  ENJ: 'enj',
  COMP: 'comp',
  SNX: 'snx',
  CRV: 'crv',
  LDO: 'ldo',
  FET: 'fet',
  REND: 'rndr',
}

const CRYPTO_ICON_CDN =
  'https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color'

/** Brand colors for letter fallbacks / fiat chips. */
export const CURRENCY_ICON_COLORS: Record<string, string> = {
  USD: '#26a17b',
  EUR: '#003399',
  GBP: '#c8102e',
  PLN: '#dc143c',
  JPY: '#bc002d',
  CHF: '#d52b1e',
  CAD: '#ff0000',
  AUD: '#00008b',
  BTC: '#f7931a',
  BCH: '#8dc351',
  ETH: '#627eea',
  SOL: '#9945ff',
  BNB: '#f3ba2f',
  USDT: '#26a17b',
  USDC: '#2775ca',
  DOGE: '#c2a633',
  XRP: '#23292f',
  ADA: '#0033ad',
  DOT: '#e6007a',
  LINK: '#2a5ada',
  AVAX: '#e84142',
  TRX: '#ff0013',
  LTC: '#bfbbbb',
  MATIC: '#8247e5',
  POL: '#8247e5',
  ARB: '#12aaff',
  OP: '#ff0420',
  TON: '#0098ea',
  SUI: '#4da2ff',
  ATOM: '#2e3148',
  NEAR: '#000000',
}

export function normalizeCurrencyCode(code: string): string {
  return code.trim().toUpperCase()
}

/** Cryptocurrency-icons slug if we know one. */
export function cryptoIconSlug(code: string): string | null {
  return CRYPTO_SLUGS[normalizeCurrencyCode(code)] ?? null
}

/** Remote SVG URL for crypto; null for fiat / unknown. */
export function cryptoIconUrl(code: string): string | null {
  const slug = cryptoIconSlug(code)
  if (!slug) {
    return null
  }
  return `${CRYPTO_ICON_CDN}/${slug}.svg`
}

export function currencyIconColor(code: string): string {
  const upper = normalizeCurrencyCode(code)
  return CURRENCY_ICON_COLORS[upper] ?? '#64748b'
}

/** Whether this code is treated as a major fiat (letter/symbol mark, not crypto CDN). */
export function isFiatCurrency(code: string): boolean {
  return ['USD', 'EUR', 'GBP', 'PLN', 'JPY', 'CHF', 'CAD', 'AUD', 'CNY', 'INR'].includes(
    normalizeCurrencyCode(code),
  )
}

/** Simple fiat mark for badge (not always ISO symbol). */
export function fiatMark(code: string): string {
  switch (normalizeCurrencyCode(code)) {
    case 'USD':
      return '$'
    case 'EUR':
      return '€'
    case 'GBP':
      return '£'
    case 'PLN':
      return 'zł'
    case 'JPY':
      return '¥'
    case 'CHF':
      return 'Fr'
    case 'CAD':
      return 'C$'
    case 'AUD':
      return 'A$'
    default:
      return normalizeCurrencyCode(code).slice(0, 1)
  }
}
