import type { LiveDnsRecord } from '@/lib/cloudflare-dns-api'

export function cloudflareDnsRecordsQueryKey(domainId: string) {
  return ['cloudflare-dns-records', domainId] as const
}

export function sortLiveDnsRecords(records: LiveDnsRecord[]): LiveDnsRecord[] {
  return [...records].sort((left, right) => {
    const typeOrder = left.record_type.localeCompare(right.record_type)
    if (typeOrder !== 0) {
      return typeOrder
    }
    return left.name.localeCompare(right.name)
  })
}

export function upsertLiveDnsRecordInList(
  records: LiveDnsRecord[],
  record: LiveDnsRecord,
): LiveDnsRecord[] {
  const index = records.findIndex((entry) => entry.id === record.id)
  if (index === -1) {
    return sortLiveDnsRecords([...records, record])
  }

  const next = [...records]
  next[index] = record
  return sortLiveDnsRecords(next)
}

export function removeLiveDnsRecordFromList(
  records: LiveDnsRecord[],
  recordId: string,
): LiveDnsRecord[] {
  return records.filter((entry) => entry.id !== recordId)
}

export function mergeLiveDnsRecordLists(
  cached: LiveDnsRecord[],
  fetched: LiveDnsRecord[],
): LiveDnsRecord[] {
  const byId = new Map(fetched.map((record) => [record.id, record]))

  for (const record of cached) {
    if (!byId.has(record.id)) {
      byId.set(record.id, record)
    }
  }

  return sortLiveDnsRecords([...byId.values()])
}