import type { DnsManagerDomain as ArvanDnsManagerDomain } from '@/lib/arvan-dns-api'
import type { DnsManagerDomain as CloudflareDnsManagerDomain } from '@/lib/cloudflare-dns-api'
import type { DnsManagerDomain as PorkbunDnsManagerDomain } from '@/lib/porkbun-dns-api'

export type DnsManagerProvider = 'cloudflare' | 'porkbun' | 'arvan'

export type UnifiedDnsManagerDomain = {
  id: string
  name: string
  status: string
  account_email?: string | null
  provider: DnsManagerProvider
  accountSectionId: 'cloudflare-accounts' | 'porkbun-accounts' | 'arvan-accounts'
  accountId: string
}

export function cloudflareToUnifiedDomain(
  domain: CloudflareDnsManagerDomain,
): UnifiedDnsManagerDomain {
  return {
    id: domain.id,
    name: domain.name,
    status: domain.status,
    account_email: domain.account_email,
    provider: 'cloudflare',
    accountSectionId: 'cloudflare-accounts',
    accountId: domain.cloudflare_account_id,
  }
}

export function porkbunToUnifiedDomain(
  domain: PorkbunDnsManagerDomain,
): UnifiedDnsManagerDomain {
  return {
    id: domain.id,
    name: domain.name,
    status: domain.status,
    account_email: domain.account_email,
    provider: 'porkbun',
    accountSectionId: 'porkbun-accounts',
    accountId: domain.porkbun_account_id,
  }
}

export function arvanToUnifiedDomain(
  domain: ArvanDnsManagerDomain,
): UnifiedDnsManagerDomain {
  return {
    id: domain.id,
    name: domain.name,
    status: domain.status,
    account_email: domain.account_email,
    provider: 'arvan',
    accountSectionId: 'arvan-accounts',
    accountId: domain.arvan_account_id,
  }
}

export function mergeDnsManagerDomains(
  cloudflareDomains: CloudflareDnsManagerDomain[],
  porkbunDomains: PorkbunDnsManagerDomain[],
  arvanDomains: ArvanDnsManagerDomain[] = [],
): UnifiedDnsManagerDomain[] {
  const merged = [
    ...cloudflareDomains.map(cloudflareToUnifiedDomain),
    ...porkbunDomains.map(porkbunToUnifiedDomain),
    ...arvanDomains.map(arvanToUnifiedDomain),
  ]
  return merged.sort((left, right) => left.name.localeCompare(right.name))
}