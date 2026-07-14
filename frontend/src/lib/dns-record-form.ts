import type { LiveDnsRecord, UpsertDnsRecordInput } from '@/lib/cloudflare-dns-api'

export const DNS_RECORD_TYPES = [
  'A',
  'AAAA',
  'CNAME',
  'TXT',
  'MX',
  'NS',
  'SRV',
  'CAA',
  'PTR',
] as const

export type DnsRecordType = (typeof DNS_RECORD_TYPES)[number]

export const DNS_TTL_OPTIONS = [
  { value: 1, label: 'Auto' },
  { value: 60, label: '1 min' },
  { value: 300, label: '5 min' },
  { value: 600, label: '10 min' },
  { value: 1800, label: '30 min' },
  { value: 3600, label: '1 hr' },
  { value: 7200, label: '2 hr' },
  { value: 18000, label: '5 hr' },
  { value: 43200, label: '12 hr' },
  { value: 86400, label: '1 day' },
] as const

export function supportsProxied(recordType: string): boolean {
  const type = recordType.trim().toUpperCase()
  return type === 'A' || type === 'AAAA' || type === 'CNAME'
}

export function supportsPriority(recordType: string): boolean {
  const type = recordType.trim().toUpperCase()
  return type === 'MX' || type === 'SRV'
}

export function formatDnsTtl(ttl: number): string {
  if (ttl <= 1) {
    return 'Auto'
  }
  const match = DNS_TTL_OPTIONS.find((option) => option.value === ttl)
  if (match) {
    return match.label
  }
  if (ttl < 60) {
    return `${ttl}s`
  }
  if (ttl < 3600) {
    return `${Math.round(ttl / 60)} min`
  }
  if (ttl < 86400) {
    return `${Math.round(ttl / 3600)} hr`
  }
  return `${Math.round(ttl / 86400)} day`
}

export function formatDnsHost(host: string): string {
  const trimmed = host.trim()
  return trimmed === '' || trimmed === '@' ? '@' : trimmed
}

export function displayRecordName(host: string, zoneName: string): string {
  const formatted = formatDnsHost(host)
  if (formatted === '@') {
    return zoneName
  }
  return `${formatted}.${zoneName}`
}

export type DnsRecordFormState = {
  record_type: string
  host: string
  content: string
  ttl: number
  proxied: boolean
  priority: string
}

export function emptyRecordFormState(
  defaults?: Partial<DnsRecordFormState>,
): DnsRecordFormState {
  return {
    record_type: 'A',
    host: '@',
    content: '',
    ttl: 1,
    proxied: true,
    priority: '10',
    ...defaults,
  }
}

export function recordFormFromLive(record: LiveDnsRecord): DnsRecordFormState {
  return {
    record_type: record.record_type,
    host: formatDnsHost(record.host),
    content: record.content,
    ttl: record.ttl,
    proxied: record.proxied,
    priority: String(record.priority ?? 10),
  }
}

export function recordFormToInput(state: DnsRecordFormState): UpsertDnsRecordInput {
  const recordType = state.record_type.trim().toUpperCase()
  const input: UpsertDnsRecordInput = {
    record_type: recordType,
    host: formatDnsHost(state.host),
    content: state.content.trim(),
    ttl: state.ttl,
  }

  if (supportsProxied(recordType)) {
    input.proxied = state.proxied
  }

  if (supportsPriority(recordType)) {
    const priority = Number.parseInt(state.priority, 10)
    if (!Number.isNaN(priority)) {
      input.priority = priority
    }
  }

  return input
}