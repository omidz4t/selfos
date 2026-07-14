import { apiGet, apiPost } from '@/lib/api'

export type ServerDnsDeleteCandidate = {
  dns_record_id: string
  domain_id: string
  domain_name: string
  host: string
  record_type: string
  value: string
  full_hostname?: string | null
  cloudflare_managed: boolean
  cloudflare_record_id?: string | null
  can_delete_from_cloudflare: boolean
}

export type ServerDnsDeleteFailure = {
  dns_record_id: string
  message: string
}

export type DeleteServerDnsRecordsResponse = {
  deleted_count: number
  cloudflare_deleted_count: number
  failures: ServerDnsDeleteFailure[]
}

export function fetchServerDeleteDnsPreview(serverId: string) {
  return apiGet<ServerDnsDeleteCandidate[]>(
    `/api/v1/servers/${serverId}/delete-dns-preview`,
  )
}

export function deleteServerDnsRecords(
  serverId: string,
  dnsRecordIds: string[],
) {
  return apiPost<DeleteServerDnsRecordsResponse>(
    `/api/v1/servers/${serverId}/delete-dns-records`,
    { dns_record_ids: dnsRecordIds },
  )
}

export type ServerDomainDeleteCandidate = {
  domain_id: string
  domain_name: string
  cloudflare_managed: boolean
  cloudflare_zone_id?: string | null
  server_linked_record_count: number
  total_dns_record_count: number
}

export type ServerDomainDeleteFailure = {
  domain_id: string
  message: string
}

export type DeleteServerDomainsResponse = {
  deleted_count: number
  cloudflare_dns_deleted_count: number
  failures: ServerDomainDeleteFailure[]
}

export function fetchServerDeleteDomainPreview(serverId: string) {
  return apiGet<ServerDomainDeleteCandidate[]>(
    `/api/v1/servers/${serverId}/delete-domain-preview`,
  )
}

export function deleteServerDomains(serverId: string, domainIds: string[]) {
  return apiPost<DeleteServerDomainsResponse>(
    `/api/v1/servers/${serverId}/delete-domains`,
    { domain_ids: domainIds },
  )
}

export function formatDnsRecordLabel(candidate: ServerDnsDeleteCandidate): string {
  const host =
    candidate.host.trim() === '@' || !candidate.host.trim()
      ? candidate.domain_name
      : `${candidate.host}.${candidate.domain_name}`

  return `${candidate.record_type} ${host}`
}