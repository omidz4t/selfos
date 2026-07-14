import { relationLabel } from '@/form-builder/values'
import { entityIdFrom } from '@/lib/entity-id'

export type ServerAccessSummary = {
  personLabel: string
  username: string
}

export type ServerSystemdUnitGroup = {
  key: string
  serverId: string
  title: string
  subtitle: string | null
  access: ServerAccessSummary[]
  items: Record<string, unknown>[]
}

function trimField(value: unknown): string {
  return String(value ?? '').trim()
}

export function serverSystemdGroupTitle(
  server: Record<string, unknown>,
): string {
  const name = trimField(server.name)
  const hostname = trimField(server.hostname)
  const ipv4 = trimField(server.ipv4)

  if (hostname) {
    return hostname
  }
  if (name) {
    return name
  }
  if (ipv4) {
    return ipv4
  }
  return 'Server'
}

export function serverSystemdGroupSubtitle(
  server: Record<string, unknown>,
): string | null {
  const title = serverSystemdGroupTitle(server)
  const parts = [
    trimField(server.name),
    trimField(server.hostname),
    trimField(server.ipv4),
  ].filter((part) => part && part !== title)

  return parts.length > 0 ? parts.join(' · ') : null
}

export function buildServerAccessSummaries(
  serverId: string,
  server: Record<string, unknown>,
  accessRows: Record<string, unknown>[],
  peopleById: Map<string, Record<string, unknown>>,
): ServerAccessSummary[] {
  const defaultUsername = trimField(server.ssh_user) || 'root'

  const summaries = accessRows
    .filter((row) => entityIdFrom(row.server_id) === serverId)
    .map((row) => {
      const personId = String(row.person_id ?? '')
      const person = peopleById.get(personId)
      const personLabel = person
        ? relationLabel(person, ['full_name', 'email'])
        : 'Unknown person'
      const username = trimField(row.username) || defaultUsername

      return { personLabel, username }
    })
    .sort((a, b) => {
      const byPerson = a.personLabel.localeCompare(b.personLabel, undefined, {
        sensitivity: 'base',
      })
      if (byPerson !== 0) {
        return byPerson
      }
      return a.username.localeCompare(b.username, undefined, {
        sensitivity: 'base',
      })
    })

  if (summaries.length > 0) {
    return summaries
  }

  return [{ personLabel: 'Default SSH', username: defaultUsername }]
}

function groupSearchHaystack(group: ServerSystemdUnitGroup): string {
  return [
    group.title,
    group.subtitle ?? '',
    ...group.access.map(
      (entry) => `${entry.personLabel} ${entry.username}`,
    ),
    ...group.items.map((unit) => String(unit.unit_name ?? '')),
  ]
    .join(' ')
    .toLowerCase()
}

function unitMatchesSearch(
  unit: Record<string, unknown>,
  group: ServerSystemdUnitGroup,
  search: string,
): boolean {
  const haystack = [
    ...groupSearchHaystack(group).split(' '),
    String(unit.unit_type ?? ''),
    String(unit.description ?? ''),
    String(unit.unit_name ?? ''),
  ]
    .join(' ')
    .toLowerCase()

  return haystack.includes(search.trim().toLowerCase())
}

export function groupServerSystemdUnits(
  units: Record<string, unknown>[],
  servers: Record<string, unknown>[],
  accessRows: Record<string, unknown>[],
  people: Record<string, unknown>[],
  search: string,
): ServerSystemdUnitGroup[] {
  const serverById = new Map(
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

  const bucket = new Map<string, ServerSystemdUnitGroup>()
  const normalizedSearch = search.trim().toLowerCase()

  for (const unit of units) {
    const serverId = entityIdFrom(unit.server_id)
    if (!serverId) {
      continue
    }

    const server = serverById.get(serverId)
    let group = bucket.get(serverId)

    if (!group) {
      group = {
        key: serverId,
        serverId,
        title: server ? serverSystemdGroupTitle(server) : `Server #${serverId}`,
        subtitle: server ? serverSystemdGroupSubtitle(server) : null,
        access: server
          ? buildServerAccessSummaries(
              serverId,
              server,
              accessRows,
              peopleById,
            )
          : [],
        items: [],
      }
      bucket.set(serverId, group)
    }

    if (
      normalizedSearch &&
      !unitMatchesSearch(unit, group, normalizedSearch)
    ) {
      continue
    }

    group.items.push(unit)
  }

  return [...bucket.values()]
    .filter((group) => group.items.length > 0)
    .map((group) => ({
      ...group,
      items: [...group.items].sort((a, b) =>
        String(a.unit_name ?? '').localeCompare(
          String(b.unit_name ?? ''),
          undefined,
          { sensitivity: 'base' },
        ),
      ),
    }))
    .sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
    )
}