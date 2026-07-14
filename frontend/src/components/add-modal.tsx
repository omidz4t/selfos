import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconChevronLeft } from '@tabler/icons-react'
import { notify } from '@/lib/notifications'

import { apiPost } from '@/lib/api'
import { useFormSchema } from '@/form-builder/use-form-schema'
import { emptyValues, parseSubmit } from '@/form-builder/values'
import type { FormSchema, FormValues } from '@/form-builder/types'
import { fetchMePerson } from '@/lib/me-api'
import { ensurePersonWallet } from '@/lib/wallet-api'
import type { Section } from '@/sections'
import { FormFields } from '@/components/form-fields'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
type AddModalProps = {
  section: Section
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (record: Record<string, unknown>) => void
  nested?: boolean
  initialValues?: Record<string, string | number | boolean>
  onBack?: () => void
  backLabel?: string
}

function valuesWithInitial(
  schema: FormSchema,
  initialValues?: Record<string, string | number | boolean>,
  defaultPersonId?: string,
): FormValues {
  const values = emptyValues(schema)
  if (
    defaultPersonId &&
    schema.fields.some((field) => field.name === 'person_id') &&
    !String(values.person_id ?? '').trim()
  ) {
    values.person_id = defaultPersonId
  }
  if (!initialValues) {
    return values
  }

  for (const [key, value] of Object.entries(initialValues)) {
    if (!(key in values)) {
      continue
    }
    const field = schema.fields.find((item) => item.name === key)
    if (field?.kind === 'boolean') {
      values[key] = Boolean(value)
    } else {
      values[key] = String(value)
    }
  }

  return values
}

export function AddModal({
  section,
  open,
  onOpenChange,
  onCreated,
  nested = false,
  initialValues,
  onBack,
  backLabel,
}: AddModalProps) {
  const queryClient = useQueryClient()
  const { data: schema, isLoading, error } = useFormSchema(section.path, open)
  const needsPersonDefault = Boolean(
    schema?.fields.some((field) => field.name === 'person_id'),
  )
  const meQuery = useQuery({
    queryKey: ['me-person'],
    queryFn: fetchMePerson,
    enabled: open && needsPersonDefault,
    staleTime: 60_000,
  })
  const [values, setValues] = React.useState<FormValues>({})

  React.useEffect(() => {
    if (schema) {
      setValues(
        valuesWithInitial(schema, initialValues, meQuery.data?.person_id),
      )
    }
  }, [schema, initialValues, meQuery.data?.person_id])

  React.useEffect(() => {
    if (!open && schema) {
      setValues(
        valuesWithInitial(schema, initialValues, meQuery.data?.person_id),
      )
    }
  }, [open, schema, initialValues, meQuery.data?.person_id])

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiPost<Record<string, unknown>>(section.path, payload),
    onSuccess: async (record) => {
      if (!nested) {
        queryClient.invalidateQueries({ queryKey: ['section-list', section.id] })
        queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      }
      if (section.id === 'domains') {
        queryClient.invalidateQueries({ queryKey: ['cloudflare-dns-domains'] })
      }
      if (section.id === 'people') {
        const personId =
          typeof record.id === 'string' ? record.id : String(record.id ?? '')
        const network = String(record.wallet_network ?? '').trim()
        const address = String(record.wallet_address ?? '').trim()
        if (personId && network && address) {
          try {
            await ensurePersonWallet(personId)
            void queryClient.invalidateQueries({
              queryKey: ['section-list', 'wallets'],
            })
          } catch {
            // Person was created; wallet link is best-effort.
          }
        }
      }
      queryClient.invalidateQueries({ queryKey: ['relation-options'] })
      queryClient.invalidateQueries({ queryKey: ['taggable-options'] })
      onCreated?.(record)
      onOpenChange(false)
      if (schema) {
        setValues(
          valuesWithInitial(schema, initialValues, meQuery.data?.person_id),
        )
      }
    },
    onError: (err: Error) => notify.error(err.message),
  })

  function handleChange(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }))
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!schema) {
      return
    }
    createMutation.mutate(parseSubmit(values, schema))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName={
          nested
            ? 'z-[60] bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0'
            : 'bg-[rgba(15,15,15,0.35)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0'
        }
        className={
          nested
            ? 'z-[61] gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-[640px] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)] [&_[data-slot=dialog-close]]:top-3.5 [&_[data-slot=dialog-close]]:right-3.5 [&_[data-slot=dialog-close]]:rounded-md [&_[data-slot=dialog-close]]:opacity-50 [&_[data-slot=dialog-close]]:hover:bg-muted/60 [&_[data-slot=dialog-close]]:hover:opacity-100'
            : 'gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[680px] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)] [&_[data-slot=dialog-close]]:top-3.5 [&_[data-slot=dialog-close]]:right-3.5 [&_[data-slot=dialog-close]]:rounded-md [&_[data-slot=dialog-close]]:opacity-50 [&_[data-slot=dialog-close]]:hover:bg-muted/60 [&_[data-slot=dialog-close]]:hover:opacity-100'
        }
        showCloseButton
      >
        <div className="border-b border-border/60 px-[1.5em] py-[1em] pr-[3em]">
          <div className="flex items-center gap-[0.5em]">
            {onBack ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-[2em] shrink-0"
                onClick={onBack}
                aria-label={backLabel ? `Back to ${backLabel}` : 'Back'}
              >
                <IconChevronLeft className="size-[1.1em]" />
              </Button>
            ) : null}
            <div className="min-w-0">
              <DialogTitle className="text-[0.95em] font-semibold tracking-tight text-foreground">
                New {section.title}
              </DialogTitle>
              {onBack ? (
                <DialogDescription className="text-[0.75em]">
                  Enter the details for your new {section.title.toLowerCase()}.
                </DialogDescription>
              ) : null}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="min-w-0">
          <div className="max-h-[min(60vh,520px)] min-w-0 overflow-x-hidden overflow-y-auto px-6 py-5">
            {error ? (
              <p className="text-sm text-destructive">
                Failed to load form schema: {(error as Error).message}
              </p>
            ) : schema ? (
              <FormFields
                fields={schema.fields}
                values={values}
                onChange={handleChange}
                variant="notion"
              />
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border/60 bg-muted/20 px-6 py-3">
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-3 text-[13px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !schema || createMutation.isPending}
              className="h-8 rounded-md bg-foreground px-4 text-[13px] font-medium text-background shadow-none hover:bg-foreground/90"
            >
              {createMutation.isPending ? 'Creating…' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}