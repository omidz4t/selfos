import { apiGet, apiPost } from '@/lib/api'

export type DnsRecordPreview = {
  porkbun_record_id: string
  record_type: string
  host: string
  full_hostname: string
  value: string
  ttl: number
  priority?: number | null
}

export type DomainPreview = {
  name: string
  status: string
  dns_fetch_error?: string | null
  fetched_dns_count: number
  fetched_dns_records: DnsRecordPreview[]
  domain_exists: boolean
  existing_domain_id?: string | null
  will_create_domain: boolean
  dns_to_create: DnsRecordPreview[]
  dns_existing_count: number
  purchase_date?: string | null
  expiry_date?: string | null
  auto_renew?: boolean | null
  whois_privacy?: boolean | null
  api_access: boolean
  nameservers?: string[]
  uses_cloudflare_dns?: boolean
  existing_cloudflare_account_id?: string | null
  existing_cloudflare_zone_id?: string | null
}

export type PreviewSummary = {
  domain_count: number
  domains_to_create: number
  domains_existing: number
  dns_fetched: number
  dns_to_create: number
  dns_existing: number
  domains_with_dns_errors: number
  domains_without_api_access: number
  domains_cloudflare_ns?: number
  domains_with_cloudflare_account?: number
}

export type WizardPreview = {
  preview_id: string
  account_name: string
  domains: DomainPreview[]
  summary: PreviewSummary
}

export type PorkbunWizardJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type PorkbunWizardJobSummary = {
  porkbun_account_id: string
  domains_created: number
  domains_updated: number
  domains_skipped: number
  dns_created: number
  dns_skipped: number
  domains_with_dns_errors: number
  domains_cloudflare_ns?: number
  cloudflare_accounts_linked?: number
  invoices_created: number
  invoices_updated: number
  renewal_prices_fetched: number
  renewal_price_errors: number
  balance_display?: string | null
}

export type PorkbunWizardJob = {
  id: string
  status: PorkbunWizardJobStatus
  message?: string | null
  summary?: PorkbunWizardJobSummary | null
  started_at: string
  finished_at?: string | null
}

export async function previewPorkbunAccount(input: {
  account_name: string
  api_key: string
  secret_api_key: string
}): Promise<WizardPreview> {
  return apiPost<WizardPreview>(
    '/api/v1/porkbun-accounts/wizard/preview',
    input,
  )
}

export async function importPorkbunAccount(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/porkbun-accounts/wizard/import',
    { preview_id: previewId },
  )
}

export async function fetchPorkbunWizardJob(
  jobId: string,
): Promise<PorkbunWizardJob> {
  return apiGet<PorkbunWizardJob>(`/api/v1/porkbun-wizard-jobs/${jobId}`)
}

export async function syncPorkbunAccount(
  accountId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    `/api/v1/porkbun-accounts/${accountId}/sync`,
    {},
  )
}