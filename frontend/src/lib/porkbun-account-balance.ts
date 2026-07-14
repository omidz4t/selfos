import { formatAmount } from '@/lib/finance-calendar'

export type PorkbunAccountBalance = {
  display: string | null
  cents: number | null
  syncedAt: string | null
  isSynced: boolean
}

export function porkbunAccountBalance(
  record: Record<string, unknown> | null | undefined,
): PorkbunAccountBalance {
  if (!record) {
    return {
      display: null,
      cents: null,
      syncedAt: null,
      isSynced: false,
    }
  }

  const syncedAt = String(record.balance_synced_at ?? '').trim() || null
  const displayRaw = String(record.account_balance_display ?? '').trim()
  const centsValue = record.account_balance_cents
  const cents =
    centsValue === null || centsValue === undefined
      ? null
      : Number(centsValue)

  let display = displayRaw || null
  if (!display && syncedAt && Number.isFinite(cents)) {
    display = formatAmount(cents / 100, 'USD') ?? null
  }
  if (!display && syncedAt) {
    display = '$0.00'
  }

  return {
    display,
    cents: Number.isFinite(cents) ? cents : null,
    syncedAt,
    isSynced: Boolean(syncedAt),
  }
}

export function porkbunAccountBalanceLabel(
  record: Record<string, unknown> | null | undefined,
): string | null {
  return porkbunAccountBalance(record).display
}