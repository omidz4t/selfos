const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})/

const NON_FORM_DATE_FIELDS = new Set(['created_at', 'updated_at'])

export function isDateFieldName(name: string): boolean {
  if (NON_FORM_DATE_FIELDS.has(name)) {
    return false
  }
  if (name.endsWith('_date')) {
    return true
  }
  if (name === 'period_start' || name === 'period_end') {
    return true
  }
  if (name.endsWith('_at')) {
    return true
  }
  return false
}

export function parseFormDateValue(value: string): Date | undefined {
  const trimmed = value.trim()
  if (!trimmed) {
    return undefined
  }

  const match = trimmed.match(DATE_KEY_RE)
  if (match) {
    const parsed = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
    )
    if (!Number.isNaN(parsed.getTime())) {
      return parsed
    }
  }

  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) {
    return parsed
  }

  return undefined
}

export function formatFormDateValue(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}