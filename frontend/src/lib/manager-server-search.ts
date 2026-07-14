import { recordTitle } from '@/form-builder/values'
import type { DnsManagerDomain } from '@/lib/cloudflare-dns-api'

function normalizeManagerSearchQuery(query: string): string {
  return query.trim().toLowerCase()
}

function matchesManagerSearchQuery(
  parts: unknown[],
  query: string,
): boolean {
  const normalized = normalizeManagerSearchQuery(query)
  if (!normalized) {
    return false
  }

  const haystack = parts
    .filter((value) => value !== null && value !== undefined && value !== '')
    .join(' ')
    .toLowerCase()

  return haystack.includes(normalized)
}

export function filterServersByManagerSearch(
  servers: Record<string, unknown>[],
  query: string,
): Record<string, unknown>[] {
  const normalized = normalizeManagerSearchQuery(query)
  if (!normalized) {
    return []
  }

  return servers.filter((server) =>
    matchesManagerSearchQuery(
      [
        recordTitle(server),
        server.name,
        server.hostname,
        server.ipv4,
        server.ipv6,
        server.region,
        server.country_code,
        server.status,
        server.linode_instance_id,
        server.hetzner_server_id,
        server.ovh_server_id,
        server.azure_vm_id,
        server.server_type,
        server.os_name,
        server.os_version,
        server.tags,
        server.notes,
        server.id,
      ],
      query,
    ),
  )
}

export function filterDomainsByManagerSearch(
  domains: DnsManagerDomain[],
  query: string,
): DnsManagerDomain[] {
  const normalized = normalizeManagerSearchQuery(query)
  if (!normalized) {
    return []
  }

  return domains.filter((domain) =>
    matchesManagerSearchQuery(
      [domain.name, domain.status, domain.account_email, domain.id],
      query,
    ),
  )
}

export function managerSearchHasFallbackResults(
  servers: Record<string, unknown>[],
  domains: DnsManagerDomain[],
): boolean {
  return servers.length > 0 || domains.length > 0
}

export function serverHasMapPoint(server: Record<string, unknown>): boolean {
  const latitude = server.latitude
  const longitude = server.longitude
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude)
  )
}