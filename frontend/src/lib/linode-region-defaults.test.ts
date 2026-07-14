import { describe, expect, it } from 'vitest'

import {
  DEFAULT_LINODE_REGION_ID,
  pickPreferredLinodeRegion,
  SECONDARY_LINODE_REGION_ID,
} from '@/lib/linode-region-defaults'
import type { LinodeRegion } from '@/lib/linode-create-api'

function region(id: string, label?: string): LinodeRegion {
  return { id, label: label ?? id, country: 'DE', capabilities: [] }
}

describe('linode-region-defaults', () => {
  it('prefers us-east when available', () => {
    const regions = [
      region('ap-south', 'Singapore'),
      region(DEFAULT_LINODE_REGION_ID, 'Newark'),
      region(SECONDARY_LINODE_REGION_ID, 'Frankfurt, DE'),
    ]

    expect(pickPreferredLinodeRegion(regions)?.id).toBe(DEFAULT_LINODE_REGION_ID)
  })

  it('falls back to eu-central when us-east is unavailable', () => {
    const regions = [
      region(SECONDARY_LINODE_REGION_ID, 'Frankfurt, DE'),
      region('eu-west', 'London'),
    ]

    expect(pickPreferredLinodeRegion(regions)?.id).toBe(
      SECONDARY_LINODE_REGION_ID,
    )
  })

  it('falls back to Frankfurt label match', () => {
    const regions = [
      region('ap-south', 'Singapore'),
      region('de-fra-1', 'Frankfurt, DE'),
    ]

    expect(pickPreferredLinodeRegion(regions)?.id).toBe('de-fra-1')
  })

  it('returns first region when preferred regions are unavailable', () => {
    const regions = [region('ap-south', 'Singapore'), region('jp-tyo-3', 'Tokyo')]

    expect(pickPreferredLinodeRegion(regions)?.id).toBe('ap-south')
  })
})