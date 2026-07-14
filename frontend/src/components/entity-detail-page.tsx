import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconAlertTriangle,
  IconChevronDown,
  IconChevronRight,
  IconCloud,
  IconDatabaseImport,
  IconEye,
  IconEyeOff,
  IconPlus,
  IconPower,
  IconRefresh,
  IconRocket,
  IconTerminal2,
  IconTrash,
} from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import {
  recordTitle,
  relationLabel,
} from '@/form-builder/values'
import { useEntityDetail, type RelationGroupCreate } from '@/hooks/use-entity-detail'

import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { PersonAvatar } from '@/lib/person-visual'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import {
  EntityPageShell,
  EntityPropertyRow,
} from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'

import {
  ImportMeSshKeysButton,
  isMePersonRecord,
} from '@/components/import-me-ssh-keys-button'
import { PersonContextMenu } from '@/components/person-context-menu'
import { PersonKeyContextMenu } from '@/components/person-key-context-menu'
import { TagAssignmentContextMenu } from '@/components/tag-assignment-context-menu'
import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { ServerDeleteDialog } from '@/components/server-delete-dialog'
import { ServerDeletingCard } from '@/components/server-deleting-card'
import { ServerShutdownDialog } from '@/components/server-shutdown-dialog'
import { TagCell } from '@/components/tag-cell'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { pastelAccentStyle } from '@/lib/app-colors'
import { apiGet, apiPut } from '@/lib/api'
import {
  inspectWalletTxToken,
  isTxIgnored,
} from '@/lib/wallet-tx-token'
import { entityIdFrom } from '@/lib/entity-id'
import {
  entityRecordRoute,
  sectionForTaggableType,
} from '@/lib/entity-record-route'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { AzureBrandIcon, azureBrandColor } from '@/lib/azure-brand'
import { OvhBrandIcon, ovhBrandColor } from '@/lib/ovh-brand'
import { ArvanBrandIcon } from '@/lib/arvan-brand'
import { useArvanAccountSync } from '@/hooks/use-arvan-account-sync'
import { brandForProviderSection } from '@/lib/provider-section-brand'
import { providerFaviconFromRecord } from '@/lib/provider-favicon'
import {
  isServerDeleting,
  isServerProvisioning,
  isServerUnavailable,
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { syncLinodeServerDelete } from '@/lib/server-delete-api'
import { useServerLinodeDeleteSync } from '@/hooks/use-server-linode-delete-sync'
import { useServerHetznerProvisionSync } from '@/hooks/use-server-hetzner-provision-sync'
import { useServerLinodeProvisionSync } from '@/hooks/use-server-linode-provision-sync'
import { ServerProvisioningCard } from '@/components/server-provisioning-card'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'
import { iconForSectionId } from '@/lib/section-icons'
import { useOpenSshSession } from '@/hooks/use-open-ssh-session'
import { useServerIntrospect } from '@/hooks/use-server-introspect'
import {
  isTestDockerServer,
  serverLabel,
  serverSshConfig,
  SSH_TEST_DOCKER,
  SSH_TEST_DOCKER_NAME,
  type SshConnectConfig,
} from '@/lib/ssh-ws'

import {
  formatPaidInvoiceTotals,
  paidInvoiceCount,
  summarizePaidServerInvoices,
} from '@/lib/server-invoice-totals'
import { RelationAddButton } from '@/components/relation-add-button'
import { useServerPeopleAccessSync } from '@/hooks/use-server-people-access-sync'
import { invalidateFinanceAssetQueries } from '@/hooks/use-finance-asset-dashboard'
import { syncPersonWallets, syncWallet } from '@/lib/wallet-api'
import { WalletTransactionsSection } from '@/components/wallet-transactions-section'
import {
  formatCryptoAmount,
  formatUsd,
  parseCryptoAmount,
  summarizeWalletBalances,
  buildUsdPriceMap,
  toUsd,
} from '@/lib/wallet-balances'
import { cn } from '@/lib/utils'
import { ServerAccessPeopleCards } from '@/components/server-access-people-cards'
import { PersonServerAccessCards } from '@/components/person-server-access-cards'
import { ServerDnsRecordWizard } from '@/components/server-dns-record-wizard'
import { findSection, type Section } from '@/sections'
import {
  deployedServicesForServer,
  deploymentServiceRoute,
  fetchDeployedServices,
} from '@/lib/deployment-api'

type EntityDetailPageProps = {
  section: Section
  recordId: string
}

function RelationSection({
  title,
  sectionId,
  count,
  create,
  onCreated,
  customAdd,
  collapsible = false,
  defaultCollapsed = false,
  children,
}: {
  title: string
  sectionId: string
  count: number
  create?: RelationGroupCreate
  onCreated: () => void
  customAdd?: React.ReactNode
  collapsible?: boolean
  defaultCollapsed?: boolean
  children: React.ReactNode
}) {
  const reduceMotion = useReducedMotion()
  const [expanded, setExpanded] = React.useState(
    collapsible ? !defaultCollapsed : true,
  )
  const Icon = iconForSectionId(sectionId)
  const createSection = create ? findSection(create.sectionId) : undefined

  const headerActions =
    customAdd ?? (createSection && create ? (
      <RelationAddButton
        section={createSection}
        variant="inline"
        initialValues={
          create.prefill
            ? create.prefill
            : create.prefillField && create.prefillValue
              ? { [create.prefillField]: create.prefillValue }
              : undefined
        }
        onCreated={() => onCreated()}
      />
    ) : null)

  const headerLabel = (
    <>
      <Icon className="size-4 shrink-0" stroke={1.75} />
      <h2 className="font-medium text-foreground">{title}</h2>
      <span className="text-xs tabular-nums">{count}</span>
      {collapsible ? (
        expanded ? (
          <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <IconChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
        )
      ) : null}
    </>
  )

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        {collapsible ? (
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left transition-colors hover:text-foreground"
            aria-expanded={expanded}
            aria-label={expanded ? `Collapse ${title}` : `Expand ${title}`}
            onClick={() => setExpanded((value) => !value)}
          >
            {headerLabel}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {headerLabel}
          </div>
        )}
        {headerActions ? <div className="ml-auto shrink-0">{headerActions}</div> : null}
      </div>
      {collapsible ? (
        <AnimatePresence initial={false}>
          {expanded ? (
            <motion.div
              key="relation-section-content"
              initial={reduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={
                reduceMotion ? undefined : { height: 0, opacity: 0 }
              }
              transition={{
                duration: reduceMotion ? 0 : 0.22,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="overflow-hidden"
            >
              {children}
            </motion.div>
          ) : null}
        </AnimatePresence>
      ) : (
        children
      )}
    </section>
  )
}

function ServerDnsRecordAddButton({
  serverId,
  serverRecord,
  onCreated,
}: {
  serverId: string
  serverRecord: Record<string, unknown>
  onCreated: () => void
}) {
  const [open, setOpen] = React.useState(false)

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        onClick={() => setOpen(true)}
        aria-label="Add DNS record"
        title="Add DNS record"
      >
        <IconPlus className="size-3.5" />
      </Button>
      <ServerDnsRecordWizard
        open={open}
        onOpenChange={setOpen}
        serverId={serverId}
        serverRecord={serverRecord}
        onCreated={onCreated}
      />
    </>
  )
}

export function EntityDetailPage({ section, recordId }: EntityDetailPageProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
    })
  }, [queryClient, recordId, section.id])

  useServerPeopleAccessSync(section.id, recordId)

  const openSshSession = useOpenSshSession()
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [accessDialogMode, setAccessDialogMode] = React.useState<
    'ssh' | 'introspect'
  >('ssh')
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [shutdownDialogOpen, setShutdownDialogOpen] = React.useState(false)
  const [deleteSyncPending, setDeleteSyncPending] = React.useState(false)
  const { startIntrospect, running: introspectRunning } = useServerIntrospect(
    recordId,
  )

  const walletSyncMutation = useMutation({
    mutationFn: () => syncWallet(recordId),
    onSuccess: (result) => {
      notify.success(result.message)
      refreshRelations()
      invalidateFinanceAssetQueries(queryClient)
    },
    onError: (err) => {
      notify.error(
        err instanceof Error ? err.message : 'Failed to sync wallet history',
      )
    },
  })

  const personWalletSyncMutation = useMutation({
    mutationFn: () => syncPersonWallets(recordId),
    onSuccess: (result) => {
      notify.success(result.message)
      refreshRelations()
      invalidateFinanceAssetQueries(queryClient)
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'people', recordId],
      })
    },
    onError: (err) => {
      notify.error(
        err instanceof Error
          ? err.message
          : 'Failed to sync person wallet history',
      )
    },
  })

  const walletTxIgnoreMutation = useMutation({
    mutationFn: async (ignored: boolean) => {
      return apiPut<Record<string, unknown>>(
        `/api/v1/wallet-transactions/${encodeURIComponent(recordId)}`,
        {
          ignored,
          category: ignored ? 'Scam' : '',
        },
      )
    },
    onSuccess: (_data, ignored) => {
      notify.success(
        ignored
          ? 'Marked as scam · ignored in finance totals'
          : 'Restored to finance totals',
      )
      refreshRelations()
      invalidateFinanceAssetQueries(queryClient)
      void queryClient.invalidateQueries({
        queryKey: ['section-list', 'wallet-transactions'],
      })
    },
    onError: (err) => {
      notify.error(
        err instanceof Error ? err.message : 'Failed to update scam flag',
      )
    },
  })

  const {
    data: tagAssignments = [],
    isLoading: assignmentsLoading,
  } = useSectionTagAssignments(section.taggableType)

  const { data: deployedServices = [] } = useQuery({
    queryKey: ['deployed-services'],
    queryFn: () => fetchDeployedServices(),
    enabled: section.id === 'servers',
    staleTime: 60_000,
  })

  const recordAssignments = React.useMemo(
    () => tagAssignments.filter((assignment) => assignment.taggable_id === recordId),
    [recordId, tagAssignments],
  )

  const SectionIcon = iconForSectionId(section.id)
  const record = data?.record
  const title = record ? recordTitle(record) : section.title
  const managedServices = React.useMemo(
    () => deployedServicesForServer(recordId, deployedServices),
    [deployedServices, recordId],
  )
  const isManagedServicesServer = section.id === 'servers' && managedServices.length > 0

  const forwardByField = React.useMemo(() => {
    const map = new Map(
      (data?.forwardRelations ?? []).map((relation) => [
        relation.field,
        relation,
      ]),
    )
    return map
  }, [data?.forwardRelations])

  const linodeAccount = forwardByField.get('linode_account_id')
  const hetznerAccount = forwardByField.get('hetzner_account_id')
  const ovhAccount = forwardByField.get('ovh_account_id')
  const azureAccount = forwardByField.get('azure_account_id')
  const arvanAccount = forwardByField.get('arvan_account_id')
  const providerAccount = forwardByField.get('provider_account_id')
  const isLinodeAccount = section.id === 'linode-accounts'
  const isHetznerAccount = section.id === 'hetzner-accounts'
  const isOvhAccount = section.id === 'ovh-accounts'
  const isAzureAccount = section.id === 'azure-accounts'
  const isLinodeServer = section.id === 'servers' && Boolean(linodeAccount?.record)
  const isHetznerServer = section.id === 'servers' && Boolean(hetznerAccount?.record)
  const isOvhServer = section.id === 'servers' && Boolean(ovhAccount?.record)
  const isAzureServer = section.id === 'servers' && Boolean(azureAccount?.record)
  const isArvanServer = section.id === 'servers' && Boolean(arvanAccount?.record)
  const arvanAccountId = arvanAccount?.recordId ?? ''
  const isLinodeBranded = isLinodeAccount || isLinodeServer
  const isHetznerBranded = isHetznerAccount || isHetznerServer
  const isOvhBranded = isOvhAccount || isOvhServer
  const isAzureBranded = isAzureAccount || isAzureServer
  const providerBrand = brandForProviderSection(section.id)

  const serverIsProvisioning =
    section.id === 'servers' &&
    record &&
    isServerProvisioning(String(record.status ?? ''))
  const serverIsDeleting =
    section.id === 'servers' &&
    record &&
    isServerDeleting(String(record.status ?? ''))
  const linodeInstanceId = String(record?.linode_instance_id ?? '').trim()
  const hasLinodeInstance = Boolean(linodeInstanceId)
  const serverStatus = String(record?.status ?? 'active')
  const canShutdownLinode =
    hasLinodeInstance &&
    !serverIsDeleting &&
    !serverIsProvisioning &&
    !isServerUnavailable(serverStatus)
  const hetznerServerId = String(record?.hetzner_server_id ?? '').trim()
  const { sync: syncArvanAccount, isSyncing: isArvanSyncing } =
    useArvanAccountSync()

  const handleServerRemoved = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['section-list', 'servers'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    navigate({ to: '/$sectionId', params: { sectionId: 'servers' } })
  }, [navigate, queryClient])

  const {
    syncNow: syncLinodeProvision,
    syncing: linodeProvisionSyncing,
    lastResult: linodeProvisionResult,
    lastCheckedAt: linodeProvisionCheckedAt,
    pollIntervalMs: linodeProvisionPollIntervalMs,
  } = useServerLinodeProvisionSync(
    recordId,
    Boolean(isLinodeServer && linodeInstanceId && serverIsProvisioning),
  )

  const {
    syncNow: syncHetznerProvision,
    syncing: hetznerProvisionSyncing,
    lastResult: hetznerProvisionResult,
    lastCheckedAt: hetznerProvisionCheckedAt,
    pollIntervalMs: hetznerProvisionPollIntervalMs,
  } = useServerHetznerProvisionSync(
    recordId,
    Boolean(isHetznerServer && hetznerServerId && serverIsProvisioning),
  )

  const {
    syncing: linodeDeleteSyncing,
    lastResult: linodeDeleteResult,
    lastCheckedAt: linodeDeleteCheckedAt,
    pollIntervalMs: linodeDeletePollIntervalMs,
  } = useServerLinodeDeleteSync(
    recordId,
    Boolean(hasLinodeInstance && serverIsDeleting),
    handleServerRemoved,
  )

  const handleDeleteSyncNow = React.useCallback(async () => {
    if (!hasLinodeInstance) {
      return
    }
    setDeleteSyncPending(true)
    try {
      const result = await syncLinodeServerDelete(recordId)
      if (!result.still_deleting) {
        handleServerRemoved()
      } else {
        void refreshRelations()
      }
    } catch (error) {
      notify.error(formatApiErrorMessage(error) || 'Failed to check delete status')
    } finally {
      setDeleteSyncPending(false)
    }
  }, [
    handleServerRemoved,
    hasLinodeInstance,
    recordId,
    refreshRelations,
  ])

  const providerIdFromAccount = entityIdFrom(providerAccount?.record?.provider_id)

  const { data: linkedProvider } = useQuery({
    queryKey: ['entity-detail-provider', providerIdFromAccount],
    queryFn: () =>
      apiGet<Record<string, unknown>>(
        `/api/v1/providers/${providerIdFromAccount}`,
      ),
    enabled: section.id === 'servers' && Boolean(providerIdFromAccount),
    staleTime: 60_000,
  })

  const { data: providerDirectory = [] } = useQuery({
    queryKey: ['section-list', 'providers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/providers'),
    enabled:
      section.id === 'servers' &&
      !linkedProvider &&
      Boolean(isLinodeServer || isHetznerServer || providerAccount?.record),
    staleTime: 60_000,
  })

  const resolvedProvider = React.useMemo(() => {
    if (linkedProvider) {
      return linkedProvider
    }

    const nameHint = isLinodeServer
      ? 'linode'
      : isHetznerServer
        ? 'hetzner'
        : null
    if (!nameHint) {
      return null
    }

    return (
      providerDirectory.find(
        (row) => String(row.name ?? '').trim().toLowerCase() === nameHint,
      ) ?? null
    )
  }, [isHetznerServer, isLinodeServer, linkedProvider, providerDirectory])

  const resolvedProviderId = entityIdFrom(resolvedProvider?.id)
  const resolvedProviderFavicon = providerFaviconFromRecord(resolvedProvider)

  const serverSubtitle = React.useMemo(() => {
    if (section.id !== 'servers' || !record) {
      return undefined
    }

    const parts: string[] = []
    const region = String(record.region ?? '').trim()
    const ipv4 = String(record.ipv4 ?? '').trim()
    const status = String(record.status ?? '').trim()
    const statusLabel = status ? serverStatusLabel(status) : ''

    if (region) {
      parts.push(region)
    }
    if (ipv4) {
      parts.push(ipv4)
    }
    if (statusLabel) {
      parts.push(statusLabel)
    }

    return parts.length > 0 ? parts.join(' · ') : undefined
  }, [record, section.id])

  const sshConfig: SshConnectConfig | null = React.useMemo(() => {
    if (section.id !== 'servers' || !record) {
      return null
    }
    return serverSshConfig(record)
  }, [record, section.id])

  const startServerIntrospect = () => {
    if (!record || !sshConfig) {
      return
    }
    if (isTestDockerServer(record)) {
      startIntrospect({ password: 'root' })
      return
    }
    setAccessDialogMode('introspect')
    setAccessDialogOpen(true)
  }

  const projectColor =
    section.id === 'projects' && record?.color
      ? String(record.color)
      : undefined

  const providerFavicon =
    section.id === 'providers' ? providerFaviconFromRecord(record) : null

  const providerSubtitle =
    section.id === 'providers' && record
      ? String(record.site_description ?? record.site_title ?? '').trim() || undefined
      : undefined

  const linodeAccountSubtitle = React.useMemo(() => {
    if (!isLinodeAccount || !record) {
      return undefined
    }

    const username = String(record.account_username ?? '').trim()
    return username || undefined
  }, [isLinodeAccount, record])

  const relationGroups = data?.relationGroups ?? []

  const peopleAccessGroup = React.useMemo(
    () =>
      section.id === 'servers'
        ? relationGroups.find((group) => group.key === 'server-access:server_id')
        : undefined,
    [relationGroups, section.id],
  )

  const personServerAccessGroup = React.useMemo(
    () =>
      section.id === 'people'
        ? relationGroups.find((group) => group.key === 'server-access:person_id')
        : undefined,
    [relationGroups, section.id],
  )

  const walletTransactionsGroup = React.useMemo(
    () =>
      section.id === 'wallets'
        ? relationGroups.find(
            (group) => group.key === 'wallet-transactions:wallet_id',
          )
        : section.id === 'people'
          ? relationGroups.find(
              (group) => group.key === 'wallet-transactions:person_id',
            )
          : undefined,
    [relationGroups, section.id],
  )

  const exchangeRatesQuery = useQuery({
    queryKey: ['exchange-rates', 'wallet-usd'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/exchange-rates'),
    enabled: section.id === 'wallets' || section.id === 'wallet-transactions',
    staleTime: 60_000,
  })

  const walletBalanceSummary = React.useMemo(() => {
    if (section.id !== 'wallets' || !record) {
      return null
    }
    const txs =
      walletTransactionsGroup?.items.map((item) => item.record) ?? []
    const summary = summarizeWalletBalances(record, txs)
    const prices = buildUsdPriceMap(exchangeRatesQuery.data ?? [])
    const currentUsd =
      summary.currentBalanceUsdHint ??
      toUsd(summary.currentBalance, summary.symbol, prices)
    const allTimeUsd =
      summary.allTimeReceivedUsd ??
      toUsd(summary.allTimeReceived, summary.symbol, prices)
    return { ...summary, currentUsd, allTimeUsd }
  }, [
    section.id,
    record,
    walletTransactionsGroup,
    exchangeRatesQuery.data,
  ])

  /** USD value at transaction time vs current market rate (detail page). */
  const walletTxUsdValuation = React.useMemo(() => {
    if (section.id !== 'wallet-transactions' || !record) {
      return null
    }
    const amount = parseCryptoAmount(record.amount)
    const symbol = String(record.asset_symbol ?? '')
      .trim()
      .toUpperCase()
    if (!symbol || !Number.isFinite(amount)) {
      return null
    }

    const storedUsd =
      typeof record.amount_usd === 'number' && Number.isFinite(record.amount_usd)
        ? record.amount_usd
        : typeof record.amount_usd === 'string' && record.amount_usd.trim()
          ? Number(record.amount_usd)
          : null
    const storedRate =
      typeof record.exchange_rate_usd === 'number' &&
      Number.isFinite(record.exchange_rate_usd) &&
      record.exchange_rate_usd > 0
        ? record.exchange_rate_usd
        : typeof record.exchange_rate_usd === 'string' &&
            record.exchange_rate_usd.trim()
          ? Number(record.exchange_rate_usd)
          : null

    let atTxUsd: number | null = null
    let atTxRate: number | null =
      storedRate !== null && Number.isFinite(storedRate) && storedRate > 0
        ? storedRate
        : null
    if (storedUsd !== null && Number.isFinite(storedUsd)) {
      atTxUsd = storedUsd
      if (atTxRate === null && amount !== 0) {
        atTxRate = storedUsd / amount
      }
    } else if (atTxRate !== null) {
      atTxUsd = amount * atTxRate
    }

    const prices = buildUsdPriceMap(exchangeRatesQuery.data ?? [])
    const nowRate = prices.get(symbol) ?? null
    const nowUsd = toUsd(amount, symbol, prices)

    return {
      amount,
      symbol,
      atTxUsd,
      atTxRate,
      nowUsd,
      nowRate,
      deltaUsd:
        atTxUsd !== null && nowUsd !== null ? nowUsd - atTxUsd : null,
    }
  }, [section.id, record, exchangeRatesQuery.data])

  const relationGroupsWithoutCustomAccess = React.useMemo(
    () =>
      relationGroups.filter((group) => {
        if (
          section.id === 'servers' &&
          group.key === 'server-access:server_id'
        ) {
          return false
        }
        if (
          section.id === 'people' &&
          group.key === 'server-access:person_id'
        ) {
          return false
        }
        if (
          section.id === 'wallets' &&
          group.key === 'wallet-transactions:wallet_id'
        ) {
          return false
        }
        if (
          section.id === 'people' &&
          group.key === 'wallet-transactions:person_id'
        ) {
          return false
        }
        if (
          section.id === 'servers' &&
          group.key === 'hetzner-invoice-items:server_id' &&
          !isHetznerServer
        ) {
          return false
        }
        return true
      }),
    [isHetznerServer, relationGroups, section.id],
  )

  const serverInvoiceGroup = React.useMemo(
    () =>
      section.id === 'servers'
        ? relationGroups.find(
            (group) => group.key === 'server-invoices:server_id',
          )
        : undefined,
    [relationGroups, section.id],
  )

  const paidTillNow = React.useMemo(() => {
    if (section.id !== 'servers' || !serverInvoiceGroup) {
      return null
    }

    const totals = summarizePaidServerInvoices(
      serverInvoiceGroup.items.map((item) => item.record),
    )

    return {
      label: formatPaidInvoiceTotals(totals),
      invoiceCount: paidInvoiceCount(totals),
    }
  }, [section.id, serverInvoiceGroup])

  return (
    <>
      <EntityPageShell
        section={section}
        recordId={recordId}
        title={title}
        subtitle={
          section.id === 'servers'
            ? serverSubtitle
            : isLinodeAccount
              ? linodeAccountSubtitle
              : providerSubtitle
        }
        icon={SectionIcon}
        iconImageSrc={providerFavicon}
        headerIcon={
          isLinodeBranded ? (
            <LinodeBrandIcon size="lg" />
          ) : isHetznerBranded ? (
            <HetznerBrandIcon size="lg" />
          ) : isOvhBranded ? (
            <OvhBrandIcon size="lg" />
          ) : section.id === 'people' && record ? (
            <PersonAvatar
              record={record}
              size="lg"
              className="text-muted-foreground"
            />
          ) : undefined
        }
        iconClassName={
          isLinodeBranded
            ? 'border border-[#00b050]/25 bg-[#00b050]/10'
            : isHetznerBranded
              ? 'border border-[#d50c2d]/25 bg-[#d50c2d]/10'
              : isOvhBranded
                ? providerBrand?.iconShellClass
                : projectColor
                  ? 'border border-border/50'
                  : undefined
        }
        iconStyle={projectColor ? pastelAccentStyle(projectColor) : undefined}
        headerClassName={
          isLinodeBranded
            ? 'bg-gradient-to-br from-[#00b050]/14 via-muted/50 to-background'
            : isHetznerBranded
              ? 'bg-gradient-to-br from-[#d50c2d]/14 via-muted/50 to-background'
              : isOvhBranded
                ? providerBrand?.headerGradientClass
                : isAzureBranded
                  ? providerBrand?.headerGradientClass
                  : undefined
        }
        isLoading={isLoading}
        error={error}
        headerExtra={
          section.id === 'wallet-transactions' && record ? (
            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const token = inspectWalletTxToken(record)
                const ignored = isTxIgnored(record)
                return (
                  <>
                    {token.badge ? (
                      <Badge
                        variant="outline"
                        title={token.detail ?? undefined}
                        className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                      >
                        <IconAlertTriangle
                          className="mr-1 size-3.5 shrink-0"
                          stroke={1.75}
                        />
                        {token.badge}
                      </Badge>
                    ) : null}
                    {ignored ? (
                      <Badge
                        variant="outline"
                        className="border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200"
                      >
                        Ignored · scam
                      </Badge>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={cn(
                        'gap-1.5',
                        !ignored &&
                          (token.likelySpam || !token.isNative) &&
                          'border-rose-500/35 bg-rose-500/10 text-rose-800 hover:bg-rose-500/15 hover:text-rose-900 dark:text-rose-200',
                      )}
                      disabled={walletTxIgnoreMutation.isPending}
                      title={
                        ignored
                          ? 'Remove scam mark and restore to income/cost totals'
                          : 'Mark as scam and ignore in finance totals'
                      }
                      onClick={() =>
                        walletTxIgnoreMutation.mutate(!ignored)
                      }
                    >
                      {ignored ? (
                        <IconEye className="size-4" stroke={1.75} />
                      ) : (
                        <IconEyeOff className="size-4" stroke={1.75} />
                      )}
                      {walletTxIgnoreMutation.isPending
                        ? ignored
                          ? 'Removing…'
                          : 'Marking…'
                        : ignored
                          ? 'Remove scam mark'
                          : 'Scam · ignore'}
                    </Button>
                  </>
                )
              })()}
            </div>
          ) : section.id === 'wallets' && record ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={walletSyncMutation.isPending}
              onClick={() => walletSyncMutation.mutate()}
            >
              <IconRefresh
                className={cn(
                  'size-4',
                  walletSyncMutation.isPending && 'animate-spin',
                )}
              />
              {walletSyncMutation.isPending
                ? 'Syncing history…'
                : 'Sync history'}
            </Button>
          ) : section.id === 'people' && record ? (
            <div className="flex flex-wrap items-center gap-2">
              {isMePersonRecord(record) ? (
                <ImportMeSshKeysButton
                  size="sm"
                  personId={recordId}
                  label="Import default keys"
                  busyLabel="Importing…"
                  onImported={() => refreshRelations()}
                />
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={personWalletSyncMutation.isPending}
                onClick={() => personWalletSyncMutation.mutate()}
                title="Link primary address (if set) and import transaction history for all wallets owned by this person"
              >
                <IconRefresh
                  className={cn(
                    'size-4',
                    personWalletSyncMutation.isPending && 'animate-spin',
                  )}
                />
                {personWalletSyncMutation.isPending
                  ? 'Syncing wallets…'
                  : 'Sync wallets'}
              </Button>
            </div>
          ) : (isLinodeAccount ||
            isHetznerAccount ||
            isOvhAccount ||
            isAzureAccount) &&
          record ? (
            <Badge
              variant={Boolean(record.is_active) ? 'default' : 'secondary'}
              style={
                Boolean(record.is_active)
                  ? {
                      backgroundColor: isHetznerAccount
                        ? `${hetznerBrandColor}e6`
                        : isOvhAccount
                          ? `${ovhBrandColor}e6`
                          : isAzureAccount
                            ? `${azureBrandColor}e6`
                            : `${linodeBrandColor}e6`,
                    }
                  : undefined
              }
            >
              {Boolean(record.is_active) ? 'Active' : 'Inactive'}
            </Badge>
          ) : section.id === 'servers' && record ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {record.status ? (
                  <Badge variant={serverStatusVariant(String(record.status))}>
                    {serverStatusLabel(String(record.status))}
                  </Badge>
                ) : null}
                {isManagedServicesServer ? (
                  <Badge variant="outline">Managed services</Badge>
                ) : null}
                {isLinodeServer && linodeAccount?.record ? (
                  <EntityRelationPropertyLink
                    sectionId="linode-accounts"
                    recordId={linodeAccount.recordId}
                    leading={<LinodeBrandIcon size="md" />}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#00b050]/30 bg-[#00b050]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#00b050]/45 hover:bg-[#00b050]/15"
                  >
                    {relationLabel(linodeAccount.record, ['account_email'])}
                  </EntityRelationPropertyLink>
                ) : null}
                {isHetznerServer && hetznerAccount?.record ? (
                  <EntityRelationPropertyLink
                    sectionId="hetzner-accounts"
                    recordId={hetznerAccount.recordId}
                    leading={<HetznerBrandIcon size="md" />}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#d50c2d]/30 bg-[#d50c2d]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#d50c2d]/45 hover:bg-[#d50c2d]/15"
                  >
                    {relationLabel(hetznerAccount.record, [
                      'account_email',
                      'account_name',
                    ])}
                  </EntityRelationPropertyLink>
                ) : null}
                {isOvhServer && ovhAccount?.record ? (
                  <EntityRelationPropertyLink
                    sectionId="ovh-accounts"
                    recordId={ovhAccount.recordId}
                    leading={<OvhBrandIcon size="md" />}
                    className={
                      brandForProviderSection('ovh-accounts')
                        ?.accountLinkChipClass
                    }
                  >
                    {relationLabel(ovhAccount.record, [
                      'account_email',
                      'account_name',
                    ])}
                  </EntityRelationPropertyLink>
                ) : null}
                {isAzureServer && azureAccount?.record ? (
                  <EntityRelationPropertyLink
                    sectionId="azure-accounts"
                    recordId={azureAccount.recordId}
                    leading={<AzureBrandIcon size="md" />}
                    className={
                      brandForProviderSection('azure-accounts')
                        ?.accountLinkChipClass
                    }
                  >
                    {relationLabel(azureAccount.record, [
                      'account_email',
                      'account_name',
                      'subscription_name',
                    ])}
                  </EntityRelationPropertyLink>
                ) : null}
                {isArvanServer && arvanAccount?.record ? (
                  <EntityRelationPropertyLink
                    sectionId="arvan-accounts"
                    recordId={arvanAccount.recordId}
                    leading={<ArvanBrandIcon size="md" />}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#00a0e9]/30 bg-[#00a0e9]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#00a0e9]/45 hover:bg-[#00a0e9]/15"
                  >
                    {relationLabel(arvanAccount.record, [
                      'account_email',
                      'account_name',
                    ])}
                  </EntityRelationPropertyLink>
                ) : null}
                {resolvedProvider && resolvedProviderId ? (
                  <EntityRelationPropertyLink
                    sectionId="providers"
                    recordId={resolvedProviderId}
                    leading={
                      resolvedProviderFavicon ? (
                        <img
                          src={resolvedProviderFavicon}
                          alt=""
                          className="size-3.5 shrink-0 object-contain"
                        />
                      ) : (
                        <IconCloud
                          className="size-3.5 shrink-0 text-muted-foreground"
                          stroke={1.75}
                        />
                      )
                    }
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary/35 hover:bg-muted/50"
                  >
                    {recordTitle(resolvedProvider)}
                  </EntityRelationPropertyLink>
                ) : null}
                {providerAccount?.record && !resolvedProvider ? (
                  <EntityRelationPropertyLink
                    sectionId="provider-accounts"
                    recordId={providerAccount.recordId}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-xs font-medium"
                  >
                    {relationLabel(providerAccount.record, [
                      'account_name',
                      'account_email',
                    ])}
                  </EntityRelationPropertyLink>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {isArvanServer && arvanAccountId ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isArvanSyncing}
                    onClick={() => {
                      syncArvanAccount(arvanAccountId)
                      void queryClient.invalidateQueries({
                        queryKey: ['entity-detail', 'servers', recordId],
                      })
                    }}
                  >
                    <IconDatabaseImport className="size-4" />
                    {isArvanSyncing ? 'Syncing…' : 'Sync from Arvan'}
                  </Button>
                ) : null}
                {sshConfig && !serverIsDeleting ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (isTestDockerServer(record)) {
                          openSshSession(SSH_TEST_DOCKER_NAME, SSH_TEST_DOCKER)
                          return
                        }
                        setAccessDialogMode('ssh')
                        setAccessDialogOpen(true)
                      }}
                    >
                      <IconTerminal2 className="size-4" />
                      SSH
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={introspectRunning}
                      onClick={startServerIntrospect}
                    >
                      <IconDatabaseImport className="size-4" />
                      {introspectRunning ? 'Syncing…' : 'Sync from server'}
                    </Button>
                  </>
                ) : null}
                {canShutdownLinode ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShutdownDialogOpen(true)}
                  >
                    <IconPower className="size-4" />
                    Turn off
                  </Button>
                ) : null}
                {!serverIsDeleting ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setDeleteDialogOpen(true)}
                  >
                    <IconTrash className="size-4" />
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null
        }
        headerWrapper={
          section.id === 'people' && record
            ? (header) => (
                <PersonContextMenu
                  section={section}
                  record={record}
                  assignments={recordAssignments}
                  assignmentsLoading={assignmentsLoading}
                  onDefaultKeyChanged={refreshRelations}
                >
                  {header}
                </PersonContextMenu>
              )
            : undefined
        }
      >
        {record && data ? (
          <>
            {serverIsDeleting && hasLinodeInstance ? (
              <ServerDeletingCard
                serverName={serverLabel(record)}
                syncing={linodeDeleteSyncing || deleteSyncPending}
                lastCheckedAt={linodeDeleteCheckedAt}
                pollIntervalMs={linodeDeletePollIntervalMs}
                lastResult={linodeDeleteResult}
                onSync={() => void handleDeleteSyncNow()}
              />
            ) : null}

            {serverIsProvisioning && isLinodeServer ? (
              <ServerProvisioningCard
                provider="linode"
                serverName={serverLabel(record)}
                cloudStatus={linodeProvisionResult?.linode_status}
                selfosStatus={linodeProvisionResult?.status}
                syncing={linodeProvisionSyncing}
                lastCheckedAt={linodeProvisionCheckedAt}
                pollIntervalMs={linodeProvisionPollIntervalMs}
                onSync={syncLinodeProvision}
              />
            ) : null}

            {serverIsProvisioning && isHetznerServer ? (
              <ServerProvisioningCard
                provider="hetzner"
                serverName={serverLabel(record)}
                cloudStatus={hetznerProvisionResult?.hetzner_status}
                selfosStatus={hetznerProvisionResult?.status}
                syncing={hetznerProvisionSyncing}
                lastCheckedAt={hetznerProvisionCheckedAt}
                pollIntervalMs={hetznerProvisionPollIntervalMs}
                onSync={syncHetznerProvision}
              />
            ) : null}

            {isManagedServicesServer ? (
              <section className="space-y-2">
                {managedServices.map((service) => {
                  const AppIcon = service.app?.icon ?? IconRocket
                  const hostLabel =
                    service.domain ??
                    service.summary.ipv4 ??
                    service.summary.server_label
                  return (
                    <Button
                      key={service.jobId}
                      asChild
                      variant="outline"
                      className="h-auto w-full justify-start gap-3 px-4 py-3 text-left"
                    >
                      <Link {...deploymentServiceRoute(service.jobId)}>
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40"
                          style={
                            service.app
                              ? {
                                  backgroundColor: `${service.app.color}14`,
                                  borderColor: `${service.app.color}33`,
                                  color: service.app.color,
                                }
                              : undefined
                          }
                        >
                          <AppIcon className="size-5" stroke={1.5} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs text-muted-foreground">
                            Managed service
                          </span>
                          <span className="block font-medium">
                            {service.app?.label ?? service.summary.app}
                            {hostLabel ? ` · ${hostLabel}` : ''}
                          </span>
                        </span>
                      </Link>
                    </Button>
                  )
                })}
              </section>
            ) : null}

            <EntityPropertiesList
              fields={
                section.id === 'people' && !data.properties.includes('default_key_id')
                  ? [...data.properties, 'default_key_id']
                  : data.properties
              }
              record={record}
              forwardByField={forwardByField}
              alwaysShowFields={
                section.id === 'people'
                  ? ['default_key_id']
                  : section.id === 'servers'
                    ? ['ipv4', 'ipv6', 'hostname']
                    : []
              }
              skipInView={
                section.id === 'providers' || section.id === 'websites'
                  ? ['favicon']
                  : section.id === 'wallet-transactions'
                    ? // Friendly valuation rows below replace the raw fields.
                      ['amount_usd', 'exchange_rate_usd']
                    : []
              }
              extraRows={
                <>
                  {section.id === 'servers' && paidTillNow ? (
                    <EntityPropertyRow label="Paid till now">
                      <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-medium tabular-nums">
                          {paidTillNow.label ?? '—'}
                        </span>
                        {paidTillNow.invoiceCount > 0 ? (
                          <span className="text-xs text-muted-foreground">
                            {paidTillNow.invoiceCount} paid invoice
                            {paidTillNow.invoiceCount === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </span>
                    </EntityPropertyRow>
                  ) : null}
                  {section.id === 'wallets' && walletBalanceSummary ? (
                    <>
                      <EntityPropertyRow label="Current balance">
                        <span className="inline-flex flex-col gap-0.5">
                          <span className="font-medium tabular-nums">
                            {formatCryptoAmount(
                              walletBalanceSummary.currentBalance,
                              walletBalanceSummary.symbol || undefined,
                            )}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {walletBalanceSummary.currentUsd !== null
                              ? `now ≈ ${formatUsd(walletBalanceSummary.currentUsd)}`
                              : 'now USD: update crypto rates on Exchange Rates'}
                            <span className="mx-1 text-border">·</span>
                            {walletBalanceSummary.currentBalanceSource ===
                            'synced'
                              ? 'from chain sync'
                              : walletBalanceSummary.currentBalanceSource ===
                                  'computed'
                                ? 'from transactions'
                                : 'not enough data'}
                          </span>
                        </span>
                      </EntityPropertyRow>
                      <EntityPropertyRow label="All-time received">
                        <span className="inline-flex flex-col gap-0.5">
                          <span className="font-medium tabular-nums">
                            {formatCryptoAmount(
                              walletBalanceSummary.allTimeReceived,
                              walletBalanceSummary.symbol || undefined,
                            )}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {walletBalanceSummary.allTimeUsd !== null
                              ? `at tx ≈ ${formatUsd(walletBalanceSummary.allTimeUsd)}`
                              : 'at-tx USD: re-sync wallet history'}
                            <span className="mx-1 text-border">·</span>
                            {walletBalanceSummary.txCount} transaction
                            {walletBalanceSummary.txCount === 1 ? '' : 's'}
                          </span>
                        </span>
                      </EntityPropertyRow>
                    </>
                  ) : null}
                  {section.id === 'wallet-transactions' &&
                  walletTxUsdValuation ? (
                    <>
                      <EntityPropertyRow label="Value at transaction">
                        <span className="inline-flex flex-col gap-0.5">
                          <span className="font-medium tabular-nums">
                            {walletTxUsdValuation.atTxUsd !== null
                              ? formatUsd(walletTxUsdValuation.atTxUsd)
                              : '—'}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {walletTxUsdValuation.atTxRate !== null
                              ? `rate ${formatUsd(walletTxUsdValuation.atTxRate)} per ${walletTxUsdValuation.symbol}`
                              : 'no historical rate — Update crypto rates'}
                            <span className="mx-1 text-border">·</span>
                            market price when the tx happened
                          </span>
                        </span>
                      </EntityPropertyRow>
                      <EntityPropertyRow label="Value now">
                        <span className="inline-flex flex-col gap-0.5">
                          <span className="font-medium tabular-nums">
                            {walletTxUsdValuation.nowUsd !== null
                              ? formatUsd(walletTxUsdValuation.nowUsd)
                              : '—'}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {walletTxUsdValuation.nowRate !== null
                              ? `rate ${formatUsd(walletTxUsdValuation.nowRate)} per ${walletTxUsdValuation.symbol}`
                              : 'no live rate — Update crypto rates'}
                            {walletTxUsdValuation.deltaUsd !== null ? (
                              <>
                                <span className="mx-1 text-border">·</span>
                                <span
                                  className={
                                    walletTxUsdValuation.deltaUsd > 0
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : walletTxUsdValuation.deltaUsd < 0
                                        ? 'text-rose-700 dark:text-rose-300'
                                        : undefined
                                  }
                                >
                                  {walletTxUsdValuation.deltaUsd > 0
                                    ? '+'
                                    : walletTxUsdValuation.deltaUsd < 0
                                      ? '−'
                                      : ''}
                                  {formatUsd(
                                    Math.abs(walletTxUsdValuation.deltaUsd),
                                  )}{' '}
                                  vs at tx
                                </span>
                              </>
                            ) : null}
                          </span>
                        </span>
                      </EntityPropertyRow>
                    </>
                  ) : null}
                </>
              }
            />

            {section.id === 'servers' && peopleAccessGroup ? (
              <ServerAccessPeopleCards
                items={peopleAccessGroup.items}
                serverId={recordId}
                serverLabel={serverLabel(record)}
                serverRecord={record}
                onCreated={refreshRelations}
              />
            ) : null}

            {section.id === 'people' && personServerAccessGroup ? (
              <PersonServerAccessCards
                items={personServerAccessGroup.items}
                personId={recordId}
                personLabel={title}
                onCreated={refreshRelations}
              />
            ) : null}

            {walletTransactionsGroup ? (
              <WalletTransactionsSection
                items={walletTransactionsGroup.items}
                create={walletTransactionsGroup.create}
                onCreated={refreshRelations}
                walletLabel={
                  section.id === 'wallets'
                    ? String(record.name ?? record.address ?? title)
                    : title
                }
                network={
                  section.id === 'wallets'
                    ? String(record.network ?? '')
                    : undefined
                }
              />
            ) : null}

            {section.taggableType ? (
              <section className="space-y-2">
                <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Tags
                </h2>
                <TagCell
                  taggableType={section.taggableType}
                  taggableId={recordId}
                  assignments={recordAssignments}
                  assignmentsLoading={assignmentsLoading}
                />
              </section>
            ) : null}

            {relationGroupsWithoutCustomAccess.map((group) => (
              <RelationSection
                key={group.key}
                title={group.label}
                sectionId={group.sectionId}
                count={group.items.length}
                create={group.create}
                onCreated={refreshRelations}
                collapsible={group.key === 'server-systemd-units:server_id'}
                defaultCollapsed={group.key === 'server-systemd-units:server_id'}
                customAdd={
                  section.id === 'servers' &&
                  group.key === 'dns-records:server_id' &&
                  record
                    ? (
                        <ServerDnsRecordAddButton
                          serverId={recordId}
                          serverRecord={record}
                          onCreated={refreshRelations}
                        />
                      )
                    : section.id === 'people' &&
                        group.sectionId === 'person-keys' &&
                        isMePersonRecord(record)
                      ? (
                          <div className="flex items-center gap-1.5">
                            <ImportMeSshKeysButton
                              size="sm"
                              variant="outline"
                              personId={recordId}
                              label="Import default keys"
                              busyLabel="Importing…"
                              onImported={() => refreshRelations()}
                            />
                            {group.create &&
                            findSection(group.create.sectionId) ? (
                              <RelationAddButton
                                section={
                                  findSection(group.create.sectionId)!
                                }
                                variant="inline"
                                initialValues={
                                  group.create.prefill
                                    ? group.create.prefill
                                    : group.create.prefillField &&
                                        group.create.prefillValue
                                      ? {
                                          [group.create.prefillField]:
                                            group.create.prefillValue,
                                        }
                                      : undefined
                                }
                                onCreated={() => refreshRelations()}
                              />
                            ) : null}
                          </div>
                        )
                      : undefined
                }
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  {group.items.length === 0 ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      No connections yet.
                    </p>
                  ) : null}
                  {group.items.map((item) => {
                    const defaultKeyBadge =
                      section.id === 'people' &&
                      group.sectionId === 'person-keys' &&
                      typeof record.default_key_id === 'string' &&
                      item.recordId === record.default_key_id
                        ? 'Default'
                        : undefined
                    const link = (
                      <EntityRelationLink
                        sectionId={item.sectionId}
                        recordId={item.recordId}
                        record={item.record}
                        badge={defaultKeyBadge ?? item.badge}
                      />
                    )

                    const isPersonManagedKey =
                      section.id === 'people' &&
                      group.sectionId === 'person-keys'

                    if (isPersonManagedKey) {
                      return (
                        <PersonKeyContextMenu
                          key={`${item.sectionId}:${item.recordId}`}
                          personId={recordId}
                          defaultKeyId={
                            typeof record.default_key_id === 'string'
                              ? record.default_key_id
                              : null
                          }
                          keyRecord={item.record}
                          keyRecordId={item.recordId}
                          onDefaultKeyChanged={refreshRelations}
                        >
                          {link}
                        </PersonKeyContextMenu>
                      )
                    }

                    if (!item.assignment) {
                      return (
                        <div key={`${item.sectionId}:${item.recordId}`}>
                          {link}
                        </div>
                      )
                    }

                    return (
                      <TagAssignmentContextMenu
                        key={`assignment:${item.assignment.id}`}
                        assignment={item.assignment}
                        entityRecord={item.record}
                        onOpenPage={() => {
                          const target = sectionForTaggableType(
                            item.assignment!.taggable_type,
                          )
                          if (!target) {
                            return
                          }
                          navigate(
                            entityRecordRoute(
                              target.id,
                              item.assignment!.taggable_id,
                            ),
                          )
                        }}
                      >
                        {link}
                      </TagAssignmentContextMenu>
                    )
                  })}
                </div>
              </RelationSection>
            ))}
          </>
        ) : null}
      </EntityPageShell>

      {section.id === 'servers' && record ? (
        <ServerDeleteDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          serverId={recordId}
          serverName={serverLabel(record)}
          hasLinodeInstance={hasLinodeInstance}
          linodeInstanceId={linodeInstanceId || null}
          onDeleted={(result) => {
            if ('still_deleting' in result) {
              if (!result.still_deleting) {
                handleServerRemoved()
              } else {
                refreshRelations()
              }
              return
            }
            handleServerRemoved()
          }}
        />
      ) : null}

      {section.id === 'servers' && record ? (
        <ServerShutdownDialog
          open={shutdownDialogOpen}
          onOpenChange={setShutdownDialogOpen}
          serverId={recordId}
          serverName={serverLabel(record)}
          linodeInstanceId={linodeInstanceId || null}
          onSuccess={refreshRelations}
        />
      ) : null}

      {section.id === 'servers' && record && sshConfig ? (
        <ServerAccessActionDialog
          open={accessDialogOpen}
          onOpenChange={setAccessDialogOpen}
          mode={accessDialogMode}
          serverId={recordId}
          serverRecord={record}
          serverLabel={serverLabel(record)}
          running={introspectRunning}
          onSshConnect={(config) =>
            openSshSession(serverLabel(record), config)
          }
          onIntrospectStart={startIntrospect}
        />
      ) : null}
    </>
  )
}