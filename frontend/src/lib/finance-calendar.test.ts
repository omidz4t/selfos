import { describe, expect, it } from 'vitest'

import {
  monthToHash,
  parseMonthHash,
  readMonthFromHash,
  sameCalendarMonth,
} from '@/lib/finance-calendar'

describe('finance-calendar month hash', () => {
  it('round-trips YYYY-MM hashes', () => {
    const date = new Date(2026, 5, 15)
    expect(monthToHash(date)).toBe('2026-06')
    expect(parseMonthHash('#2026-06')).toEqual(new Date(2026, 5, 1))
    expect(parseMonthHash('2026-06')).toEqual(new Date(2026, 5, 1))
  })

  it('rejects invalid month hashes', () => {
    expect(parseMonthHash('#2026-13')).toBeNull()
    expect(parseMonthHash('#not-a-month')).toBeNull()
    expect(parseMonthHash('')).toBeNull()
  })

  it('falls back to the current month when hash is missing', () => {
    const now = new Date()
    const fallback = readMonthFromHash('')
    expect(sameCalendarMonth(fallback, now)).toBe(true)
  })
})