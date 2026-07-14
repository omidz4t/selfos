import { describe, expect, it } from 'vitest'

// isDemoMode reads import.meta.env at call time — we only unit-test pure helpers
// that don't depend on the demo flag when unset.

import { resolveRequestUrl } from '@/lib/backend-config'

describe('resolveRequestUrl', () => {
  it('passes through absolute http URLs', () => {
    expect(resolveRequestUrl('http://example.com/api/v1/people')).toBe(
      'http://example.com/api/v1/people',
    )
  })

  it('keeps relative paths for proxy', () => {
    expect(resolveRequestUrl('/api/v1/people')).toBe('/api/v1/people')
  })
})
