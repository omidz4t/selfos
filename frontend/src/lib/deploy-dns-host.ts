/**
 * DNS host helpers for deploy forms.
 *
 * Empty host (or `@`) means the zone apex / root domain, e.g. `example.com`
 * rather than a subdomain like `meet.example.com`.
 */

/** Normalize user input: blank → `@` (apex). Preserves other hosts as-is. */
export function normalizeDnsHost(host: string | null | undefined): string {
  const trimmed = host?.trim() ?? ''
  if (!trimmed || trimmed === '@') {
    return '@'
  }
  return trimmed
}

/** True when host is apex / root (empty, whitespace, or `@`). */
export function isApexDnsHost(host: string | null | undefined): boolean {
  return normalizeDnsHost(host) === '@'
}

/**
 * Build the public application hostname from a Cloudflare zone + DNS host.
 * Empty host → zone apex (`example.com`), not a forced subdomain.
 */
export function buildAppDomain(zoneName: string, host: string): string {
  const zone = zoneName.trim()
  if (!zone) {
    return ''
  }
  if (isApexDnsHost(host)) {
    return zone
  }
  return `${normalizeDnsHost(host)}.${zone}`
}

/**
 * Resolve the DNS host to send to the API.
 * Prefers an empty/`@` field as apex; also treats app hostname equal to the zone
 * as apex so root installs don't still create a `meet` record by accident.
 */
export function resolveDeployDnsHost(options: {
  dnsHost: string
  appDomain: string
  zoneName?: string | null
}): string {
  const zone = options.zoneName?.trim() ?? ''
  const app = options.appDomain.trim().toLowerCase()
  if (zone && app === zone.toLowerCase()) {
    return '@'
  }
  return normalizeDnsHost(options.dnsHost)
}

/** Placeholder for DNS host input — do not use the default subdomain as the only hint. */
export function dnsHostPlaceholder(defaultSubdomain?: string): string {
  const sub = defaultSubdomain?.trim()
  if (sub && sub !== '@') {
    return `empty = root · e.g. ${sub}`
  }
  return 'empty = root domain'
}

/** Placeholder for full app hostname. */
export function appDomainPlaceholder(
  zoneExample = 'example.com',
  defaultSubdomain?: string,
): string {
  const sub = defaultSubdomain?.trim()
  if (sub && sub !== '@') {
    return `${zoneExample} or ${sub}.${zoneExample}`
  }
  return zoneExample
}
