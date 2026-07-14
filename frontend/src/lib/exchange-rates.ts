export type ExchangeRateRecord = {
  id: string
  from_currency: string
  to_currency: string
  rate: number
  rate_date: string
  source?: string | null
  notes?: string | null
}

export type CurrencyPairGroup = {
  key: string
  fromCurrency: string
  toCurrency: string
  latest: ExchangeRateRecord
  history: ExchangeRateRecord[]
}

export type LatestRateCell = {
  rate: number
  rateDate: string
  recordId: string
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})/

export const CURRENCY_META: Record<
  string,
  { symbol: string; accent: string; label: string }
> = {
  USD: {
    symbol: '$',
    accent: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
    label: 'US Dollar',
  },
  EUR: {
    symbol: '€',
    accent: 'border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-200',
    label: 'Euro',
  },
  GBP: {
    symbol: '£',
    accent: 'border-violet-500/30 bg-violet-500/10 text-violet-800 dark:text-violet-200',
    label: 'British Pound',
  },
  PLN: {
    symbol: 'zł',
    accent: 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
    label: 'Polish Złoty',
  },
  BTC: {
    symbol: '₿',
    accent: 'border-orange-500/30 bg-orange-500/10 text-orange-900 dark:text-orange-200',
    label: 'Bitcoin',
  },
  ETH: {
    symbol: 'Ξ',
    accent: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-900 dark:text-indigo-200',
    label: 'Ethereum',
  },
  SOL: {
    symbol: '◎',
    accent: 'border-purple-500/30 bg-purple-500/10 text-purple-900 dark:text-purple-200',
    label: 'Solana',
  },
  BNB: {
    symbol: 'BNB',
    accent: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-900 dark:text-yellow-200',
    label: 'BNB',
  },
  USDT: {
    symbol: '₮',
    accent: 'border-teal-500/30 bg-teal-500/10 text-teal-900 dark:text-teal-200',
    label: 'Tether',
  },
  USDC: {
    symbol: '$',
    accent: 'border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-200',
    label: 'USD Coin',
  },
  DOGE: {
    symbol: 'Ð',
    accent: 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200',
    label: 'Dogecoin',
  },
  XRP: {
    symbol: 'XRP',
    accent: 'border-slate-500/30 bg-slate-500/10 text-slate-900 dark:text-slate-200',
    label: 'XRP',
  },
  ADA: {
    symbol: '₳',
    accent: 'border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200',
    label: 'Cardano',
  },
  DOT: {
    symbol: '●',
    accent: 'border-pink-500/30 bg-pink-500/10 text-pink-900 dark:text-pink-200',
    label: 'Polkadot',
  },
  LINK: {
    symbol: 'LINK',
    accent: 'border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200',
    label: 'Chainlink',
  },
  AVAX: {
    symbol: 'AVAX',
    accent: 'border-red-500/30 bg-red-500/10 text-red-900 dark:text-red-200',
    label: 'Avalanche',
  },
  TRX: {
    symbol: 'TRX',
    accent: 'border-red-500/30 bg-red-500/10 text-red-900 dark:text-red-200',
    label: 'TRON',
  },
  LTC: {
    symbol: 'Ł',
    accent: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-900 dark:text-zinc-200',
    label: 'Litecoin',
  },
  POL: {
    symbol: 'POL',
    accent: 'border-violet-500/30 bg-violet-500/10 text-violet-900 dark:text-violet-200',
    label: 'Polygon',
  },
  MATIC: {
    symbol: 'MATIC',
    accent: 'border-violet-500/30 bg-violet-500/10 text-violet-900 dark:text-violet-200',
    label: 'Polygon',
  },
}

export function currencyMeta(code: string) {
  const normalized = code.trim().toUpperCase()
  return (
    CURRENCY_META[normalized] ?? {
      symbol: normalized,
      accent: 'border-border bg-muted/50 text-foreground',
      label: normalized,
    }
  )
}

export function parseRateDate(value: string): number {
  const match = value.match(DATE_KEY_RE)
  if (!match) {
    return 0
  }
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  ).getTime()
}

export function formatRateDate(value: string): string {
  const parsed = parseRateDate(value)
  if (!parsed) {
    return value
  }
  return new Date(parsed).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatExchangeRate(rate: number): string {
  const abs = Math.abs(rate)
  if (abs >= 100) {
    return rate.toFixed(2)
  }
  if (abs >= 10) {
    return rate.toFixed(3)
  }
  if (abs >= 1) {
    return rate.toFixed(4)
  }
  return rate.toFixed(6)
}

export function pairKey(fromCurrency: string, toCurrency: string): string {
  return `${fromCurrency.trim().toUpperCase()}:${toCurrency.trim().toUpperCase()}`
}

export function toExchangeRateRecord(
  row: Record<string, unknown>,
): ExchangeRateRecord | null {
  const id = typeof row.id === 'string' ? row.id : String(row.id ?? '')
  const fromCurrency = String(row.from_currency ?? '').trim().toUpperCase()
  const toCurrency = String(row.to_currency ?? '').trim().toUpperCase()
  const rate = Number(row.rate)
  const rateDate = String(row.rate_date ?? '').trim()

  if (!id || !fromCurrency || !toCurrency || !rateDate || Number.isNaN(rate)) {
    return null
  }

  return {
    id,
    from_currency: fromCurrency,
    to_currency: toCurrency,
    rate,
    rate_date: rateDate,
    source:
      row.source === null || row.source === undefined
        ? null
        : String(row.source),
    notes:
      row.notes === null || row.notes === undefined
        ? null
        : String(row.notes),
  }
}

export function groupExchangeRates(
  rows: Record<string, unknown>[],
): CurrencyPairGroup[] {
  const byPair = new Map<string, ExchangeRateRecord[]>()

  for (const row of rows) {
    const record = toExchangeRateRecord(row)
    if (!record) {
      continue
    }
    const key = pairKey(record.from_currency, record.to_currency)
    const list = byPair.get(key) ?? []
    list.push(record)
    byPair.set(key, list)
  }

  const groups: CurrencyPairGroup[] = []

  for (const [key, records] of byPair) {
    const sorted = [...records].sort(
      (left, right) => parseRateDate(right.rate_date) - parseRateDate(left.rate_date),
    )
    const latest = sorted[0]
    if (!latest) {
      continue
    }

    groups.push({
      key,
      fromCurrency: latest.from_currency,
      toCurrency: latest.to_currency,
      latest,
      history: sorted,
    })
  }

  return groups.sort((left, right) => {
    const fromCompare = left.fromCurrency.localeCompare(right.fromCurrency)
    if (fromCompare !== 0) {
      return fromCompare
    }
    return left.toCurrency.localeCompare(right.toCurrency)
  })
}

export function collectCurrencies(groups: CurrencyPairGroup[]): string[] {
  const codes = new Set<string>()
  for (const group of groups) {
    codes.add(group.fromCurrency)
    codes.add(group.toCurrency)
  }
  return [...codes].sort()
}

/** Default reference for the latest rate matrix (all values in USD). */
export const MATRIX_REFERENCE_CURRENCY = 'USD'

/**
 * Currencies that have a latest rate against the reference (USD), excluding USD itself.
 * Prefers FROM→USD; falls back to USD→FROM inverted.
 */
export function collectUsdReferenceCurrencies(
  groups: CurrencyPairGroup[],
  reference: string = MATRIX_REFERENCE_CURRENCY,
): string[] {
  const ref = reference.trim().toUpperCase()
  const codes = new Set<string>()
  for (const group of groups) {
    if (group.fromCurrency === ref && group.toCurrency !== ref) {
      codes.add(group.toCurrency)
    } else if (group.toCurrency === ref && group.fromCurrency !== ref) {
      codes.add(group.fromCurrency)
    }
  }
  return [...codes].sort()
}

export type UsdReferenceRow = {
  currency: string
  /** 1 unit of currency in USD */
  rateUsd: number
  rateDate: string
  recordId: string
  /** true when the stored pair was USD→currency and we inverted */
  inverted: boolean
}

/**
 * Build latest rates with USD as the only reference.
 * Each row is a currency; value is how many USD per 1 unit of that currency.
 */
export function buildUsdReferenceRows(
  groups: CurrencyPairGroup[],
  reference: string = MATRIX_REFERENCE_CURRENCY,
): UsdReferenceRow[] {
  const ref = reference.trim().toUpperCase()
  const byCurrency = new Map<string, UsdReferenceRow>()

  for (const group of groups) {
    const latest = group.latest
    if (!Number.isFinite(latest.rate) || latest.rate <= 0) {
      continue
    }

    // Preferred: CURRENCY → USD
    if (group.toCurrency === ref && group.fromCurrency !== ref) {
      const currency = group.fromCurrency
      const existing = byCurrency.get(currency)
      if (
        !existing ||
        parseRateDate(latest.rate_date) >= parseRateDate(existing.rateDate)
      ) {
        byCurrency.set(currency, {
          currency,
          rateUsd: latest.rate,
          rateDate: latest.rate_date,
          recordId: latest.id,
          inverted: false,
        })
      }
      continue
    }

    // Fallback: USD → CURRENCY (invert)
    if (group.fromCurrency === ref && group.toCurrency !== ref) {
      const currency = group.toCurrency
      const existing = byCurrency.get(currency)
      // Prefer a direct CURRENCY→USD pair if already present
      if (existing && !existing.inverted) {
        continue
      }
      if (
        !existing ||
        parseRateDate(latest.rate_date) >= parseRateDate(existing.rateDate)
      ) {
        byCurrency.set(currency, {
          currency,
          rateUsd: 1 / latest.rate,
          rateDate: latest.rate_date,
          recordId: latest.id,
          inverted: true,
        })
      }
    }
  }

  return [...byCurrency.values()].sort((left, right) =>
    left.currency.localeCompare(right.currency),
  )
}

/**
 * @deprecated Prefer {@link buildUsdReferenceRows} — matrix is USD-reference only.
 * Kept for any callers that still want a from→to map keyed by currencies.
 */
export function buildLatestRateMatrix(
  currencies: string[],
  groups: CurrencyPairGroup[],
  reference: string = MATRIX_REFERENCE_CURRENCY,
): Map<string, Map<string, LatestRateCell | null>> {
  const ref = reference.trim().toUpperCase()
  const rows = buildUsdReferenceRows(groups, ref)
  const matrix = new Map<string, Map<string, LatestRateCell | null>>()

  for (const currency of currencies) {
    const row = new Map<string, LatestRateCell | null>()
    if (currency === ref) {
      row.set(ref, null)
      matrix.set(currency, row)
      continue
    }
    const found = rows.find((item) => item.currency === currency)
    row.set(
      ref,
      found
        ? {
            rate: found.rateUsd,
            rateDate: found.rateDate,
            recordId: found.recordId,
          }
        : null,
    )
    matrix.set(currency, row)
  }

  return matrix
}

export function filterExchangeRateGroups(
  groups: CurrencyPairGroup[],
  search: string,
  baseCurrency?: string | null,
): CurrencyPairGroup[] {
  const query = search.trim().toLowerCase()
  const base = baseCurrency?.trim().toUpperCase() ?? null

  return groups.filter((group) => {
    if (base && group.fromCurrency !== base && group.toCurrency !== base) {
      return false
    }

    if (!query) {
      return true
    }

    const haystack = [
      group.fromCurrency,
      group.toCurrency,
      group.latest.source ?? '',
      group.latest.notes ?? '',
      formatExchangeRate(group.latest.rate),
      ...group.history.map((item) => item.rate_date),
    ]
      .join(' ')
      .toLowerCase()

    return haystack.includes(query)
  })
}

export function inverseRate(rate: number): number | null {
  if (!Number.isFinite(rate) || rate === 0) {
    return null
  }
  return 1 / rate
}