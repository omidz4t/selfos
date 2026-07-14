import { describe, expect, it } from 'vitest'

import { entityIdFrom, isEntityId, parseEntityId } from '@/lib/entity-id'

describe('entity-id', () => {
  const validId = 'srv_000000006a987x12oaac'

  it('accepts valid Sonyflake public ids', () => {
    expect(isEntityId(validId)).toBe(true)
    expect(isEntityId(`  ${validId}  `)).toBe(true)
  })

  it('rejects legacy numeric and malformed ids', () => {
    expect(isEntityId('42')).toBe(false)
    expect(isEntityId('SRV_000000006a987x12oaac')).toBe(false)
    expect(isEntityId('srv_short')).toBe(false)
    expect(isEntityId('')).toBe(false)
  })

  it('parseEntityId returns trimmed valid ids only', () => {
    expect(parseEntityId(` ${validId} `)).toBe(validId)
    expect(parseEntityId('999')).toBeNull()
  })

  it('entityIdFrom coerces unknown values safely', () => {
    expect(entityIdFrom(validId)).toBe(validId)
    expect(entityIdFrom(42)).toBeNull()
    expect(entityIdFrom(null)).toBeNull()
    expect(entityIdFrom(undefined)).toBeNull()
  })
})