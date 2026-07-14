import * as React from 'react'

import { FormFieldInput } from '@/components/form-fields'
import {
  EntityPropertyRow,
  EntityPropertiesSection,
} from '@/components/entity-page-shell'
import { EntityPropertyValue } from '@/components/entity-property-value'
import { useOptionalEntityEditMode } from '@/hooks/use-entity-edit-mode'
import { recordTitleKey, SKIP_SUBMIT } from '@/form-builder/values'
import type { FormField } from '@/form-builder/types'
import type { ForwardRelation } from '@/hooks/use-entity-detail'
import { propertyFieldLabel } from '@/lib/property-field-label'

type EntityPropertiesListProps = {
  fields: string[]
  record: Record<string, unknown>
  forwardByField?: Map<string, ForwardRelation>
  title?: string
  hideEmptyInView?: boolean
  alwaysShowFields?: string[]
  skipInView?: string[]
  readOnlyFields?: string[]
  extraRows?: React.ReactNode
  renderValue?: (props: {
    field: string
    value: unknown
    forwardSectionId?: string
    forwardRecordId?: string
    forwardRecord?: Record<string, unknown> | null
    record?: Record<string, unknown>
  }) => React.ReactNode
}

const DEFAULT_READ_ONLY = new Set(['id', 'created_at', 'updated_at'])

export function EntityPropertiesList({
  fields,
  record,
  forwardByField,
  title,
  hideEmptyInView = true,
  alwaysShowFields = [],
  skipInView = [],
  readOnlyFields,
  extraRows,
  renderValue,
}: EntityPropertiesListProps) {
  const editMode = useOptionalEntityEditMode()
  const isEditing = editMode?.isEditing ?? false
  const schema = editMode?.schema ?? null
  const values = editMode?.values ?? {}
  const setValue = editMode?.setValue ?? (() => {})
  const focusField = editMode?.focusField ?? null
  const clearFocusField = editMode?.clearFocusField ?? (() => {})
  const readOnly = React.useMemo(
    () => new Set(readOnlyFields ?? [...DEFAULT_READ_ONLY]),
    [readOnlyFields],
  )
  const skipView = React.useMemo(() => new Set(skipInView), [skipInView])
  const alwaysShow = React.useMemo(
    () => new Set(alwaysShowFields),
    [alwaysShowFields],
  )

  const schemaByName = React.useMemo(() => {
    const map = new Map<string, FormField>()
    for (const field of schema?.fields ?? []) {
      map.set(field.name, field)
    }
    return map
  }, [schema])

  const titleField = recordTitleKey(record)

  const visibleFields = React.useMemo(() => {
    if (isEditing) {
      return fields.filter((field) => {
        if (field === titleField) {
          return false
        }
        if (SKIP_SUBMIT.has(field)) {
          return readOnly.has(field)
        }
        return schemaByName.has(field)
      })
    }

    return fields.filter((field) => {
      if (skipView.has(field)) {
        return false
      }

      if (alwaysShow.has(field)) {
        return true
      }

      // Always show explorer when we can derive a default from network + address/hash.
      if (
        field === 'explorer_url' &&
        ((typeof record.network === 'string' &&
          typeof record.address === 'string' &&
          record.address.trim()) ||
          (typeof record.network === 'string' &&
            typeof record.tx_hash === 'string' &&
            record.tx_hash.trim()))
      ) {
        return true
      }

      const value = record[field]
      if (
        hideEmptyInView &&
        (value === null || value === undefined || value === '')
      ) {
        return false
      }

      return true
    })
  }, [
    alwaysShow,
    fields,
    hideEmptyInView,
    isEditing,
    readOnly,
    record,
    schemaByName,
    skipView,
    titleField,
  ])

  React.useEffect(() => {
    if (!isEditing || !focusField) {
      return
    }

    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(`property-field-${focusField}`)
      if (!target) {
        clearFocusField()
        return
      }
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      window.setTimeout(() => clearFocusField(), 600)
    })

    return () => window.cancelAnimationFrame(frame)
  }, [clearFocusField, focusField, isEditing, visibleFields])

  if (visibleFields.length === 0 && !extraRows) {
    return null
  }

  return (
    <EntityPropertiesSection title={title}>
      {visibleFields.map((field) => {
        const forward = forwardByField?.get(field)
        const value = isEditing ? values[field] : record[field]
        const formField = schemaByName.get(field)
        const isReadOnly = readOnly.has(field)

        const isFocused = focusField === field

        return (
          <EntityPropertyRow
            key={field}
            id={`property-field-${field}`}
            label={propertyFieldLabel(field)}
            className={
              isFocused
                ? 'rounded-md bg-primary/5 ring-1 ring-primary/20'
                : undefined
            }
          >
            {isEditing && formField && !isReadOnly ? (
              <FormFieldInput
                field={formField}
                values={values}
                onChange={setValue}
                variant="inline"
              />
            ) : renderValue ? (
              renderValue({
                field,
                value: record[field],
                forwardSectionId: forward?.sectionId,
                forwardRecordId: forward?.recordId,
                forwardRecord: forward?.record,
                record,
              })
            ) : (
              <EntityPropertyValue
                field={field}
                value={value}
                forwardSectionId={forward?.sectionId}
                forwardRecordId={forward?.recordId}
                forwardRecord={forward?.record}
                record={record}
              />
            )}
          </EntityPropertyRow>
        )
      })}
      {extraRows}
    </EntityPropertiesSection>
  )
}