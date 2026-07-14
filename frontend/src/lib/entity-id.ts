/** Public entity ID: `{prefix}_{20-char base36 body}` e.g. `srv_1a2b3c4d5e6f7g8h9i0j`. */
export const ENTITY_ID_PATTERN = /^[a-z]{3}_[0-9a-z]{20}$/

export function isEntityId(value: string): boolean {
  return ENTITY_ID_PATTERN.test(value.trim())
}

export function parseEntityId(value: string): string | null {
  const trimmed = value.trim()
  return isEntityId(trimmed) ? trimmed : null
}

export function entityIdFrom(value: unknown): string | null {
  const id = typeof value === 'string' ? value : String(value ?? '')
  return isEntityId(id) ? id : null
}