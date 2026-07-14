import type { ServerGroupBy } from '@/hooks/use-server-group-by'
import { relationLabel } from '@/form-builder/values'
import { entityIdFrom } from '@/lib/entity-id'

export type ServerGroup = {
  key: string
  label: string
  providerId: string | null
  isLinode: boolean
  items: Record<string, unknown>[]
}

type LookupMaps = {
  providerAccountById: Map<string, Record<string, unknown>>
  providerById: Map<string, Record<string, unknown>>
}

function parseId(value: unknown): string | null {
  return entityIdFrom(value)
}

export function serverProviderLabel(
  server: Record<string, unknown>,
  lookups: LookupMaps,
): {
  key: string
  label: string
  providerId: string | null
  isLinode: boolean
} {
  const linodeAccountId = parseId(server.linode_account_id)
  if (linodeAccountId) {
    return {
      key: 'provider:linode',
      label: 'Linode',
      providerId: null,
      isLinode: true,
    }
  }

  const providerAccountId = parseId(server.provider_account_id)
  if (providerAccountId !== null) {
    const account = lookups.providerAccountById.get(providerAccountId)
    const providerId = parseId(account?.provider_id)
    if (providerId !== null) {
      const provider = lookups.providerById.get(providerId)
      const name = String(provider?.name ?? '').trim()
      if (name) {
        return {
          key: `provider:${providerId}`,
          label: name,
          providerId,
          isLinode: name.toLowerCase() === 'linode',
        }
      }
    }

    const accountLabel = relationLabel(account ?? {}, [
      'account_name',
      'account_email',
    ])
    return {
      key: `account:${providerAccountId}`,
      label: accountLabel || 'Unknown provider',
      providerId,
      isLinode: false,
    }
  }

  return {
    key: 'provider:none',
    label: 'No provider',
    providerId: null,
    isLinode: false,
  }
}

function serverMatchesSearch(
  server: Record<string, unknown>,
  search: string,
  groupLabel: string,
): boolean {
  const haystack = [
    server.name,
    server.hostname,
    server.ipv4,
    server.region,
    server.country_code,
    server.os_name,
    server.status,
    groupLabel,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  return haystack.includes(search.trim().toLowerCase())
}

export function buildServerGroups(
  servers: Record<string, unknown>[],
  groupBy: ServerGroupBy,
  search: string,
  lookups: LookupMaps,
): ServerGroup[] {
  const normalizedSearch = search.trim().toLowerCase()

  if (groupBy === 'server') {
    const items = servers.filter((server) => {
      if (!normalizedSearch) {
        return true
      }
      return serverMatchesSearch(server, normalizedSearch, '')
    })

    if (items.length === 0) {
      return []
    }

    return [
      {
        key: 'all',
        label: 'Servers',
        providerId: null,
        isLinode: false,
        items: items.sort((a, b) =>
          String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, {
            sensitivity: 'base',
          }),
        ),
      },
    ]
  }

  const bucket = new Map<string, ServerGroup>()

  for (const server of servers) {
    const provider = serverProviderLabel(server, lookups)
    if (
      normalizedSearch &&
      !serverMatchesSearch(server, normalizedSearch, provider.label)
    ) {
      continue
    }

    const existing = bucket.get(provider.key)
    if (existing) {
      existing.items.push(server)
      continue
    }

    bucket.set(provider.key, {
      key: provider.key,
      label: provider.label,
      providerId: provider.providerId,
      isLinode: provider.isLinode,
      items: [server],
    })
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