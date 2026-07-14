import { describe, expect, it } from 'vitest'

import {
  cloudflareDomainProvenance,
  summarizeCloudflareDomains,
} from '@/lib/cloudflare-domain-provenance'

describe('cloudflareDomainProvenance', () => {
  it('detects registrar purchases', () => {
    const provenance = cloudflareDomainProvenance({
      registrar: 'Cloudflare',
      notes: 'Imported from Cloudflare Registrar',
      purchase_date: '2024-01-15',
      expiry_date: '2025-01-15',
      created_at: '2024-01-15T10:00:00Z',
      updated_at: '2024-01-15T10:00:00Z',
    })

    expect(provenance.purchased).toBe(true)
    expect(provenance.zone).toBe(false)
    expect(provenance.updatedFromCloudflare).toBe(false)
  })

  it('detects synced zones and updates', () => {
    const provenance = cloudflareDomainProvenance({
      registrar: null,
      cloudflare_zone_id: 'zone-123',
      dns_provider: 'Cloudflare',
      created_at: '2024-01-15T10:00:00Z',
      updated_at: '2024-06-01T12:00:00Z',
    })

    expect(provenance.purchased).toBe(false)
    expect(provenance.zone).toBe(true)
    expect(provenance.updatedFromCloudflare).toBe(true)
  })
})

describe('summarizeCloudflareDomains', () => {
  it('counts purchased, zone, and updated domains', () => {
    const summary = summarizeCloudflareDomains([
      {
        registrar: 'Cloudflare',
        notes: 'Imported from Cloudflare Registrar',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      {
        cloudflare_zone_id: 'zone-1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-02-01T00:00:00Z',
      },
    ])

    expect(summary.purchased).toBe(1)
    expect(summary.zones).toBe(1)
    expect(summary.updated).toBe(1)
  })
})