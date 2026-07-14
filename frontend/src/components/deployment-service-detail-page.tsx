import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconAlertTriangle,
  IconCopy,
  IconExternalLink,
  IconHistory,
  IconLayoutDashboard,
  IconLoader2,
  IconLock,
  IconLockOpen,
  IconPower,
  IconRefresh,
  IconRocket,
  IconServer,
  IconSettings,
  IconTrash,
  IconUpload,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react'

import { BedrudConfigModal } from '@/components/bedrud-config-modal'
import { BedrudReplaceBinaryModal } from '@/components/bedrud-replace-binary-modal'
import { BedrudUpdateReleaseModal } from '@/components/bedrud-update-release-modal'
import { BedrudUsersModal } from '@/components/bedrud-users-section'
import { DeploymentDeleteDialog } from '@/components/deployment-delete-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import {
  EntityPageShell,
  EntityPropertiesSection,
  EntityPropertyRow,
} from '@/components/entity-page-shell'
import { LinodeManagerUtilizationCharts } from '@/components/linode-manager-utilization-charts'
import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { ServerProviderAccountChip } from '@/components/server-provider-account-chip'
import { useEntityDetail } from '@/hooks/use-entity-detail'
import {
  useLinodeManagerInstanceStats,
  useLinodeManagerInstanceTransfer,
} from '@/hooks/use-linode-manager'
import { useMadmailStatsSync } from '@/hooks/use-madmail-stats-sync'
import {
  useRelayRegistration,
  type RelayRegistrationAction,
} from '@/hooks/use-relay-registration'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { copyText } from '@/lib/clipboard'
import {
  formatBytes,
  madmailAdminDashboardUrl,
  madmailAdminServicesUrl,
  madmailAdminWebUrl,
  madmailStatsSyncError,
  madmailStatsSyncFailedAt,
  madmailStatsSyncedAt,
  parseMadmailAdmin,
  parseMadmailStats,
  type MadmailAdminInfo,
  type MadmailStats,
} from '@/lib/madmail-stats-api'

function formatMadmailDiskUsed(stats: MadmailStats | null): string {
  if (!stats) {
    return '—'
  }
  const percent = Number(stats.disk_percent_used)
  if (!Number.isFinite(percent)) {
    return '—'
  }
  return `${percent.toFixed(1)}% (${formatBytes(stats.disk_used_bytes)} / ${formatBytes(stats.disk_total_bytes)})`
}
import {
  fetchBackgroundJob,
  jobLogsDownloadUrl,
} from '@/lib/background-jobs-api'
import { findDeployApp } from '@/lib/deploy-apps'
import { apiGet } from '@/lib/api'
import {
  deploymentDnsManagerRoute,
  deploymentServiceUrl,
  isManagedServiceDeleteCandidate,
  MANAGED_SERVICES_SERVER_LABEL,
  parseDeploymentSummary,
  resolveDeploymentDomain,
  shutdownDeployment,
} from '@/lib/deployment-api'
import { notify } from '@/lib/notifications'
import {
  isServerDeleting,
  isServerProvisioning,
  isServerUnavailable,
  serverStatusLabel,
} from '@/lib/server-status'
import { iconForSectionId } from '@/lib/section-icons'
import {
  forwardRelationsByField,
  resolveServerProviderBinding,
  serverProviderConsoleLink,
} from '@/lib/server-provider-link'
import {
  hasRelayRegistrationSync,
  parseRelayRegisteredAccounts,
  parseRelayRegistrationOpen,
  relayRegistrationSyncError,
  relayRegistrationSyncFailedAt,
  relayRegistrationSyncedAt,
} from '@/lib/relay-registration-api'
import { serverLabel } from '@/lib/ssh-ws'
import { cn } from '@/lib/utils'
import type { Section } from '@/sections'

const DEPLOY_SERVICE_SECTION: Section = {
  id: 'deploy-services',
  title: 'Deployed service',
  path: '',
  group: 'Meta',
}

type DeploymentServiceDetailPageProps = {
  jobId: string
}

function RelationSection({
  title,
  sectionId,
  count,
  children,
}: {
  title: string
  sectionId: string
  count: number
  children: React.ReactNode
}) {
  const Icon = iconForSectionId(sectionId)

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0" stroke={1.75} />
        <h2 className="font-medium text-foreground">{title}</h2>
        <span className="text-xs tabular-nums">{count}</span>
      </div>
      {children}
    </section>
  )
}

function serviceTitle(
  serverLabel: string,
  hostname: string | null | undefined,
  ipv4: string | null | undefined,
) {
  if (serverLabel.trim()) {
    return serverLabel
  }
  if (hostname) {
    return hostname
  }
  if (ipv4) {
    return ipv4
  }
  return 'Deployed service'
}

function MadmailStatCard({
  label,
  value,
}: {
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-tight tabular-nums">
        {value}
      </p>
    </div>
  )
}

function MadmailActionCard({
  label,
  title,
  description,
  icon: Icon,
  href,
  onClick,
  disabled = false,
  accentColor,
}: {
  label: string
  title: React.ReactNode
  description?: string
  icon?: React.ComponentType<{ className?: string }>
  href?: string
  onClick?: () => void
  disabled?: boolean
  accentColor?: string
}) {
  const className = cn(
    'group relative block w-full overflow-hidden rounded-xl border border-border/60 bg-card px-4 py-3 text-left transition-colors',
    disabled
      ? 'cursor-not-allowed opacity-60'
      : 'cursor-pointer hover:border-primary/30 hover:bg-muted/20',
  )

  const content = (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50"
      />
      {Icon ? (
        <Icon
          aria-hidden
          className="pointer-events-none absolute -right-3 -bottom-3 size-24 text-foreground/[0.08] transition-colors group-hover:text-foreground/[0.12]"
          style={
            accentColor && !disabled
              ? { color: accentColor, opacity: 0.12 }
              : undefined
          }
          stroke={1}
        />
      ) : null}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p
          className="mt-1 text-lg font-semibold tracking-tight"
          style={accentColor && !disabled ? { color: accentColor } : undefined}
        >
          {title}
        </p>
        {description ? (
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </>
  )

  if (href && !disabled) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {content}
      </a>
    )
  }

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={onClick}
    >
      {content}
    </button>
  )
}

function adminWebStatusLabel(enabled: string | null | undefined): string {
  const value = enabled?.trim().toLowerCase()
  if (value === 'enabled') {
    return 'Enabled'
  }
  if (value === 'disabled') {
    return 'Disabled'
  }
  return 'Unknown'
}

function ManagedServiceLiveLink({
  app,
  appUrl,
  hostLabel,
}: {
  app?: ReturnType<typeof findDeployApp>
  appUrl: string | null
  hostLabel: string | null
}) {
  if (!appUrl) {
    return null
  }

  const AppIcon = app?.icon ?? IconRocket

  return (
    <section className="space-y-2">
      <Button
        asChild
        variant="outline"
        className="h-auto w-full justify-start gap-3 px-4 py-3 text-left"
      >
        <a href={appUrl} target="_blank" rel="noreferrer">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40"
            style={
              app
                ? {
                    backgroundColor: `${app.color}14`,
                    borderColor: `${app.color}33`,
                    color: app.color,
                  }
                : undefined
            }
          >
            <AppIcon className="size-5" stroke={1.5} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted-foreground">
              Managed service
            </span>
            <span className="block font-medium">
              {app?.label ?? 'Deployed service'}
              {hostLabel ? ` · ${hostLabel}` : ''}
            </span>
          </span>
          <IconExternalLink className="size-4 shrink-0 text-muted-foreground" />
        </a>
      </Button>
    </section>
  )
}

function DeploymentActionsSection({
  isMadmail,
  isRelay,
  isBedrud,
  dashboardUrl,
  servicesUrl,
  onServerAdminUrl,
  syncing,
  onSync,
  onOpenBedrudUsers,
  onOpenBedrudUpdateRelease,
  onOpenBedrudReplaceBinary,
  onOpenBedrudConfig,
  relayRegistrationOpen,
  relayRegistrationSyncedAtLabel,
  relayRegistrationRunning,
  onRelayRegistrationAction,
  appColor,
  hasLinodeInstance,
  serverStatus,
  serverUnavailable,
  shuttingDown,
  onShutdown,
}: {
  isMadmail: boolean
  isRelay: boolean
  isBedrud: boolean
  dashboardUrl: string | null
  servicesUrl: string | null
  onServerAdminUrl: string | null
  syncing: boolean
  onSync: () => void
  onOpenBedrudUsers?: () => void
  onOpenBedrudUpdateRelease?: () => void
  onOpenBedrudReplaceBinary?: () => void
  onOpenBedrudConfig?: () => void
  relayRegistrationOpen: boolean | null
  relayRegistrationSyncedAtLabel: string | null
  relayRegistrationRunning: boolean
  onRelayRegistrationAction: (action: RelayRegistrationAction) => void
  appColor?: string
  hasLinodeInstance: boolean
  serverStatus: string
  serverUnavailable: boolean
  shuttingDown: boolean
  onShutdown: () => void
}) {
  const hasCredentials = Boolean(dashboardUrl)
  const canShutdown =
    hasLinodeInstance &&
    !isServerUnavailable(serverStatus) &&
    !isServerProvisioning(serverStatus)
  const shutdownTitle = shuttingDown
    ? 'Shutting down…'
    : isServerUnavailable(serverStatus)
      ? 'Server is off'
      : isServerProvisioning(serverStatus)
        ? 'Wait for provisioning'
        : 'Turn off deployment'

  function RefreshIcon({ className }: { className?: string }) {
    return (
      <IconRefresh className={syncing ? `${className ?? ''} animate-spin` : className} />
    )
  }

  function RelayRefreshIcon({ className }: { className?: string }) {
    return (
      <IconRefresh
        className={
          relayRegistrationRunning ? `${className ?? ''} animate-spin` : className
        }
      />
    )
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <h2 className="font-medium text-foreground">Actions</h2>
        {isMadmail && !hasCredentials ? (
          <span className="text-xs">Sync credentials to unlock admin actions</span>
        ) : null}
        {hasLinodeInstance ? (
          <span className="text-xs">
            Server status: {serverStatusLabel(serverStatus)}
          </span>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {isMadmail ? (
          <>
            <MadmailActionCard
              label="Madmail admin"
              title="Edit services"
              description="TURN, registration, WebIMAP/WebSMTP"
              icon={IconSettings}
              href={servicesUrl ?? undefined}
              disabled={!servicesUrl}
            />
            {dashboardUrl ? (
              <MadmailActionCard
                label="Madmail admin"
                title="Admin dashboard"
                description="admin.madmail.chat"
                icon={IconLayoutDashboard}
                href={dashboardUrl}
                accentColor={appColor}
              />
            ) : (
              <MadmailActionCard
                label="Madmail admin"
                title="Admin dashboard"
                description="Sync credentials to open"
                icon={IconLayoutDashboard}
                disabled
              />
            )}
            {onServerAdminUrl ? (
              <MadmailActionCard
                label="Madmail admin"
                title="On-server UI"
                description={onServerAdminUrl.replace(/^https:\/\//, '')}
                icon={IconExternalLink}
                href={onServerAdminUrl}
              />
            ) : null}
            <MadmailActionCard
              label="Credentials"
              title={
                syncing
                  ? 'Syncing…'
                  : hasCredentials
                    ? 'Refresh credentials'
                    : 'Sync credentials'
              }
              description={
                hasCredentials
                  ? 'Re-run madmail admin-token on the server'
                  : 'Enable admin web and fetch admin token'
              }
              icon={RefreshIcon}
              disabled={syncing}
              onClick={onSync}
            />
          </>
        ) : null}
        {isRelay ? (
          <>
            <MadmailActionCard
              label="Relay registration"
              title={
                relayRegistrationRunning
                  ? 'Syncing…'
                  : 'Sync registration status'
              }
              description="Check whether /etc/chatmail-nocreate exists on the server"
              icon={RelayRefreshIcon}
              disabled={relayRegistrationRunning || serverUnavailable}
              onClick={() => onRelayRegistrationAction('sync')}
            />
            {relayRegistrationOpen === false ? (
              <MadmailActionCard
                label="Relay registration"
                title={
                  relayRegistrationRunning
                    ? 'Opening…'
                    : 'Open registration'
                }
                description="Remove /etc/chatmail-nocreate to allow new accounts"
                icon={IconLockOpen}
                accentColor={appColor}
                disabled={relayRegistrationRunning || serverUnavailable}
                onClick={() => onRelayRegistrationAction('open')}
              />
            ) : (
              <MadmailActionCard
                label="Relay registration"
                title={
                  relayRegistrationRunning
                    ? 'Closing…'
                    : 'Close registration'
                }
                description="Create /etc/chatmail-nocreate to block new accounts"
                icon={IconLock}
                disabled={relayRegistrationRunning || serverUnavailable}
                onClick={() => onRelayRegistrationAction('close')}
              />
            )}
          </>
        ) : null}
        {isBedrud ? (
          <>
            <MadmailActionCard
              label="Bedrud"
              title="Users & admins"
              description="List emails and promote a user to admin via SSH CLI"
              icon={IconUsers}
              accentColor={appColor}
              disabled={serverUnavailable}
              onClick={onOpenBedrudUsers}
            />
            <MadmailActionCard
              label="Bedrud"
              title="Update version"
              description="Install a GitHub release tarball, replace the binary, and restart"
              icon={IconRocket}
              accentColor={appColor}
              disabled={serverUnavailable || !onOpenBedrudUpdateRelease}
              onClick={onOpenBedrudUpdateRelease}
            />
            <MadmailActionCard
              label="Bedrud"
              title="Upload binary"
              description="SCP a local bedrud binary or .tar.xz to the server and restart"
              icon={IconUpload}
              accentColor={appColor}
              disabled={serverUnavailable || !onOpenBedrudReplaceBinary}
              onClick={onOpenBedrudReplaceBinary}
            />
            <MadmailActionCard
              label="Bedrud"
              title="Edit config"
              description="Load /etc/bedrud/config.yaml, edit YAML, save and restart"
              icon={IconSettings}
              accentColor={appColor}
              disabled={serverUnavailable || !onOpenBedrudConfig}
              onClick={onOpenBedrudConfig}
            />
          </>
        ) : null}
        {hasLinodeInstance ? (
          <MadmailActionCard
            label="Linode"
            title={shutdownTitle}
            description={
              canShutdown
                ? 'Gracefully shut down the Linode instance hosting this service'
                : isServerUnavailable(serverStatus)
                  ? 'Start the Linode instance from the provider console to bring the service back'
                  : 'Shutdown is unavailable while the server is provisioning'
            }
            icon={
              shuttingDown
                ? function ShutdownLoaderIcon({ className }: { className?: string }) {
                    return (
                      <IconLoader2
                        className={`${className ?? ''} animate-spin`}
                      />
                    )
                  }
                : IconPower
            }
            disabled={!canShutdown || shuttingDown}
            onClick={onShutdown}
          />
        ) : null}
      </div>
    </section>
  )
}

function MadmailAdminSection({
  dashboardUrl,
  onServerAdminUrl,
  admin,
  appColor,
  syncing,
  onSync,
}: {
  dashboardUrl: string | null
  onServerAdminUrl: string | null
  admin: MadmailAdminInfo | null
  appColor?: string
  syncing: boolean
  onSync: () => void
}) {
  const adminPath = admin?.admin_web_path?.trim() || '/admin'
  const status = adminWebStatusLabel(admin?.admin_web_enabled)
  const statusVariant =
    status === 'Enabled'
      ? 'default'
      : status === 'Disabled'
        ? 'destructive'
        : 'secondary'

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <IconLayoutDashboard className="size-4 shrink-0" stroke={1.75} />
        <h2 className="font-medium text-foreground">Madmail admin website</h2>
        <Badge variant={statusVariant}>{status}</Badge>
      </div>

      <div className="rounded-xl border border-border/60 bg-card p-4 lg:p-5">
        <p className="text-sm text-muted-foreground">
          Madmail Admin opens at{' '}
          <span className="font-mono text-xs text-foreground">
            admin.madmail.chat
          </span>{' '}
          with the API URL and token from{' '}
          <span className="font-mono text-xs">madmail admin-token</span>. The
          on-server UI is also served at{' '}
          <span className="font-mono text-xs text-foreground">{adminPath}</span>.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {dashboardUrl ? (
            <Button
              asChild
              size="sm"
              className="hover:opacity-90"
              style={appColor ? { backgroundColor: appColor } : undefined}
            >
              <a href={dashboardUrl} target="_blank" rel="noreferrer">
                <IconExternalLink className="size-4" />
                Open admin dashboard
              </a>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="hover:opacity-90"
              style={appColor ? { backgroundColor: appColor } : undefined}
              disabled={syncing}
              onClick={onSync}
            >
              <IconExternalLink className="size-4" />
              Sync credentials to open
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={syncing}
            onClick={onSync}
          >
            <IconRefresh className={syncing ? 'size-4 animate-spin' : 'size-4'} />
            {syncing ? 'Syncing…' : admin?.admin_token ? 'Refresh credentials' : 'Sync credentials'}
          </Button>
        </div>

        <div className="mt-4 space-y-3 border-t border-border/60 pt-4 text-sm">
          {dashboardUrl ? (
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-muted-foreground">Admin portal</span>
              <a
                href={dashboardUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                {dashboardUrl.replace(/^https:\/\//, '').split('#')[0]}
                <IconExternalLink className="size-3.5" />
              </a>
            </div>
          ) : null}

          {onServerAdminUrl ? (
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-muted-foreground">On-server UI</span>
              <a
                href={onServerAdminUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                {onServerAdminUrl.replace(/^https:\/\//, '')}
                <IconExternalLink className="size-3.5" />
              </a>
            </div>
          ) : null}

          {admin?.admin_api_url ? (
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-muted-foreground">Admin API</span>
              <span className="font-mono text-xs break-all">
                {admin.admin_api_url.replace(/^https:\/\//, '')}
              </span>
            </div>
          ) : null}

          {admin?.admin_token ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Admin token</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 px-2 text-xs"
                  onClick={() => {
                    void copyText(admin.admin_token ?? '')
                  }}
                >
                  <IconCopy className="size-3.5" />
                  Copy token
                </Button>
              </div>
              <p className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 font-mono text-xs break-all">
                {admin.admin_token}
              </p>
              <p className="text-xs text-muted-foreground">
                Use Open admin dashboard to sign in via admin.madmail.chat with
                these credentials pre-filled.
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No admin token stored yet. Use Sync credentials to run{' '}
              <span className="font-mono">madmail admin-web enable</span> and{' '}
              <span className="font-mono">madmail admin-token</span> on the server.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

function ManagedServiceDeleteCandidateBanner({
  serverLabel,
  serverStatus,
  serverId,
  serverMissing,
  onDelete,
}: {
  serverLabel: string
  serverStatus: string
  serverId: string
  serverMissing: boolean
  onDelete: () => void
}) {
  const deleted = isServerDeleting(serverStatus)
  const shutdown = !serverMissing && !deleted

  return (
    <section className="w-full rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-500/12 via-amber-500/5 to-background px-4 py-4 shadow-xs sm:px-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-background/80 text-amber-600 dark:text-amber-400">
            <IconAlertTriangle className="size-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold text-foreground">
              {serverMissing
                ? 'Managed services server missing'
                : deleted
                  ? 'Managed services server removed'
                  : 'Managed services server is off'}
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {serverMissing ? (
                <>
                  SelfOS no longer has a server record for this deployment.
                  Remove the deployment entry to clean up.
                </>
              ) : deleted ? (
                <>
                  <span className="font-medium text-foreground">{serverLabel}</span>{' '}
                  is marked deleted. This deployment is a candidate for removal
                  from Deploy → Services.
                </>
              ) : (
                <>
                  <span className="font-medium text-foreground">{serverLabel}</span>{' '}
                  is{' '}
                  <span className="font-medium text-foreground">
                    {serverStatusLabel(serverStatus).toLowerCase()}
                  </span>
                  {shutdown ? ' and not serving traffic' : ''}. Delete this
                  deployment if you no longer need it.
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-center">
          {!serverMissing ? (
            <Button asChild variant="outline" size="sm">
              <Link
                to="/$sectionId/$recordId"
                params={{ sectionId: 'servers', recordId: serverId }}
              >
                <IconServer className="size-4" />
                View server
              </Link>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="gap-1.5"
            onClick={onDelete}
          >
            <IconTrash className="size-4" />
            Delete deployment
          </Button>
        </div>
      </div>
    </section>
  )
}

function serviceSubtitle(
  appLabel: string,
  hostname: string | null | undefined,
  ipv4: string | null | undefined,
) {
  const host = hostname ?? ipv4
  if (host) {
    return `${appLabel} · ${host}`
  }
  return appLabel
}

export function DeploymentServiceDetailPage({
  jobId,
}: DeploymentServiceDetailPageProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const wasSyncingRef = React.useRef(false)
  const handleAccessDialogOpenChange = React.useCallback((open: boolean) => {
    if (open) {
      wasSyncingRef.current = false
    }
    setAccessDialogOpen(open)
  }, [])
  const [relayAccessDialogOpen, setRelayAccessDialogOpen] = React.useState(false)
  const [relayRegistrationPurpose, setRelayRegistrationPurpose] =
    React.useState<RelayRegistrationAction>('sync')
  const wasRelayRunningRef = React.useRef(false)
  const handleRelayAccessDialogOpenChange = React.useCallback((open: boolean) => {
    if (open) {
      wasRelayRunningRef.current = false
    }
    setRelayAccessDialogOpen(open)
  }, [])
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [shutdownDialogOpen, setShutdownDialogOpen] = React.useState(false)
  const [bedrudUsersOpen, setBedrudUsersOpen] = React.useState(false)
  const [bedrudUpdateReleaseOpen, setBedrudUpdateReleaseOpen] =
    React.useState(false)
  const [bedrudReplaceBinaryOpen, setBedrudReplaceBinaryOpen] =
    React.useState(false)
  const [bedrudConfigOpen, setBedrudConfigOpen] = React.useState(false)
  const { syncStats, syncing, syncError, reset: resetMadmailSync } =
    useMadmailStatsSync(jobId)
  const {
    runRegistrationAction,
    running: relayRegistrationRunning,
    actionError: relayRegistrationActionError,
    reset: resetRelayRegistration,
  } = useRelayRegistration(jobId)

  const jobQuery = useQuery({
    queryKey: ['background-job', jobId],
    queryFn: () => fetchBackgroundJob(jobId),
  })

  const job = jobQuery.data
  const summary = parseDeploymentSummary(job?.summary ?? undefined)
  const app = summary ? findDeployApp(summary.app) : undefined

  const { data: serverDetail, isLoading: serverDetailLoading } = useEntityDetail(
    'servers',
    summary?.server_id ?? '',
  )
  const serverRecord = serverDetail?.record
  const serverProviderBinding = React.useMemo(() => {
    const forwardByField = forwardRelationsByField(serverDetail?.forwardRelations)
    return resolveServerProviderBinding(forwardByField)
  }, [serverDetail?.forwardRelations])
  const serverProviderConsole = React.useMemo(() => {
    if (!serverRecord) {
      return null
    }
    return serverProviderConsoleLink(
      serverRecord,
      serverProviderBinding?.record,
    )
  }, [serverProviderBinding?.record, serverRecord])

  const linodeInstanceId = React.useMemo(() => {
    const value = serverRecord?.linode_instance_id
    return typeof value === 'string' && value.trim() ? value.trim() : null
  }, [serverRecord?.linode_instance_id])

  const linodeAccountId = React.useMemo(() => {
    const fromServer = serverRecord?.linode_account_id
    if (typeof fromServer === 'string' && fromServer.trim()) {
      return fromServer.trim()
    }
    if (serverProviderBinding?.kind === 'linode') {
      return serverProviderBinding.recordId
    }
    const fromPayload = job?.payload?.linode_account_id
    if (typeof fromPayload === 'string' && fromPayload.trim()) {
      return fromPayload.trim()
    }
    return null
  }, [job?.payload, serverProviderBinding, serverRecord?.linode_account_id])

  const {
    data: linodeStats,
    isLoading: linodeStatsLoading,
    error: linodeStatsError,
  } = useLinodeManagerInstanceStats(linodeAccountId ?? undefined, linodeInstanceId ?? undefined)
  const {
    data: linodeTransfer,
    isLoading: linodeTransferLoading,
    error: linodeTransferError,
  } = useLinodeManagerInstanceTransfer(
    linodeAccountId ?? undefined,
    linodeInstanceId ?? undefined,
  )

  const { data: dnsRecords = [] } = useQuery({
    queryKey: ['dns-records', 'server', summary?.server_id],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/dns-records?server_id=${summary!.server_id}`,
      ),
    enabled: Boolean(summary?.server_id),
    staleTime: 60_000,
  })

  const serviceContext = React.useMemo(() => {
    if (!job || !summary) {
      return undefined
    }
    const payloadAppDomain = job.payload?.app_domain
    const payloadDomainId = job.payload?.domain_id
    return {
      payloadAppDomain:
        typeof payloadAppDomain === 'string' ? payloadAppDomain : null,
      payloadDomainId:
        typeof payloadDomainId === 'string' ? payloadDomainId : null,
      dnsRecords,
    }
  }, [dnsRecords, job, summary])

  const resolvedDomain = summary
    ? resolveDeploymentDomain(summary, serviceContext)
    : null
  const dnsManagerRoute = summary
    ? deploymentDnsManagerRoute(summary, serviceContext)
    : null
  const appUrl = summary ? deploymentServiceUrl(summary, serviceContext) : null

  const shutdownMutation = useMutation({
    mutationFn: () => shutdownDeployment(jobId),
    onSuccess: (result) => {
      setShutdownDialogOpen(false)
      notify.success('Deployment turned off — Linode instance is shutting down')
      void queryClient.invalidateQueries({ queryKey: ['background-job', jobId] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'servers', result.server.server_id],
      })
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'servers'] })
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to shut down deployment',
      )
    },
  })

  const handleDeploymentDeleted = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['background-jobs'] })
    void queryClient.invalidateQueries({ queryKey: ['deployment-jobs'] })
    void queryClient.invalidateQueries({ queryKey: ['deployed-services'] })
    void queryClient.invalidateQueries({ queryKey: ['section-list', 'servers'] })
    void navigate({ to: '/deploy/services' })
  }, [navigate, queryClient])

  React.useEffect(() => {
    if (syncing) {
      wasSyncingRef.current = true
      return
    }
    if (wasSyncingRef.current && !syncError && accessDialogOpen) {
      setAccessDialogOpen(false)
      wasSyncingRef.current = false
    }
  }, [accessDialogOpen, syncError, syncing])

  React.useEffect(() => {
    if (relayRegistrationRunning) {
      wasRelayRunningRef.current = true
      return
    }
    if (
      wasRelayRunningRef.current &&
      !relayRegistrationActionError &&
      relayAccessDialogOpen
    ) {
      setRelayAccessDialogOpen(false)
      wasRelayRunningRef.current = false
    }
  }, [
    relayAccessDialogOpen,
    relayRegistrationActionError,
    relayRegistrationRunning,
  ])

  const serverRecordForSync = React.useMemo(() => {
    if (!summary) {
      return null
    }
    if (serverRecord) {
      return serverRecord
    }
    return {
      id: summary.server_id,
      ipv4: summary.ipv4,
      hostname: resolvedDomain,
      ssh_user: 'root',
      ssh_port: 22,
    }
  }, [resolvedDomain, serverRecord, summary])

  if (jobQuery.isLoading) {
    return (
      <EntityPageShell
        section={DEPLOY_SERVICE_SECTION}
        recordId={jobId}
        title="Deployed service"
        icon={IconRocket}
        isLoading
      >
        {null}
      </EntityPageShell>
    )
  }

  if (jobQuery.isError || !job) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <h1 className="text-lg font-semibold">Service not found</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          {formatApiErrorMessage(jobQuery.error) ||
            'This deployment does not exist or could not be loaded.'}
        </p>
        <Button asChild variant="outline">
          <Link to="/deploy/services">Back to services</Link>
        </Button>
      </div>
    )
  }

  if (job.job_type !== 'deployment' || job.status !== 'completed' || !summary) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <h1 className="text-lg font-semibold">Service not available</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Only completed deployments appear as live services.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button asChild variant="outline">
            <Link to="/deploy/services">Back to services</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/deploy/jobs/$jobId" params={{ jobId }}>
              View deployment job
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  const AppIconComponent = app?.icon ?? IconRocket
  const title = serviceTitle(
    summary.server_label,
    resolvedDomain,
    summary.ipv4,
  )
  const subtitle = serviceSubtitle(
    app?.label ?? summary.app,
    resolvedDomain,
    summary.ipv4,
  )
  const finishedAt = job.finished_at ?? job.updated_at
  const isMadmail = summary.app.trim().toLowerCase() === 'madmail'
  const isRelay = summary.app.trim().toLowerCase() === 'relay'
  const isBedrud = summary.app.trim().toLowerCase() === 'bedrud'
  const madmailStats = parseMadmailStats(job.summary ?? undefined)
  const madmailAdmin = parseMadmailAdmin(job.summary ?? undefined)
  const madmailDashboardUrl = madmailAdminDashboardUrl(madmailAdmin)
  const madmailServicesUrl = madmailAdminServicesUrl(madmailAdmin)
  const madmailOnServerAdminUrl = madmailAdminWebUrl(appUrl, madmailAdmin)
  const madmailSyncedAt = madmailStatsSyncedAt(job.summary ?? undefined)
  const madmailSyncError = madmailStatsSyncError(job.summary ?? undefined)
  const madmailSyncFailedAt = madmailStatsSyncFailedAt(job.summary ?? undefined)
  const displayedMadmailSyncError = syncError ?? madmailSyncError
  const relayRegistrationOpen = parseRelayRegistrationOpen(job.summary ?? undefined)
  const relayRegisteredAccounts = parseRelayRegisteredAccounts(
    job.summary ?? undefined,
  )
  const relayRegistrationSyncedAtValue = relayRegistrationSyncedAt(
    job.summary ?? undefined,
  )
  const relayRegistrationSyncFailedAtValue = relayRegistrationSyncFailedAt(
    job.summary ?? undefined,
  )
  const relayRegistrationStoredSyncError = relayRegistrationSyncError(
    job.summary ?? undefined,
  )
  const relayStatsSynced = hasRelayRegistrationSync(job.summary ?? undefined)
  const displayedRelayRegistrationError =
    relayRegistrationActionError ?? relayRegistrationStoredSyncError
  const relayRegistrationSyncedAtLabel = relayRegistrationSyncedAtValue
    ? new Date(relayRegistrationSyncedAtValue).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null
  const hasLinodeInstance = Boolean(linodeInstanceId)
  const serverStatus =
    typeof serverRecord?.status === 'string' ? serverRecord.status : 'active'
  const serverDetailLoaded = Boolean(summary?.server_id) && !serverDetailLoading
  const serverMissing = serverDetailLoaded && !serverRecord
  const showDeleteCandidateBanner =
    serverDetailLoaded &&
    isManagedServiceDeleteCandidate(serverStatus, { serverMissing })
  const serverUnavailable = isServerUnavailable(serverStatus)
  const showActionsSection =
    isMadmail || isRelay || isBedrud || hasLinodeInstance

  return (
    <>
    <EntityPageShell
      section={DEPLOY_SERVICE_SECTION}
      recordId={jobId}
      title={title}
      subtitle={subtitle}
      icon={AppIconComponent}
      headerIcon={
        app ? (
          <AppIconComponent
            className="size-8"
            style={{ color: app.color }}
            stroke={1.5}
          />
        ) : undefined
      }
      iconClassName={app ? 'border border-border/50' : undefined}
      iconStyle={
        app
          ? {
              backgroundColor: `${app.color}14`,
              borderColor: `${app.color}33`,
            }
          : undefined
      }
      headerExtra={
        <div className="flex flex-wrap items-center gap-2">
          {appUrl ? (
            <Button
              asChild
              size="sm"
              className="hover:opacity-90"
              style={app ? { backgroundColor: app.color } : undefined}
            >
              <a href={appUrl} target="_blank" rel="noreferrer">
                <IconExternalLink className="size-4" />
                Open {app?.label ?? summary.app}
              </a>
            </Button>
          ) : null}
          {isMadmail && madmailDashboardUrl ? (
            <Button asChild variant="outline" size="sm">
              <a href={madmailDashboardUrl} target="_blank" rel="noreferrer">
                <IconExternalLink className="size-4" />
                Admin dashboard
              </a>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link to="/deploy/jobs/$jobId" params={{ jobId }}>
              <IconHistory className="size-4" />
              View logs
            </Link>
          </Button>
          {isMadmail ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncing}
              onClick={() => {
                resetMadmailSync()
                handleAccessDialogOpenChange(true)
              }}
            >
              <IconRefresh className={syncing ? 'size-4 animate-spin' : 'size-4'} />
              {syncing ? 'Syncing…' : 'Sync stats'}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <IconTrash className="size-4" />
            Delete
          </Button>
        </div>
      }
    >
      {showDeleteCandidateBanner ? (
        <ManagedServiceDeleteCandidateBanner
          serverLabel={
            serverRecord
              ? serverLabel(serverRecord)
              : summary.server_label
          }
          serverStatus={serverStatus}
          serverId={summary.server_id}
          serverMissing={serverMissing}
          onDelete={() => setDeleteDialogOpen(true)}
        />
      ) : null}
      <ManagedServiceLiveLink
        app={app}
        appUrl={appUrl}
        hostLabel={resolvedDomain ?? summary.ipv4 ?? null}
      />

      {showActionsSection ? (
        <DeploymentActionsSection
          isMadmail={isMadmail}
          isRelay={isRelay}
          isBedrud={isBedrud}
          dashboardUrl={madmailDashboardUrl}
          servicesUrl={madmailServicesUrl}
          onServerAdminUrl={madmailOnServerAdminUrl}
          syncing={syncing}
          onSync={() => {
            resetMadmailSync()
            handleAccessDialogOpenChange(true)
          }}
          onOpenBedrudUsers={() => setBedrudUsersOpen(true)}
          onOpenBedrudUpdateRelease={() => setBedrudUpdateReleaseOpen(true)}
          onOpenBedrudReplaceBinary={() => setBedrudReplaceBinaryOpen(true)}
          onOpenBedrudConfig={() => setBedrudConfigOpen(true)}
          relayRegistrationOpen={relayRegistrationOpen}
          relayRegistrationSyncedAtLabel={relayRegistrationSyncedAtLabel}
          relayRegistrationRunning={relayRegistrationRunning}
          onRelayRegistrationAction={(action) => {
            resetRelayRegistration()
            setRelayRegistrationPurpose(action)
            handleRelayAccessDialogOpenChange(true)
          }}
          appColor={app?.color}
          hasLinodeInstance={hasLinodeInstance}
          serverStatus={serverStatus}
          serverUnavailable={serverUnavailable}
          shuttingDown={shutdownMutation.isPending}
          onShutdown={() => setShutdownDialogOpen(true)}
        />
      ) : null}

      <EntityPropertiesSection>
        <EntityPropertyRow label="Application">
          {app?.label ?? summary.app}
        </EntityPropertyRow>
        {appUrl ? (
          <EntityPropertyRow label="URL">
            <a
              href={appUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              {appUrl.replace(/^https:\/\//, '')}
              <IconExternalLink className="size-3.5" />
            </a>
          </EntityPropertyRow>
        ) : null}
        {resolvedDomain ? (
          <EntityPropertyRow label="Domain">
            <span className="font-mono text-xs">{resolvedDomain}</span>
          </EntityPropertyRow>
        ) : null}
        {summary.ipv4 ? (
          <EntityPropertyRow label="IPv4">
            <span className="font-mono text-xs">{summary.ipv4}</span>
          </EntityPropertyRow>
        ) : null}
        <EntityPropertyRow label="DNS A record">
          {resolvedDomain
            ? summary.dns_record_created
              ? 'Created during deploy'
              : dnsRecords.length > 0
                ? 'Linked in DNS records'
                : 'Already existed'
            : 'IP-based TLS only'}
        </EntityPropertyRow>
        <EntityPropertyRow label="Deployed at">
          {finishedAt
            ? new Date(finishedAt).toLocaleString(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })
            : '—'}
        </EntityPropertyRow>
        <EntityPropertyRow label="Deployment job">
          <Link
            to="/deploy/jobs/$jobId"
            params={{ jobId }}
            className="font-medium text-primary hover:underline"
          >
            #{jobId}
          </Link>
        </EntityPropertyRow>
        {summary.server_id ? (
          <EntityPropertyRow label={MANAGED_SERVICES_SERVER_LABEL}>
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              {serverRecord ? (
                <EntityRelationPropertyLink
                  sectionId="servers"
                  recordId={summary.server_id}
                >
                  {serverLabel(serverRecord)}
                </EntityRelationPropertyLink>
              ) : (
                <Link
                  to="/$sectionId/$recordId"
                  params={{
                    sectionId: 'servers',
                    recordId: summary.server_id,
                  }}
                  className="font-medium text-primary hover:underline"
                >
                  {summary.server_label}
                </Link>
              )}
              <span className="text-xs text-muted-foreground">
                Hosts this managed service
              </span>
            </span>
          </EntityPropertyRow>
        ) : null}
        {serverProviderBinding ? (
          <EntityPropertyRow label="Provider">
            <ServerProviderAccountChip binding={serverProviderBinding} />
          </EntityPropertyRow>
        ) : null}
        {serverProviderConsole ? (
          <EntityPropertyRow label="Provider console">
            <a
              href={serverProviderConsole.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              {serverProviderConsole.label}
              <IconExternalLink className="size-3.5" />
            </a>
          </EntityPropertyRow>
        ) : null}
      </EntityPropertiesSection>

      {isRelay ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <h2 className="font-medium text-foreground">Relay stats</h2>
              {relayRegistrationSyncedAtLabel ? (
                <span className="text-xs">
                  Synced {relayRegistrationSyncedAtLabel}
                </span>
              ) : (
                <span className="text-xs">Not synced yet</span>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={relayRegistrationRunning || serverUnavailable}
              onClick={() => {
                resetRelayRegistration()
                setRelayRegistrationPurpose('sync')
                handleRelayAccessDialogOpenChange(true)
              }}
            >
              <IconRefresh
                className={
                  relayRegistrationRunning ? 'size-4 animate-spin' : 'size-4'
                }
              />
              {relayRegistrationRunning ? 'Syncing…' : 'Sync stats'}
            </Button>
          </div>

          {displayedRelayRegistrationError ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <div className="flex items-start gap-2">
                <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">Relay stats sync failed</p>
                  <p className="break-words text-destructive/90">
                    {displayedRelayRegistrationError}
                  </p>
                  {relayRegistrationSyncFailedAtValue ? (
                    <p className="text-xs text-destructive/70">
                      Last attempt{' '}
                      {new Date(relayRegistrationSyncFailedAtValue).toLocaleString(
                        undefined,
                        {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        },
                      )}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {relayStatsSynced ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <MadmailStatCard
                label="Registered accounts"
                value={relayRegisteredAccounts ?? '—'}
              />
              <MadmailStatCard
                label="Registration"
                value={
                  relayRegistrationOpen === null
                    ? '—'
                    : relayRegistrationOpen
                      ? 'Open'
                      : 'Closed'
                }
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              <p>
                Sync from the relay server to load registration status and
                registered account count.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                disabled={relayRegistrationRunning || serverUnavailable}
                onClick={() => {
                  resetRelayRegistration()
                  setRelayRegistrationPurpose('sync')
                  handleRelayAccessDialogOpenChange(true)
                }}
              >
                <IconRefresh
                  className={
                    relayRegistrationRunning ? 'size-4 animate-spin' : 'size-4'
                  }
                />
                {relayRegistrationRunning ? 'Syncing…' : 'Sync stats'}
              </Button>
            </div>
          )}
        </section>
      ) : null}

      {isMadmail ? (
        <MadmailAdminSection
          dashboardUrl={madmailDashboardUrl}
          onServerAdminUrl={madmailOnServerAdminUrl}
          admin={madmailAdmin}
          appColor={app?.color}
          syncing={syncing}
          onSync={() => {
            resetMadmailSync()
            handleAccessDialogOpenChange(true)
          }}
        />
      ) : null}

      {isMadmail ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <h2 className="font-medium text-foreground">Madmail stats</h2>
              {madmailSyncedAt ? (
                <span className="text-xs">
                  Synced{' '}
                  {new Date(madmailSyncedAt).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              ) : (
                <span className="text-xs">Not synced yet</span>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncing}
              onClick={() => {
                resetMadmailSync()
                handleAccessDialogOpenChange(true)
              }}
            >
              <IconRefresh className={syncing ? 'size-4 animate-spin' : 'size-4'} />
              {syncing ? 'Syncing…' : 'Sync stats'}
            </Button>
          </div>

          {displayedMadmailSyncError ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <div className="flex items-start gap-2">
                <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">Madmail stats sync failed</p>
                  <p className="break-words text-destructive/90">
                    {displayedMadmailSyncError}
                  </p>
                  {madmailSyncFailedAt ? (
                    <p className="text-xs text-destructive/70">
                      Last attempt{' '}
                      {new Date(madmailSyncFailedAt).toLocaleString(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {madmailStats ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <MadmailStatCard
                label="Registered users"
                value={madmailStats.registered_users ?? '—'}
              />
              <MadmailStatCard
                label="IMAP connections"
                value={
                  madmailStats.imap_connections != null ||
                  madmailStats.imap_unique_ips != null
                    ? `${madmailStats.imap_connections ?? 0} / ${madmailStats.imap_unique_ips ?? 0} IPs`
                    : '—'
                }
              />
              <MadmailStatCard
                label="Messages"
                value={
                  madmailStats.sent_messages !== null &&
                  madmailStats.sent_messages !== undefined
                    ? `${madmailStats.sent_messages} sent · ${madmailStats.received_messages ?? 0} received`
                    : '—'
                }
              />
              <MadmailStatCard
                label="Outbound"
                value={madmailStats.outbound_messages ?? '—'}
              />
              <MadmailStatCard
                label="Disk used"
                value={formatMadmailDiskUsed(madmailStats)}
              />
              <MadmailStatCard
                label="Registration tokens"
                value={madmailStats.registration_tokens ?? '—'}
              />
              <MadmailStatCard
                label="Uptime"
                value={madmailStats.uptime ?? '—'}
              />
              <MadmailStatCard
                label="Version"
                value={madmailStats.version ?? '—'}
              />
              {madmailStats.turn_relays != null ? (
                <MadmailStatCard
                  label="TURN relays"
                  value={madmailStats.turn_relays}
                />
              ) : null}
              {madmailStats.shadowsocks_connections != null ||
              madmailStats.shadowsocks_unique_ips != null ? (
                <MadmailStatCard
                  label="Shadowsocks"
                  value={`${madmailStats.shadowsocks_connections ?? 0} / ${madmailStats.shadowsocks_unique_ips ?? 0} IPs`}
                />
              ) : null}
              {madmailStats.email_server_connection_ips != null ||
              madmailStats.email_server_domain_servers != null ||
              madmailStats.email_server_ip_servers != null ? (
                <MadmailStatCard
                  label="Email servers"
                  value={`${madmailStats.email_server_connection_ips ?? 0} conn · ${madmailStats.email_server_domain_servers ?? 0} domains · ${madmailStats.email_server_ip_servers ?? 0} IPs`}
                />
              ) : null}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              <p>
                Sync from the Madmail admin API ({'/admin/status'},{' '}
                {'/admin/storage'}) to load live server metrics and admin
                credentials.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                disabled={syncing}
                onClick={() => {
                  resetMadmailSync()
                  handleAccessDialogOpenChange(true)
                }}
              >
                <IconRefresh className={syncing ? 'size-4 animate-spin' : 'size-4'} />
                {syncing ? 'Syncing…' : 'Sync stats'}
              </Button>
            </div>
          )}
        </section>
      ) : null}

      {hasLinodeInstance && linodeAccountId ? (
        <LinodeManagerUtilizationCharts
          stats={linodeStats}
          transfer={linodeTransfer}
          statsLoading={linodeStatsLoading}
          transferLoading={linodeTransferLoading}
          statsError={linodeStatsError}
          transferError={linodeTransferError}
        />
      ) : null}

      <RelationSection
        title={MANAGED_SERVICES_SERVER_LABEL}
        sectionId="servers"
        count={serverRecord ? 1 : 0}
      >
        <p className="text-sm text-muted-foreground">
          SelfOS server record for this managed service deployment.
        </p>
        {serverRecord ? (
          <EntityRelationLink
            sectionId="servers"
            recordId={summary.server_id}
            record={serverRecord}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link
                to="/$sectionId/$recordId"
                params={{
                  sectionId: 'servers',
                  recordId: summary.server_id,
                }}
              >
                <IconServer className="size-4" />
                {summary.server_label}
              </Link>
            </Button>
          </div>
        )}
      </RelationSection>

      {resolvedDomain && dnsManagerRoute ? (
        <RelationSection title="DNS" sectionId="domains" count={dnsRecords.length || 1}>
          <Button asChild variant="outline" className="w-full justify-start gap-2 sm:w-auto">
            <Link {...dnsManagerRoute}>
              <IconWorld className="size-4" />
              Open DNS Manager
            </Link>
          </Button>
        </RelationSection>
      ) : null}

      {job.has_log_archive ? (
        <section className="space-y-2">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Logs
          </h2>
          <Button asChild variant="outline" size="sm">
            <a href={jobLogsDownloadUrl(job.id)} download>
              Download deployment logs
            </a>
          </Button>
        </section>
      ) : null}
    </EntityPageShell>

    {isMadmail ? (
      <ServerAccessActionDialog
        open={accessDialogOpen}
        onOpenChange={handleAccessDialogOpenChange}
        mode="madmail-sync"
        serverId={summary.server_id}
        serverRecord={serverRecordForSync}
        serverLabel={summary.server_label}
        onSshConnect={() => {}}
        onIntrospectStart={(credentials) => {
          resetMadmailSync()
          syncStats(credentials)
        }}
        running={syncing}
        externalError={syncError}
      />
    ) : null}

    {isRelay && serverRecordForSync ? (
      <ServerAccessActionDialog
        open={relayAccessDialogOpen}
        onOpenChange={handleRelayAccessDialogOpenChange}
        mode="relay-registration"
        relayRegistrationPurpose={relayRegistrationPurpose}
        serverId={summary.server_id}
        serverRecord={serverRecordForSync}
        serverLabel={summary.server_label}
        onSshConnect={() => {}}
        onIntrospectStart={(credentials) => {
          resetRelayRegistration()
          runRegistrationAction({
            action: relayRegistrationPurpose,
            credentials,
          })
        }}
        running={relayRegistrationRunning}
        externalError={displayedRelayRegistrationError}
      />
    ) : null}

    {isBedrud ? (
      <>
        <BedrudUsersModal
          open={bedrudUsersOpen}
          onOpenChange={setBedrudUsersOpen}
          jobId={jobId}
          serverId={summary.server_id}
          serverRecord={
            serverRecordForSync ?? {
              id: summary.server_id,
              ipv4: summary.ipv4,
              hostname: resolvedDomain,
              ssh_user: 'root',
              ssh_port: 22,
            }
          }
          serverLabel={summary.server_label}
          appColor={app?.color}
          serverUnavailable={serverUnavailable}
        />
        <BedrudUpdateReleaseModal
          open={bedrudUpdateReleaseOpen}
          onOpenChange={setBedrudUpdateReleaseOpen}
          jobId={jobId}
          serverId={summary.server_id}
          serverRecord={
            serverRecordForSync ?? {
              id: summary.server_id,
              ipv4: summary.ipv4,
              hostname: resolvedDomain,
              ssh_user: 'root',
              ssh_port: 22,
            }
          }
          serverLabel={summary.server_label}
          appColor={app?.color}
          serverUnavailable={serverUnavailable}
          currentReleaseTag={
            typeof job.payload?.bedrud_version === 'string'
              ? job.payload.bedrud_version
              : null
          }
        />
        <BedrudReplaceBinaryModal
          open={bedrudReplaceBinaryOpen}
          onOpenChange={setBedrudReplaceBinaryOpen}
          jobId={jobId}
          serverId={summary.server_id}
          serverRecord={
            serverRecordForSync ?? {
              id: summary.server_id,
              ipv4: summary.ipv4,
              hostname: resolvedDomain,
              ssh_user: 'root',
              ssh_port: 22,
            }
          }
          serverLabel={summary.server_label}
          appColor={app?.color}
          serverUnavailable={serverUnavailable}
        />
        <BedrudConfigModal
          open={bedrudConfigOpen}
          onOpenChange={setBedrudConfigOpen}
          jobId={jobId}
          serverId={summary.server_id}
          serverRecord={
            serverRecordForSync ?? {
              id: summary.server_id,
              ipv4: summary.ipv4,
              hostname: resolvedDomain,
              ssh_user: 'root',
              ssh_port: 22,
            }
          }
          serverLabel={summary.server_label}
          appColor={app?.color}
          serverUnavailable={serverUnavailable}
        />
      </>
    ) : null}

    <DeploymentDeleteDialog
      open={deleteDialogOpen}
      onOpenChange={setDeleteDialogOpen}
      jobId={jobId}
      serviceLabel={title}
      serverId={summary.server_id}
      serverName={summary.server_label}
      hasLinodeInstance={hasLinodeInstance}
      linodeInstanceId={linodeInstanceId}
      usesDomain={Boolean(resolvedDomain) || summary.dns_record_created}
      appDomain={resolvedDomain ?? summary.app_domain ?? null}
      onDeleted={handleDeploymentDeleted}
    />

    <Dialog open={shutdownDialogOpen} onOpenChange={setShutdownDialogOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>Turn off deployment?</DialogTitle>
        <DialogDescription asChild>
          <div className="space-y-3 text-sm text-muted-foreground">
            <p>
              This sends a graceful shutdown to the Linode instance hosting{' '}
              <span className="font-medium text-foreground">{title}</span>.
            </p>
            <p>
              The managed service will go offline until you boot the instance
              again from Linode. DNS records and this deployment entry stay in
              SelfOS.
            </p>
            {linodeInstanceId ? (
              <p className="font-mono text-xs text-foreground">
                Linode instance {linodeInstanceId}
              </p>
            ) : null}
          </div>
        </DialogDescription>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            disabled={shutdownMutation.isPending}
            onClick={() => setShutdownDialogOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={shutdownMutation.isPending}
            onClick={() => shutdownMutation.mutate()}
          >
            {shutdownMutation.isPending ? (
              <>
                <IconLoader2 className="size-4 animate-spin" />
                Shutting down…
              </>
            ) : (
              'Turn off deployment'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  )
}