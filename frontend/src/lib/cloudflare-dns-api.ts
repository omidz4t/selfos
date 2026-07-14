import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api'

export type DnsManagerDomain = {
  id: string
  name: string
  status: string
  cloudflare_zone_id: string
  cloudflare_account_id: string
  account_email?: string | null
}

export type LiveDnsRecord = {
  id: string
  record_type: string
  name: string
  host: string
  content: string
  ttl: number
  proxied: boolean
  priority?: number | null
  server_id?: string | null
  server_name?: string | null
}

export type UpsertDnsRecordInput = {
  record_type: string
  host: string
  content: string
  ttl: number
  proxied?: boolean
  priority?: number | null
  server_id?: string
}

export type CreateLiveDnsRecordResult = LiveDnsRecord & {
  selfos_record_id?: string | null
}

export function fetchDnsManagerDomains() {
  return apiGet<DnsManagerDomain[]>('/api/v1/cloudflare-dns/domains')
}

export function fetchLiveDnsRecords(domainId: string) {
  return apiGet<LiveDnsRecord[]>(
    `/api/v1/cloudflare-dns/domains/${domainId}/records`,
  )
}

export function createLiveDnsRecord(
  domainId: string,
  input: UpsertDnsRecordInput,
) {
  return apiPost<CreateLiveDnsRecordResult>(
    `/api/v1/cloudflare-dns/domains/${domainId}/records`,
    input,
  )
}

export function updateLiveDnsRecord(
  domainId: string,
  recordId: string,
  input: UpsertDnsRecordInput,
) {
  return apiPatch<LiveDnsRecord>(
    `/api/v1/cloudflare-dns/domains/${domainId}/records/${recordId}`,
    input,
  )
}

export function deleteLiveDnsRecord(domainId: string, recordId: string) {
  return apiDelete<{ deleted: boolean }>(
    `/api/v1/cloudflare-dns/domains/${domainId}/records/${recordId}`,
  )
}