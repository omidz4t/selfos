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
  hetzner_account: number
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

export type HetznerAccountDeletePreview = {
  account_id: string
  account_label: string
  cascade: boolean
  items: DeletePreviewItem[]
  summary: DeletePreviewSummary
}

export async function fetchHetznerAccountDeletePreview(
  accountId: string,
  cascade: boolean,
): Promise<HetznerAccountDeletePreview> {
  const params = new URLSearchParams({ cascade: cascade ? 'true' : 'false' })
  return apiGet<HetznerAccountDeletePreview>(
    `/api/v1/hetzner-accounts/${accountId}/delete-preview?${params}`,
  )
}

export async function deleteHetznerAccountWithOptions(
  accountId: string,
  cascade: boolean,
): Promise<{ deleted: boolean; preview: HetznerAccountDeletePreview }> {
  return apiPost<{ deleted: boolean; preview: HetznerAccountDeletePreview }>(
    `/api/v1/hetzner-accounts/${accountId}/delete-with-options`,
    { cascade },
  )
}