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
  porkbun_account: number
  domains: number
  dns_records: number
  domain_activities: number
  domain_invoices: number
  project_domains: number
  project_dns_records: number
  tag_assignments: number
  total_rows: number
}

export type PorkbunAccountDeletePreview = {
  account_id: string
  account_label: string
  cascade: boolean
  items: DeletePreviewItem[]
  summary: DeletePreviewSummary
}

export async function fetchPorkbunAccountDeletePreview(
  accountId: string,
  cascade: boolean,
): Promise<PorkbunAccountDeletePreview> {
  const params = new URLSearchParams({ cascade: cascade ? 'true' : 'false' })
  return apiGet<PorkbunAccountDeletePreview>(
    `/api/v1/porkbun-accounts/${accountId}/delete-preview?${params}`,
  )
}

export async function deletePorkbunAccountWithOptions(
  accountId: string,
  cascade: boolean,
): Promise<{ deleted: boolean; preview: PorkbunAccountDeletePreview }> {
  return apiPost<{ deleted: boolean; preview: PorkbunAccountDeletePreview }>(
    `/api/v1/porkbun-accounts/${accountId}/delete-with-options`,
    { cascade },
  )
}