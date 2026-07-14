import type { DomainGroupBy } from '@/hooks/use-domain-group-by'
import { relationLabel } from '@/form-builder/values'
import { entityIdFrom } from '@/lib/entity-id'

export type DomainGroup = {
  key: string
  label: string
  items: Record<string, unknown>[]
}

type LookupMaps = {
  websiteById: Map<string, Record<string, unknown>>
  providerAccountById: Map<string, Record<string, unknown>>
  providerById: Map<string, Record<string, unknown>>
}

function parseId(value: unknown): string | null {
  return entityIdFrom(value)
}

function providerAccountLabel(
  account: Record<string, unknown> | undefined,
  providerById: Map<string, Record<string, unknown>>,
): string | null {
  if (!account) {
    return null
  }

  const providerId = parseId(account.provider_id)
  const providerName =
    providerId !== null
      ? String(providerById.get(providerId)?.name ?? '').trim()
      : ''

  const accountLabel = relationLabel(account, ['account_name', 'account_email'])
  if (providerName && accountLabel) {
    return `${providerName} · ${accountLabel}`
  }

  return accountLabel || null
}

export function dnsManagerLabel(
  domain: Record<string, unknown>,
  websiteById: Map<string, Record<string, unknown>>,
): string {
  const websiteId = parseId(domain.managed_by_website_id)
  if (websiteId !== null) {
    const website = websiteById.get(websiteId)
    const name = String(website?.name ?? '').trim()
    if (name) {
      return name
    }
  }

  const dnsProvider = String(domain.dns_provider ?? '').trim()
  return dnsProvider || 'No DNS manager'
}

export function registrarProviderLabel(
  domain: Record<string, unknown>,
  providerAccountById: Map<string, Record<string, unknown>>,
  providerById: Map<string, Record<string, unknown>>,
): string {
  const accountId = parseId(domain.registrar_provider_account_id)
  if (accountId !== null) {
    const label = providerAccountLabel(
      providerAccountById.get(accountId),
      providerById,
    )
    if (label) {
      return label
    }
  }

  const registrar = String(domain.registrar ?? '').trim()
  return registrar || 'No provider'
}

function domainMatchesSearch(
  domain: Record<string, unknown>,
  search: string,
  groupLabel: string,
): boolean {
  const haystack = [
    domain.name,
    domain.registrar,
    domain.dns_provider,
    domain.status,
    domain.expiry_date,
    groupLabel,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  return haystack.includes(search.trim().toLowerCase())
}

function groupKey(
  groupBy: DomainGroupBy,
  domain: Record<string, unknown>,
  lookups: LookupMaps,
): { key: string; label: string } {
  if (groupBy === 'dns-manager') {
    const websiteId = parseId(domain.managed_by_website_id)
    if (websiteId !== null) {
      return {
        key: `website:${websiteId}`,
        label: dnsManagerLabel(domain, lookups.websiteById),
      }
    }

    const dnsProvider = String(domain.dns_provider ?? '').trim() || 'No DNS manager'
    return {
      key: `dns:${dnsProvider.toLowerCase()}`,
      label: dnsProvider,
    }
  }

  const accountId = parseId(domain.registrar_provider_account_id)
  if (accountId !== null) {
    return {
      key: `account:${accountId}`,
      label: registrarProviderLabel(
        domain,
        lookups.providerAccountById,
        lookups.providerById,
      ),
    }
  }

  const registrar =
    String(domain.registrar ?? '').trim() || 'No provider'
  return {
    key: `registrar:${registrar.toLowerCase()}`,
    label: registrar,
  }
}

export function buildDomainGroups(
  domains: Record<string, unknown>[],
  groupBy: DomainGroupBy,
  search: string,
  lookups: LookupMaps,
): DomainGroup[] {
  const normalizedSearch = search.trim().toLowerCase()

  if (groupBy === 'domain') {
    const items = domains.filter((domain) => {
      if (!normalizedSearch) {
        return true
      }
      return domainMatchesSearch(domain, normalizedSearch, '')
    })

    if (items.length === 0) {
      return []
    }

    return [
      {
        key: 'all',
        label: 'Domains',
        items: items.sort((a, b) =>
          String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, {
            sensitivity: 'base',
          }),
        ),
      },
    ]
  }

  const bucket = new Map<string, DomainGroup>()

  for (const domain of domains) {
    const { key, label } = groupKey(groupBy, domain, lookups)
    if (
      normalizedSearch &&
      !domainMatchesSearch(domain, normalizedSearch, label)
    ) {
      continue
    }

    const existing = bucket.get(key)
    if (existing) {
      existing.items.push(domain)
      continue
    }

    bucket.set(key, { key, label, items: [domain] })
  }

  return [...bucket.values()]
    .map((group) => ({
      ...group,
      items: group.items.sort((a, b) =>
        String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, {
          sensitivity: 'base',
        }),
      ),
    }))
    .sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }),
    )
}