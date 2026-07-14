import { apiPost } from '@/lib/api'

export type MadmailStats = {
  version?: string | null
  registered_users?: number | null
  imap_connections?: number | null
  imap_unique_ips?: number | null
  turn_relays?: number | null
  shadowsocks_connections?: number | null
  shadowsocks_unique_ips?: number | null
  sent_messages?: number | null
  received_messages?: number | null
  outbound_messages?: number | null
  uptime?: string | null
  disk_percent_used?: number | null
  disk_used_bytes?: number | null
  disk_total_bytes?: number | null
  disk_available_bytes?: number | null
  registration_tokens?: number | null
  email_server_connection_ips?: number | null
  email_server_domain_servers?: number | null
  email_server_ip_servers?: number | null
  push_mode?: string | null
  push_enabled?: boolean | null
}

export type MadmailAdminInfo = {
  admin_web_enabled?: string | null
  admin_web_path?: string | null
  admin_api_url?: string | null
  admin_token?: string | null
}

export type MadmailSyncResponse = {
  stats: MadmailStats
  admin: MadmailAdminInfo
  synced_at: string
}

export function parseMadmailStats(
  summary: Record<string, unknown> | null | undefined,
): MadmailStats | null {
  const stats = summary?.madmail_stats
  if (!stats || typeof stats !== 'object') {
    return null
  }
  return stats as MadmailStats
}

export function parseMadmailAdmin(
  summary: Record<string, unknown> | null | undefined,
): MadmailAdminInfo | null {
  const admin = summary?.madmail_admin
  if (!admin || typeof admin !== 'object') {
    return null
  }
  return admin as MadmailAdminInfo
}

export const MADMAIL_ADMIN_PORTAL_ORIGIN = 'https://admin.madmail.chat'

/** Madmail admin portal routes (admin.madmail.chat SPA). */
export type MadmailAdminPortalPath =
  | '/'
  | '/services'
  | '/proxy'
  | '/ports'
  | '/accounts'
  | '/federation'
  | '/notice'

/** Same payload as `madmail admin-token` → “Or open: https://admin.madmail.chat/#…” */
export function madmailAdminConnectHash(
  admin: MadmailAdminInfo | null | undefined,
): string | null {
  const token = admin?.admin_token?.trim()
  const apiUrl = admin?.admin_api_url?.trim()
  if (!token || !apiUrl) {
    return null
  }
  const payload = JSON.stringify({ t: token, u: apiUrl })
  if (typeof btoa !== 'function') {
    return null
  }
  return btoa(payload).replace(/=+$/, '')
}

/** Opens a Madmail Admin portal tab with API URL + token pre-filled. */
export function madmailAdminPortalUrl(
  admin: MadmailAdminInfo | null | undefined,
  path: MadmailAdminPortalPath = '/',
): string | null {
  const hash = madmailAdminConnectHash(admin)
  if (!hash) {
    return null
  }
  const suffix = path === '/' ? '/' : path
  return `${MADMAIL_ADMIN_PORTAL_ORIGIN}${suffix}#${hash}`
}

/** Opens Madmail Admin overview (admin.madmail.chat) with credentials pre-filled. */
export function madmailAdminDashboardUrl(
  admin: MadmailAdminInfo | null | undefined,
): string | null {
  return madmailAdminPortalUrl(admin, '/')
}

/** Opens the Madmail Admin Services tab (TURN, registration, admin paths, …). */
export function madmailAdminServicesUrl(
  admin: MadmailAdminInfo | null | undefined,
): string | null {
  return madmailAdminPortalUrl(admin, '/services')
}

export function madmailAdminWebUrl(
  serviceUrl: string | null | undefined,
  admin: MadmailAdminInfo | null | undefined,
): string | null {
  if (!serviceUrl?.trim()) {
    return null
  }
  const path = admin?.admin_web_path?.trim() || '/admin'
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  try {
    const url = new URL(serviceUrl)
    url.pathname = normalizedPath
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

export function madmailStatsSyncedAt(
  summary: Record<string, unknown> | null | undefined,
): string | null {
  const value = summary?.madmail_stats_synced_at
  return typeof value === 'string' && value.trim() ? value : null
}

export function madmailStatsSyncError(
  summary: Record<string, unknown> | null | undefined,
): string | null {
  const value = summary?.madmail_stats_sync_error
  return typeof value === 'string' && value.trim() ? value : null
}

export function madmailStatsSyncFailedAt(
  summary: Record<string, unknown> | null | undefined,
): string | null {
  const value = summary?.madmail_stats_sync_failed_at
  return typeof value === 'string' && value.trim() ? value : null
}

export function syncMadmailStats(
  jobId: string,
  credentials: {
    username?: string
    password?: string
    private_key?: string
  },
) {
  return apiPost<MadmailSyncResponse>(
    `/api/v1/deployment-jobs/${jobId}/madmail/sync`,
    credentials,
  )
}

export function formatBytes(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—'
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let size = value
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size.toLocaleString(undefined, {
    maximumFractionDigits: unit === 0 ? 0 : 1,
  })} ${units[unit]}`
}