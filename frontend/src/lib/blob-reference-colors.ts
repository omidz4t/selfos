import { APP_PASTEL_COLORS, normalizeAppColor } from '@/lib/app-colors'

export function colorForReferenceType(referenceType: string): string {
  const normalized = referenceType.trim().toLowerCase()
  if (!normalized) {
    return normalizeAppColor(undefined)
  }

  let hash = 0
  for (let index = 0; index < normalized.length; index += 1) {
    hash = (hash * 31 + normalized.charCodeAt(index)) >>> 0
  }

  return APP_PASTEL_COLORS[hash % APP_PASTEL_COLORS.length]
}

export function referenceTypeLabel(referenceType: string): string {
  const config = referenceType.trim()
  if (!config) {
    return 'Unknown'
  }

  return config.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}