import { describe, expect, it } from 'vitest'

import {
  formatFormDateValue,
  isDateFieldName,
  parseFormDateValue,
} from '@/lib/form-dates'

describe('isDateFieldName', () => {
  it('detects date and timestamp form fields', () => {
    expect(isDateFieldName('purchase_date')).toBe(true)
    expect(isDateFieldName('due_date')).toBe(true)
    expect(isDateFieldName('assigned_at')).toBe(true)
    expect(isDateFieldName('expires_at')).toBe(true)
    expect(isDateFieldName('period_start')).toBe(true)
  })

  it('excludes audit timestamps', () => {
    expect(isDateFieldName('created_at')).toBe(false)
    expect(isDateFieldName('updated_at')).toBe(false)
  })
})

describe('parseFormDateValue', () => {
  it('parses YYYY-MM-DD values', () => {
    const parsed = parseFormDateValue('2026-06-20')
    expect(parsed?.getFullYear()).toBe(2026)
    expect(parsed?.getMonth()).toBe(5)
    expect(parsed?.getDate()).toBe(20)
  })

  it('returns undefined for empty values', () => {
    expect(parseFormDateValue('')).toBeUndefined()
  })
})

describe('formatFormDateValue', () => {
  it('formats dates as YYYY-MM-DD', () => {
    expect(formatFormDateValue(new Date(2026, 5, 20))).toBe('2026-06-20')
  })
})