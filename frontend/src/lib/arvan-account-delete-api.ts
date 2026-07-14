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
  arvan_account: number
  servers: number
  server_access: number
  server_services: number
  server_service_accounts: number
  server_systemd_units: number
  server_invoices: number
  server_activities: number
  server_projects: number
  dns_records: number
  tag_assignments: number
  total_rows: number
}

export type ArvanAccountDeletePreview = {
  account_id: string
  account_label: string
  cascade: boolean
  items: DeletePreviewItem[]
  summary: DeletePreviewSummary
}

export async function fetchArvanAccountDeletePreview(
  accountId: string,
  cascade: boolean,
): Promise<ArvanAccountDeletePreview> {
  const params = new URLSearchParams({ cascade: cascade ? 'true' : 'false' })
  return apiGet<ArvanAccountDeletePreview>(
    `/api/v1/arvan-accounts/${accountId}/delete-preview?${params}`,
  )
}

export async function deleteArvanAccountWithOptions(
  accountId: string,
  cascade: boolean,
): Promise<{ deleted: boolean; preview: ArvanAccountDeletePreview }> {
  return apiPost<{ deleted: boolean; preview: ArvanAccountDeletePreview }>(
    `/api/v1/arvan-accounts/${accountId}/delete-with-options`,
    { cascade },
  )
}