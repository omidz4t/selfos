import { apiGet, apiPost } from '@/lib/api'

export type InstancePreview = {
  linode_instance_id: string
  label: string
  status: string
  region: string
  instance_type: string
  ipv4?: string | null
  ipv6?: string | null
  os_name?: string | null
  os_version?: string | null
  cpu_cores?: number | null
  ram_gb?: number | null
  storage_gb?: number | null
  bandwidth_gb?: number | null
  created: string
  tags: string[]
  server_exists: boolean
  existing_server_id?: string | null
  will_create_server: boolean
}

export type LinodePreviewSummary = {
  instance_count: number
  servers_to_create: number
  servers_existing: number
  invoice_count: number
}

export type LinodeWizardPreview = {
  preview_id: string
  preview_kind: 'account' | 'servers'
  account_name?: string | null
  linode_account_id?: string | null
  linode_account_label?: string | null
  linode_user_id?: string | null
  linode_username?: string | null
  linode_email?: string | null
  instances: InstancePreview[]
  summary: LinodePreviewSummary
}

export type LinodeWizardJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type LinodeWizardJobSummary = {
  linode_account_id?: string | null
  servers_created: number
  servers_updated: number
  servers_skipped: number
  invoices_created: number
  invoices_updated: number
  invoices_skipped: number
}

export type LinodeWizardJob = {
  id: string
  status: LinodeWizardJobStatus
  message?: string | null
  summary?: LinodeWizardJobSummary | null
  started_at: string
  finished_at?: string | null
}

export async function previewLinodeAccount(input: {
  account_name: string
  api_token: string
}): Promise<LinodeWizardPreview> {
  return apiPost<LinodeWizardPreview>(
    '/api/v1/linode-accounts/wizard/preview',
    input,
  )
}

export async function importLinodeAccount(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/linode-accounts/wizard/import',
    { preview_id: previewId },
  )
}

export async function previewLinodeServers(input: {
  linode_account_id?: string
  api_token?: string
}): Promise<LinodeWizardPreview> {
  return apiPost<LinodeWizardPreview>(
    '/api/v1/servers/wizard/linode/preview',
    input,
  )
}

export async function importLinodeServers(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/servers/wizard/linode/import',
    { preview_id: previewId },
  )
}

export async function fetchLinodeWizardJob(
  jobId: string,
): Promise<LinodeWizardJob> {
  return apiGet<LinodeWizardJob>(`/api/v1/linode-wizard-jobs/${jobId}`)
}

export async function syncLinodeAccount(
  accountId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    `/api/v1/linode-accounts/${accountId}/sync`,
    {},
  )
}