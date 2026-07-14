export const SERVER_STATUSES = [
  'active',
  'shutdown',
  'inactive',
  'deleted',
  'provisioning',
] as const

export type ServerStatus = (typeof SERVER_STATUSES)[number]

export function normalizeServerStatus(status: string): ServerStatus | string {
  const value = status.trim().toLowerCase()
  if (!value) {
    return 'inactive'
  }
  if ((SERVER_STATUSES as readonly string[]).includes(value)) {
    return value as ServerStatus
  }

  switch (value) {
    case 'offline':
    case 'stopped':
      return 'shutdown'
    case 'running':
      return 'active'
    case 'unknown':
    case 'suspended':
    case 'decommissioned':
      return 'inactive'
    case 'shutting_down':
    case 'rebooting':
    case 'booting':
    case 'migrating':
    case 'rebuilding':
    case 'cloning':
    case 'restoring':
      return 'provisioning'
    default:
      return value
  }
}

export function serverStatusLabel(status: string): string {
  const normalized = normalizeServerStatus(status)
  switch (normalized) {
    case 'active':
      return 'Active'
    case 'shutdown':
      return 'Shutdown'
    case 'inactive':
      return 'Inactive'
    case 'deleted':
      return 'Deleted'
    case 'provisioning':
      return 'Provisioning'
    default:
      return String(status)
  }
}

export function serverStatusVariant(
  status: string,
): 'default' | 'destructive' | 'secondary' | 'outline' {
  const normalized = normalizeServerStatus(status)
  switch (normalized) {
    case 'active':
      return 'default'
    case 'shutdown':
    case 'inactive':
    case 'deleted':
      return 'destructive'
    case 'provisioning':
      return 'secondary'
    default:
      return 'outline'
  }
}

export function isServerUnavailable(status: string): boolean {
  const normalized = normalizeServerStatus(status)
  return (
    normalized === 'shutdown' ||
    normalized === 'inactive' ||
    normalized === 'deleted'
  )
}

export function isServerProvisioning(status: string): boolean {
  return normalizeServerStatus(status) === 'provisioning'
}

export function isServerDeleting(status: string): boolean {
  return normalizeServerStatus(status) === 'deleted'
}