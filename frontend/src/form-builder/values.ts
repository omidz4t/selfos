import { DEFAULT_APP_COLOR } from '@/lib/app-colors'
import { DEFAULT_CURRENCY, isCurrencyFieldName } from '@/lib/currencies'
import { dayOfMonthOrdinal } from '@/lib/payment-day'
import { personDisplayName, personEmoji } from '@/lib/person-visual'
import {
  formatSecretDisplay,
  isSensitiveField,
} from '@/lib/sensitive-fields'
import { fieldRelations, isRelationField } from '@/relations'
import type { FormSchema, FormValues } from './types'

const HIDDEN_COLUMNS = new Set([
  'created_at',
  'updated_at',
  'favicon',
  'emoji',
  'icon',
])
const SKIP_SUBMIT = new Set(['id', 'created_at', 'updated_at'])

export function emptyValues(schema: FormSchema): FormValues {
  const values: FormValues = {}
  for (const field of schema.fields) {
    if (field.kind === 'boolean') {
      values[field.name] = false
    } else if (field.kind === 'color') {
      values[field.name] = DEFAULT_APP_COLOR
    } else if (isCurrencyFieldName(field.name)) {
      values[field.name] = DEFAULT_CURRENCY
    } else {
      values[field.name] = ''
    }
  }
  return values
}

export function parseSubmit(
  values: FormValues,
  schema: FormSchema,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {}

  for (const field of schema.fields) {
    const raw = values[field.name]

    if (field.kind === 'boolean') {
      if (field.required || raw === true) {
        payload[field.name] = Boolean(raw)
      }
      continue
    }

    const text = String(raw ?? '').trim()
    if (!text) {
      // person_photo clear must send empty so the API can NULL the blob link.
      if (field.kind === 'person_photo') {
        payload[field.name] = ''
        continue
      }
      if (field.required) {
        payload[field.name] = field.kind === 'number' ? 0 : ''
      }
      continue
    }

    if (field.kind === 'number') {
      const num = Number(text)
      payload[field.name] = Number.isNaN(num) ? text : num
      continue
    }

    // Select values are strings in the form; payment_day must be an integer for the API.
    if (field.name === 'payment_day') {
      const num = Number(text)
      payload[field.name] = Number.isNaN(num) ? text : num
      continue
    }

    payload[field.name] = text
  }

  return payload
}

export function formatCellValue(key: string, value: unknown): string {
  if (isSensitiveField(key)) {
    return formatSecretDisplay(value)
  }
  if (value === null || value === undefined || value === '') {
    return '—'
  }
  if (key === 'payment_day') {
    const day = typeof value === 'number' ? value : Number(value)
    if (Number.isInteger(day) && day >= 1 && day <= 31) {
      return dayOfMonthOrdinal(day)
    }
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No'
  }
  if (typeof value === 'number') {
    return String(value)
  }
  const text = String(value)
  if (key.endsWith('_at') && text.includes('T')) {
    try {
      return new Date(text).toLocaleString()
    } catch {
      return text
    }
  }
  if (text.length > 80) {
    return `${text.slice(0, 77)}…`
  }
  return text
}

function orderedRecordKeys(
  row: Record<string, unknown>,
  options?: { includeTimestamps?: boolean; limit?: number },
): string[] {
  const hidden = new Set(HIDDEN_COLUMNS)
  if (options?.includeTimestamps) {
    hidden.delete('created_at')
    hidden.delete('updated_at')
  }
  const keys = Object.keys(row).filter((key) => !hidden.has(key))
  const ordered: string[] = []

  if ('id' in row) {
    ordered.push('id')
  }

  for (const key of keys) {
    if (key.endsWith('_id') || isRelationField(key)) {
      ordered.push(key)
    }
  }

  for (const key of keys) {
    if (
      !ordered.includes(key) &&
      (key === 'name' ||
        key === 'title' ||
        key === 'status' ||
        key === 'email' ||
        key === 'hostname')
    ) {
      ordered.push(key)
    }
  }

  for (const key of keys) {
    if (!ordered.includes(key)) {
      ordered.push(key)
    }
  }

  if (options?.includeTimestamps) {
    for (const key of ['created_at', 'updated_at'] as const) {
      if (key in row && !ordered.includes(key)) {
        ordered.push(key)
      }
    }
  }

  return options?.limit ? ordered.slice(0, options.limit) : ordered
}

export function listColumns(rows: Record<string, unknown>[]): string[] {
  if (rows.length === 0) {
    return ['id']
  }
  return orderedRecordKeys(rows[0], { limit: 6 })
}

export function recordDetailKeys(row: Record<string, unknown>): string[] {
  return orderedRecordKeys(row, { includeTimestamps: true })
}

export function relationLabel(
  row: Record<string, unknown>,
  labelFields: string[],
): string {
  if ('full_name' in row) {
    const name = String(row.full_name ?? '').trim()
    if (name) {
      return personDisplayName(row)
    }
  }

  const parts = labelFields
    .map((field) => row[field])
    .filter((value) => value !== null && value !== undefined && value !== '')
    .map(String)
  if (parts.length > 0) {
    const label = parts.join(' · ')
    const emoji = personEmoji(row)
    return emoji ? `${emoji} ${label}` : label
  }
  if ('id' in row) {
    return `#${row.id}`
  }
  return 'Record'
}

export function relationConfigForField(name: string) {
  return fieldRelations[name]
}

const TITLE_KEYS = [
  'name',
  'title',
  'action_type',
  'full_name',
  'hostname',
  'account_name',
  'account_email',
  'unit_name',
  'invoice_number',
  'service_name',
  'key_name',
  'username',
  'full_hostname',
]

export function recordTitleKey(
  row: Record<string, unknown>,
): string | undefined {
  return TITLE_KEYS.find((key) => {
    const value = row[key]
    return value !== null && value !== undefined && value !== ''
  })
}

export function recordTitle(row: Record<string, unknown>): string {
  const key = recordTitleKey(row)
  if (key) {
    return String(row[key])
  }
  if (row.id !== undefined && row.id !== null) {
    return `Record #${row.id}`
  }
  return 'Record'
}

export function recordToFormValues(
  record: Record<string, unknown>,
  schema: FormSchema,
): FormValues {
  const values = emptyValues(schema)

  for (const field of schema.fields) {
    const raw = record[field.name]
    if (raw === null || raw === undefined) {
      continue
    }
    if (field.kind === 'boolean') {
      values[field.name] = Boolean(raw)
    } else {
      values[field.name] = String(raw)
    }
  }

  return values
}

export function parseUpdateDiff(
  values: FormValues,
  baseline: FormValues,
  schema: FormSchema,
): Record<string, unknown> {
  const changedFields = schema.fields.filter((field) => {
    if (SKIP_SUBMIT.has(field.name)) {
      return false
    }

    const current = values[field.name]
    const base = baseline[field.name]

    if (field.kind === 'boolean') {
      return Boolean(current) !== Boolean(base)
    }

    return String(current ?? '').trim() !== String(base ?? '').trim()
  })

  if (changedFields.length === 0) {
    return {}
  }

  const subset: FormValues = {}
  for (const field of changedFields) {
    subset[field.name] = values[field.name]
  }

  return parseSubmit(subset, { fields: changedFields })
}

export { SKIP_SUBMIT }