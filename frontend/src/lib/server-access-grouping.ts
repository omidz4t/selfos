import { relationLabel } from '@/form-builder/values'
import { entityIdFrom } from '@/lib/entity-id'
import { personName } from '@/lib/person-visual'
import {
  serverSystemdGroupSubtitle,
  serverSystemdGroupTitle,
} from '@/lib/server-systemd-unit-grouping'

export type ServerAccessGroupBy = 'server' | 'person'

export type ServerAccessEntry = {
  access: Record<string, unknown>
  accessId: string
  personId: string
  person: Record<string, unknown> | null
  serverId: string
  server: Record<string, unknown> | null
  key: Record<string, unknown> | null
}

export type ServerAccessGroup = {
  key: string
  title: string
  subtitle: string | null
  groupBy: ServerAccessGroupBy
  headerSectionId: 'servers' | 'people'
  headerRecordId: string
  items: ServerAccessEntry[]
}

function trimField(value: unknown): string {
  return String(value ?? '').trim()
}

function personSubtitle(person: Record<string, unknown> | null): string | null {
  if (!person) {
    return null
  }

  const parts = [
    trimField(person.email),
    trimField(person.role),
  ].filter(Boolean)

  return parts.length > 0 ? parts.join(' · ') : null
}

function entrySearchHaystack(entry: ServerAccessEntry): string {
  const server = entry.server
  const person = entry.person
  const access = entry.access
  const key = entry.key

  return [
    person ? personName(person) : '',
    person ? trimField(person.email) : '',
    server ? serverSystemdGroupTitle(server) : '',
    server ? serverSystemdGroupSubtitle(server) : '',
    trimField(server?.name),
    trimField(server?.hostname),
    trimField(server?.ipv4),
    trimField(access.username),
    trimField(access.access_method),
    trimField(access.access_type),
    trimField(access.notes),
    key ? relationLabel(key, ['key_name', 'key_type']) : '',
  ]
    .join(' ')
    .toLowerCase()
}

function entryMatchesSearch(entry: ServerAccessEntry, search: string): boolean {
  if (!search) {
    return true
  }
  return entrySearchHaystack(entry).includes(search)
}

function buildEntries(
  accessRows: Record<string, unknown>[],
  serversById: Map<string, Record<string, unknown>>,
  peopleById: Map<string, Record<string, unknown>>,
  keysById: Map<string, Record<string, unknown>>,
): ServerAccessEntry[] {
  const entries: ServerAccessEntry[] = []

  for (const access of accessRows) {
    const accessId = entityIdFrom(access.id)
    const serverId = entityIdFrom(access.server_id)
    const personId = entityIdFrom(access.person_id)
    const keyId = entityIdFrom(access.key_id)

    if (!accessId || !serverId || !personId) {
      continue
    }

    entries.push({
      access,
      accessId,
      serverId,
      personId,
      server: serversById.get(serverId) ?? null,
      person: peopleById.get(personId) ?? null,
      key: keyId ? (keysById.get(keyId) ?? null) : null,
    })
  }

  return entries
}

function sortEntries(a: ServerAccessEntry, b: ServerAccessEntry): number {
  const personCompare = personName(a.person ?? {}).localeCompare(
    personName(b.person ?? {}),
    undefined,
    { sensitivity: 'base' },
  )
  if (personCompare !== 0) {
    return personCompare
  }

  const serverCompare = (
    a.server ? serverSystemdGroupTitle(a.server) : a.serverId
  ).localeCompare(
    b.server ? serverSystemdGroupTitle(b.server) : b.serverId,
    undefined,
    { sensitivity: 'base' },
  )
  if (serverCompare !== 0) {
    return serverCompare
  }

  return trimField(a.access.username).localeCompare(
    trimField(b.access.username),
    undefined,
    { sensitivity: 'base' },
  )
}

export function groupServerAccess(
  accessRows: Record<string, unknown>[],
  servers: Record<string, unknown>[],
  people: Record<string, unknown>[],
  personKeys: Record<string, unknown>[],
  groupBy: ServerAccessGroupBy,
  search: string,
): ServerAccessGroup[] {
  const serversById = new Map(
    servers.flatMap((server) => {
      const id = entityIdFrom(server.id)
      return id ? [[id, server] as const] : []
    }),
  )

  const peopleById = new Map(
    people.flatMap((person) => {
      const id = entityIdFrom(person.id)
      return id ? [[id, person] as const] : []
    }),
  )

  const keysById = new Map(
    personKeys.flatMap((key) => {
      const id = entityIdFrom(key.id)
      return id ? [[id, key] as const] : []
    }),
  )

  const normalizedSearch = search.trim().toLowerCase()
  const entries = buildEntries(
    accessRows,
    serversById,
    peopleById,
    keysById,
  ).filter((entry) => entryMatchesSearch(entry, normalizedSearch))

  const bucket = new Map<string, ServerAccessGroup>()

  for (const entry of entries) {
    const groupKey =
      groupBy === 'server' ? entry.serverId : entry.personId
    let group = bucket.get(groupKey)

    if (!group) {
      if (groupBy === 'server') {
        const server = entry.server
        group = {
          key: groupKey,
          title: server
            ? serverSystemdGroupTitle(server)
            : `Server #${groupKey}`,
          subtitle: server ? serverSystemdGroupSubtitle(server) : null,
          groupBy,
          headerSectionId: 'servers',
          headerRecordId: entry.serverId,
          items: [],
        }
      } else {
        const person = entry.person
        group = {
          key: groupKey,
          title: person ? personName(person) : `Person #${groupKey}`,
          subtitle: personSubtitle(person),
          groupBy,
          headerSectionId: 'people',
          headerRecordId: entry.personId,
          items: [],
        }
      }
      bucket.set(groupKey, group)
    }

    group.items.push(entry)
  }

  return [...bucket.values()]
    .map((group) => ({
      ...group,
      items: [...group.items].sort(sortEntries),
    }))
    .sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
    )
}

export function formatAccessMethod(method: string): string {
  return method.replace(/_/g, ' ')
}

export function accessMethodStyle(method: string): {
  label: string
  className: string
} {
  switch (method) {
    case 'ssh_key':
      return {
        label: 'SSH key',
        className:
          'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      }
    case 'password':
      return {
        label: 'Password',
        className:
          'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
      }
    case 'certificate':
      return {
        label: 'Certificate',
        className:
          'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300',
      }
    default:
      return {
        label: formatAccessMethod(method || 'access'),
        className: 'border-border/60 bg-muted/40 text-foreground',
      }
  }
}

export function accessExpiryState(
  expiresAt: unknown,
): 'expired' | 'soon' | null {
  const value = trimField(expiresAt)
  if (!value) {
    return null
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return null
  }

  const now = Date.now()
  if (date.getTime() < now) {
    return 'expired'
  }

  const thirtyDays = 30 * 24 * 60 * 60 * 1000
  if (date.getTime() - now <= thirtyDays) {
    return 'soon'
  }

  return null
}