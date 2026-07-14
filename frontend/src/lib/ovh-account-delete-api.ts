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
  ovh_account: number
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

export type OvhAccountDeletePreview = {
  account_id: string
  account_label: string
  cascade: boolean
  items: DeletePreviewItem[]
  summary: DeletePreviewSummary
}

export async function fetchOvhAccountDeletePreview(
  accountId: string,
  cascade: boolean,
): Promise<OvhAccountDeletePreview> {
  const params = new URLSearchParams({ cascade: cascade ? 'true' : 'false' })
  return apiGet<OvhAccountDeletePreview>(
    `/api/v1/ovh-accounts/${accountId}/delete-preview?${params}`,
  )
}

export async function deleteOvhAccountWithOptions(
  accountId: string,
  cascade: boolean,
): Promise<{ deleted: boolean; preview: OvhAccountDeletePreview }> {
  return apiPost<{ deleted: boolean; preview: OvhAccountDeletePreview }>(
    `/api/v1/ovh-accounts/${accountId}/delete-with-options`,
    { cascade },
  )
}