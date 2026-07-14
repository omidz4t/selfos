export type ArvanAccountBalance = {
  display: string | null
  rials: number | null
  syncedAt: string | null
  isSynced: boolean
}

export function arvanAccountBalance(
  record: Record<string, unknown> | null | undefined,
): ArvanAccountBalance {
  if (!record) {
    return {
      display: null,
      rials: null,
      syncedAt: null,
      isSynced: false,
    }
  }

  const syncedAt = String(record.balance_synced_at ?? '').trim() || null
  const displayRaw = String(record.account_balance_display ?? '').trim()
  const rialsValue = record.account_balance_rials
  const rials =
    rialsValue === null || rialsValue === undefined
      ? null
      : Number(rialsValue)

  return {
    display: displayRaw || null,
    rials: Number.isFinite(rials) ? rials : null,
    syncedAt,
    isSynced: Boolean(syncedAt),
  }
}