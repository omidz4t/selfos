import { describe, expect, it } from 'vitest'

import type { LiveDnsRecord } from '@/lib/cloudflare-dns-api'
import {
  mergeLiveDnsRecordLists,
  removeLiveDnsRecordFromList,
  upsertLiveDnsRecordInList,
} from '@/lib/cloudflare-dns-cache'

function record(
  id: string,
  type: string,
  name: string,
): LiveDnsRecord {
  return {
    id,
    record_type: type,
    name,
    host: '@',
    content: '1.1.1.1',
    ttl: 1,
    proxied: false,
  }
}

describe('cloudflare-dns-cache', () => {
  it('appends a created record without dropping existing rows', () => {
    const existing = [record('a', 'A', 'a.example.com')]
    const created = record('b', 'TXT', 'b.example.com')

    const next = upsertLiveDnsRecordInList(existing, created)

    expect(next).toHaveLength(2)
    expect(next.map((entry) => entry.id)).toEqual(['a', 'b'])
  })

  it('replaces an updated record in place', () => {
    const existing = [record('a', 'A', 'a.example.com')]
    const updated = { ...existing[0], content: '2.2.2.2' }

    const next = upsertLiveDnsRecordInList(existing, updated)

    expect(next).toHaveLength(1)
    expect(next[0]?.content).toBe('2.2.2.2')
  })

  it('removes deleted records from cache', () => {
    const existing = [
      record('a', 'A', 'a.example.com'),
      record('b', 'TXT', 'b.example.com'),
    ]

    const next = removeLiveDnsRecordFromList(existing, 'a')

    expect(next.map((entry) => entry.id)).toEqual(['b'])
  })

  it('keeps freshly cached records when a stale refetch omits them', () => {
    const cached = [
      record('a', 'A', 'a.example.com'),
      record('new', 'TXT', 'new.example.com'),
    ]
    const fetched = [record('a', 'A', 'a.example.com')]

    const next = mergeLiveDnsRecordLists(cached, fetched)

    expect(next.map((entry) => entry.id)).toEqual(['a', 'new'])
  })
})