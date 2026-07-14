import { relationLabel } from '@/form-builder/values'
import { entityIdFrom } from '@/lib/entity-id'
import type { SshConnectConfig } from '@/lib/ssh-ws'
import { serverSshConfig } from '@/lib/ssh-ws'

export type ServerAccessRow = Record<string, unknown>
export type PersonKeyRow = Record<string, unknown>
export type PersonKeyAccessRow = Record<string, unknown>

export type ResolvedServerAccess = {
  accessId: string
  personId: string
  personLabel: string
  accessMethod: string
  username: string
  password?: string
  privateKey?: string
  label: string
}

function personLabel(record: Record<string, unknown>): string {
  return relationLabel(record, ['full_name', 'email'])
}

function keyLabel(record: Record<string, unknown>): string {
  return relationLabel(record, ['key_name', 'key_type'])
}

export function keysForPerson(
  personId: string,
  personKeys: PersonKeyRow[],
  keyAccessRows: PersonKeyAccessRow[],
): PersonKeyRow[] {
  const owned = personKeys.filter(
    (key) => String(key.person_id ?? '') === personId,
  )
  const sharedIds = new Set(
    keyAccessRows
      .filter((row) => String(row.person_id ?? '') === personId)
      .map((row) => String(row.key_id ?? ''))
      .filter(Boolean),
  )
  const shared = personKeys.filter((key) => {
    const id = String(key.id ?? '')
    return id && sharedIds.has(id)
  })

  const merged = new Map<string, PersonKeyRow>()
  for (const key of [...owned, ...shared]) {
    const id = String(key.id ?? '')
    if (id) {
      merged.set(id, key)
    }
  }
  return [...merged.values()].filter(
    (key) => key.is_active !== false && key.is_active !== 0,
  )
}

export function resolveServerAccess(
  access: ServerAccessRow,
  server: Record<string, unknown>,
  peopleById: Map<string, Record<string, unknown>>,
  keysById: Map<string, PersonKeyRow>,
): ResolvedServerAccess | null {
  const accessId = entityIdFrom(access.id)
  const personId = String(access.person_id ?? '')
  if (!accessId || !personId) {
    return null
  }

  const person = peopleById.get(personId)
  const personName = person ? personLabel(person) : 'Unknown person'
  const method = String(access.access_method ?? 'ssh_key').trim()
  const username =
    String(access.username ?? server.ssh_user ?? 'root').trim() || 'root'

  if (method === 'password') {
    const password = String(access.password_hash ?? '').trim()
    if (!password) {
      return null
    }
    return {
      accessId,
      personId,
      personLabel: personName,
      accessMethod: method,
      username,
      password,
      label: `${personName} · password`,
    }
  }

  if (method === 'ssh_key' || method === 'certificate') {
    const keyId = String(access.key_id ?? '')
    const key = keyId ? keysById.get(keyId) : undefined
    const privateKey = String(key?.key_value ?? '').trim()
    if (!privateKey) {
      return null
    }
    const keyName = key ? keyLabel(key) : 'SSH key'
    return {
      accessId,
      personId,
      personLabel: personName,
      accessMethod: method,
      username,
      privateKey,
      label: `${personName} · ${keyName}`,
    }
  }

  return null
}

export function resolveServerAccessList(
  accessRows: ServerAccessRow[],
  server: Record<string, unknown>,
  people: Record<string, unknown>[],
  personKeys: PersonKeyRow[],
): ResolvedServerAccess[] {
  const peopleById = new Map<string, Record<string, unknown>>()
  for (const person of people) {
    const id = entityIdFrom(person.id)
    if (id) {
      peopleById.set(id, person)
    }
  }

  const keysById = new Map<string, PersonKeyRow>()
  for (const key of personKeys) {
    const id = entityIdFrom(key.id)
    if (id) {
      keysById.set(id, key)
    }
  }

  return accessRows
    .map((row) => resolveServerAccess(row, server, peopleById, keysById))
    .filter((entry): entry is ResolvedServerAccess => entry !== null)
}

export function sshConfigFromResolvedAccess(
  server: Record<string, unknown>,
  access: ResolvedServerAccess,
): SshConnectConfig {
  const base = serverSshConfig(server)
  return {
    host: base.host,
    port: base.port,
    username: access.username,
    ...(access.password ? { password: access.password } : {}),
    ...(access.privateKey ? { private_key: access.privateKey } : {}),
  }
}

export function introspectCredentialsFromResolvedAccess(
  access: ResolvedServerAccess,
): { username?: string; password?: string; private_key?: string } {
  return {
    username: access.username,
    ...(access.password ? { password: access.password } : {}),
    ...(access.privateKey ? { private_key: access.privateKey } : {}),
  }
}