import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'

import { apiPatch } from '@/lib/api'
import { parseEntityRecordPath } from '@/lib/entity-record-route'
import { notify } from '@/lib/notifications'
import { ensurePersonWallet } from '@/lib/wallet-api'
import { useFormSchema } from '@/form-builder/use-form-schema'
import type { FormSchema, FormValues } from '@/form-builder/types'
import {
  parseUpdateDiff,
  recordToFormValues,
} from '@/form-builder/values'
import type { Section } from '@/sections'

type EntityEditRegistration = {
  section: Section
  recordId: string
  record: Record<string, unknown>
}

type EntityEditModeContextValue = {
  registration: EntityEditRegistration | null
  isEditing: boolean
  isSaving: boolean
  schema: FormSchema | null
  values: FormValues
  register: (registration: EntityEditRegistration) => void
  unregister: (sectionId: string, recordId: string) => void
  startEdit: () => void
  startEditForField: (field: string) => void
  focusField: string | null
  clearFocusField: () => void
  cancelEdit: () => void
  save: () => void
  setValue: (name: string, value: string | boolean) => void
}

const EntityEditModeContext =
  React.createContext<EntityEditModeContextValue | null>(null)

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT')
  )
}

export function EntityEditModeProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const queryClient = useQueryClient()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [registration, setRegistration] =
    React.useState<EntityEditRegistration | null>(null)
  const [isEditing, setIsEditing] = React.useState(false)
  const [focusField, setFocusField] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<FormValues>({})
  const [baselineValues, setBaselineValues] = React.useState<FormValues>({})

  const sectionPath = registration?.section.path
  const { data: schema } = useFormSchema(sectionPath, Boolean(registration))

  React.useEffect(() => {
    setIsEditing(false)
    setFocusField(null)
    setValues({})
    setBaselineValues({})
  }, [pathname])

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!registration || !schema) {
        throw new Error('Missing record context')
      }

      const payload = parseUpdateDiff(values, baselineValues, schema)
      if (Object.keys(payload).length === 0) {
        return { unchanged: true as const, record: registration.record }
      }

      const record = await apiPatch<Record<string, unknown>>(
        `${registration.section.path}/${registration.recordId}`,
        payload,
      )
      return { unchanged: false as const, record }
    },
    onSuccess: async (result) => {
      if (!registration) {
        return
      }

      if (result.unchanged) {
        setIsEditing(false)
        return
      }

      const { record } = result

      // People: auto-link a wallet when primary network + address are set.
      if (registration.section.id === 'people') {
        const network = String(record.wallet_network ?? '').trim()
        const address = String(record.wallet_address ?? '').trim()
        if (network && address) {
          try {
            const linked = await ensurePersonWallet(registration.recordId)
            if (linked.linked) {
              void queryClient.invalidateQueries({
                queryKey: ['section-list', 'wallets'],
              })
              void queryClient.invalidateQueries({
                queryKey: ['section-list', 'wallet-transactions'],
              })
              void queryClient.invalidateQueries({
                queryKey: ['finance-asset-dashboard'],
              })
            }
          } catch (error) {
            notify.error(
              error instanceof Error
                ? error.message
                : 'Saved person, but failed to link wallet',
            )
          }
        }
      }

      queryClient.invalidateQueries({
        queryKey: ['entity-detail', registration.section.id, registration.recordId],
      })
      queryClient.invalidateQueries({
        queryKey: ['entity-record', registration.section.id, registration.recordId],
      })
      queryClient.invalidateQueries({
        queryKey: ['section-list', registration.section.id],
      })
      queryClient.invalidateQueries({ queryKey: ['relation-options'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })

      if (schema) {
        const nextValues = recordToFormValues(record, schema)
        setValues(nextValues)
        setBaselineValues(nextValues)
      }

      setRegistration((current) =>
        current
          ? {
              ...current,
              record,
            }
          : null,
      )
      setFocusField(null)
      setIsEditing(false)
      notify.success('Changes saved')
    },
    onError: (err: Error) => notify.error(err.message),
  })

  const startEdit = React.useCallback(() => {
    if (!registration || !schema) {
      return
    }

    const nextValues = recordToFormValues(registration.record, schema)
    setValues(nextValues)
    setBaselineValues(nextValues)
    setFocusField(null)
    setIsEditing(true)
  }, [registration, schema])

  const startEditForField = React.useCallback(
    (field: string) => {
      if (!registration || !schema) {
        return
      }

      const nextValues = recordToFormValues(registration.record, schema)
      setValues(nextValues)
      setBaselineValues(nextValues)
      setFocusField(field)
      setIsEditing(true)
    },
    [registration, schema],
  )

  const clearFocusField = React.useCallback(() => {
    setFocusField(null)
  }, [])

  const cancelEdit = React.useCallback(() => {
    setValues(baselineValues)
    setFocusField(null)
    setIsEditing(false)
  }, [baselineValues])

  const save = React.useCallback(() => {
    if (!isEditing || saveMutation.isPending) {
      return
    }
    saveMutation.mutate()
  }, [isEditing, saveMutation])

  const setValue = React.useCallback(
    (name: string, value: string | boolean) => {
      setValues((current) => ({ ...current, [name]: value }))
    },
    [],
  )

  const register = React.useCallback((next: EntityEditRegistration) => {
    setRegistration((current) => {
      const sameTarget =
        current?.section.id === next.section.id &&
        current?.recordId === next.recordId

      if (!sameTarget) {
        setIsEditing(false)
        setFocusField(null)
        setValues({})
        setBaselineValues({})
      }

      return next
    })
  }, [])

  const unregister = React.useCallback((sectionId: string, recordId: string) => {
    setRegistration((current) => {
      if (
        current?.section.id === sectionId &&
        current.recordId === recordId
      ) {
        return null
      }
      return current
    })
    setIsEditing(false)
    setFocusField(null)
    setValues({})
    setBaselineValues({})
  }, [])

  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'e'
      ) {
        if (isTypingTarget(event.target)) {
          return
        }

        const entityRecord = parseEntityRecordPath(pathname)
        if (
          isEditing ||
          !registration ||
          !schema ||
          !entityRecord ||
          registration.section.id !== entityRecord.sectionId ||
          registration.recordId !== entityRecord.recordId
        ) {
          return
        }

        event.preventDefault()
        startEdit()
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isEditing, pathname, registration, schema, startEdit])

  React.useEffect(() => {
    if (!isEditing) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        save()
      }
      if (event.key === 'Escape') {
        cancelEdit()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cancelEdit, isEditing, save])

  const value = React.useMemo(
    () => ({
      registration,
      isEditing,
      isSaving: saveMutation.isPending,
      schema: schema ?? null,
      values,
      register,
      unregister,
      startEdit,
      startEditForField,
      focusField,
      clearFocusField,
      cancelEdit,
      save,
      setValue,
    }),
    [
      registration,
      isEditing,
      saveMutation.isPending,
      schema,
      values,
      focusField,
      register,
      unregister,
      startEdit,
      startEditForField,
      clearFocusField,
      cancelEdit,
      save,
      setValue,
    ],
  )

  return (
    <EntityEditModeContext.Provider value={value}>
      {children}
    </EntityEditModeContext.Provider>
  )
}

export function useOptionalEntityEditMode() {
  return React.useContext(EntityEditModeContext)
}

export function useEntityEditMode() {
  const context = useOptionalEntityEditMode()
  if (context) {
    return context
  }

  if (import.meta.env.DEV) {
    console.warn(
      'useEntityEditMode: missing EntityEditModeProvider — inline edit is disabled for this subtree',
    )
  }

  return {
    registration: null,
    isEditing: false,
    isSaving: false,
    schema: null,
    values: {},
    register: () => {},
    unregister: () => {},
    startEdit: () => {},
    startEditForField: () => {},
    focusField: null,
    clearFocusField: () => {},
    cancelEdit: () => {},
    save: () => {},
    setValue: () => {},
  } satisfies EntityEditModeContextValue
}

export function useEntityEditRegistration(
  section: Section,
  recordId: string,
  record: Record<string, unknown> | null | undefined,
) {
  const { register, unregister } = useEntityEditMode()

  React.useEffect(() => {
    if (!record) {
      return
    }

    register({ section, recordId, record })
    return () => unregister(section.id, recordId)
  }, [record, recordId, register, section, unregister])
}