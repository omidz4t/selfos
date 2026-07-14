import { describe, expect, it } from 'vitest'

import {
  pickPreferredDebianImage,
  pickPreferredLinodeImage,
  pickPreferredRelayDebianImage,
} from '@/lib/linode-image-defaults'
import type { LinodeImage } from '@/lib/linode-create-api'

function image(id: string, label: string, deprecated = false): LinodeImage {
  return {
    id,
    label,
    deprecated,
    vendor: 'Debian',
    created: '2026-01-01',
    type: 'manual',
    is_public: true,
    size: 1024,
    description: label,
  }
}

describe('linode-image-defaults', () => {
  it('prefers Debian 13 over other images', () => {
    const images = [
      image('linode/ubuntu24.04', 'Ubuntu 24.04'),
      image('linode/debian12', 'Debian 12'),
      image('linode/debian13', 'Debian 13'),
    ]

    expect(pickPreferredLinodeImage(images)?.id).toBe('linode/debian13')
    expect(pickPreferredDebianImage(images)?.id).toBe('linode/debian13')
  })

  it('falls back to Debian 12 when Debian 13 is missing', () => {
    const images = [
      image('linode/ubuntu24.04', 'Ubuntu 24.04'),
      image('linode/debian12', 'Debian 12'),
    ]

    expect(pickPreferredDebianImage(images)?.id).toBe('linode/debian12')
  })

  it('relay deploy prefers Debian 12 even when Debian 13 is available', () => {
    const images = [
      image('linode/debian13', 'Debian 13'),
      image('linode/debian12', 'Debian 12'),
    ]

    expect(pickPreferredRelayDebianImage(images)?.id).toBe('linode/debian12')
  })

  it('skips deprecated Debian 13 and picks active Debian 12', () => {
    const images = [
      image('linode/debian13', 'Debian 13', true),
      image('linode/debian12', 'Debian 12'),
    ]

    expect(pickPreferredDebianImage(images)?.id).toBe('linode/debian12')
  })
})