export function normalizeLinodeInstanceId(
  value?: string | number | null,
): string | undefined {
  if (value === undefined || value === null) {
    return undefined
  }

  const normalized = String(value).trim().replace(/^["']|["']$/g, '')
  return normalized || undefined
}

export function linodeInstanceIdsMatch(
  left?: string | number | null,
  right?: string | number | null,
): boolean {
  const a = normalizeLinodeInstanceId(left)
  const b = normalizeLinodeInstanceId(right)
  return Boolean(a && b && a === b)
}