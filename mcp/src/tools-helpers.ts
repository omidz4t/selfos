export function text(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text:
          typeof data === 'string' ? data : JSON.stringify(data, null, 2),
      },
    ],
  }
}

export function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return {
    isError: true as const,
    content: [{ type: 'text' as const, text: message }],
  }
}

export function matchFilter(
  record: Record<string, unknown>,
  query: string | undefined,
): boolean {
  if (!query || !query.trim()) {
    return true
  }
  const q = query.trim().toLowerCase()
  return Object.values(record).some((value) => {
    if (value === null || value === undefined) {
      return false
    }
    return String(value).toLowerCase().includes(q)
  })
}

export function summarizeRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const prefer = [
    'id',
    'name',
    'title',
    'full_name',
    'label',
    'hostname',
    'address',
    'network',
    'status',
    'from_currency',
    'to_currency',
    'rate',
    'amount',
    'amount_usd',
    'asset_symbol',
    'direction',
    'tx_hash',
    'email',
    'domain',
    'url',
    'person_id',
    'project_id',
    'payout_id',
    'wallet_id',
    'native_balance',
    'native_symbol',
    'tx_timestamp',
    'rate_date',
    'billing_cycle',
    'frequency',
    'payment_day',
    'next_payment_date',
    'currency',
    'job_type',
    'message',
    'created_at',
    'updated_at',
  ]
  const out: Record<string, unknown> = {}
  for (const key of prefer) {
    if (key in record && record[key] !== null && record[key] !== undefined) {
      out[key] = record[key]
    }
  }
  if (!('id' in out) && typeof record.id === 'string') {
    out.id = record.id
  }
  return out
}

export function parseAmount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string') {
    const n = Number(value.replace(/,/g, '').trim())
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

export function parseOptionalNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(/,/g, '').trim())
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** Approximate monthly USD for a payout row (frequency + amount). */
export function monthlyPayoutUsd(payout: Record<string, unknown>): number {
  const amount = parseOptionalNumber(payout.amount)
  if (amount === null || amount <= 0) {
    return 0
  }
  const frequency = String(payout.frequency ?? 'monthly')
    .trim()
    .toLowerCase()
  switch (frequency) {
    case 'weekly':
      return (amount * 52) / 12
    case 'biweekly':
    case 'bi-weekly':
    case 'fortnightly':
      return (amount * 26) / 12
    case 'quarterly':
      return amount / 3
    case 'yearly':
    case 'annual':
    case 'annually':
      return amount / 12
    case 'one_time':
    case 'onetime':
    case 'one-time':
    case 'once':
    case 'single':
      return 0
    case 'monthly':
    case 'month':
    default:
      return amount
  }
}

export function buildUsdPriceMap(
  rateRows: Record<string, unknown>[],
): Map<string, number> {
  const prices = new Map<string, number>([
    ['USD', 1],
    ['USDT', 1],
    ['USDC', 1],
    ['DAI', 1],
  ])
  const best = new Map<string, { date: string; rate: number }>()
  for (const row of rateRows) {
    const from = String(row.from_currency ?? '')
      .trim()
      .toUpperCase()
    const to = String(row.to_currency ?? '')
      .trim()
      .toUpperCase()
    const rate = parseOptionalNumber(row.rate)
    const date = String(row.rate_date ?? '')
    if (!from || !to || rate === null || rate <= 0) {
      continue
    }
    if (to === 'USD' || to === 'USDT' || to === 'USDC') {
      const prev = best.get(from)
      if (!prev || date >= prev.date) {
        best.set(from, { date, rate })
      }
    } else if (from === 'USD' || from === 'USDT' || from === 'USDC') {
      const prev = best.get(to)
      if (!prev || date >= prev.date) {
        best.set(to, { date, rate: 1 / rate })
      }
    }
  }
  for (const [symbol, { rate }] of best) {
    prices.set(symbol, rate)
  }
  return prices
}

export const PROVIDERS = [
  'cloudflare',
  'porkbun',
  'linode',
  'hetzner',
  'ovh',
  'azure',
  'arvan',
] as const

export type ProviderName = (typeof PROVIDERS)[number]

export function providerAccountPath(provider: string): string {
  const map: Record<string, string> = {
    cloudflare: 'cloudflare-accounts',
    porkbun: 'porkbun-accounts',
    linode: 'linode-accounts',
    hetzner: 'hetzner-accounts',
    ovh: 'ovh-accounts',
    azure: 'azure-accounts',
    arvan: 'arvan-accounts',
  }
  const slug = map[provider.toLowerCase()]
  if (!slug) {
    throw new Error(
      `Unknown provider \`${provider}\`. Use: ${PROVIDERS.join(', ')}`,
    )
  }
  return slug
}

export function dnsProviderPrefix(provider: string): string {
  const p = provider.toLowerCase()
  if (p === 'cloudflare' || p === 'cf') {
    return 'cloudflare-dns'
  }
  if (p === 'porkbun') {
    return 'porkbun-dns'
  }
  if (p === 'arvan') {
    return 'arvan-dns'
  }
  throw new Error('DNS provider must be cloudflare, porkbun, or arvan')
}
