export function faviconFromRecord(
  record: Record<string, unknown> | null | undefined,
): string | null {
  if (!record) {
    return null
  }

  const value = record.favicon
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed.startsWith('data:image/')) {
    return null
  }

  return trimmed
}

export function providerFaviconFromRecord(
  record: Record<string, unknown> | null | undefined,
): string | null {
  return faviconFromRecord(record)
}

export function websiteFaviconFromRecord(
  record: Record<string, unknown> | null | undefined,
): string | null {
  return faviconFromRecord(record)
}