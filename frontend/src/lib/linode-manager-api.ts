import { apiGet, apiPost } from '@/lib/api'
import type {
  DeleteServerDnsRecordsResponse,
  DeleteServerDomainsResponse,
  ServerDnsDeleteCandidate,
  ServerDomainDeleteCandidate,
} from '@/lib/server-delete-dns-api'

export type LinodeManagerAccount = {
  id: string
  account_email: string
  account_username?: string | null
  is_active: boolean
  linked_server_count: number
}

export type LiveLinodeInstance = {
  id: string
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
  server_id?: string | null
  server_name?: string | null
}

export function fetchLinodeManagerAccounts() {
  return apiGet<LinodeManagerAccount[]>('/api/v1/linode-manager/accounts')
}

export function fetchLiveLinodeInstances(accountId: string) {
  return apiGet<LiveLinodeInstance[]>(
    `/api/v1/linode-manager/accounts/${accountId}/instances`,
  )
}

export type LinodeInstanceStatsPoint = {
  timestamp: number
  cpu?: number | null
  net_in?: number | null
  net_out?: number | null
  disk_io?: number | null
}

export type LinodeInstanceStatsSeries = {
  title?: string | null
  points: LinodeInstanceStatsPoint[]
}

export type LinodeInstanceTransferSummary = {
  used_bytes: number
  quota_bytes: number
  used_gb: number
  quota_gb: number
  used_percent?: number | null
}

export function fetchLinodeInstanceStats(accountId: string, instanceId: string) {
  return apiGet<LinodeInstanceStatsSeries>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/stats`,
  )
}

export function fetchLinodeInstanceTransfer(accountId: string, instanceId: string) {
  return apiGet<LinodeInstanceTransferSummary>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/transfer`,
  )
}

export type LinodeInstanceBootResponse = {
  instance_id: string
  status: string
  server_id?: string | null
  server_status?: string | null
}

export function bootLinodeInstance(accountId: string, instanceId: string) {
  return apiPost<LinodeInstanceBootResponse>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/boot`,
    {},
  )
}

export type LinodeInstanceDeleteAction = 'removed' | 'marked_deleted'

export type LinodeInstanceDeleteResponse = {
  instance_id: string
  removed: boolean
  still_deleting: boolean
  server_id?: string | null
  server_action?: LinodeInstanceDeleteAction | null
  server_status?: string | null
}

export function deleteLinodeManagerInstance(
  accountId: string,
  instanceId: string,
) {
  return apiPost<LinodeInstanceDeleteResponse>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/delete`,
    {},
  )
}

function instanceDnsQuery(ipv4?: string | null) {
  const trimmed = ipv4?.trim()
  return trimmed ? `?ipv4=${encodeURIComponent(trimmed)}` : ''
}

export function fetchLinodeManagerInstanceDnsPreview(
  accountId: string,
  instanceId: string,
  ipv4?: string | null,
) {
  return apiGet<ServerDnsDeleteCandidate[]>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/delete-dns-preview${instanceDnsQuery(ipv4)}`,
  )
}

export function deleteLinodeManagerInstanceDnsRecords(
  accountId: string,
  instanceId: string,
  dnsRecordIds: string[],
  ipv4?: string | null,
) {
  return apiPost<DeleteServerDnsRecordsResponse>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/delete-dns-records${instanceDnsQuery(ipv4)}`,
    { dns_record_ids: dnsRecordIds },
  )
}

export function fetchLinodeManagerInstanceDomainPreview(
  accountId: string,
  instanceId: string,
  ipv4?: string | null,
) {
  return apiGet<ServerDomainDeleteCandidate[]>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/delete-domain-preview${instanceDnsQuery(ipv4)}`,
  )
}

export function deleteLinodeManagerInstanceDomains(
  accountId: string,
  instanceId: string,
  domainIds: string[],
  ipv4?: string | null,
) {
  return apiPost<DeleteServerDomainsResponse>(
    `/api/v1/linode-manager/accounts/${accountId}/instances/${instanceId}/delete-domains${instanceDnsQuery(ipv4)}`,
    { domain_ids: domainIds },
  )
}