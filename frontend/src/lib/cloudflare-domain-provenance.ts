export type CloudflareDomainProvenance = {
  purchased: boolean
  zone: boolean
  updatedFromCloudflare: boolean
  purchaseDate: string | null
  expiryDate: string | null
  updatedAt: string | null
}

function trimmed(value: unknown): string {
  return String(value ?? '').trim()
}

function hasCloudflareZone(domain: Record<string, unknown>): boolean {
  return trimmed(domain.cloudflare_zone_id) !== ''
}

function isPurchasedFromCloudflare(domain: Record<string, unknown>): boolean {
  const registrar = trimmed(domain.registrar).toLowerCase()
  const notes = trimmed(domain.notes).toLowerCase()

  if (notes.includes('imported from cloudflare registrar')) {
    return true
  }

  if (registrar === 'cloudflare') {
    return true
  }

  if (!hasCloudflareZone(domain) && trimmed(domain.purchase_date)) {
    return true
  }

  return false
}

function wasUpdatedFromCloudflare(domain: Record<string, unknown>): boolean {
  const created = trimmed(domain.created_at)
  const updated = trimmed(domain.updated_at)

  if (!created || !updated) {
    return false
  }

  const createdMs = Date.parse(created)
  const updatedMs = Date.parse(updated)

  if (!Number.isFinite(createdMs) || !Number.isFinite(updatedMs)) {
    return created !== updated
  }

  return updatedMs > createdMs + 1_000
}

export function cloudflareDomainProvenance(
  domain: Record<string, unknown>,
): CloudflareDomainProvenance {
  const purchaseDate = trimmed(domain.purchase_date) || null
  const expiryDate = trimmed(domain.expiry_date) || null
  const updatedAt = trimmed(domain.updated_at) || null

  return {
    purchased: isPurchasedFromCloudflare(domain),
    zone: hasCloudflareZone(domain),
    updatedFromCloudflare: wasUpdatedFromCloudflare(domain),
    purchaseDate,
    expiryDate,
    updatedAt,
  }
}

export function summarizeCloudflareDomains(
  domains: Record<string, unknown>[],
): {
  purchased: number
  zones: number
  updated: number
  both: number
} {
  let purchased = 0
  let zones = 0
  let updated = 0
  let both = 0

  for (const domain of domains) {
    const provenance = cloudflareDomainProvenance(domain)
    if (provenance.purchased) {
      purchased += 1
    }
    if (provenance.zone) {
      zones += 1
    }
    if (provenance.updatedFromCloudflare) {
      updated += 1
    }
    if (provenance.purchased && provenance.zone) {
      both += 1
    }
  }

  return { purchased, zones, updated, both }
}

export function formatProvenanceDate(value: string | null): string | null {
  if (!value) {
    return null
  }

  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) {
    return value
  }

  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}