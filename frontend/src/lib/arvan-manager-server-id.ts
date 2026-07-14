export function normalizeArvanServerId(
  value?: string | number | null,
): string | undefined {
  if (value === undefined || value === null) {
    return undefined
  }

  const normalized = String(value).trim().replace(/^["']|["']$/g, '')
  return normalized || undefined
}

export function arvanServerIdsMatch(
  left?: string | number | null,
  right?: string | number | null,
): boolean {
  const a = normalizeArvanServerId(left)
  const b = normalizeArvanServerId(right)
  return Boolean(a && b && a === b)
}