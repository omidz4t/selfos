import { apiPost } from '@/lib/api'

export type RelayRegistrationSyncResponse = {
  registration_open: boolean
  registered_accounts: number
  nocreate_file: string
  synced_at: string
}

export type RelayRegistrationCredentials = {
  username?: string
  password?: string
  private_key?: string
}

export function parseRelayRegistrationOpen(
  summary: Record<string, unknown> | null | undefined,
): boolean | null {
  const value = summary?.relay_registration_open
  return typeof value === 'boolean' ? value : null
}

export function relayRegistrationSyncedAt(
  summary: Record<string, unknown> | null | undefined,
): string | null {
  const value = summary?.relay_registration_synced_at
  return typeof value === 'string' && value.trim() ? value : null
}

export function relayRegistrationSyncError(
  summary: Record<string, unknown> | null | undefined,
): string | null {
  const value = summary?.relay_registration_sync_error
  return typeof value === 'string' && value.trim() ? value : null
}

export function relayRegistrationSyncFailedAt(
  summary: Record<string, unknown> | null | undefined,
): string | null {
  const value = summary?.relay_registration_sync_failed_at
  return typeof value === 'string' && value.trim() ? value : null
}

export function parseRelayRegisteredAccounts(
  summary: Record<string, unknown> | null | undefined,
): number | null {
  const value = summary?.relay_registered_accounts
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }
  return null
}

export function hasRelayRegistrationSync(
  summary: Record<string, unknown> | null | undefined,
): boolean {
  if (!summary || relayRegistrationSyncedAt(summary) === null) {
    return false
  }
  return Object.prototype.hasOwnProperty.call(summary, 'relay_registered_accounts')
}

export function syncRelayRegistration(
  jobId: string,
  credentials: RelayRegistrationCredentials,
) {
  return apiPost<RelayRegistrationSyncResponse>(
    `/api/v1/deployment-jobs/${jobId}/relay/registration/sync`,
    credentials,
  )
}

export function setRelayRegistration(
  jobId: string,
  enabled: boolean,
  credentials: RelayRegistrationCredentials,
) {
  return apiPost<RelayRegistrationSyncResponse>(
    `/api/v1/deployment-jobs/${jobId}/relay/registration`,
    { enabled, ...credentials },
  )
}