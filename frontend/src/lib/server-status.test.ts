import { describe, expect, it } from 'vitest'

import {
  isServerProvisioning,
  isServerUnavailable,
  normalizeServerStatus,
  serverStatusLabel,
  serverStatusVariant,
} from './server-status'

describe('server-status', () => {
  it('normalizes legacy values', () => {
    expect(normalizeServerStatus('offline')).toBe('shutdown')
    expect(normalizeServerStatus('suspended')).toBe('inactive')
    expect(normalizeServerStatus('booting')).toBe('provisioning')
  })

  it('labels canonical statuses', () => {
    expect(serverStatusLabel('active')).toBe('Active')
    expect(serverStatusLabel('shutdown')).toBe('Shutdown')
  })

  it('maps variants for unavailable servers', () => {
    expect(serverStatusVariant('deleted')).toBe('destructive')
    expect(isServerUnavailable('deleted')).toBe(true)
    expect(isServerUnavailable('active')).toBe(false)
  })

  it('detects provisioning lifecycle', () => {
    expect(isServerProvisioning('provisioning')).toBe(true)
    expect(isServerProvisioning('booting')).toBe(true)
    expect(isServerProvisioning('active')).toBe(false)
  })
})