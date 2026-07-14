import { currencySelectOptions, isCurrencyFieldName } from '@/lib/currencies'
import { paymentDaySelectOptions } from '@/lib/payment-day'
import { WALLET_NETWORKS } from '@/lib/wallet-api'
import { isDateFieldName } from '@/lib/form-dates'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { fieldRelations, taggableTypes } from '@/relations'
import { getCreateSchema, resolveSchema } from './openapi'
import type { FieldKind, FormField, FormSchema, OpenApiSchema, OpenApiSpec } from './types'

function humanize(name: string): string {
  return name
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function schemaTypes(schema: OpenApiSchema): string[] {
  if (Array.isArray(schema.type)) {
    return schema.type.filter((t) => t !== 'null')
  }
  return schema.type ? [schema.type] : []
}

function isNullable(schema: OpenApiSchema): boolean {
  if (Array.isArray(schema.type)) {
    return schema.type.includes('null')
  }
  return false
}

function inferKind(name: string, schema: OpenApiSchema): FieldKind {
  if (name in fieldRelations) {
    return 'relation'
  }
  if (name === 'taggable_type') {
    return 'taggable_type'
  }
  if (name === 'color') {
    return 'color'
  }
  if (name === 'emoji') {
    return 'emoji'
  }
  if (name === 'icon') {
    return 'person_icon'
  }
  if (name === 'photo_blob_id') {
    return 'person_photo'
  }
  if (isCurrencyFieldName(name)) {
    return 'select'
  }
  if (name === 'network' || name === 'wallet_network') {
    return 'select'
  }
  // Must be before integer/number detection — OpenAPI types payment_day as int64.
  if (name === 'payment_day') {
    return 'select'
  }
  if (isSensitiveField(name)) {
    return 'secret'
  }

  const types = schemaTypes(schema)
  if (types.includes('boolean')) {
    return 'boolean'
  }
  if (types.includes('integer') || types.includes('number')) {
    return 'number'
  }
  if (
    isDateFieldName(name) ||
    schema.format === 'date' ||
    schema.format === 'date-time'
  ) {
    return 'date'
  }
  if (
    name.includes('notes') ||
    name.includes('description') ||
    name.includes('metadata')
  ) {
    return 'textarea'
  }
  return 'text'
}

function buildField(
  name: string,
  schema: OpenApiSchema,
  required: boolean,
): FormField {
  const kind = inferKind(name, schema)
  const field: FormField = {
    name,
    label:
      name === 'payment_day'
        ? 'Payment day (1st–31st)'
        : name === 'cancel_reminder_date'
          ? 'Cancel reminder'
          : humanize(name),
    kind,
    required,
  }

  if (kind === 'relation') {
    const relation = fieldRelations[name]
    field.relationPath = relation.path
    field.labelFields = relation.labelFields
  }

  if (kind === 'taggable_type') {
    field.options = taggableTypes.map((type) => ({
      value: type.value,
      label: type.label,
    }))
  }

  if (isCurrencyFieldName(name)) {
    field.kind = 'select'
    field.options = currencySelectOptions()
  }

  if (name === 'network' || name === 'wallet_network') {
    field.kind = 'select'
    field.options = WALLET_NETWORKS.map((item) => ({
      value: item.value,
      label: item.label,
    }))
  }

  if (name === 'payment_day') {
    field.kind = 'select'
    field.options = paymentDaySelectOptions()
  }

  // OpenAPI string enums (frequency, status, …). Do not clobber payment_day options.
  if (schema.enum?.length && name !== 'payment_day') {
    field.kind = 'select'
    field.options = schema.enum.map((value) => ({
      value: String(value),
      label: humanize(String(value)),
    }))
  }

  if (!required && isNullable(schema)) {
    field.required = false
  }

  return field
}

export function buildFormSchema(
  spec: OpenApiSpec,
  sectionPath: string,
): FormSchema {
  const schema = getCreateSchema(spec, sectionPath)
  const required = new Set(schema.required ?? [])
  const properties = schema.properties ?? {}

  const fields = Object.entries(properties)
    .map(([name, property]) => {
      // Resolve $ref so OpenAPI enums (billing cycle, status, …) become selects.
      const resolved = resolveSchema(spec, property)
      return buildField(name, resolved, required.has(name))
    })
    .sort((a, b) => {
      if (a.required !== b.required) {
        return a.required ? -1 : 1
      }
      return a.label.localeCompare(b.label)
    })

  return { fields }
}