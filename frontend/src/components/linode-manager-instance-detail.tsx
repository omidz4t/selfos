import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, type LinkProps, useNavigate } from '@tanstack/react-router'
import {
  IconCopy,
  IconDatabaseImport,
  IconExternalLink,
  IconPlayerPlay,
  IconPlus,
  IconPower,
  IconRadar,
  IconRefresh,
  IconServer,
  IconTerminal2,
  IconTrash,
  type Icon,
} from '@tabler/icons-react'

import {
  EntityPropertiesSection,
  EntityPropertyRow,
} from '@/components/entity-page-shell'
import { LinodeAccountWizard } from '@/components/linode-account-wizard'
import { LinodeManagerInstanceDeleteDialog } from '@/components/linode-manager-instance-delete-dialog'
import { LinodeManagerUtilizationCharts } from '@/components/linode-manager-utilization-charts'
import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { ServerShutdownDialog } from '@/components/server-shutdown-dialog'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useEntityRecord } from '@/hooks/use-entity-detail'
import { useOpenSshSession } from '@/hooks/use-open-ssh-session'
import {
  useLinodeManagerInstanceDnsPreview,
  useLinodeManagerInstanceDomainPreview,
  useLinodeManagerInstanceStats,
  useLinodeManagerInstanceTransfer,
} from '@/hooks/use-linode-manager'
import { useServerIntrospect } from '@/hooks/use-server-introspect'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { bootLinodeInstance, type LiveLinodeInstance } from '@/lib/linode-manager-api'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { formatDnsRecordLabel } from '@/lib/server-delete-dns-api'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { notify } from '@/lib/notifications'
import {
  normalizeServerStatus,
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { cn } from '@/lib/utils'

type LinodeManagerInstanceDetailProps = {
  accountId: string
  accountLabel: string
  instance: LiveLinodeInstance
  isFetching: boolean
  isSyncing: boolean
  syncingThisAccount: boolean
  onRefresh: () => void
  onSync: () => void
  onImported: () => void
}

function osLabel(instance: LiveLinodeInstance): string | null {
  const parts = [instance.os_name, instance.os_version].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : null
}

function formatSpec(
  value: number | null | undefined,
  suffix: string,
): string | null {
  if (value == null || Number.isNaN(value)) {
    return null
  }
  return `${value} ${suffix}`
}

function formatCreated(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleString()
}

function linodeCloudUrl(instanceId: string): string {
  return `https://cloud.linode.com/linodes/${instanceId}/summary`
}

const actionCardClassName = cn(
  'group flex min-h-[5.75rem] flex-col justify-between rounded-xl border border-border/70 bg-background/60 px-3 py-2.5 text-left shadow-xs transition-all',
  'hover:border-primary/30 hover:bg-muted/35 hover:shadow-sm',
  'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
)

type InstanceActionCardProps = {
  icon: Icon
  label: string
  hint?: string
  onClick?: () => void
  href?: string
  to?: LinkProps
  disabled?: boolean
  accent?: boolean
  destructive?: boolean
  external?: boolean
}

function InstanceActionCard({
  icon: ActionIcon,
  label,
  hint,
  onClick,
  href,
  to,
  disabled = false,
  accent = false,
  destructive = false,
  external = false,
}: InstanceActionCardProps) {
  const content = (
    <>
      <ActionIcon
        className={cn(
          'size-4 shrink-0',
          destructive
            ? 'text-destructive'
            : accent
              ? 'text-[#00b050]'
              : 'text-muted-foreground',
          !destructive && 'transition-colors group-hover:text-foreground',
        )}
        stroke={1.75}
      />
      <span className="mt-3 space-y-0.5">
        <span className="block text-xs font-medium leading-tight">{label}</span>
        {hint ? (
          <span className="block text-[10px] leading-snug text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </span>
    </>
  )

  const className = cn(
    actionCardClassName,
    accent &&
      'border-[#00b050]/25 bg-[#00b050]/[0.04] hover:border-[#00b050]/40',
    destructive &&
      'border-destructive/25 bg-destructive/[0.04] hover:border-destructive/40 hover:bg-destructive/[0.07]',
    disabled && 'pointer-events-none opacity-50',
  )

  if (to) {
    return (
      <Link {...to} className={className}>
        {content}
      </Link>
    )
  }

  if (href) {
    return (
      <a
        href={href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noreferrer' : undefined}
        className={className}
      >
        {content}
      </a>
    )
  }

  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>
      {content}
    </button>
  )
}

function InstanceActionCardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 8 }, (_, index) => (
        <Skeleton key={index} className="min-h-[5.75rem] rounded-xl" />
      ))}
    </div>
  )
}

export function LinodeManagerInstanceDetail({
  accountId,
  accountLabel,
  instance,
  isFetching,
  isSyncing,
  syncingThisAccount,
  onRefresh,
  onSync,
  onImported,
}: LinodeManagerInstanceDetailProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const openSshSession = useOpenSshSession()
  const [shutdownOpen, setShutdownOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [importOpen, setImportOpen] = React.useState(false)
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [accessDialogMode, setAccessDialogMode] = React.useState<
    'ssh' | 'introspect'
  >('ssh')

  const linked = Boolean(instance.server_id)
  const normalizedStatus = normalizeServerStatus(instance.status)
  const canBoot = normalizedStatus === 'shutdown'
  const canShutdown =
    linked &&
    (normalizedStatus === 'active' ||
      instance.status.trim().toLowerCase() === 'running')
  const canQuickSsh = Boolean(instance.ipv4?.trim())
  const canManagedSsh = linked && Boolean(instance.server_id)

  const { data: serverRecord } = useEntityRecord(
    'servers',
    instance.server_id ?? '',
    canManagedSsh,
  )
  const { startIntrospect, running: introspectRunning } = useServerIntrospect(
    instance.server_id ?? '',
  )

  const {
    data: stats,
    isLoading: statsLoading,
    error: statsError,
    refetch: refetchStats,
  } = useLinodeManagerInstanceStats(accountId, instance.id)
  const {
    data: transfer,
    isLoading: transferLoading,
    error: transferError,
    refetch: refetchTransfer,
  } = useLinodeManagerInstanceTransfer(accountId, instance.id)
  const {
    data: dnsRecords = [],
    isLoading: dnsLoading,
  } = useLinodeManagerInstanceDnsPreview(
    accountId,
    instance.id,
    instance.ipv4,
  )
  const {
    data: linkedDomains = [],
    isLoading: domainsLoading,
  } = useLinodeManagerInstanceDomainPreview(
    accountId,
    instance.id,
    instance.ipv4,
  )

  const os = osLabel(instance)
  const specs = [
    formatSpec(instance.cpu_cores, 'vCPU'),
    formatSpec(instance.ram_gb, 'GB RAM'),
    formatSpec(instance.storage_gb, 'GB disk'),
    formatSpec(instance.bandwidth_gb, 'GB transfer'),
  ].filter(Boolean)

  const handleRefreshAll = () => {
    onRefresh()
    void refetchStats()
    void refetchTransfer()
  }

  const bootMutation = useMutation({
    mutationFn: () => bootLinodeInstance(accountId, instance.id),
    onSuccess: (response) => {
      notify.success('Linode instance is booting')
      void queryClient.invalidateQueries({
        queryKey: ['linode-manager-instances', accountId],
      })
      if (response.server_id) {
        void queryClient.invalidateQueries({
          queryKey: ['entity-detail', 'servers', response.server_id],
        })
      }
      handleRefreshAll()
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to boot Linode instance',
      )
    },
  })

  const copyIpv4 = async () => {
    const value = instance.ipv4?.trim()
    if (!value) {
      return
    }
    try {
      await navigator.clipboard.writeText(value)
      notify.success('IPv4 copied')
    } catch {
      notify.error('Could not copy IPv4')
    }
  }

  const openQuickSsh = () => {
    const host = instance.ipv4?.trim()
    if (!host) {
      return
    }
    void openSshSession(instance.label, {
      host,
      port: 22,
      username: 'root',
    })
  }

  const handleDeleted = (_result?: unknown) => {
    void queryClient.invalidateQueries({
      queryKey: ['linode-manager-instances', accountId],
    })
    void queryClient.invalidateQueries({ queryKey: ['entity-detail', 'servers'] })
    void queryClient.invalidateQueries({ queryKey: ['entity-detail', 'dns-records'] })
    void queryClient.invalidateQueries({ queryKey: ['entity-detail', 'domains'] })
    void queryClient.invalidateQueries({ queryKey: ['servers'] })
    void queryClient.invalidateQueries({ queryKey: ['dns-records'] })
    void queryClient.invalidateQueries({ queryKey: ['domains'] })
    onRefresh()
    void navigate({
      to: '/servers/linode-manager/$accountId',
      params: { accountId },
      search: {},
    })
  }

  return (
    <>
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div
          className="border-b px-4 py-4 sm:px-5"
          style={{
            background: `linear-gradient(135deg, ${linodeBrandColor}14 0%, transparent 55%)`,
          }}
        >
          <div className="flex min-w-0 items-start gap-3">
            <div
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-background/80"
              style={{ borderColor: `${linodeBrandColor}30` }}
            >
              <LinodeBrandIcon size="md" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-semibold tracking-tight">
                  {instance.label}
                </h2>
                <Badge
                  variant={serverStatusVariant(instance.status)}
                  className="text-[10px] capitalize"
                >
                  {serverStatusLabel(instance.status)}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Linode instance #{instance.id}
                {linked && instance.server_name ? (
                  <>
                    {' '}
                    · Linked as{' '}
                    <span className="font-medium text-foreground">
                      {instance.server_name}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-6 px-4 py-5 sm:px-5">
          <section className="space-y-2">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Actions
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {canManagedSsh && serverRecord ? (
                <>
                  <InstanceActionCard
                    icon={IconTerminal2}
                    label="SSH"
                    hint="Saved credentials"
                    accent
                    onClick={() => {
                      setAccessDialogMode('ssh')
                      setAccessDialogOpen(true)
                    }}
                  />
                  <InstanceActionCard
                    icon={IconRadar}
                    label={introspectRunning ? 'Syncing…' : 'Sync from server'}
                    hint="Discover specs"
                    disabled={introspectRunning}
                    onClick={() => {
                      setAccessDialogMode('introspect')
                      setAccessDialogOpen(true)
                    }}
                  />
                </>
              ) : canQuickSsh ? (
                <InstanceActionCard
                  icon={IconTerminal2}
                  label="SSH"
                  hint="Quick connect"
                  accent
                  onClick={openQuickSsh}
                />
              ) : null}

              {instance.ipv4 ? (
                <InstanceActionCard
                  icon={IconCopy}
                  label="Copy IP"
                  hint={instance.ipv4}
                  onClick={() => void copyIpv4()}
                />
              ) : null}

              <InstanceActionCard
                icon={IconExternalLink}
                label="Linode Cloud"
                hint="Open in console"
                href={linodeCloudUrl(instance.id)}
                external
              />

              <InstanceActionCard
                icon={IconRefresh}
                label="Refresh"
                hint="Reload live data"
                disabled={isFetching}
                onClick={handleRefreshAll}
              />

              {canBoot ? (
                <InstanceActionCard
                  icon={IconPlayerPlay}
                  label={bootMutation.isPending ? 'Booting…' : 'Turn on'}
                  hint="Power on instance"
                  accent
                  disabled={bootMutation.isPending}
                  onClick={() => bootMutation.mutate()}
                />
              ) : null}

              <InstanceActionCard
                icon={IconDatabaseImport}
                label={syncingThisAccount ? 'Syncing…' : 'Sync to SelfOS'}
                hint="Import or update"
                disabled={isSyncing}
                onClick={onSync}
              />

              {linked && instance.server_id ? (
                <>
                  <InstanceActionCard
                    icon={IconServer}
                    label="Open server"
                    hint="SelfOS record"
                    to={entityRecordRoute('servers', instance.server_id)}
                  />
                  {canShutdown ? (
                    <InstanceActionCard
                      icon={IconPower}
                      label="Turn off"
                      hint="Graceful shutdown"
                      onClick={() => setShutdownOpen(true)}
                    />
                  ) : null}
                </>
              ) : (
                <InstanceActionCard
                  icon={IconPlus}
                  label="Import"
                  hint="Add to SelfOS"
                  onClick={() => setImportOpen(true)}
                />
              )}

              <InstanceActionCard
                icon={IconTrash}
                label="Delete"
                hint="Remove from Linode"
                destructive
                onClick={() => setDeleteOpen(true)}
              />
            </div>
          </section>

          <EntityPropertiesSection title="Instance">
            <EntityPropertyRow label="Plan">
              <Badge variant="outline" className="font-mono text-[11px]">
                {instance.instance_type}
              </Badge>
            </EntityPropertyRow>
            <EntityPropertyRow label="Region">
              {instance.region}
            </EntityPropertyRow>
            <EntityPropertyRow label="IPv4">
              <span className="font-mono text-sm">
                {instance.ipv4 ?? '—'}
              </span>
            </EntityPropertyRow>
            {instance.ipv6 ? (
              <EntityPropertyRow label="IPv6">
                <span className="font-mono text-sm break-all">
                  {instance.ipv6}
                </span>
              </EntityPropertyRow>
            ) : null}
            {os ? <EntityPropertyRow label="OS">{os}</EntityPropertyRow> : null}
            {specs.length > 0 ? (
              <EntityPropertyRow label="Specs">
                <div className="flex flex-wrap gap-1.5">
                  {specs.map((spec) => (
                    <Badge key={spec} variant="secondary" className="text-[11px]">
                      {spec}
                    </Badge>
                  ))}
                </div>
              </EntityPropertyRow>
            ) : null}
            {instance.tags.length > 0 ? (
              <EntityPropertyRow label="Tags">
                <div className="flex flex-wrap gap-1.5">
                  {instance.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="text-[11px]">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </EntityPropertyRow>
            ) : null}
            <EntityPropertyRow label="Created">
              {formatCreated(instance.created)}
            </EntityPropertyRow>
            <EntityPropertyRow label="SelfOS">
              {linked && instance.server_id ? (
                <Link
                  {...entityRecordRoute('servers', instance.server_id)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium hover:text-[#00b050] hover:underline"
                >
                  <IconServer className="size-3.5" />
                  {instance.server_name ?? 'Linked server'}
                </Link>
              ) : (
                <span className="text-sm text-muted-foreground">
                  Not imported yet — use Sync or Import existing.
                </span>
              )}
            </EntityPropertyRow>
            <EntityPropertyRow label="DNS records">
              {dnsLoading ? (
                <span className="text-sm text-muted-foreground">Checking…</span>
              ) : dnsRecords.length > 0 ? (
                <div className="space-y-1.5">
                  {dnsRecords.map((record) => (
                    <Link
                      key={record.dns_record_id}
                      {...entityRecordRoute('dns-records', record.dns_record_id)}
                      className="block text-sm font-medium hover:text-[#00b050] hover:underline"
                    >
                      {formatDnsRecordLabel(record)}
                      <span className="ml-1.5 font-normal text-muted-foreground">
                        {record.value}
                      </span>
                    </Link>
                  ))}
                  <p className="text-[11px] text-muted-foreground">
                    {linked
                      ? 'Linked to the SelfOS server record.'
                      : `Matched by IPv4 ${instance.ipv4}.`}
                  </p>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">
                  No linked DNS records found.
                </span>
              )}
            </EntityPropertyRow>
            <EntityPropertyRow label="Domains">
              {domainsLoading ? (
                <span className="text-sm text-muted-foreground">Checking…</span>
              ) : linkedDomains.length > 0 ? (
                <div className="space-y-1.5">
                  {linkedDomains.map((domain) => (
                    <Link
                      key={domain.domain_id}
                      {...entityRecordRoute('domains', domain.domain_id)}
                      className="block text-sm font-medium hover:text-[#00b050] hover:underline"
                    >
                      {domain.domain_name}
                      <span className="ml-1.5 font-normal text-muted-foreground">
                        {domain.server_linked_record_count} linked record
                        {domain.server_linked_record_count === 1 ? '' : 's'}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">
                  No linked domains found.
                </span>
              )}
            </EntityPropertyRow>
          </EntityPropertiesSection>

          <LinodeManagerUtilizationCharts
            stats={stats}
            transfer={transfer}
            statsLoading={statsLoading}
            transferLoading={transferLoading}
            statsError={statsError}
            transferError={transferError}
          />
        </div>
      </div>

      <LinodeAccountWizard
        variant="servers"
        initialAccountId={accountId}
        initialAccountLabel={accountLabel}
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={onImported}
      />

      {linked && instance.server_id ? (
        <ServerShutdownDialog
          open={shutdownOpen}
          onOpenChange={setShutdownOpen}
          serverId={instance.server_id}
          serverName={instance.server_name ?? instance.label}
          linodeInstanceId={instance.id}
          onSuccess={handleRefreshAll}
        />
      ) : null}

      <LinodeManagerInstanceDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        accountId={accountId}
        instanceId={instance.id}
        instanceLabel={instance.label}
        instanceIpv4={instance.ipv4}
        linkedServerName={instance.server_name}
        onDeleted={handleDeleted}
      />

      {linked && instance.server_id && serverRecord ? (
        <ServerAccessActionDialog
          open={accessDialogOpen}
          onOpenChange={setAccessDialogOpen}
          mode={accessDialogMode}
          serverId={instance.server_id}
          serverRecord={serverRecord}
          serverLabel={instance.server_name ?? instance.label}
          running={introspectRunning}
          onSshConnect={(config) =>
            openSshSession(instance.server_name ?? instance.label, config)
          }
          onIntrospectStart={startIntrospect}
        />
      ) : null}
    </>
  )
}

export function LinodeManagerInstanceDetailSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="space-y-4 border-b px-4 py-4 sm:px-5">
        <Skeleton className="h-7 w-28" />
        <div className="flex items-start gap-3">
          <Skeleton className="size-11 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
      </div>
      <div className="space-y-6 px-4 py-5 sm:px-5">
        <div className="space-y-2">
          <Skeleton className="h-3 w-16" />
          <InstanceActionCardsSkeleton />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 7 }, (_, index) => (
            <div
              key={index}
              className="grid gap-2 py-2 sm:grid-cols-[160px_1fr]"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
        <div className="grid gap-3 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-56 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  )
}