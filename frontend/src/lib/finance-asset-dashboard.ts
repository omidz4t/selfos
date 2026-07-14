import { formatAmount } from '@/lib/finance-calendar'
import {
  buildUsdPriceMap,
  formatCryptoAmount,
  parseCryptoAmount,
  toUsd,
} from '@/lib/wallet-balances'
import {
  inspectWalletTxToken,
  isDustTransfer,
  isTxIgnored,
  shouldExcludeFromCashflow,
  type WalletTxTokenInfo,
} from '@/lib/wallet-tx-token'

export type WalletWealthRow = {
  walletId: string
  name: string
  network: string
  symbol: string
  balance: number
  balanceUsd: number | null
  source: 'synced' | 'unknown'
}

export type MonthlyCostBucket = {
  key: string
  label: string
  amountUsd: number
  count: number
  currency: string
}

export type RecentTransactionRow = {
  id: string
  walletId: string
  walletName: string
  direction: string
  amount: string
  symbol: string
  /** USD at transaction moment (not live price). */
  amountUsd: number | null
  /** USD/unit rate at transaction moment when known. */
  rateAtTx: number | null
  txTimestamp: string
  txHash: string
  notes: string
  category: string
  status: string
  ignored: boolean
  /** Non-native token detection (e.g. TRC-10 spam labeled as TRX). */
  token: WalletTxTokenInfo
  /** Full record for ignore / category mutations. */
  record: Record<string, unknown>
}

export type WalletCashflowSummary = {
  /** Calendar month key used for MTD totals, e.g. `2026-07`. */
  monthKey: string
  monthIncomeUsd: number
  monthCostUsd: number
  monthIncomeCount: number
  monthCostCount: number
  allTimeIncomeUsd: number
  allTimeCostUsd: number
  allTimeIncomeCount: number
  allTimeCostCount: number
}

export type AssetDashboardSummary = {
  totalWealthUsd: number | null
  walletCount: number
  walletsWithBalance: number
  walletsPriced: number
  walletRows: WalletWealthRow[]
  /** Recurring (servers + subscriptions + payouts) only — used for runway. */
  recurringMonthlyUsd: number
  /** Recurring + one-time payouts due this month + wallet outflows. */
  monthlyTotalUsd: number
  monthlyBuckets: MonthlyCostBucket[]
  subscriptionMonthlyUsd: number
  serverMonthlyUsd: number
  payoutMonthlyUsd: number
  walletMonthCostUsd: number
  activeSubscriptions: number
  activePayouts: number
  billableServers: number
  /** Wallet inflows this calendar month (direction=in). */
  monthIncomeUsd: number
  monthIncomeCount: number
  /** All-time wallet inflows (direction=in). */
  allTimeIncomeUsd: number
  allTimeIncomeCount: number
  /** All-time wallet outflows (direction=out). */
  allTimeCostUsd: number
  allTimeCostCount: number
  cashflow: WalletCashflowSummary
  recentTransactions: RecentTransactionRow[]
}

function str(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  return typeof value === 'string' ? value.trim() : ''
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(/,/g, ''))
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** Normalize recurring amount to approximate monthly USD (assumes amount already in USD-ish currency). */
export function monthlyEquivalent(amount: number, cycle: string): number {
  switch (cycle.trim().toLowerCase()) {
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
      return 0
    case 'monthly':
    case 'month':
      return amount
    default:
      // Unknown cycles (or garbage data) treat as monthly so the dashboard still shows something.
      return amount
  }
}

function isOneTimeFrequency(frequency: string): boolean {
  const f = frequency.trim().toLowerCase()
  return (
    f === 'one_time' ||
    f === 'onetime' ||
    f === 'one-time' ||
    f === 'once' ||
    f === 'single'
  )
}

function isActiveStatus(status: string): boolean {
  const s = status.toLowerCase() || 'active'
  return s === 'active' || s === 'trial' || s === 'running' || s === 'online'
}

/** Last calendar day of a month key (`YYYY-MM`), or today when that month is current. */
export function monthEndDayKey(
  monthKey: string,
  asOf: Date = new Date(),
): string {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) {
    return asOf.toISOString().slice(0, 10)
  }
  const currentKey = monthKeyFromDate(asOf)
  if (monthKey === currentKey) {
    const dd = String(asOf.getDate()).padStart(2, '0')
    const mm = String(asOf.getMonth() + 1).padStart(2, '0')
    return `${asOf.getFullYear()}-${mm}-${dd}`
  }
  // Day 0 of next month = last day of `m`.
  const last = new Date(y, m, 0)
  const dd = String(last.getDate()).padStart(2, '0')
  const mm = String(last.getMonth() + 1).padStart(2, '0')
  return `${last.getFullYear()}-${mm}-${dd}`
}

function txDayKey(txTimestamp: string): string | null {
  const m = txTimestamp.match(/^(\d{4}-\d{2}-\d{2})/)
  return m?.[1] ?? null
}

/** Whether this tx moves the wallet's native asset (not TRC-10 spam etc.). */
function isNativeAssetTx(
  tx: Record<string, unknown>,
  walletSymbol: string,
): boolean {
  if (!walletSymbol) return false
  const symbol = str(tx, 'asset_symbol').toUpperCase()
  if (symbol !== walletSymbol.toUpperCase()) return false
  const token = inspectWalletTxToken(tx)
  return token.isNative
}

/**
 * Reconstruct native balance at end of `eomDay` (YYYY-MM-DD inclusive).
 * Prefer: current synced balance − net native flows after that day.
 * Fallback: sum of native in/out up through eomDay.
 */
export function balanceAtMonthEnd(
  wallet: Record<string, unknown>,
  transactions: Record<string, unknown>[],
  eomDay: string,
): { balance: number; source: 'synced' | 'computed' | 'unknown' } {
  const walletId = str(wallet, 'id')
  const symbol =
    str(wallet, 'native_symbol') ||
    (str(wallet, 'network')
      ? str(wallet, 'network').slice(0, 3).toUpperCase()
      : '')
  const balanceRaw = str(wallet, 'native_balance')
  const current = balanceRaw ? parseCryptoAmount(balanceRaw) : null

  let netAfter = 0
  let sumThrough = 0
  let sawAny = false

  for (const tx of transactions) {
    if (str(tx, 'wallet_id') !== walletId) continue
    if (!isNativeAssetTx(tx, symbol)) continue
    const day = txDayKey(str(tx, 'tx_timestamp'))
    if (!day) continue
    const amount = parseCryptoAmount(tx.amount)
    if (!Number.isFinite(amount) || amount === 0) continue
    const direction = str(tx, 'direction').toLowerCase()
    const signed =
      direction === 'in' ? amount : direction === 'out' ? -amount : 0
    if (signed === 0) continue
    sawAny = true
    if (day > eomDay) {
      netAfter += signed
    } else {
      sumThrough += signed
    }
  }

  if (current !== null && Number.isFinite(current)) {
    // Walk balance backward from now through post-EOM activity.
    return {
      balance: current - netAfter,
      source: 'synced',
    }
  }
  if (sawAny) {
    return { balance: sumThrough, source: 'computed' }
  }
  return { balance: 0, source: 'unknown' }
}

/**
 * Wallet wealth as of end of the selected month:
 * balance reconstructed to month-end × rate on/near that day (not live now).
 */
export function buildWalletWealth(
  wallets: Record<string, unknown>[],
  rateRows: Record<string, unknown>[],
  options?: {
    transactions?: Record<string, unknown>[]
    /** Selected dashboard month (`YYYY-MM`). Defaults to current. */
    monthKey?: string
    /** "Today" for current-month EOM = today. */
    asOf?: Date
  },
): {
  rows: WalletWealthRow[]
  totalUsd: number | null
  priced: number
  withBalance: number
} {
  const asOf = options?.asOf ?? new Date()
  const monthKey = options?.monthKey ?? monthKeyFromDate(asOf)
  const eomDay = monthEndDayKey(monthKey, asOf)
  const historical = buildHistoricalRateIndex(rateRows)
  const livePrices = buildUsdPriceMap(rateRows)
  const transactions = options?.transactions ?? []
  const isCurrentMonth = monthKey === monthKeyFromDate(asOf)

  const rows: WalletWealthRow[] = []
  let totalUsd = 0
  let priced = 0
  let withBalance = 0
  let anyUsd = false

  for (const wallet of wallets) {
    const id = str(wallet, 'id')
    if (!id) continue
    const name = str(wallet, 'name') || id
    const network = str(wallet, 'network')
    const symbol =
      str(wallet, 'native_symbol') ||
      (network ? network.slice(0, 3).toUpperCase() : '')

    const { balance, source } = balanceAtMonthEnd(wallet, transactions, eomDay)
    if (balance !== 0) {
      withBalance += 1
    }

    // Price at EOM: historical day rate; for current month allow live latest.
    let rate =
      symbol && eomDay
        ? rateOnOrBefore(historical, symbol, eomDay)
        : null
    if ((rate === null || rate <= 0) && isCurrentMonth && symbol) {
      rate = livePrices.get(symbol.toUpperCase()) ?? null
    }

    const usd =
      symbol && rate !== null && rate > 0 && Number.isFinite(balance)
        ? balance * rate
        : null

    if (usd !== null) {
      totalUsd += usd
      priced += 1
      anyUsd = true
    }
    rows.push({
      walletId: id,
      name,
      network,
      symbol,
      balance,
      balanceUsd: usd,
      source: source === 'unknown' ? 'unknown' : source === 'synced' ? 'synced' : 'unknown',
    })
  }

  rows.sort((a, b) => (b.balanceUsd ?? 0) - (a.balanceUsd ?? 0))

  return {
    rows,
    totalUsd: anyUsd ? totalUsd : null,
    priced,
    withBalance,
  }
}

/**
 * Highest non-prebill invoice amount per server (full months beat partials).
 */
export function maxPaidInvoiceByServer(
  invoices: Record<string, unknown>[],
): Map<string, number> {
  const map = new Map<string, number>()
  for (const inv of invoices) {
    const status = str(inv, 'status').toLowerCase()
    if (status === 'prebill' || status === 'cancelled' || status === 'void') {
      continue
    }
    const serverId = str(inv, 'server_id')
    const amount = num(inv.amount)
    if (!serverId || amount === null || amount <= 0) continue
    const prev = map.get(serverId) ?? 0
    if (amount > prev) map.set(serverId, amount)
  }
  return map
}

/**
 * Sum of account prebills for the nearest open service month (not all future months).
 * Account-level prebills are one row per account per period — do not sum every period.
 */
export function nearestPrebillMonthlyTotal(
  invoices: Record<string, unknown>[],
): number {
  let earliest: string | null = null
  const byPeriod = new Map<string, number>()

  for (const inv of invoices) {
    if (str(inv, 'status').toLowerCase() !== 'prebill') continue
    const amount = num(inv.amount)
    if (amount === null || amount <= 0) continue
    const period =
      str(inv, 'period_start') || str(inv, 'due_date') || str(inv, 'period_end')
    if (!period) continue
    // Normalize to YYYY-MM for grouping.
    const key = period.slice(0, 7)
    byPeriod.set(key, (byPeriod.get(key) ?? 0) + amount)
    if (earliest === null || key < earliest) earliest = key
  }

  if (!earliest) return 0
  return byPeriod.get(earliest) ?? 0
}

export function buildMonthlyCosts(
  subscriptions: Record<string, unknown>[],
  servers: Record<string, unknown>[],
  invoices: Record<string, unknown>[] = [],
  walletMonthOut: { amountUsd: number; count: number } = {
    amountUsd: 0,
    count: 0,
  },
  payouts: Record<string, unknown>[] = [],
  /** Selected calendar month (`YYYY-MM`) for one-time payouts due this period. */
  monthKey?: string,
): {
  buckets: MonthlyCostBucket[]
  subscriptionMonthly: number
  serverMonthly: number
  payoutMonthly: number
  walletMonthCost: number
  activeSubscriptions: number
  activePayouts: number
  billableServers: number
  recurringTotal: number
  total: number
} {
  let subscriptionMonthly = 0
  let activeSubscriptions = 0
  for (const sub of subscriptions) {
    const status = str(sub, 'status') || 'active'
    if (!isActiveStatus(status)) continue
    const amount = num(sub.amount)
    if (amount === null || amount <= 0) continue
    activeSubscriptions += 1
    // Convert non-USD roughly 1:1 if we lack FX for that fiat; most finance is USD.
    subscriptionMonthly += monthlyEquivalent(
      amount,
      str(sub, 'billing_cycle') || 'monthly',
    )
  }

  const paidByServer = maxPaidInvoiceByServer(invoices)
  let serverMonthly = 0
  let billableServers = 0
  for (const server of servers) {
    const status = str(server, 'status') || 'active'
    if (!isActiveStatus(status) && status !== 'running') continue
    const id = str(server, 'id')
    // Prefer stored monthly_cost; fall back to strongest recent paid invoice.
    const stored = num(server.monthly_cost)
    const fromInvoice = id ? (paidByServer.get(id) ?? null) : null
    const cost =
      stored !== null && stored > 0
        ? stored
        : fromInvoice !== null && fromInvoice > 0
          ? fromInvoice
          : null
    if (cost === null || cost <= 0) continue
    billableServers += 1
    serverMonthly += cost
  }

  // Account prebills cover all billable instances for the open service month.
  // Use them as a floor when per-server costs are incomplete (missing monthly_cost
  // and no paid history yet for newer Linodes).
  const prebillFloor = nearestPrebillMonthlyTotal(invoices)
  if (prebillFloor > serverMonthly) {
    serverMonthly = prebillFloor
    // Keep count at least 1 so the Servers bucket still renders.
    if (billableServers === 0) billableServers = 1
  }

  let payoutRecurring = 0
  let payoutOneTime = 0
  let activePayouts = 0
  for (const payout of payouts) {
    const status = str(payout, 'status') || 'active'
    if (!isActiveStatus(status)) continue
    const amount = num(payout.amount)
    if (amount === null || amount <= 0) continue
    const frequency = str(payout, 'frequency') || 'monthly'

    if (isOneTimeFrequency(frequency)) {
      // Count one-time only when scheduled in the selected month.
      const due =
        str(payout, 'next_payment_date') ||
        str(payout, 'start_date') ||
        str(payout, 'end_date')
      if (monthKey && due.slice(0, 7) === monthKey) {
        activePayouts += 1
        payoutOneTime += amount
      }
      continue
    }

    activePayouts += 1
    payoutRecurring += monthlyEquivalent(amount, frequency)
  }
  const payoutMonthly = payoutRecurring + payoutOneTime

  const walletMonthCost =
    walletMonthOut.amountUsd > 0 ? walletMonthOut.amountUsd : 0
  const walletMonthCount = walletMonthOut.count > 0 ? walletMonthOut.count : 0

  const buckets: MonthlyCostBucket[] = [
    {
      key: 'subscriptions',
      label: 'Subscriptions',
      amountUsd: subscriptionMonthly,
      count: activeSubscriptions,
      currency: 'USD',
    },
    {
      key: 'servers',
      label: 'Servers',
      amountUsd: serverMonthly,
      count: billableServers,
      currency: 'USD',
    },
    {
      key: 'payouts',
      label: 'Payouts',
      amountUsd: payoutMonthly,
      count: activePayouts,
      currency: 'USD',
    },
    {
      key: 'wallet-out',
      label: 'Wallet outflows',
      amountUsd: walletMonthCost,
      count: walletMonthCount,
      currency: 'USD',
    },
  ].filter((b) => b.amountUsd > 0 || b.count > 0)

  const recurringTotal = subscriptionMonthly + serverMonthly + payoutRecurring

  return {
    buckets,
    subscriptionMonthly,
    serverMonthly,
    payoutMonthly,
    walletMonthCost,
    activeSubscriptions,
    activePayouts,
    billableServers,
    recurringTotal,
    total: recurringTotal + payoutOneTime + walletMonthCost,
  }
}

function monthKeyFromDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function txMonthKey(txTimestamp: string): string | null {
  if (!txTimestamp) return null
  // ISO / date-like: take YYYY-MM
  const iso = txTimestamp.match(/^(\d{4}-\d{2})/)
  if (iso) return iso[1]
  const ms = parseTxTimestampMs(txTimestamp)
  if (!ms) return null
  return monthKeyFromDate(new Date(ms))
}

/**
 * Index of historical CRYPTO→USD rates by symbol, sorted by day ascending.
 * Used so dashboard income/cost uses the rate **at the transaction moment**,
 * not the latest live price.
 */
export type HistoricalRateIndex = Map<string, { day: string; rate: number }[]>

export function buildHistoricalRateIndex(
  rateRows: Record<string, unknown>[],
): HistoricalRateIndex {
  const tmp = new Map<string, Map<string, number>>()
  for (const row of rateRows) {
    const from = str(row, 'from_currency').toUpperCase()
    const to = str(row, 'to_currency').toUpperCase()
    const rate = num(row.rate)
    const day = str(row, 'rate_date').slice(0, 10)
    if (!from || !day || rate === null || rate <= 0) continue
    if (to !== 'USD' && to !== 'USDT' && to !== 'USDC') continue
    if (!tmp.has(from)) tmp.set(from, new Map())
    // Keep the last rate for a given day if multiple rows exist.
    tmp.get(from)!.set(day, rate)
  }
  const out: HistoricalRateIndex = new Map()
  for (const [symbol, byDay] of tmp) {
    const list = Array.from(byDay.entries())
      .map(([day, rate]) => ({ day, rate }))
      .sort((a, b) => a.day.localeCompare(b.day))
    out.set(symbol, list)
  }
  return out
}

/** Rate on that calendar day, else nearest earlier day. */
export function rateOnOrBefore(
  index: HistoricalRateIndex,
  symbol: string,
  day: string | null,
): number | null {
  const list = index.get(symbol.toUpperCase())
  if (!list || list.length === 0) return null
  if (!day) return list[list.length - 1]?.rate ?? null
  // Binary-ish scan from end for nearest day <= target.
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i]!.day <= day) return list[i]!.rate
  }
  return null
}

/**
 * USD value **at the transaction moment** (never live "now" price).
 * Order: stored amount_usd → stored exchange_rate_usd → historical day rate.
 */
export function resolveTxUsdAtMoment(
  tx: Record<string, unknown>,
  historical: HistoricalRateIndex,
): { usd: number; rate: number | null } | null {
  const amount = num(tx.amount) ?? parseCryptoAmount(tx.amount)
  if (!Number.isFinite(amount) || amount < 0) return null

  const storedUsd = num(tx.amount_usd)
  const storedRate = num(tx.exchange_rate_usd)
  if (storedUsd !== null && storedUsd > 0) {
    const rate =
      storedRate !== null && storedRate > 0
        ? storedRate
        : amount > 0
          ? storedUsd / amount
          : null
    return { usd: storedUsd, rate }
  }
  if (storedUsd === 0) {
    return { usd: 0, rate: storedRate }
  }

  const symbol = str(tx, 'asset_symbol').toUpperCase()
  if (!symbol || amount <= 0) return null

  if (storedRate !== null && storedRate > 0) {
    return { usd: amount * storedRate, rate: storedRate }
  }

  const day =
    str(tx, 'tx_timestamp').slice(0, 10).match(/^\d{4}-\d{2}-\d{2}/)?.[0] ??
    null
  const histRate = rateOnOrBefore(historical, symbol, day)
  if (histRate !== null && histRate > 0) {
    return { usd: amount * histRate, rate: histRate }
  }

  // No at-moment rate available — do not invent "now" pricing for month views.
  return null
}

/** @deprecated Prefer resolveTxUsdAtMoment for dashboard cashflow. */
function resolveTxUsd(
  tx: Record<string, unknown>,
  prices: Map<string, number>,
  historical?: HistoricalRateIndex,
): number | null {
  if (historical) {
    return resolveTxUsdAtMoment(tx, historical)?.usd ?? null
  }
  const stored = num(tx.amount_usd)
  if (stored !== null && stored > 0) return stored
  if (stored === 0) return 0

  const symbol = str(tx, 'asset_symbol').toUpperCase()
  const amount = num(tx.amount) ?? parseCryptoAmount(tx.amount)
  if (!symbol || !Number.isFinite(amount) || amount <= 0) return null
  return toUsd(amount, symbol, prices)
}

function isCountableTxStatus(status: string): boolean {
  const s = status.toLowerCase()
  return !s || s === 'confirmed' || s === 'complete' || s === 'completed' || s === 'success'
}

/**
 * Sum wallet cashflow: direction `in` → income, `out` → cost.
 * Always uses **at-transaction** USD (stored or historical day rate), never live "now".
 */
export function buildWalletCashflow(
  transactions: Record<string, unknown>[],
  rateRows: Record<string, unknown>[] = [],
  now: Date = new Date(),
): WalletCashflowSummary {
  const historical = buildHistoricalRateIndex(rateRows)
  const monthKey = monthKeyFromDate(now)

  let monthIncomeUsd = 0
  let monthCostUsd = 0
  let monthIncomeCount = 0
  let monthCostCount = 0
  let allTimeIncomeUsd = 0
  let allTimeCostUsd = 0
  let allTimeIncomeCount = 0
  let allTimeCostCount = 0

  for (const tx of transactions) {
    if (!isCountableTxStatus(str(tx, 'status'))) continue
    // Skip user-ignored scam noise and non-native token airdrops.
    if (shouldExcludeFromCashflow(tx)) continue
    const direction = str(tx, 'direction').toLowerCase()
    if (direction !== 'in' && direction !== 'out') continue

    const priced = resolveTxUsdAtMoment(tx, historical)
    if (!priced || !Number.isFinite(priced.usd) || priced.usd < 0) continue
    const usd = priced.usd

    const inMonth = txMonthKey(str(tx, 'tx_timestamp')) === monthKey

    if (direction === 'in') {
      allTimeIncomeUsd += usd
      allTimeIncomeCount += 1
      if (inMonth) {
        monthIncomeUsd += usd
        monthIncomeCount += 1
      }
    } else {
      allTimeCostUsd += usd
      allTimeCostCount += 1
      if (inMonth) {
        monthCostUsd += usd
        monthCostCount += 1
      }
    }
  }

  return {
    monthKey,
    monthIncomeUsd,
    monthCostUsd,
    monthIncomeCount,
    monthCostCount,
    allTimeIncomeUsd,
    allTimeCostUsd,
    allTimeIncomeCount,
    allTimeCostCount,
  }
}

function parseTxTimestampMs(value: string): number {
  if (!value) return 0
  const asDate = Date.parse(value)
  if (!Number.isNaN(asDate)) return asDate
  const n = Number(value)
  if (Number.isFinite(n) && n > 1_000_000_000) {
    return n > 1e12 ? n : n * 1000
  }
  return 0
}

export function buildRecentTransactions(
  transactions: Record<string, unknown>[],
  wallets: Record<string, unknown>[],
  limit = 25,
  /** When set, only include transactions in this `YYYY-MM` month. */
  monthKey?: string | null,
  options?: {
    /** Hide TRON dust spam (0.000001 TRX etc.) — finance dashboard only. */
    hideDust?: boolean
    /** Rate rows used to resolve at-tx USD when amount_usd is missing. */
    rates?: Record<string, unknown>[]
  },
): RecentTransactionRow[] {
  const hideDust = options?.hideDust ?? false
  const historical = buildHistoricalRateIndex(options?.rates ?? [])
  const walletName = new Map<string, string>()
  for (const wallet of wallets) {
    const id = str(wallet, 'id')
    if (!id) continue
    walletName.set(id, str(wallet, 'name') || id)
  }

  const rows: RecentTransactionRow[] = []
  for (const tx of transactions) {
    const id = str(tx, 'id')
    if (!id) continue
    const txTimestamp = str(tx, 'tx_timestamp')
    if (monthKey) {
      const key = txMonthKey(txTimestamp)
      if (key !== monthKey) continue
    }
    // Dust is still visible on wallet/tx detail pages — only hide on dashboard.
    if (hideDust && isDustTransfer(tx)) continue
    const walletId = str(tx, 'wallet_id')
    const token = inspectWalletTxToken(tx)
    const ignored = isTxIgnored(tx)
    // At-transaction USD only — never live "now" pricing on the month dashboard.
    const priced =
      !ignored && token.isNative && !isDustTransfer(tx)
        ? resolveTxUsdAtMoment(tx, historical)
        : null
    rows.push({
      id,
      walletId,
      walletName: walletName.get(walletId) || walletId || 'Wallet',
      direction: str(tx, 'direction') || 'unknown',
      amount: str(tx, 'amount') || '0',
      symbol: str(tx, 'asset_symbol'),
      amountUsd: priced?.usd ?? null,
      rateAtTx: priced?.rate ?? null,
      txTimestamp,
      txHash: str(tx, 'tx_hash'),
      notes: str(tx, 'notes'),
      category: str(tx, 'category'),
      status: str(tx, 'status') || 'confirmed',
      ignored,
      token,
      record: tx,
    })
  }

  rows.sort((a, b) => {
    // Active txs first, then ignored scam (so remove-scam stays reachable).
    if (a.ignored !== b.ignored) return a.ignored ? 1 : -1
    return parseTxTimestampMs(b.txTimestamp) - parseTxTimestampMs(a.txTimestamp)
  })
  return rows.slice(0, limit)
}

/** Calendar months (`YYYY-MM`) that have wallet activity, newest first. */
export function collectTransactionMonthKeys(
  transactions: Record<string, unknown>[],
): string[] {
  const set = new Set<string>()
  for (const tx of transactions) {
    const key = txMonthKey(str(tx, 'tx_timestamp'))
    if (key) set.add(key)
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a))
}

/**
 * Month options for the dashboard picker: activity months plus a window
 * around today so empty months can still be selected.
 */
export function buildDashboardMonthOptions(
  transactions: Record<string, unknown>[],
  now: Date = new Date(),
  trailingMonths = 24,
): string[] {
  const set = new Set(collectTransactionMonthKeys(transactions))
  const cursor = new Date(now.getFullYear(), now.getMonth(), 1)
  for (let i = 0; i < trailingMonths; i += 1) {
    set.add(monthKeyFromDate(cursor))
    cursor.setMonth(cursor.getMonth() - 1)
  }
  // Always include current calendar month.
  set.add(monthKeyFromDate(now))
  return Array.from(set).sort((a, b) => b.localeCompare(a))
}

export function monthKeyToDate(monthKey: string): Date {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) return new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  return new Date(y, m - 1, 1)
}

export function formatMonthKeyLabel(monthKey: string): string {
  return monthKeyToDate(monthKey).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
}

export function dashboardMonthKey(date: Date = new Date()): string {
  return monthKeyFromDate(date)
}

export function summarizeAssetDashboard(input: {
  wallets: Record<string, unknown>[]
  rates: Record<string, unknown>[]
  subscriptions: Record<string, unknown>[]
  servers: Record<string, unknown>[]
  transactions?: Record<string, unknown>[]
  invoices?: Record<string, unknown>[]
  payouts?: Record<string, unknown>[]
  /** Anchor month for income/cost/tx list (defaults to current calendar month). */
  now?: Date
}): AssetDashboardSummary {
  const anchor = input.now ?? new Date()
  const monthKey = monthKeyFromDate(anchor)
  const wealth = buildWalletWealth(input.wallets, input.rates, {
    transactions: input.transactions ?? [],
    monthKey,
    asOf: new Date(),
  })
  const cashflow = buildWalletCashflow(
    input.transactions ?? [],
    input.rates,
    anchor,
  )
  const costs = buildMonthlyCosts(
    input.subscriptions,
    input.servers,
    input.invoices ?? [],
    {
      amountUsd: cashflow.monthCostUsd,
      count: cashflow.monthCostCount,
    },
    input.payouts ?? [],
    monthKey,
  )
  const recentTransactions = buildRecentTransactions(
    input.transactions ?? [],
    input.wallets,
    50,
    monthKey,
    { hideDust: true, rates: input.rates },
  )

  return {
    totalWealthUsd: wealth.totalUsd,
    walletCount: wealth.rows.length,
    walletsWithBalance: wealth.withBalance,
    walletsPriced: wealth.priced,
    walletRows: wealth.rows,
    recurringMonthlyUsd: costs.recurringTotal,
    monthlyTotalUsd: costs.total,
    monthlyBuckets: costs.buckets,
    subscriptionMonthlyUsd: costs.subscriptionMonthly,
    serverMonthlyUsd: costs.serverMonthly,
    payoutMonthlyUsd: costs.payoutMonthly,
    walletMonthCostUsd: costs.walletMonthCost,
    activeSubscriptions: costs.activeSubscriptions,
    activePayouts: costs.activePayouts,
    billableServers: costs.billableServers,
    monthIncomeUsd: cashflow.monthIncomeUsd,
    monthIncomeCount: cashflow.monthIncomeCount,
    allTimeIncomeUsd: cashflow.allTimeIncomeUsd,
    allTimeIncomeCount: cashflow.allTimeIncomeCount,
    allTimeCostUsd: cashflow.allTimeCostUsd,
    allTimeCostCount: cashflow.allTimeCostCount,
    cashflow,
    recentTransactions,
  }
}

export function formatTxTimestamp(value: string): string {
  if (!value) return 'Unknown time'
  const ms = parseTxTimestampMs(value)
  if (!ms) return value
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatUsdDashboard(value: number | null | undefined): string {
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

export { formatCryptoAmount }
