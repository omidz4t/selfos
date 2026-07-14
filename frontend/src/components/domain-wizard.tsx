import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IconBrandCloudflare } from '@tabler/icons-react'

import { FormFields } from '@/components/form-fields'
import { QuickCreateDialogHeader } from '@/components/quick-create-dialog-header'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { emptyValues, parseSubmit } from '@/form-builder/values'
import { useFormSchema } from '@/form-builder/use-form-schema'
import type { FormField, FormValues } from '@/form-builder/types'
import { apiPost } from '@/lib/api'
import { notify } from '@/lib/notifications'
import { findSection } from '@/sections'

type WizardStepId = 'basics' | 'ownership' | 'registrar' | 'billing' | 'dns'

type WizardStep = {
  id: WizardStepId
  label: string
  description: string
  fields: string[]
}

const domainSteps: WizardStep[] = [
  {
    id: 'basics',
    label: 'Basics',
    description: 'Domain name and status.',
    fields: ['name', 'status', 'dns_provider'],
  },
  {
    id: 'ownership',
    label: 'Ownership',
    description: 'Who owns the domain and who it was purchased for.',
    fields: ['owner_person_id', 'purchased_for_person_id'],
  },
  {
    id: 'registrar',
    label: 'Registrar',
    description: 'Where the domain was purchased and managed.',
    fields: [
      'purchased_from_website_id',
      'managed_by_website_id',
      'registrar',
      'registrar_account',
      'registrar_provider_account_id',
    ],
  },
  {
    id: 'billing',
    label: 'Billing',
    description: 'Purchase and renewal details.',
    fields: [
      'purchase_date',
      'purchase_price',
      'purchase_currency',
      'renewal_price',
      'renewal_currency',
      'expiry_date',
      'auto_renew',
      'registration_years',
    ],
  },
  {
    id: 'dns',
    label: 'DNS',
    description: 'Nameservers, Cloudflare, and notes.',
    fields: [
      'nameservers',
      'cloudflare_account_id',
      'cloudflare_zone_id',
      'whois_privacy',
      'notes',
    ],
  },
]

export type DomainWizardPanelProps = {
  active: boolean
  onBackToPicker: () => void
  onCreated: () => void
}

function StepIndicator({
  steps,
  activeIndex,
}: {
  steps: WizardStep[]
  activeIndex: number
}) {
  return (
    <div className="flex flex-wrap items-center gap-[0.5em] text-[0.7em] text-muted-foreground">
      {steps.map((step, index) => {
        const active = index <= activeIndex
        return (
          <React.Fragment key={step.id}>
            {index > 0 && (
              <div
                className={`h-px w-[1em] ${active ? 'bg-primary/50' : 'bg-border'}`}
              />
            )}
            <span
              className={
                index === activeIndex
                  ? 'font-medium text-foreground'
                  : active
                    ? 'text-foreground/70'
                    : 'text-muted-foreground'
              }
            >
              {step.label}
            </span>
          </React.Fragment>
        )
      })}
    </div>
  )
}

function fieldsForStep(
  allFields: FormField[],
  step: WizardStep,
): FormField[] {
  const byName = new Map(allFields.map((field) => [field.name, field]))
  return step.fields
    .map((name) => byName.get(name))
    .filter((field): field is FormField => field !== undefined)
}

function stepIsValid(step: WizardStep, fields: FormField[], values: FormValues): boolean {
  const stepFields = fieldsForStep(fields, step)
  for (const field of stepFields) {
    if (!field.required) {
      continue
    }
    const value = values[field.name]
    if (field.kind === 'boolean') {
      continue
    }
    if (!String(value ?? '').trim()) {
      return false
    }
  }
  return true
}

export function DomainWizardPanel({
  active,
  onBackToPicker,
  onCreated,
}: DomainWizardPanelProps) {
  const queryClient = useQueryClient()
  const section = findSection('domains')!
  const [stepIndex, setStepIndex] = React.useState(0)
  const [values, setValues] = React.useState<FormValues>({})

  const { data: schema, isLoading, error } = useFormSchema(section.path, active)
  const step = domainSteps[stepIndex]
  const isLastStep = stepIndex === domainSteps.length - 1

  const reset = React.useCallback(() => {
    setStepIndex(0)
    setValues({})
  }, [])

  React.useEffect(() => {
    if (schema && Object.keys(values).length === 0) {
      setValues(emptyValues(schema))
    }
  }, [schema, values])

  React.useEffect(() => {
    if (!active) {
      reset()
    }
  }, [active, reset])

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiPost<Record<string, unknown>>(section.path, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['section-list', section.id] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      void queryClient.invalidateQueries({ queryKey: ['relation-options'] })
      notify.success('Domain created')
      onCreated()
    },
    onError: (err: Error) => notify.error(err.message),
  })

  function handleChange(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }))
  }

  function handleNext() {
    if (!schema || !step) {
      return
    }
    if (!stepIsValid(step, schema.fields, values)) {
      notify.error('Fill in required fields before continuing.')
      return
    }
    if (isLastStep) {
      createMutation.mutate(parseSubmit(values, schema))
      return
    }
    setStepIndex((current) => Math.min(current + 1, domainSteps.length - 1))
  }

  function handleBack() {
    if (stepIndex === 0) {
      onBackToPicker()
      return
    }
    setStepIndex((current) => Math.max(current - 1, 0))
  }

  const stepFields = schema && step ? fieldsForStep(schema.fields, step) : []
  const canContinue =
    schema && step ? stepIsValid(step, schema.fields, values) : false

  return (
    <>
      <QuickCreateDialogHeader
        title="Add domain"
        description={step?.description ?? 'Register a new domain.'}
        onBack={handleBack}
        backDisabled={createMutation.isPending}
        icon={
          <div className="flex size-[2em] shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <IconBrandCloudflare className="size-[1em]" />
          </div>
        }
        footer={<StepIndicator steps={domainSteps} activeIndex={stepIndex} />}
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-[1.5em] py-[1.25em]">
        {error ? (
          <p className="text-sm text-destructive">
            Failed to load form schema: {(error as Error).message}
          </p>
        ) : isLoading || !schema ? null : stepFields.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No fields for this step.
          </p>
        ) : (
          <FormFields
            fields={stepFields}
            values={values}
            onChange={handleChange}
            variant="notion"
          />
        )}
      </div>

      <DialogFooter className="border-t px-[1.5em] py-[1em]">
        <Button
          type="button"
          variant="ghost"
          onClick={handleBack}
          disabled={createMutation.isPending}
        >
          Back
        </Button>
        <Button
          type="button"
          onClick={handleNext}
          disabled={isLoading || !schema || !canContinue || createMutation.isPending}
        >
          {createMutation.isPending
            ? 'Creating…'
            : isLastStep
              ? 'Create domain'
              : 'Next'}
        </Button>
      </DialogFooter>
    </>
  )
}