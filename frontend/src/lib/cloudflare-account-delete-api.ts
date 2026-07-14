import { apiGet, apiPost } from '@/lib/api'

export type DeletePreviewItem = {
  entity_type: string
  section_id?: string | null
  id: string
  label: string
  detail?: string | null
  action: 'delete' | 'unlink' | string
}

export type DeletePreviewSummary = {
  cloudflare_account: number
  domains: number
  dns_records: number
  domain_activities: number
  domain_invoices: number
  project_domains: number
  project_dns_records: number
  tag_assignments: number
  total_rows: number
}

export type CloudflareAccountDeletePreview = {
  account_id: string
  account_label: string
  cascade: boolean
  items: DeletePreviewItem[]
  summary: DeletePreviewSummary
}

export async function fetchCloudflareAccountDeletePreview(
  accountId: string,
  cascade: boolean,
): Promise<CloudflareAccountDeletePreview> {
  const params = new URLSearchParams({ cascade: cascade ? 'true' : 'false' })
  return apiGet<CloudflareAccountDeletePreview>(
    `/api/v1/cloudflare-accounts/${accountId}/delete-preview?${params}`,
  )
}

export async function deleteCloudflareAccountWithOptions(
  accountId: string,
  cascade: boolean,
): Promise<{ deleted: boolean; preview: CloudflareAccountDeletePreview }> {
  return apiPost<{ deleted: boolean; preview: CloudflareAccountDeletePreview }>(
    `/api/v1/cloudflare-accounts/${accountId}/delete-with-options`,
    { cascade },
  )
}