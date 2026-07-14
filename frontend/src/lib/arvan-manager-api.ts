import { apiGet } from '@/lib/api'

export type ArvanManagerAccount = {
  id: string
  account_email: string
  account_name?: string | null
  is_active: boolean
  linked_server_count: number
}

export type LiveArvanServer = {
  id: string
  label: string
  status: string
  region: string
  server_type?: string | null
  ipv4?: string | null
  ipv6?: string | null
  os_name?: string | null
  os_version?: string | null
  cpu_cores?: number | null
  ram_gb?: number | null
  server_id?: string | null
  server_name?: string | null
}

export function fetchArvanManagerAccounts() {
  return apiGet<ArvanManagerAccount[]>('/api/v1/arvan-manager/accounts')
}

export function fetchLiveArvanServers(accountId: string) {
  return apiGet<LiveArvanServer[]>(
    `/api/v1/arvan-manager/accounts/${accountId}/servers`,
  )
}