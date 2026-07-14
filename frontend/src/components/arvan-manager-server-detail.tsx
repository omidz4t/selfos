import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  IconCopy,
  IconDatabaseImport,
  IconExternalLink,
  IconRadar,
  IconRefresh,
  IconServer,
  IconTerminal2,
} from '@tabler/icons-react'

import { ArvanServerImportButton } from '@/components/arvan-server-import-button'
import {
  EntityPropertiesSection,
  EntityPropertyRow,
} from '@/components/entity-page-shell'
import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useEntityRecord } from '@/hooks/use-entity-detail'
import { useOpenSshSession } from '@/hooks/use-open-ssh-session'
import { useServerIntrospect } from '@/hooks/use-server-introspect'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import type { LiveArvanServer } from '@/lib/arvan-manager-api'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { notify } from '@/lib/notifications'
import {
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { cn } from '@/lib/utils'

type ArvanManagerServerDetailProps = {
  accountId: string
  accountLabel: string
  server: LiveArvanServer
  isFetching: boolean
  isSyncing: boolean
  syncingThisAccount: boolean
  onRefresh: () => void
  onSync: () => void
  onImported: () => void
}

function osLabel(server: LiveArvanServer): string | null {
  const parts = [server.os_name, server.os_version].filter(Boolean)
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

export function ArvanManagerServerDetail({
  accountId,
  accountLabel,
  server,
  isFetching,
  isSyncing,
  syncingThisAccount,
  onRefresh,
  onSync,
  onImported,
}: ArvanManagerServerDetailProps) {
  const openSshSession = useOpenSshSession()
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [accessDialogMode, setAccessDialogMode] = React.useState<
    'ssh' | 'introspect'
  >('ssh')

  const linked = Boolean(server.server_id)
  const canQuickSsh = Boolean(server.ipv4?.trim())
  const canManagedSsh = linked && Boolean(server.server_id)

  const { data: serverRecord } = useEntityRecord(
    'servers',
    server.server_id ?? '',
    canManagedSsh,
  )
  const { startIntrospect, running: introspectRunning } = useServerIntrospect(
    server.server_id ?? '',
  )

  const os = osLabel(server)
  const specs = [
    formatSpec(server.cpu_cores, 'vCPU'),
    formatSpec(server.ram_gb, 'GB RAM'),
  ].filter(Boolean)

  const copyIpv4 = async () => {
    const value = server.ipv4?.trim()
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
    const host = server.ipv4?.trim()
    if (!host) {
      return
    }
    void openSshSession(server.label, {
      host,
      port: 22,
      username: 'root',
    })
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div
        className="border-b px-4 py-4 sm:px-5"
        style={{
          background: `linear-gradient(135deg, ${arvanBrandColor}14 0%, transparent 55%)`,
        }}
      >
        <div className="flex min-w-0 items-start gap-3">
          <div
            className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-background/80"
            style={{ borderColor: `${arvanBrandColor}30` }}
          >
            <ArvanBrandIcon size="md" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-semibold tracking-tight">
                {server.label}
              </h2>
              <Badge
                variant={serverStatusVariant(server.status)}
                className="text-[10px] capitalize"
              >
                {serverStatusLabel(server.status)}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Arvan server {server.id}
              {linked && server.server_name ? (
                <>
                  {' '}
                  · Linked as{' '}
                  <span className="font-medium text-foreground">
                    {server.server_name}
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {canQuickSsh ? (
              <button
                type="button"
                className={actionCardClassName}
                onClick={openQuickSsh}
              >
                <IconTerminal2 className="size-4 text-muted-foreground" />
                <span className="mt-3 block text-xs font-medium">Quick SSH</span>
              </button>
            ) : null}
            {canManagedSsh && serverRecord ? (
              <button
                type="button"
                className={actionCardClassName}
                onClick={() => {
                  setAccessDialogMode('ssh')
                  setAccessDialogOpen(true)
                }}
              >
                <IconTerminal2 className="size-4 text-[#00a0e9]" />
                <span className="mt-3 block text-xs font-medium">SSH session</span>
              </button>
            ) : null}
            {linked && server.server_id ? (
              <Link
                {...entityRecordRoute('servers', server.server_id)}
                className={actionCardClassName}
              >
                <IconServer className="size-4 text-muted-foreground" />
                <span className="mt-3 block text-xs font-medium">Open server</span>
              </Link>
            ) : (
              <div className={cn(actionCardClassName, 'opacity-60')}>
                <IconServer className="size-4 text-muted-foreground" />
                <span className="mt-3 block text-xs font-medium">
                  Not in SelfOS
                </span>
                <span className="mt-1 block text-[10px] text-muted-foreground">
                  Use Import or Sync
                </span>
              </div>
            )}
            {linked && server.server_id ? (
              <button
                type="button"
                className={actionCardClassName}
                disabled={introspectRunning}
                onClick={() => {
                  setAccessDialogMode('introspect')
                  setAccessDialogOpen(true)
                }}
              >
                <IconRadar className="size-4 text-muted-foreground" />
                <span className="mt-3 block text-xs font-medium">Introspect</span>
              </button>
            ) : null}
            <a
              href="https://panel.arvancloud.ir/"
              target="_blank"
              rel="noreferrer"
              className={actionCardClassName}
            >
              <IconExternalLink className="size-4 text-muted-foreground" />
              <span className="mt-3 block text-xs font-medium">Arvan panel</span>
            </a>
          </div>
        </section>

        <EntityPropertiesSection title="Overview">
          <EntityPropertyRow label="Region">{server.region}</EntityPropertyRow>
          <EntityPropertyRow label="Plan">
            {server.server_type ?? '—'}
          </EntityPropertyRow>
          <EntityPropertyRow label="OS">{os ?? '—'}</EntityPropertyRow>
          <EntityPropertyRow label="Specs">
            {specs.length > 0 ? specs.join(' · ') : '—'}
          </EntityPropertyRow>
          <EntityPropertyRow label="IPv4">
            {server.ipv4 ? (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 font-mono text-xs hover:underline"
                onClick={() => void copyIpv4()}
              >
                {server.ipv4}
                <IconCopy className="size-3.5 text-muted-foreground" />
              </button>
            ) : (
              '—'
            )}
          </EntityPropertyRow>
          <EntityPropertyRow label="IPv6">
            <span className="font-mono text-xs">{server.ipv6 ?? '—'}</span>
          </EntityPropertyRow>
        </EntityPropertiesSection>

        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isFetching}
          >
            <IconRefresh
              className={cn('size-4', isFetching && 'animate-spin')}
            />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSyncing}
            onClick={onSync}
          >
            <IconDatabaseImport className="size-4" />
            {syncingThisAccount ? 'Syncing…' : 'Sync to SelfOS'}
          </Button>
          <ArvanServerImportButton
            accountId={accountId}
            accountLabel={accountLabel}
            onImported={onImported}
            variant="outline"
          />
          <Button asChild variant="ghost" size="sm">
            <Link {...entityRecordRoute('arvan-accounts', accountId)}>
              Account details
            </Link>
          </Button>
        </div>
      </div>

      {canManagedSsh && server.server_id ? (
        <ServerAccessActionDialog
          open={accessDialogOpen}
          onOpenChange={setAccessDialogOpen}
          serverId={server.server_id}
          serverName={server.server_name ?? server.label}
          mode={accessDialogMode}
          onIntrospect={() => startIntrospect()}
        />
      ) : null}
    </div>
  )
}

const actionCardClassName = cn(
  'group flex min-h-[5.75rem] flex-col justify-between rounded-xl border border-border/70 bg-background/60 px-3 py-2.5 text-left shadow-xs transition-all',
  'hover:border-primary/30 hover:bg-muted/35 hover:shadow-sm',
  'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
)

export function ArvanManagerServerDetailSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="space-y-4 px-4 py-5 sm:px-5">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="min-h-[5.75rem] rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </div>
  )
}