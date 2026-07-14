export const DNS_MANAGER_BASE = '/domains/dns-manager'

export function isDnsManagerPath(pathname: string): boolean {
  return (
    pathname === DNS_MANAGER_BASE ||
    pathname.startsWith(`${DNS_MANAGER_BASE}/`)
  )
}

export function dnsManagerDomainPath(domainId: string): string {
  return `${DNS_MANAGER_BASE}/${domainId}`
}

export function isDnsManagerEligibleDomain(
  record: Record<string, unknown>,
): boolean {
  const porkbunAccountId = String(record.porkbun_account_id ?? '').trim()
  if (porkbunAccountId.length > 0) {
    return true
  }

  const arvanAccountId = String(record.arvan_account_id ?? '').trim()
  if (arvanAccountId.length > 0) {
    return true
  }

  const zoneId = String(record.cloudflare_zone_id ?? '').trim()
  const accountId = String(record.cloudflare_account_id ?? '').trim()
  return zoneId.length > 0 && accountId.length > 0
}