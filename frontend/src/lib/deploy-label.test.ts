import { describe, expect, it } from 'vitest'

import {
  isLinodeLabelTaken,
  suggestDeployLabelFromHost,
  suggestUniqueDeployLabel,
} from '@/lib/deploy-label'

describe('deploy-label', () => {
  it('detects taken labels case-insensitively', () => {
    expect(isLinodeLabelTaken('bedrud', ['Bedrud', 'madmail'])).toBe(true)
    expect(isLinodeLabelTaken('bedrud-2', ['bedrud', 'madmail'])).toBe(false)
  })

  it('suggests a numeric suffix when the base label is taken', () => {
    expect(suggestUniqueDeployLabel('bedrud', ['bedrud'])).toBe('bedrud-2')
    expect(suggestUniqueDeployLabel('bedrud', ['bedrud', 'bedrud-2'])).toBe(
      'bedrud-3',
    )
  })

  it('prefers dns host suffixes when available', () => {
    expect(
      suggestDeployLabelFromHost('bedrud', 'b2', ['bedrud', 'madmail']),
    ).toBe('bedrud-b2')
    expect(
      suggestDeployLabelFromHost('bedrud', 'b2', ['bedrud', 'bedrud-b2']),
    ).toBe('bedrud-2')
  })
})