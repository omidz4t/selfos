import { apiGet, apiPost } from '@/lib/api'

export type ServerPreview = {
  arvan_server_id: string
  server_id: string
  region: string
  label: string
  status: string
  server_type?: string | null
  ipv4?: string | null
  ipv6?: string | null
  os_name?: string | null
  cpu_cores?: number | null
  ram_mb?: number | null
  server_exists: boolean
  existing_server_id?: string | null
  will_create_server: boolean
}

export type ArvanPreviewSummary = {
  server_count: number
  servers_to_create: number
  servers_existing: number
}

export type ArvanWizardPreview = {
  preview_id: string
  preview_kind: 'account' | 'servers'
  account_name?: string | null
  arvan_account_id?: string | null
  arvan_account_label?: string | null
  arvan_email?: string | null
  servers: ServerPreview[]
  summary: ArvanPreviewSummary
}

export type ArvanWizardJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type ArvanWizardJobSummary = {
  arvan_account_id?: string | null
  servers_created: number
  servers_updated: number
  servers_skipped: number
  domains_created: number
  domains_updated: number
  cdn_domain_count?: number | null
  monthly_estimate_display?: string | null
}

export type ArvanWizardJob = {
  id: string
  status: ArvanWizardJobStatus
  message?: string | null
  summary?: ArvanWizardJobSummary | null
  started_at: string
  finished_at?: string | null
}

export type ArvanAccountStats = {
  account_id: string
  account_email: string
  account_name?: string | null
  server_count: number
  linked_domain_count?: number
  instances_used?: number | null
  cores_used?: number | null
  ram_used_mb?: number | null
  cdn_domain_count?: number | null
  account_balance_rials?: number | null
  account_balance_display?: string | null
  monthly_estimate_rials?: number | null
  monthly_estimate_display?: string | null
  balance_synced_at?: string | null
  billing_synced_at?: string | null
  regions: string[]
}

export async function previewArvanAccount(input: {
  account_name: string
  account_email: string
  api_key: string
}): Promise<ArvanWizardPreview> {
  return apiPost<ArvanWizardPreview>('/api/v1/arvan-accounts/wizard/preview', input)
}

export async function importArvanAccount(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/arvan-accounts/wizard/import',
    { preview_id: previewId },
  )
}

export async function previewArvanServers(input: {
  arvan_account_id?: string
  api_key?: string
}): Promise<ArvanWizardPreview> {
  return apiPost<ArvanWizardPreview>('/api/v1/servers/wizard/arvan/preview', input)
}

export async function importArvanServers(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/servers/wizard/arvan/import',
    { preview_id: previewId },
  )
}

export async function syncArvanAccount(
  accountId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    `/api/v1/arvan-accounts/${accountId}/sync`,
    {},
  )
}

export async function fetchArvanWizardJob(jobId: string): Promise<ArvanWizardJob> {
  return apiGet<ArvanWizardJob>(`/api/v1/arvan-wizard-jobs/${jobId}`)
}

export async function fetchArvanAccountStats(
  accountId: string,
): Promise<ArvanAccountStats> {
  return apiGet<ArvanAccountStats>(`/api/v1/arvan-accounts/${accountId}/stats`)
}