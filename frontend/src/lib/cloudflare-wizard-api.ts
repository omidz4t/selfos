import { apiGet, apiPost } from '@/lib/api'

export type DnsRecordPreview = {
  cloudflare_record_id: string
  record_type: string
  host: string
  full_hostname: string
  value: string
  ttl: number
  priority?: number | null
  proxied: boolean
}

export type ZonePreview = {
  zone_id: string
  name: string
  status: string
  source?: 'zone' | 'registrar' | string
  dns_fetch_error?: string | null
  fetched_dns_count: number
  fetched_dns_records: DnsRecordPreview[]
  domain_exists: boolean
  existing_domain_id?: string | null
  will_create_domain: boolean
  dns_to_create: DnsRecordPreview[]
  dns_existing_count: number
  registrar_purchase_date?: string | null
  registrar_expiry_date?: string | null
  registrar_auto_renew?: boolean | null
}

export type PreviewSummary = {
  zone_count: number
  registrar_domain_count: number
  registrar_only_count: number
  domains_to_create: number
  domains_existing: number
  dns_fetched: number
  dns_to_create: number
  dns_existing: number
  zones_with_dns_errors: number
  registrar_fetch_error?: string | null
}

export type WizardPreview = {
  preview_id: string
  account_name: string
  cloudflare_account_id?: string | null
  cloudflare_account_label?: string | null
  dns_auth_hint?: string | null
  registrar_auth_hint?: string | null
  zones: ZonePreview[]
  summary: PreviewSummary
}

export type CloudflareWizardJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type CloudflareWizardJobSummary = {
  cloudflare_account_id: string
  domains_created: number
  domains_updated: number
  domains_skipped: number
  dns_created: number
  dns_skipped: number
  zones_with_dns_errors: number
  invoices_created: number
}

export type CloudflareWizardJob = {
  id: string
  status: CloudflareWizardJobStatus
  message?: string | null
  summary?: CloudflareWizardJobSummary | null
  started_at: string
  finished_at?: string | null
}

export async function previewCloudflareAccount(input: {
  account_name: string
  api_token?: string
  cloudflare_email?: string
  global_api_key?: string
}): Promise<WizardPreview> {
  return apiPost<WizardPreview>(
    '/api/v1/cloudflare-accounts/wizard/preview',
    input,
  )
}

export async function importCloudflareAccount(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/cloudflare-accounts/wizard/import',
    { preview_id: previewId },
  )
}

export async function fetchCloudflareWizardJob(
  jobId: string,
): Promise<CloudflareWizardJob> {
  return apiGet<CloudflareWizardJob>(`/api/v1/cloudflare-wizard-jobs/${jobId}`)
}

export async function syncCloudflareAccount(
  accountId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    `/api/v1/cloudflare-accounts/${accountId}/sync`,
    {},
  )
}