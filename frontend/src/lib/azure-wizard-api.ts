import { apiGet, apiPost } from '@/lib/api'

export const AZURE_OAUTH_MESSAGE_TYPE = 'selfos-azure-oauth'

export type ServerPreview = {
  azure_vm_id: string
  vm_name: string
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

export type AzurePreviewSummary = {
  server_count: number
  servers_to_create: number
  servers_existing: number
}

export type AzureWizardPreview = {
  preview_id: string
  preview_kind: 'account' | 'servers'
  account_name?: string | null
  azure_account_id?: string | null
  azure_account_label?: string | null
  azure_subscription_id?: string | null
  azure_subscription_name?: string | null
  azure_tenant_id?: string | null
  servers: ServerPreview[]
  summary: AzurePreviewSummary
}

export type AzureWizardJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type AzureWizardJobSummary = {
  azure_account_id?: string | null
  servers_created: number
  servers_updated: number
  servers_skipped: number
}

export type AzureWizardJob = {
  id: string
  status: AzureWizardJobStatus
  message?: string | null
  summary?: AzureWizardJobSummary | null
  started_at: string
  finished_at?: string | null
}

export async function previewAzureAccount(input: {
  account_name: string
  tenant_id: string
  client_id: string
  client_secret: string
  subscription_id: string
}): Promise<AzureWizardPreview> {
  return apiPost<AzureWizardPreview>(
    '/api/v1/azure-accounts/wizard/preview',
    input,
  )
}

export async function importAzureAccount(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/azure-accounts/wizard/import',
    { preview_id: previewId },
  )
}

export async function previewAzureServers(input: {
  azure_account_id?: string
  tenant_id?: string
  client_id?: string
  client_secret?: string
  subscription_id?: string
}): Promise<AzureWizardPreview> {
  return apiPost<AzureWizardPreview>(
    '/api/v1/servers/wizard/azure/preview',
    input,
  )
}

export async function importAzureServers(
  previewId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    '/api/v1/servers/wizard/azure/import',
    { preview_id: previewId },
  )
}

export async function fetchAzureWizardJob(
  jobId: string,
): Promise<AzureWizardJob> {
  return apiGet<AzureWizardJob>(`/api/v1/azure-wizard-jobs/${jobId}`)
}

export async function syncAzureAccount(
  accountId: string,
): Promise<{ job_id: string; status: string }> {
  return apiPost<{ job_id: string; status: string }>(
    `/api/v1/azure-accounts/${accountId}/sync`,
    {},
  )
}

export type AzureSubscriptionOption = {
  subscription_id: string
  display_name: string
  state?: string | null
}

export type AzureOAuthStatus = {
  enabled: boolean
}

export type AzureOAuthAuthorize = {
  authorize_url: string
  state: string
}

export type AzureOAuthExchangeResult = {
  oauth_session_id: string
  tenant_id: string
  subscriptions: AzureSubscriptionOption[]
}

export async function fetchAzureOAuthStatus(): Promise<AzureOAuthStatus> {
  return apiGet<AzureOAuthStatus>('/api/v1/azure-accounts/oauth/status')
}

export async function fetchAzureOAuthAuthorize(): Promise<AzureOAuthAuthorize> {
  return apiGet<AzureOAuthAuthorize>('/api/v1/azure-accounts/oauth/authorize')
}

export async function exchangeAzureOAuthCode(input: {
  code: string
  state: string
  tenant_id?: string
}): Promise<AzureOAuthExchangeResult> {
  return apiPost<AzureOAuthExchangeResult>(
    '/api/v1/azure-accounts/oauth/exchange',
    input,
  )
}

export async function previewAzureAccountOAuth(input: {
  oauth_session_id: string
  account_name: string
  subscription_id: string
}): Promise<AzureWizardPreview> {
  return apiPost<AzureWizardPreview>(
    '/api/v1/azure-accounts/wizard/preview-oauth',
    input,
  )
}