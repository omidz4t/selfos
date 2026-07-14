import { apiGet, apiPost } from '@/lib/api'

export type InstancePreview = {
  hetzner_server_id: string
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

export type HetznerPreviewSummary = {
  instance_count: number
  servers_to_create: number
  servers_existing: number
  invoice_count: number
}

export type HetznerWizardPreview = {
  preview_id: string
  preview_kind: 'account' | 'servers'
  account_name?: string | null
  hetzner_account_id?: string | null
  hetzner_account_label?: string | null
  hetzner_email?: string | null
  instances: InstancePreview[]
  summary: HetznerPreviewSummary
}

export type HetznerWizardJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type HetznerWizardJobSummary = {
  hetzner_account_id?: string | null
  servers_created: number
  servers_updated: number
  servers_skipped: number
  invoices_created: number
  invoices_updated: number
  invoices_skipped: number
}

export type HetznerWizardJob = {
  id: string
  status: HetznerWizardJobStatus
  message?: string | null
  summary?: HetznerWizardJobSummary | null
  started_at: string
  finished_at?: string | null
}

export async function previewHetznerAccount(input: {
  account_name: string
  api_token: string
}): Promise<HetznerWizardPreview> {
  return apiPost<HetznerWizardPreview>(
    '/api/v1/hetzner-accounts/wizard/preview',
    input,
  )
}

export async function importHetznerAccount(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/hetzner-accounts/wizard/import',
    { preview_id: previewId },
  )
}

export async function previewHetznerServers(input: {
  hetzner_account_id?: string
  api_token?: string
}): Promise<HetznerWizardPreview> {
  return apiPost<HetznerWizardPreview>(
    '/api/v1/servers/wizard/hetzner/preview',
    input,
  )
}

export async function importHetznerServers(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/servers/wizard/hetzner/import',
    { preview_id: previewId },
  )
}

export async function fetchHetznerWizardJob(
  jobId: string,
): Promise<HetznerWizardJob> {
  return apiGet<HetznerWizardJob>(`/api/v1/hetzner-wizard-jobs/${jobId}`)
}

export async function syncHetznerAccount(
  accountId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    `/api/v1/hetzner-accounts/${accountId}/sync`,
    {},
  )
}