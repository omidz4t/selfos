import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconCheck,
  IconChevronLeft,
  IconLoader2,
  IconServer,
  IconX,
} from '@tabler/icons-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { HetznerAccountPickList } from '@/components/hetzner-account-pick-card'
import { HetznerPlanTable } from '@/components/hetzner-plan-table'
import { HetznerRegionSelect } from '@/components/hetzner-region-select'
import { useHetznerServerNames } from '@/hooks/use-hetzner-server-names'
import { apiGet } from '@/lib/api'
import {
  formatTakenLabelsHint,
  isLinodeLabelTaken,
  suggestUniqueDeployLabel,
} from '@/lib/deploy-label'
import { entityIdFrom } from '@/lib/entity-id'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import {
  createHetznerServer,
  dedupeHetznerImages,
  fetchHetznerCreateImages,
  fetchHetznerCreateLabels,
  fetchHetznerCreateLocations,
  fetchHetznerCreateSshKeys,
  fetchHetznerCreateTypeCatalog,
  formatPlanHourly,
  formatPlanMonthly,
  formatHetznerPlanRam,
  formatPlanStorage,
  catalogPlanToHetznerType,
  catalogPlansForTab,
  isPlanAvailableInLocation,
  locationDisplayLabel,
  pickCheapestCatalogPlanInLocation,
  pickDefaultSshKeyIds,
  pickPreferredHetznerLocation,
  type CreateHetznerServerResponse,
  type HetznerImage,
  type HetznerLocation,
  type HetznerType,
} from '@/lib/hetzner-create-api'
import type { HetznerCreateFormStepId } from '@/lib/hetzner-create-dialog-size'
import { pickPreferredHetznerImage } from '@/lib/hetzner-image-defaults'
import { notify } from '@/lib/notifications'
import { OsBrandIcon } from '@/lib/os-brand-icon'

type WizardPhase = 'form' | 'creating' | 'done'

type FormStepId = HetznerCreateFormStepId

type FormStep = {
  id: FormStepId
  label: string
  description: string
}

const baseCreateSteps: FormStep[] = [
  {
    id: 'region',
    label: 'Region',
    description: 'Choose a data center region.',
  },
  {
    id: 'os',
    label: 'OS',
    description: 'Choose a Linux distribution.',
  },
  {
    id: 'plan',
    label: 'Plan',
    description: 'Select server size and pricing.',
  },
  {
    id: 'details',
    label: 'Details',
    description: 'Name and tags for the instance.',
  },
  {
    id: 'security',
    label: 'Security',
    description: 'SSH keys for server access.',
  },
  {
    id: 'review',
    label: 'Review',
    description: 'Confirm your selections before creating.',
  },
]

const dialogSelectContentProps = {
  position: 'popper' as const,
  className: 'z-[200]',
}

function StepIndicator({
  steps,
  activeIndex,
}: {
  steps: FormStep[]
  activeIndex: number
}) {
  return (
    <div className="flex flex-wrap items-center gap-[0.5em] text-[0.7em] text-muted-foreground">
      {steps.map((step, index) => {
        const active = index <= activeIndex
        return (
          <React.Fragment key={step.id}>
            {index > 0 ? (
              <div
                className={`h-px w-[1em] ${active ? 'bg-primary/50' : 'bg-border'}`}
              />
            ) : null}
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

function defaultNameFromImage(imageName: string): string {
  const base = imageName.split(/[/.-]/)[0] ?? 'server'
  return base.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 63)
}

function SummaryRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1 border-b border-border/50 py-2.5 text-sm last:border-b-0 sm:grid-cols-[7.5rem_1fr] sm:gap-3">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0 font-medium">{children}</div>
    </div>
  )
}

function CreateReviewSummary({
  accountLabel,
  location,
  image,
  plan,
  name,
  labels,
  sshKeyNames,
}: {
  accountLabel: string
  location: HetznerLocation | undefined
  image: HetznerImage | undefined
  plan: HetznerType | undefined
  name: string
  labels: string[]
  sshKeyNames: string[]
}) {
  const currency = plan?.price.currency ?? 'EUR'

  return (
    <div className="overflow-hidden rounded-lg border bg-muted/10 px-3">
      <SummaryRow label="Account">{accountLabel}</SummaryRow>
      <SummaryRow label="Region">
        {locationDisplayLabel(location)}
        {location?.name ? (
          <span className="ml-1.5 font-normal text-muted-foreground">
            ({location.name})
          </span>
        ) : null}
      </SummaryRow>
      <SummaryRow label="OS">
        {image ? (
          <span className="inline-flex items-center gap-1.5">
            <OsBrandIcon osName={image.description} className="size-3.5" />
            {image.description}
          </span>
        ) : (
          '—'
        )}
      </SummaryRow>
      <SummaryRow label="Plan">
        {plan ? (
          <div className="space-y-0.5">
            <div>{plan.description}</div>
            <div className="text-xs font-normal text-muted-foreground">
              {plan.cores} vCPU · {formatHetznerPlanRam(plan.memory)} RAM ·{' '}
              {formatPlanStorage(plan.disk)} storage ·{' '}
              {formatPlanMonthly(plan.price.monthly, currency)}/mo (
              {formatPlanHourly(plan.price.hourly, currency)}/hr)
            </div>
          </div>
        ) : (
          '—'
        )}
      </SummaryRow>
      <SummaryRow label="Label">{name}</SummaryRow>
      <SummaryRow label="Tags">
        {labels.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {labels.map((label) => (
              <Badge
                key={label}
                variant="outline"
                className="border-[#d50c2d]/30 bg-[#d50c2d]/10 font-normal text-[#d50c2d]"
              >
                {label}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="font-normal text-muted-foreground">None</span>
        )}
      </SummaryRow>
      <SummaryRow label="SSH keys">
        {sshKeyNames.length > 0 ? (
          <ul className="space-y-0.5 font-normal">
            {sshKeyNames.map((keyName) => (
              <li key={keyName}>{keyName}</li>
            ))}
          </ul>
        ) : (
          <span className="font-normal text-muted-foreground">None</span>
        )}
      </SummaryRow>
    </div>
  )
}

export type HetznerCreateServerPanelProps = {
  active: boolean
  accountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onCreated?: (result: CreateHetznerServerResponse) => void
  onCancel?: () => void
  onBusyChange?: (busy: boolean) => void
  onStepChange?: (stepId: FormStepId | undefined) => void
}

export function HetznerCreateServerPanel({
  active,
  accountId: initialAccountId = '',
  initialAccountLabel,
  onBack,
  onCreated,
  onCancel,
  onBusyChange,
  onStepChange,
}: HetznerCreateServerPanelProps) {
  const queryClient = useQueryClient()
  const [selectedAccountId, setSelectedAccountId] = React.useState(initialAccountId)
  const [phase, setPhase] = React.useState<WizardPhase>('form')
  const [stepIndex, setStepIndex] = React.useState(0)
  const [location, setLocation] = React.useState('')
  const [image, setImage] = React.useState('')
  const [planTab, setPlanTab] = React.useState('')
  const [planTabTouched, setPlanTabTouched] = React.useState(false)
  const [serverType, setServerType] = React.useState('')
  const [name, setName] = React.useState('')
  const [selectedLabels, setSelectedLabels] = React.useState<string[]>([])
  const [customLabel, setCustomLabel] = React.useState('')
  const [selectedKeyIds, setSelectedKeyIds] = React.useState<number[]>([])
  const [result, setResult] = React.useState<CreateHetznerServerResponse | null>(
    null,
  )

  const hasLockedAccount = initialAccountId.trim().length > 0
  const steps = React.useMemo<FormStep[]>(
    () =>
      hasLockedAccount
        ? baseCreateSteps
        : [
            {
              id: 'account',
              label: 'Account',
              description: 'Choose a Hetzner account.',
            },
            ...baseCreateSteps,
          ],
    [hasLockedAccount],
  )

  const accountId = initialAccountId || selectedAccountId
  const currentStep = steps[stepIndex]
  const isLastStep = stepIndex === steps.length - 1

  React.useEffect(() => {
    onStepChange?.(currentStep?.id)
  }, [currentStep?.id, onStepChange])

  const reset = React.useCallback(() => {
    setSelectedAccountId(initialAccountId)
    setPhase('form')
    setStepIndex(0)
    setLocation('')
    setImage('')
    setPlanTab('')
    setPlanTabTouched(false)
    setServerType('')
    setName('')
    setSelectedLabels([])
    setCustomLabel('')
    setSelectedKeyIds([])
    setResult(null)
  }, [initialAccountId])

  React.useEffect(() => {
    if (!active) {
      reset()
    }
  }, [active, reset])

  React.useEffect(() => {
    if (initialAccountId) {
      setSelectedAccountId(initialAccountId)
    }
  }, [initialAccountId])

  const accountsQuery = useQuery({
    queryKey: ['section-list', 'hetzner-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/hetzner-accounts'),
    enabled: active && !hasLockedAccount,
    staleTime: 30_000,
  })

  const selectedAccountLabel = React.useMemo(() => {
    if (initialAccountLabel) {
      return initialAccountLabel
    }
    const account = (accountsQuery.data ?? []).find(
      (row) => entityIdFrom(row.id) === accountId,
    )
    return account ? String(account.account_email ?? accountId) : accountId
  }, [accountId, accountsQuery.data, initialAccountLabel])

  const locationsQuery = useQuery({
    queryKey: ['hetzner-create-locations', accountId],
    queryFn: () => fetchHetznerCreateLocations(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const imagesQuery = useQuery({
    queryKey: ['hetzner-create-images', accountId],
    queryFn: () => fetchHetznerCreateImages(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const availableImages = React.useMemo(
    () => dedupeHetznerImages(imagesQuery.data ?? []),
    [imagesQuery.data],
  )

  const sshKeysQuery = useQuery({
    queryKey: ['hetzner-create-ssh-keys', accountId],
    queryFn: () => fetchHetznerCreateSshKeys(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const labelsQuery = useQuery({
    queryKey: ['hetzner-create-labels', accountId],
    queryFn: () => fetchHetznerCreateLabels(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const { names: takenServerNames } = useHetznerServerNames(
    accountId,
    active && accountId.length > 0,
  )

  const accountSshKeys = sshKeysQuery.data?.keys ?? []

  React.useEffect(() => {
    if (!sshKeysQuery.data) {
      return
    }
    setSelectedKeyIds((current) => {
      if (current.length > 0) {
        return current
      }
      return pickDefaultSshKeyIds(sshKeysQuery.data)
    })
  }, [sshKeysQuery.data])

  const catalogQuery = useQuery({
    queryKey: ['hetzner-create-type-catalog', accountId],
    queryFn: () => fetchHetznerCreateTypeCatalog(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const catalogPlans = catalogQuery.data?.plans ?? []

  React.useEffect(() => {
    if (!location && locationsQuery.data?.length) {
      const preferred = pickPreferredHetznerLocation(locationsQuery.data)
      if (preferred) {
        setLocation(preferred.name)
      }
    }
  }, [location, locationsQuery.data])

  React.useEffect(() => {
    if (!image && availableImages.length > 0) {
      const preferred =
        pickPreferredHetznerImage(availableImages) ?? availableImages[0]
      setImage(preferred.name)
      const defaultName = suggestUniqueDeployLabel(
        defaultNameFromImage(preferred.name),
        takenServerNames,
      )
      setName((current) => current || defaultName)
    }
  }, [availableImages, image, takenServerNames])

  React.useEffect(() => {
    if (image) {
      setName((current) => {
        if (current) {
          return current
        }
        return suggestUniqueDeployLabel(
          defaultNameFromImage(image),
          takenServerNames,
        )
      })
    }
  }, [image, takenServerNames])

  React.useEffect(() => {
    setServerType('')
    setPlanTab('')
    setPlanTabTouched(false)
  }, [location])

  React.useEffect(() => {
    if (!location || !serverType || catalogPlans.length === 0) {
      return
    }
    const plan = catalogPlans.find((entry) => entry.name === serverType)
    if (!plan || !isPlanAvailableInLocation(plan, location)) {
      setServerType('')
    }
  }, [catalogPlans, location, serverType])

  React.useEffect(() => {
    if (
      !location ||
      catalogPlans.length === 0 ||
      serverType ||
      planTabTouched
    ) {
      return
    }
    const cheapest = pickCheapestCatalogPlanInLocation(catalogPlans, location)
    if (!cheapest) {
      return
    }
    setPlanTab(cheapest.category)
    setServerType(cheapest.name)
  }, [catalogPlans, location, planTabTouched, serverType])

  const handlePlanTabChange = React.useCallback(
    (tabId: string) => {
      setPlanTabTouched(true)
      setPlanTab(tabId)
      if (!location || catalogPlans.length === 0) {
        return
      }
      const visiblePlans = catalogPlansForTab(catalogPlans, tabId, location)
      const stillVisible = visiblePlans.some(
        (plan) =>
          plan.name === serverType && isPlanAvailableInLocation(plan, location),
      )
      if (!stillVisible) {
        const cheapest = pickCheapestCatalogPlanInLocation(visiblePlans, location)
        setServerType(cheapest?.name ?? '')
      }
    },
    [catalogPlans, location, serverType],
  )

  const handlePlanSelect = React.useCallback((planName: string) => {
    setPlanTabTouched(true)
    setServerType(planName)
  }, [])

  const stepError = React.useCallback(
    (stepId: FormStepId | undefined): string | undefined => {
      if (!stepId || phase !== 'form') {
        return undefined
      }
      switch (stepId) {
        case 'account':
          return !accountId ? 'Select a Hetzner account.' : undefined
        case 'region':
          return accountId && !location ? 'Region is required.' : undefined
        case 'os':
          return !image ? 'Choose an operating system.' : undefined
        case 'plan':
          return location && !serverType ? 'Select a server plan.' : undefined
        case 'details': {
          const trimmed = name.trim()
          if (!trimmed) {
            return 'Server label is required.'
          }
          if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(trimmed)) {
            return 'Server label must be a valid hostname (lowercase letters, numbers, hyphens).'
          }
          if (isLinodeLabelTaken(trimmed, takenServerNames)) {
            return `Name "${trimmed}" is already used on this Hetzner account.`
          }
          return undefined
        }
        case 'security':
          if (selectedKeyIds.length === 0) {
            return 'Select at least one SSH key. Hetzner requires SSH keys for new servers.'
          }
          return undefined
        case 'review':
          return undefined
        default:
          return undefined
      }
    },
    [
      accountId,
      image,
      location,
      name,
      phase,
      selectedKeyIds.length,
      serverType,
      takenServerNames,
    ],
  )

  const takenNamesHint = React.useMemo(
    () => formatTakenLabelsHint(takenServerNames, 'Hetzner'),
    [takenServerNames],
  )

  const selectedLocation = React.useMemo(
    () => (locationsQuery.data ?? []).find((item) => item.name === location),
    [location, locationsQuery.data],
  )

  const selectedImage = React.useMemo(
    () => availableImages.find((item) => item.name === image),
    [availableImages, image],
  )

  const selectedPlan = React.useMemo(() => {
    const plan = catalogPlans.find((item) => item.name === serverType)
    if (!plan || !location) {
      return undefined
    }
    return catalogPlanToHetznerType(plan, location)
  }, [catalogPlans, location, serverType])

  const selectedSshKeyNames = React.useMemo(
    () =>
      accountSshKeys
        .filter((key) => selectedKeyIds.includes(key.id))
        .map((key) => key.name),
    [accountSshKeys, selectedKeyIds],
  )

  const currentStepError = stepError(currentStep?.id)
  const canContinue = !currentStepError

  const createMutation = useMutation({
    mutationFn: () =>
      createHetznerServer(accountId, {
        location,
        server_type: serverType,
        name: name.trim(),
        image,
        authorized_ssh_key_ids: selectedKeyIds,
        labels: selectedLabels,
      }),
    onSuccess: (data) => {
      setResult(data)
      setPhase('done')
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      void queryClient.invalidateQueries({ queryKey: ['entity-detail'] })
      void queryClient.invalidateQueries({
        queryKey: ['hetzner-account-stats-servers'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['hetzner-account-stats-invoices'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['hetzner-account-stats-plans'],
      })
      onCreated?.(data)
      notify.success(`Hetzner "${data.label}" is being created`)
    },
    onError: (error) => {
      setPhase('form')
      notify.error(
        error instanceof Error ? error.message : 'Failed to create Hetzner server',
      )
    },
  })

  const locked = phase === 'creating'

  React.useEffect(() => {
    onBusyChange?.(locked)
  }, [locked, onBusyChange])

  const toggleKey = (keyId: number) => {
    setSelectedKeyIds((current) =>
      current.includes(keyId)
        ? current.filter((id) => id !== keyId)
        : [...current, keyId],
    )
  }

  const toggleLabel = (label: string) => {
    setSelectedLabels((current) =>
      current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label],
    )
  }

  const addCustomLabel = () => {
    const label = customLabel.trim()
    if (!label) {
      return
    }
    setSelectedLabels((current) =>
      current.includes(label) ? current : [...current, label],
    )
    setCustomLabel('')
  }

  const handleCreate = () => {
    const securityStepError = stepError('security')
    if (securityStepError) {
      notify.error(securityStepError)
      return
    }
    setPhase('creating')
    createMutation.mutate()
  }

  const handleNext = () => {
    if (!currentStep) {
      return
    }
    if (currentStepError) {
      notify.error(currentStepError)
      return
    }
    if (isLastStep) {
      handleCreate()
      return
    }
    setStepIndex((current) => Math.min(current + 1, steps.length - 1))
  }

  const handleBack = () => {
    if (locked) {
      return
    }
    if (phase === 'done') {
      onCancel?.() ?? onBack?.()
      return
    }
    if (stepIndex === 0) {
      onBack?.() ?? onCancel?.()
      return
    }
    setStepIndex((current) => Math.max(current - 1, 0))
  }

  const renderStepContent = () => {
    if (!currentStep) {
      return null
    }

    switch (currentStep.id) {
      case 'account':
        return (
          <HetznerAccountPickList
            accounts={accountsQuery.data ?? []}
            selectedId={selectedAccountId}
            isLoading={accountsQuery.isLoading}
            emptyMessage="No Hetzner accounts yet. Add one from the Hetzner Accounts section first."
            onSelect={(id) => setSelectedAccountId(id)}
          />
        )
      case 'region':
        return (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              You can use our{' '}
              <a
                href="https://docs.hetzner.com/cloud/servers/overview/"
                target="_blank"
                rel="noreferrer"
                className="font-medium hover:underline"
                style={{ color: hetznerBrandColor }}
              >
                location overview
              </a>{' '}
              to find the best region for your current location.
            </p>
            <div className="grid gap-1.5">
              <Label htmlFor="hetzner-create-location">Region</Label>
              <HetznerRegionSelect
                id="hetzner-create-location"
                value={location}
                onValueChange={setLocation}
                locations={locationsQuery.data ?? []}
                disabled={
                  !accountId ||
                  locationsQuery.isLoading ||
                  (locationsQuery.data?.length ?? 0) === 0
                }
                placeholder={
                  locationsQuery.isLoading ? 'Loading regions…' : 'Select a region'
                }
              />
              {locationsQuery.isError ? (
                <p className="text-xs text-destructive">
                  Failed to load locations. Restart the backend if this persists.
                </p>
              ) : null}
            </div>
          </div>
        )
      case 'os': {
        const currentImage = availableImages.find((item) => item.name === image)

        return (
          <div className="space-y-3">
            {currentImage ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="gap-1.5 border-[#d50c2d]/30 bg-[#d50c2d]/10 py-1 pr-1 pl-2.5 text-[#d50c2d]"
                >
                  <OsBrandIcon
                    osName={currentImage.description}
                    className="size-3.5"
                  />
                  {currentImage.description}
                  <button
                    type="button"
                    className="rounded-sm p-0.5 hover:bg-[#d50c2d]/15"
                    onClick={() => setImage('')}
                    aria-label="Clear selected OS"
                  >
                    <IconX className="size-3" />
                  </button>
                </Badge>
              </div>
            ) : null}
            <div className="grid gap-1.5">
              <Label htmlFor="hetzner-create-image">Linux distribution</Label>
              <Select value={image} onValueChange={setImage}>
                <SelectTrigger id="hetzner-create-image" className="w-full">
                  <SelectValue placeholder="Select a distribution" />
                </SelectTrigger>
                <SelectContent {...dialogSelectContentProps}>
                  {availableImages.map((item) => (
                    <SelectItem key={item.name} value={item.name}>
                      <OsBrandIcon osName={item.description} />
                      {item.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )
      }
      case 'plan':
        return (
          <HetznerPlanTable
            catalog={catalogQuery.data}
            selectedLocation={location}
            planTab={planTab}
            selectedPlanName={serverType}
            locationSelected={Boolean(location)}
            isLoading={catalogQuery.isPending || catalogQuery.isFetching}
            error={catalogQuery.error}
            onPlanTabChange={handlePlanTabChange}
            onPlanSelect={handlePlanSelect}
          />
        )
      case 'details':
        return (
          <div className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="hetzner-create-name">Server label</Label>
              <Input
                id="hetzner-create-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. ubuntu"
              />
              {takenNamesHint ? (
                <p className="text-xs text-muted-foreground">{takenNamesHint}</p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label>Tags</Label>
              {selectedLabels.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {selectedLabels.map((label) => (
                    <Badge
                      key={label}
                      variant="outline"
                      className="gap-1.5 border-[#d50c2d]/30 bg-[#d50c2d]/10 py-1 pr-1 pl-2.5 text-[#d50c2d]"
                    >
                      {label}
                      <button
                        type="button"
                        className="rounded-sm p-0.5 hover:bg-[#d50c2d]/15"
                        onClick={() => toggleLabel(label)}
                        aria-label={`Remove label ${label}`}
                      >
                        <IconX className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : null}
              {labelsQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading tags…</p>
              ) : labelsQuery.isError ? (
                <p className="text-xs text-destructive">
                  Failed to load Hetzner tags. You can still add custom tags below.
                </p>
              ) : (labelsQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No tags on this Hetzner account yet. Add a custom tag below.
                </p>
              ) : (
                <div className="max-h-[min(14rem,36vh)] overflow-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 border-b bg-muted/30 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="w-10 px-3 py-2" />
                        <th className="px-3 py-2">Tag</th>
                      </tr>
                    </thead>
                    <tbody>
                      {labelsQuery.data?.map((item) => (
                        <tr
                          key={item.label}
                          className="border-b last:border-b-0 hover:bg-muted/20"
                        >
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="checkbox"
                              checked={selectedLabels.includes(item.label)}
                              onChange={() => toggleLabel(item.label)}
                              className="size-4 accent-[#d50c2d]"
                              aria-label={`Select tag ${item.label}`}
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top font-medium">
                            {item.label}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  id="hetzner-create-custom-label"
                  value={customLabel}
                  onChange={(event) => setCustomLabel(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      addCustomLabel()
                    }
                  }}
                  placeholder="Add custom tag"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={addCustomLabel}
                  disabled={!customLabel.trim()}
                >
                  Add
                </Button>
              </div>
            </div>
          </div>
        )
      case 'review':
        return (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Review the configuration below. Creating this server will provision a
              new instance on your Hetzner account and add it to SelfOS.
            </p>
            <CreateReviewSummary
              accountLabel={selectedAccountLabel}
              location={selectedLocation}
              image={selectedImage}
              plan={selectedPlan}
              name={name.trim()}
              labels={selectedLabels}
              sshKeyNames={selectedSshKeyNames}
            />
          </div>
        )
      case 'security':
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>SSH keys</Label>
              {sshKeysQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading SSH keys…</p>
              ) : accountSshKeys.length === 0 ? (
                <p className="text-xs text-destructive">
                  No SSH keys found on this Hetzner account. Add a public key to
                  ~/.ssh/id_ed25519.pub and retry.
                </p>
              ) : (
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="w-10 px-3 py-2" />
                        <th className="px-3 py-2">Key name</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accountSshKeys.map((key) => (
                        <tr
                          key={key.id}
                          className="border-b last:border-b-0 hover:bg-muted/20"
                        >
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="checkbox"
                              checked={selectedKeyIds.includes(key.id)}
                              onChange={() => toggleKey(key.id)}
                              className="size-4 accent-[#d50c2d]"
                              aria-label={`Select SSH key ${key.name}`}
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top font-medium">
                            {key.name}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )
      default:
        return null
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <DialogHeader className="shrink-0 space-y-[0.75em] border-b px-[1.5em] py-[1em] pr-[3em]">
        <div className="flex items-center gap-[0.5em]">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-[2em] shrink-0"
            onClick={handleBack}
            disabled={locked}
            aria-label="Back"
          >
            <IconChevronLeft className="size-[1.1em]" />
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-[0.5em]">
            <div
              className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${hetznerBrandColor}22`,
                color: hetznerBrandColor,
              }}
            >
              <HetznerBrandIcon size="md" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[1em] font-semibold tracking-tight">
                Create Hetzner
              </h2>
              <p className="text-[0.75em] text-muted-foreground">
                {phase === 'creating'
                  ? 'Provisioning your server…'
                  : phase === 'done'
                    ? 'Server created successfully.'
                    : hasLockedAccount && selectedAccountLabel
                      ? `Deploy on ${selectedAccountLabel}.`
                      : currentStep?.description}
              </p>
            </div>
          </div>
        </div>
        {phase === 'form' ? (
          <StepIndicator steps={steps} activeIndex={stepIndex} />
        ) : null}
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-[1.5em] py-[1.25em]">
        {phase === 'creating' ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <IconLoader2
              className="size-8 animate-spin"
              style={{ color: hetznerBrandColor }}
            />
            <p className="text-sm font-medium">Creating Hetzner instance…</p>
            <p className="text-xs text-muted-foreground">
              This may take a minute while Hetzner provisions your server.
            </p>
          </div>
        ) : phase === 'done' && result ? (
          <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <IconCheck className="size-6" />
            </div>
            <div>
              <p className="text-sm font-medium">Hetzner created</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {result.label} · {result.status}
                {result.ipv4 ? ` · ${result.ipv4}` : ''}
              </p>
            </div>
          </div>
        ) : (
          <>
            {renderStepContent()}
            {currentStepError ? (
              <p className="mt-3 text-xs text-destructive">{currentStepError}</p>
            ) : null}
          </>
        )}
      </div>

      <DialogFooter className="shrink-0 border-t px-[1.5em] py-[1em]">
        {phase === 'form' ? (
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={handleBack}
              disabled={locked}
            >
              Back
            </Button>
            <Button
              type="button"
              onClick={handleNext}
              disabled={
                locked ||
                locationsQuery.isLoading ||
                imagesQuery.isLoading ||
                !canContinue
              }
              style={
                isLastStep ? { backgroundColor: hetznerBrandColor } : undefined
              }
              className={isLastStep ? 'gap-1.5 hover:opacity-90' : undefined}
            >
              {currentStep?.id === 'review' ? (
                <>
                    <IconServer className="size-4" />
                    Create Hetzner
                </>
              ) : (
                'Next'
              )}
            </Button>
          </>
        ) : phase === 'done' ? (
          <Button type="button" onClick={handleBack}>
            Done
          </Button>
        ) : null}
      </DialogFooter>
    </div>
  )
}