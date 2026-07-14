import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconCheck,
  IconChevronLeft,
  IconEye,
  IconEyeOff,
  IconKey,
  IconLoader2,
  IconRefresh,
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
import { LinodeAccountPickList } from '@/components/linode-account-pick-card'
import { LinodePlanTable } from '@/components/linode-plan-table'
import { LinodeRegionSelect } from '@/components/linode-region-select'
import { MeSshKeyCreateDialog } from '@/components/me-ssh-key-create-dialog'
import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import {
  createLinodeInstance,
  creatableLinodeRegions,
  fetchLinodeCreateImages,
  fetchLinodeCreateRegions,
  fetchLinodeCreateSshKeys,
  pickDefaultSshKeyIds,
  syncLinodeManagedKeys,
  fetchLinodeCreateTags,
  fetchLinodeCreateTypes,
  LINODE_CREATE_CATALOG_STALE_MS,
  shouldRetryLinodeCreateCatalogQuery,
  formatPlanHourly,
  formatPlanMonthly,
  formatPlanRam,
  formatPlanStorage,
  plansForTab,
  type CreateLinodeInstanceResponse,
  type LinodeImage,
  type LinodeRegion,
  type LinodeType,
} from '@/lib/linode-create-api'
import {
  formatTakenLabelsHint,
  isLinodeLabelTaken,
  suggestUniqueDeployLabel,
} from '@/lib/deploy-label'
import { generateSecurePassword } from '@/lib/generate-password'
import { notify } from '@/lib/notifications'
import type { LinodeCreateFormStepId } from '@/lib/linode-create-dialog-size'
import {
  managedKeyForLinodeKey,
  missingUploadableManagedKeys,
} from '@/lib/linode-managed-key-match'
import { pickPreferredLinodeImage } from '@/lib/linode-image-defaults'
import { pickPreferredLinodeRegion } from '@/lib/linode-region-defaults'
import { OsBrandIcon } from '@/lib/os-brand-icon'

type WizardPhase = 'form' | 'creating' | 'done'

type FormStepId = LinodeCreateFormStepId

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
    description: 'Select instance size and pricing.',
  },
  {
    id: 'details',
    label: 'Details',
    description: 'Name and tags for the instance.',
  },
  {
    id: 'security',
    label: 'Security',
    description: 'SSH keys and root password.',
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

function defaultLabelFromImage(imageId: string): string {
  const slug = imageId.replace(/^linode\//, '')
  const base = slug.split(/[/.-]/)[0] ?? 'linode'
  return base.toLowerCase()
}

function regionDisplayLabel(region: LinodeRegion | undefined): string {
  if (!region) {
    return '—'
  }
  return region.label?.trim() || region.id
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
  region,
  image,
  plan,
  label,
  tags,
  sshKeyLabels,
  hasRootPassword,
}: {
  accountLabel: string
  region: LinodeRegion | undefined
  image: LinodeImage | undefined
  plan: LinodeType | undefined
  label: string
  tags: string[]
  sshKeyLabels: string[]
  hasRootPassword: boolean
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-muted/10 px-3">
      <SummaryRow label="Account">{accountLabel}</SummaryRow>
      <SummaryRow label="Region">
        {regionDisplayLabel(region)}
        {region?.id ? (
          <span className="ml-1.5 font-normal text-muted-foreground">
            ({region.id})
          </span>
        ) : null}
      </SummaryRow>
      <SummaryRow label="OS">
        {image ? (
          <span className="inline-flex items-center gap-1.5">
            <OsBrandIcon
              osName={image.label}
              linodeImageId={image.id}
              vendor={image.vendor}
              className="size-3.5"
            />
            {image.label}
          </span>
        ) : (
          '—'
        )}
      </SummaryRow>
      <SummaryRow label="Plan">
        {plan ? (
          <div className="space-y-0.5">
            <div>{plan.label}</div>
            <div className="text-xs font-normal text-muted-foreground">
              {plan.vcpus} vCPU · {formatPlanRam(plan.memory)} RAM ·{' '}
              {formatPlanStorage(plan.disk)} storage ·{' '}
              {formatPlanMonthly(plan.price.monthly)}/mo (
              {formatPlanHourly(plan.price.hourly)}/hr)
            </div>
          </div>
        ) : (
          '—'
        )}
      </SummaryRow>
      <SummaryRow label="Label">{label}</SummaryRow>
      <SummaryRow label="Tags">
        {tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <Badge
                key={tag}
                variant="outline"
                className="border-[#00b050]/30 bg-[#00b050]/10 font-normal text-[#00b050]"
              >
                {tag}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="font-normal text-muted-foreground">None</span>
        )}
      </SummaryRow>
      <SummaryRow label="SSH keys">
        {sshKeyLabels.length > 0 ? (
          <ul className="space-y-0.5 font-normal">
            {sshKeyLabels.map((keyLabel) => (
              <li key={keyLabel}>{keyLabel}</li>
            ))}
          </ul>
        ) : (
          <span className="font-normal text-muted-foreground">None</span>
        )}
      </SummaryRow>
      <SummaryRow label="Root password">
        {hasRootPassword ? (
          <span className="font-normal text-muted-foreground">Configured</span>
        ) : (
          <span className="font-normal text-muted-foreground">Not set</span>
        )}
      </SummaryRow>
    </div>
  )
}

export type LinodeDeployConfig = {
  accountId: string
  accountLabel: string
  region: string
  regionLabel: string
  image: string
  imageLabel: string
  instanceType: string
  planLabel: string
  label: string
  tags: string[]
  rootPass: string
  authorizedSshKeyIds: number[]
}

export type LinodeCreateServerPanelProps = {
  active: boolean
  accountId?: string
  initialAccountLabel?: string
  initialLabel?: string
  takenLabels?: string[]
  deploymentMode?: boolean
  onBack?: () => void
  onCreated?: (result: CreateLinodeInstanceResponse) => void
  onConfigured?: (config: LinodeDeployConfig) => void
  onCancel?: () => void
  onBusyChange?: (busy: boolean) => void
  onStepChange?: (stepId: FormStepId | undefined) => void
}

export function LinodeCreateServerPanel({
  active,
  accountId: initialAccountId = '',
  initialAccountLabel,
  initialLabel = '',
  takenLabels = [],
  deploymentMode = false,
  onBack,
  onCreated,
  onConfigured,
  onCancel,
  onBusyChange,
  onStepChange,
}: LinodeCreateServerPanelProps) {
  const queryClient = useQueryClient()
  const [selectedAccountId, setSelectedAccountId] = React.useState(initialAccountId)
  const [phase, setPhase] = React.useState<WizardPhase>('form')
  const [stepIndex, setStepIndex] = React.useState(0)
  const [region, setRegion] = React.useState('')
  const [image, setImage] = React.useState('')
  const [planTab, setPlanTab] = React.useState('shared')
  const [instanceType, setInstanceType] = React.useState('')
  const [label, setLabel] = React.useState('')
  const [selectedTags, setSelectedTags] = React.useState<string[]>([])
  const [customTag, setCustomTag] = React.useState('')
  const [rootPass, setRootPass] = React.useState('')
  const [rootPassVisible, setRootPassVisible] = React.useState(false)
  const [selectedKeyIds, setSelectedKeyIds] = React.useState<number[]>([])
  const [createMeKeyOpen, setCreateMeKeyOpen] = React.useState(false)
  const [result, setResult] = React.useState<CreateLinodeInstanceResponse | null>(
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
              description: 'Choose a Linode account.',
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
    setRegion('')
    setImage('')
    setPlanTab('shared')
    setInstanceType('')
    setLabel('')
    setSelectedTags([])
    setCustomTag('')
    setRootPass('')
    setRootPassVisible(false)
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
    queryKey: ['section-list', 'linode-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/linode-accounts'),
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

  const regionsQuery = useQuery({
    queryKey: ['linode-create-regions', accountId],
    queryFn: () => fetchLinodeCreateRegions(accountId),
    enabled: active && accountId.length > 0,
    staleTime: LINODE_CREATE_CATALOG_STALE_MS,
    retry: shouldRetryLinodeCreateCatalogQuery,
  })

  const imagesQuery = useQuery({
    queryKey: ['linode-create-images', accountId],
    queryFn: () => fetchLinodeCreateImages(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const sshKeysQuery = useQuery({
    queryKey: ['linode-create-ssh-keys', accountId],
    queryFn: () => fetchLinodeCreateSshKeys(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const mePersonName = sshKeysQuery.data?.me_person_name ?? 'Me'
  const meHasKeys = sshKeysQuery.data?.me_has_keys ?? false
  const accountSshKeys = sshKeysQuery.data?.keys ?? []
  const managedKeys = sshKeysQuery.data?.managed_keys ?? []
  const missingManagedKeys = React.useMemo(
    () => missingUploadableManagedKeys(managedKeys),
    [managedKeys],
  )
  const managedOnLinodeCount = React.useMemo(
    () => managedKeys.filter((key) => key.on_linode).length,
    [managedKeys],
  )

  const syncManagedKeysMutation = useMutation({
    mutationFn: () => syncLinodeManagedKeys(accountId),
    onSuccess: (data) => {
      queryClient.setQueryData(['linode-create-ssh-keys', accountId], data)
      const syncedIds = data.managed_keys
        .filter(
          (key): key is typeof key & { linode_key_id: number } =>
            key.on_linode && typeof key.linode_key_id === 'number',
        )
        .map((key) => key.linode_key_id)
      setSelectedKeyIds((current) => [...new Set([...current, ...syncedIds])])
      notify.success(
        syncedIds.length > 0
          ? `Added ${syncedIds.length} SelfOS key${syncedIds.length === 1 ? '' : 's'} to Linode`
          : 'SelfOS managed keys are already on Linode',
      )
    },
    onError: (error) => {
      notify.error(
        error instanceof Error
          ? error.message
          : 'Failed to add SelfOS keys to Linode',
      )
    },
  })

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

  React.useEffect(() => {
    if (
      active &&
      currentStep?.id === 'security' &&
      sshKeysQuery.isFetched &&
      !meHasKeys
    ) {
      setCreateMeKeyOpen(true)
    }
  }, [active, currentStep?.id, meHasKeys, sshKeysQuery.isFetched])

  React.useEffect(() => {
    if (active && currentStep?.id === 'security' && !rootPass.trim()) {
      setRootPass(generateSecurePassword())
    }
  }, [active, currentStep?.id])

  const refreshMeKeys = React.useCallback(async () => {
    if (!accountId) {
      return
    }
    try {
      const data = await syncLinodeManagedKeys(accountId)
      queryClient.setQueryData(['linode-create-ssh-keys', accountId], data)
      const syncedIds = data.managed_keys
        .filter(
          (key): key is typeof key & { linode_key_id: number } =>
            key.on_linode && typeof key.linode_key_id === 'number',
        )
        .map((key) => key.linode_key_id)
      if (syncedIds.length > 0) {
        setSelectedKeyIds(syncedIds)
      }
    } catch {
      void queryClient.invalidateQueries({
        queryKey: ['linode-create-ssh-keys', accountId],
      })
    }
  }, [accountId, queryClient])

  const tagsQuery = useQuery({
    queryKey: ['linode-create-tags', accountId],
    queryFn: () => fetchLinodeCreateTags(accountId),
    enabled: active && accountId.length > 0,
    staleTime: 60_000,
  })

  const typesQuery = useQuery({
    queryKey: ['linode-create-types', accountId, region],
    queryFn: () => fetchLinodeCreateTypes(accountId, region),
    enabled: active && accountId.length > 0 && region.length > 0,
    staleTime: LINODE_CREATE_CATALOG_STALE_MS,
    retry: shouldRetryLinodeCreateCatalogQuery,
  })

  React.useEffect(() => {
    if (initialLabel) {
      setLabel(suggestUniqueDeployLabel(initialLabel, takenLabels))
    }
  }, [active, initialLabel, takenLabels])

  React.useEffect(() => {
    if (!region && regionsQuery.data?.length) {
      const preferred = pickPreferredLinodeRegion(
        creatableLinodeRegions(regionsQuery.data),
      )
      if (preferred) {
        setRegion(preferred.id)
      }
    }
  }, [region, regionsQuery.data])

  React.useEffect(() => {
    if (
      !region ||
      typesQuery.isLoading ||
      !typesQuery.isFetched ||
      (typesQuery.data?.length ?? 0) > 0
    ) {
      return
    }
    const fallback = creatableLinodeRegions(regionsQuery.data ?? []).find(
      (candidate) => candidate.id !== region,
    )
    if (fallback) {
      setRegion(fallback.id)
    }
  }, [region, regionsQuery.data, typesQuery.data, typesQuery.isFetched, typesQuery.isLoading])

  React.useEffect(() => {
    if (!image && imagesQuery.data?.length) {
      const preferred =
        pickPreferredLinodeImage(imagesQuery.data) ?? imagesQuery.data[0]
      setImage(preferred.id)
      setLabel((current) => current || initialLabel || defaultLabelFromImage(preferred.id))
    }
  }, [image, imagesQuery.data, initialLabel])

  React.useEffect(() => {
    if (image) {
      setLabel((current) => current || defaultLabelFromImage(image))
    }
  }, [image])

  React.useEffect(() => {
    if (!typesQuery.data || !instanceType) {
      return
    }
    const stillVisible = typesQuery.data.some((plan) => plan.id === instanceType)
    if (!stillVisible) {
      setInstanceType('')
    }
  }, [instanceType, typesQuery.data])

  React.useEffect(() => {
    if (!typesQuery.data?.length || instanceType) {
      return
    }
    const visiblePlans = plansForTab(typesQuery.data, planTab)
    if (visiblePlans[0]) {
      setInstanceType(visiblePlans[0].id)
    }
  }, [instanceType, planTab, typesQuery.data])

  const stepError = React.useCallback(
    (stepId: FormStepId | undefined): string | undefined => {
      if (!stepId || phase !== 'form') {
        return undefined
      }
      switch (stepId) {
        case 'account':
          return !accountId ? 'Select a Linode account.' : undefined
        case 'region':
          return accountId && !region ? 'Region is required.' : undefined
        case 'os':
          return !image ? 'Choose an operating system.' : undefined
        case 'plan':
          return region && !instanceType ? 'Select a Linode plan.' : undefined
        case 'details': {
          const trimmed = label.trim()
          if (!trimmed) {
            return 'Linode label is required.'
          }
          if (isLinodeLabelTaken(trimmed, takenLabels)) {
            return `Label "${trimmed}" is already used on this Linode account.`
          }
          return undefined
        }
        case 'security':
          if (!meHasKeys) {
            return `Create an SSH key for ${mePersonName} before continuing.`
          }
          if (missingManagedKeys.length > 0) {
            return `Add ${mePersonName}'s managed keys to Linode before continuing.`
          }
          if (selectedKeyIds.length === 0) {
            return `Select at least one SSH key for ${mePersonName}.`
          }
          if (deploymentMode && !rootPass.trim()) {
            return 'Root password is required for deployment.'
          }
          if (rootPass.trim().length > 0 && rootPass.trim().length < 8) {
            return 'Root password must be at least 8 characters.'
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
      instanceType,
      label,
      phase,
      region,
      rootPass,
      deploymentMode,
      meHasKeys,
      mePersonName,
      missingManagedKeys.length,
      selectedKeyIds.length,
      takenLabels,
    ],
  )

  const labelConflict = label.trim()
    ? isLinodeLabelTaken(label, takenLabels)
    : false
  const takenLabelsHint = formatTakenLabelsHint(takenLabels)

  const selectedRegion = React.useMemo(
    () => (regionsQuery.data ?? []).find((item) => item.id === region),
    [region, regionsQuery.data],
  )

  const selectedImage = React.useMemo(
    () => (imagesQuery.data ?? []).find((item) => item.id === image),
    [image, imagesQuery.data],
  )

  const selectedPlan = React.useMemo(
    () => (typesQuery.data ?? []).find((item) => item.id === instanceType),
    [instanceType, typesQuery.data],
  )

  const selectedSshKeyLabels = React.useMemo(
    () =>
      accountSshKeys
        .filter((key) => selectedKeyIds.includes(key.id))
        .map((key) => key.label),
    [accountSshKeys, selectedKeyIds],
  )

  const currentStepError = stepError(currentStep?.id)
  const canContinue = !currentStepError

  const createMutation = useMutation({
    mutationFn: () =>
      createLinodeInstance(accountId, {
        region,
        instance_type: instanceType,
        label: label.trim(),
        image,
        root_pass: rootPass.trim() || undefined,
        authorized_ssh_key_ids: selectedKeyIds,
        tags: selectedTags,
      }),
    onSuccess: (data) => {
      setResult(data)
      setPhase('done')
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      void queryClient.invalidateQueries({ queryKey: ['entity-detail'] })
      void queryClient.invalidateQueries({
        queryKey: ['server-access', data.server_id],
      })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'servers', data.server_id],
      })
      onCreated?.(data)
      const accessNote =
        data.server_access_granted > 0
          ? ` · ${data.server_access_granted} server access granted`
          : ''
      notify.success(`Linode "${data.label}" is being created${accessNote}`)
    },
    onError: (error) => {
      setPhase('form')
      notify.error(
        error instanceof Error ? error.message : 'Failed to create Linode',
      )
    },
  })

  const locked = phase === 'creating'

  React.useEffect(() => {
    onBusyChange?.(locked)
  }, [locked, onBusyChange])

  const handleGenerateRootPass = () => {
    setRootPass(generateSecurePassword())
    setRootPassVisible(true)
  }

  const toggleKey = (keyId: number) => {
    setSelectedKeyIds((current) =>
      current.includes(keyId)
        ? current.filter((id) => id !== keyId)
        : [...current, keyId],
    )
  }

  const toggleTag = (tag: string) => {
    setSelectedTags((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag],
    )
  }

  const addCustomTag = () => {
    const tag = customTag.trim()
    if (!tag) {
      return
    }
    setSelectedTags((current) =>
      current.includes(tag) ? current : [...current, tag],
    )
    setCustomTag('')
  }

  const handleCreate = () => {
    const securityStepError = stepError('security')
    if (securityStepError) {
      notify.error(securityStepError)
      return
    }

    if (deploymentMode) {
      onConfigured?.({
        accountId,
        accountLabel: selectedAccountLabel,
        region,
        regionLabel: regionDisplayLabel(selectedRegion),
        image,
        imageLabel: selectedImage?.label ?? image,
        instanceType,
        planLabel: selectedPlan?.label ?? instanceType,
        label: label.trim(),
        tags: selectedTags,
        rootPass: rootPass.trim(),
        authorizedSshKeyIds: selectedKeyIds,
      })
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
          <LinodeAccountPickList
            accounts={accountsQuery.data ?? []}
            selectedId={selectedAccountId}
            isLoading={accountsQuery.isLoading}
            emptyMessage="No Linode accounts yet. Add one from the Linode Accounts section first."
            onSelect={(id) => setSelectedAccountId(id)}
          />
        )
      case 'region':
        return (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              You can use our{' '}
              <a
                href="https://www.linode.com/speedtest/"
                target="_blank"
                rel="noreferrer"
                className="font-medium hover:underline"
                style={{ color: linodeBrandColor }}
              >
                speedtest page
              </a>{' '}
              to find the best region for your current location.
            </p>
            <div className="grid gap-1.5">
              <Label htmlFor="linode-create-region">Region</Label>
              <LinodeRegionSelect
                id="linode-create-region"
                value={region}
                onValueChange={setRegion}
                regions={regionsQuery.data ?? []}
                disabled={
                  !accountId ||
                  regionsQuery.isLoading ||
                  (regionsQuery.data?.length ?? 0) === 0
                }
                placeholder={
                  regionsQuery.isLoading ? 'Loading regions…' : 'Select a region'
                }
              />
              {regionsQuery.isError ? (
                <p className="text-xs text-destructive">
                  Failed to load regions. Restart the backend if this persists.
                </p>
              ) : null}
            </div>
          </div>
        )
      case 'os': {
        const selectedImage = (imagesQuery.data ?? []).find(
          (item) => item.id === image,
        )

        return (
          <div className="space-y-3">
            {selectedImage ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="gap-1.5 border-[#00b050]/30 bg-[#00b050]/10 py-1 pr-1 pl-2.5 text-[#00b050]"
                >
                  <OsBrandIcon
                    osName={selectedImage.label}
                    linodeImageId={selectedImage.id}
                    vendor={selectedImage.vendor}
                    className="size-3.5"
                  />
                  {selectedImage.label}
                  <button
                    type="button"
                    className="rounded-sm p-0.5 hover:bg-[#00b050]/15"
                    onClick={() => setImage('')}
                    aria-label="Clear selected OS"
                  >
                    <IconX className="size-3" />
                  </button>
                </Badge>
              </div>
            ) : null}
            <div className="grid gap-1.5">
              <Label htmlFor="linode-create-image">Linux distribution</Label>
              <Select value={image} onValueChange={setImage}>
                <SelectTrigger id="linode-create-image" className="w-full">
                  <SelectValue placeholder="Select a distribution" />
                </SelectTrigger>
                <SelectContent {...dialogSelectContentProps}>
                  {(imagesQuery.data ?? []).map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      <OsBrandIcon
                        osName={item.label}
                        linodeImageId={item.id}
                        vendor={item.vendor}
                      />
                      {item.label}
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
          <LinodePlanTable
            plans={typesQuery.data ?? []}
            planTab={planTab}
            selectedPlanId={instanceType}
            regionSelected={Boolean(region)}
            isLoading={typesQuery.isPending || typesQuery.isFetching}
            error={typesQuery.error}
            onPlanTabChange={setPlanTab}
            onPlanSelect={setInstanceType}
          />
        )
      case 'details':
        return (
          <div className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="linode-create-label">Linode label</Label>
              <Input
                id="linode-create-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="e.g. ubuntu"
                aria-invalid={labelConflict}
                className={labelConflict ? 'border-destructive' : undefined}
              />
              {labelConflict ? (
                <p className="text-xs text-destructive">
                  This label is already used on your Linode account.
                </p>
              ) : takenLabelsHint ? (
                <p className="text-xs text-muted-foreground">{takenLabelsHint}</p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label>Tags</Label>
              {selectedTags.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {selectedTags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="gap-1.5 border-[#00b050]/30 bg-[#00b050]/10 py-1 pr-1 pl-2.5 text-[#00b050]"
                    >
                      {tag}
                      <button
                        type="button"
                        className="rounded-sm p-0.5 hover:bg-[#00b050]/15"
                        onClick={() => toggleTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                      >
                        <IconX className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : null}
              {tagsQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading tags…</p>
              ) : tagsQuery.isError ? (
                <p className="text-xs text-destructive">
                  Failed to load Linode tags. You can still add custom tags below.
                </p>
              ) : (tagsQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No tags on this Linode account yet. Add a custom tag below.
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
                      {tagsQuery.data?.map((tag) => (
                        <tr
                          key={tag.label}
                          className="border-b last:border-b-0 hover:bg-muted/20"
                        >
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="checkbox"
                              checked={selectedTags.includes(tag.label)}
                              onChange={() => toggleTag(tag.label)}
                              className="size-4 accent-[#00b050]"
                              aria-label={`Select tag ${tag.label}`}
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top font-medium">
                            {tag.label}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  id="linode-create-custom-tag"
                  value={customTag}
                  onChange={(event) => setCustomTag(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      addCustomTag()
                    }
                  }}
                  placeholder="Add custom tag"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={addCustomTag}
                  disabled={!customTag.trim()}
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
              Review the configuration below. Creating this Linode will provision
              a new instance on your account and add it to SelfOS.
            </p>
            <CreateReviewSummary
              accountLabel={selectedAccountLabel}
              region={selectedRegion}
              image={selectedImage}
              plan={selectedPlan}
              label={label.trim()}
              tags={selectedTags}
              sshKeyLabels={selectedSshKeyLabels}
              hasRootPassword={rootPass.trim().length > 0}
            />
          </div>
        )
      case 'security':
        return (
          <div className="space-y-4">
            <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <Label className="text-sm">{mePersonName}&apos;s managed keys</Label>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Keys owned by {mePersonName} in SelfOS are synced to Linode
                    and used for server access after create.
                  </p>
                  {sshKeysQuery.isFetched ? (
                    <p className="text-[11px] text-muted-foreground">
                      {managedKeys.length} key{managedKeys.length === 1 ? '' : 's'}
                      {managedOnLinodeCount > 0
                        ? ` · ${managedOnLinodeCount} on Linode`
                        : ''}
                      {selectedKeyIds.length > 0
                        ? ` · ${selectedKeyIds.length} selected for install`
                        : ''}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-col gap-1.5">
                  {!meHasKeys ? (
                    <Button
                      type="button"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setCreateMeKeyOpen(true)}
                    >
                      <IconKey className="size-3.5" />
                      Create key
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={
                        syncManagedKeysMutation.isPending ||
                        missingManagedKeys.length === 0
                      }
                      onClick={() => syncManagedKeysMutation.mutate()}
                    >
                      {syncManagedKeysMutation.isPending ? (
                        <IconLoader2 className="size-3.5 animate-spin" />
                      ) : (
                        <IconKey className="size-3.5" />
                      )}
                      Add to Linode
                    </Button>
                  )}
                </div>
              </div>

              {sshKeysQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">
                  Checking {mePersonName}&apos;s keys…
                </p>
              ) : !meHasKeys ? (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  {mePersonName} has no SSH keys yet. Create one to continue —
                  it will be uploaded to Linode and used for root access.
                </div>
              ) : managedKeys.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No managed keys found for {mePersonName}.
                </p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {managedKeys.map((key) => (
                    <div
                      key={key.person_key_id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-background px-3 py-2 text-sm"
                    >
                      <span className="font-medium">{key.key_name}</span>
                      <Badge
                        variant={key.on_linode ? 'secondary' : 'outline'}
                        className={
                          key.on_linode
                            ? 'border-[#00b050]/30 bg-[#00b050]/10 text-[#007a38]'
                            : key.uploadable
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'border-border text-muted-foreground'
                        }
                      >
                        {key.on_linode
                          ? 'On Linode'
                          : key.uploadable
                            ? 'Not on Linode'
                            : 'Name only'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}

              {missingManagedKeys.length > 0 ? (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  {missingManagedKeys.length} uploadable managed key
                  {missingManagedKeys.length === 1 ? '' : 's'} not yet on
                  Linode. Click Add to Linode, then select them below.
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label>Linode account keys</Label>
                {selectedKeyIds.length > 0 ? (
                  <span className="text-[11px] text-muted-foreground">
                    {selectedKeyIds.length} selected
                  </span>
                ) : (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    None selected
                  </span>
                )}
              </div>
              {accountSshKeys.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No SSH keys on this Linode account yet. Add SelfOS managed keys
                  above or use a root password.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="w-10 px-3 py-2" />
                        <th className="px-3 py-2">Key name</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accountSshKeys.map((key) => {
                        const managedMatch = managedKeyForLinodeKey(
                          key,
                          managedKeys,
                        )
                        return (
                          <tr
                            key={key.id}
                            className="border-b last:border-b-0 hover:bg-muted/20"
                          >
                            <td className="px-3 py-2.5 align-top">
                              <input
                                type="checkbox"
                                checked={selectedKeyIds.includes(key.id)}
                                onChange={() => toggleKey(key.id)}
                                className="size-4 accent-[#00b050]"
                                aria-label={`Select SSH key ${key.label}`}
                              />
                            </td>
                            <td className="px-3 py-2.5 align-top font-medium">
                              {key.label}
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              {managedMatch ? (
                                <Badge
                                  variant="outline"
                                  className="border-[#00b050]/30 bg-[#00b050]/10 text-[#007a38]"
                                >
                                  SelfOS · {managedMatch.key_name}
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  Linode only
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="linode-create-root-pass">Root password</Label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Input
                    id="linode-create-root-pass"
                    type={rootPassVisible ? 'text' : 'password'}
                    value={rootPass}
                    onChange={(event) => setRootPass(event.target.value)}
                    placeholder="Enter a password"
                    className="pr-10 font-mono"
                    autoComplete="new-password"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-1/2 right-1 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={rootPassVisible ? 'Hide password' : 'Show password'}
                    onClick={() => setRootPassVisible((current) => !current)}
                  >
                    {rootPassVisible ? (
                      <IconEyeOff className="size-4" />
                    ) : (
                      <IconEye className="size-4" />
                    )}
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={handleGenerateRootPass}
                >
                  <IconRefresh className="size-4" />
                  Generate
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Generated automatically and saved on the server record plus{' '}
                {mePersonName}&apos;s server access entry.
              </p>
            </div>

          </div>
        )
      default:
        return null
    }
  }

  return (
    <>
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
                backgroundColor: `${linodeBrandColor}22`,
                color: linodeBrandColor,
              }}
            >
              <LinodeBrandIcon size="md" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[1em] font-semibold tracking-tight">
                {deploymentMode ? 'Server configuration' : 'Create Linode'}
              </h2>
              <p className="text-[0.75em] text-muted-foreground">
                {phase === 'creating'
                  ? 'Provisioning your instance…'
                  : phase === 'done'
                    ? 'Linode created successfully.'
                    : deploymentMode && hasLockedAccount && selectedAccountLabel
                      ? `Configure the Linode for deployment on ${selectedAccountLabel}.`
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
              style={{ color: linodeBrandColor }}
            />
            <p className="text-sm font-medium">Creating Linode instance…</p>
            <p className="text-xs text-muted-foreground">
              This may take a minute while Linode provisions your server.
            </p>
          </div>
        ) : phase === 'done' && result ? (
          <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <IconCheck className="size-6" />
            </div>
            <div>
              <p className="text-sm font-medium">Linode created</p>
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
                regionsQuery.isLoading ||
                imagesQuery.isLoading ||
                !canContinue
              }
              style={
                isLastStep ? { backgroundColor: linodeBrandColor } : undefined
              }
              className={isLastStep ? 'gap-1.5 hover:opacity-90' : undefined}
            >
              {currentStep?.id === 'review' ? (
                deploymentMode ? (
                  'Continue'
                ) : (
                  <>
                    <IconServer className="size-4" />
                    Create Linode
                  </>
                )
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
    <MeSshKeyCreateDialog
      open={createMeKeyOpen}
      onOpenChange={setCreateMeKeyOpen}
      personName={mePersonName}
      onCreated={refreshMeKeys}
    />
    </>
  )
}