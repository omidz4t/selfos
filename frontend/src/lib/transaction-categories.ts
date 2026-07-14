/** Starter labels shown when few (or no) categories exist yet. */
export const SUGGESTED_TX_CATEGORIES = [
  'Income',
  'Transfer',
  'Trading',
  'Gas',
  'Subscription',
  'Rent',
  'Food',
  'Salary',
  'Investment',
  'Other',
] as const

export function normalizeCategory(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

/** Unique category names from wallet transaction records, sorted. */
export function collectCategories(
  transactions: Record<string, unknown>[],
): string[] {
  const set = new Set<string>()
  for (const tx of transactions) {
    const raw = tx.category
    if (typeof raw !== 'string') continue
    const name = normalizeCategory(raw)
    if (name) set.add(name)
  }
  return Array.from(set).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  )
}

/**
 * List for the picker: known categories first, then unused suggestions.
 * Always includes `current` when set so the selection stays visible.
 */
export function categoryPickerOptions(
  known: string[],
  current?: string | null,
): string[] {
  const set = new Set(known.map(normalizeCategory).filter(Boolean))
  const currentNorm = current ? normalizeCategory(current) : ''
  if (currentNorm) set.add(currentNorm)
  for (const suggested of SUGGESTED_TX_CATEGORIES) {
    set.add(suggested)
  }
  return Array.from(set).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  )
}
