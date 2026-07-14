export type OvhKeyExpiryStatus = 'none' | 'valid' | 'soon' | 'expired'

const SOON_DAYS = 30

export function parseOvhKeyExpiry(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') {
    return null
  }
  const parsed = new Date(String(value))
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function ovhKeyExpiryStatus(value: unknown): OvhKeyExpiryStatus {
  const expiresAt = parseOvhKeyExpiry(value)
  if (!expiresAt) {
    return 'none'
  }

  const now = Date.now()
  if (expiresAt.getTime() < now) {
    return 'expired'
  }

  const soonMs = SOON_DAYS * 24 * 60 * 60 * 1000
  if (expiresAt.getTime() - now <= soonMs) {
    return 'soon'
  }

  return 'valid'
}

export function formatOvhKeyExpiryLabel(value: unknown): string {
  const expiresAt = parseOvhKeyExpiry(value)
  if (!expiresAt) {
    return 'No expiry'
  }
  return expiresAt.toLocaleString()
}