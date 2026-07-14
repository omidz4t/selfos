import { apiGet, apiPost } from '@/lib/api'

export type OvhServerKind = 'vps' | 'dedicated'

export type ServerPreview = {
  ovh_server_id: string
  service_name: string
  kind: OvhServerKind
  label: string
  status: string
  region?: string | null
  server_type?: string | null
  ipv4?: string | null
  ipv6?: string | null
  os_name?: string | null
  cpu_cores?: number | null
  ram_gb?: number | null
  server_exists: boolean
  existing_server_id?: string | null
  will_create_server: boolean
}

export type OvhPreviewSummary = {
  server_count: number
  servers_to_create: number
  servers_existing: number
}

export type OvhWizardPreview = {
  preview_id: string
  preview_kind: 'account' | 'servers'
  account_name?: string | null
  ovh_account_id?: string | null
  ovh_account_label?: string | null
  ovh_nichandle?: string | null
  ovh_email?: string | null
  ovh_endpoint?: string | null
  consumer_key_expires_at?: string | null
  servers: ServerPreview[]
  summary: OvhPreviewSummary
}

export type OvhWizardJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type OvhWizardJobSummary = {
  ovh_account_id?: string | null
  servers_created: number
  servers_updated: number
  servers_skipped: number
}

export type OvhWizardJob = {
  id: string
  status: OvhWizardJobStatus
  message?: string | null
  summary?: OvhWizardJobSummary | null
  started_at: string
  finished_at?: string | null
}

export async function previewOvhAccount(input: {
  account_name: string
  application_key: string
  application_secret: string
  consumer_key: string
  endpoint?: string
  consumer_key_expires_at?: string
}): Promise<OvhWizardPreview> {
  return apiPost<OvhWizardPreview>('/api/v1/ovh-accounts/wizard/preview', input)
}

export async function importOvhAccount(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/ovh-accounts/wizard/import',
    { preview_id: previewId },
  )
}

export async function previewOvhServers(input: {
  ovh_account_id?: string
  application_key?: string
  application_secret?: string
  consumer_key?: string
  endpoint?: string
  consumer_key_expires_at?: string
}): Promise<OvhWizardPreview> {
  return apiPost<OvhWizardPreview>('/api/v1/servers/wizard/ovh/preview', input)
}

export async function importOvhServers(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/servers/wizard/ovh/import',
    { preview_id: previewId },
  )
}

export async function fetchOvhWizardJob(jobId: string): Promise<OvhWizardJob> {
  return apiGet<OvhWizardJob>(`/api/v1/ovh-wizard-jobs/${jobId}`)
}

export async function syncOvhAccount(
  accountId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    `/api/v1/ovh-accounts/${accountId}/sync`,
    {},
  )
}