import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  IconKey,
  IconLock,
  IconServer,
  IconUser,
} from '@tabler/icons-react'

import type { Section } from '@/sections'
import { apiGet } from '@/lib/api'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import type { ServerAccessGroupBy } from '@/lib/server-access-grouping'
import {
  accessExpiryState,
  accessMethodStyle,
  formatAccessMethod,
  groupServerAccess,
  type ServerAccessEntry,
} from '@/lib/server-access-grouping'
import {
  personDisplayName,
  personName,
  PersonWatermark,
} from '@/lib/person-visual'
import { osBrandForName } from '@/lib/os-brand-icon'
import { serverSystemdGroupTitle } from '@/lib/server-systemd-unit-grouping'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 200
const CARD_HEIGHT = 132

type ServerAccessSectionViewProps = {
  accessRows: Record<string, unknown>[]
  section: Section
  groupBy: ServerAccessGroupBy
  search: string
  onViewRecord?: (row: Record<string, unknown>) => void
}

function formatDateLabel(value: unknown): string | null {
  const raw = String(value ?? '').trim()
  if (!raw) {
    return null
  }

  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return raw
  }

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function AccessEntryCard({
  entry,
  groupBy,
  section,
  onViewRecord,
}: {
  entry: ServerAccessEntry
  groupBy: ServerAccessGroupBy
  section: Section
  onViewRecord?: (row: Record<string, unknown>) => void
}) {
  const method = String(entry.access.access_method ?? 'ssh_key').trim()
  const methodStyle = accessMethodStyle(method)
  const accessType = String(entry.access.access_type ?? '').trim()
  const username = String(entry.access.username ?? '').trim()
  const keyName = entry.key ? String(entry.key.key_name ?? '').trim() : ''
  const expiry = accessExpiryState(entry.access.expires_at)
  const expiryLabel = formatDateLabel(entry.access.expires_at)

  const primaryLabel =
    groupBy === 'server'
      ? personName(entry.person ?? {})
      : entry.server
        ? serverSystemdGroupTitle(entry.server)
        : 'Unknown server'

  const OsBrand =
    groupBy === 'person' && entry.server
      ? osBrandForName(String(entry.server.os ?? ''))
      : null

  const card = (
    <button
      type="button"
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        maxWidth: '100%',
        flex: 'none',
      }}
      className={cn(
        'group relative flex h-[132px] w-[200px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border bg-card px-4 py-3 text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
      onClick={() => onViewRecord?.(entry.access)}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/45 transition-colors group-hover:to-muted/65"
      />

      {groupBy === 'server' && entry.person ? (
        <PersonWatermark
          record={entry.person}
          emojiClassName="pointer-events-none absolute -right-2 -bottom-4 text-[5.5rem] leading-none opacity-[0.14] transition-opacity group-hover:opacity-[0.2]"
          iconClassName="pointer-events-none absolute -right-4 -bottom-4 size-28 text-foreground/[0.07] transition-opacity group-hover:text-foreground/[0.11]"
        />
      ) : OsBrand ? (
        <OsBrand
          aria-hidden
          className="pointer-events-none absolute -right-3 -bottom-3 size-20 opacity-[0.12] transition-opacity group-hover:opacity-[0.18]"
        />
      ) : (
        <IconServer
          aria-hidden
          className="pointer-events-none absolute -right-3 -bottom-3 size-20 text-foreground/[0.07] transition-opacity group-hover:text-foreground/[0.11]"
          stroke={1}
        />
      )}

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <Badge
            variant="outline"
            className={cn(
              'h-5 rounded-md px-1.5 text-[10px] capitalize',
              methodStyle.className,
            )}
          >
            {methodStyle.label}
          </Badge>
          {accessType ? (
            <Badge
              variant="secondary"
              className="h-5 rounded-md px-1.5 text-[10px] capitalize"
            >
              {formatAccessMethod(accessType)}
            </Badge>
          ) : null}
          {expiry === 'expired' ? (
            <Badge
              variant="destructive"
              className="h-5 rounded-md px-1.5 text-[10px]"
            >
              Expired
            </Badge>
          ) : expiry === 'soon' && expiryLabel ? (
            <Badge
              variant="outline"
              className="h-5 rounded-md border-amber-500/30 bg-amber-500/10 px-1.5 text-[10px] text-amber-700 dark:text-amber-300"
            >
              {expiryLabel}
            </Badge>
          ) : null}
        </div>

        <p className="line-clamp-2 text-sm font-medium tracking-tight text-balance">
          {primaryLabel}
        </p>

        {username ? (
          <p className="truncate font-mono text-[11px] text-muted-foreground">
            @{username}
          </p>
        ) : null}
      </div>

      {keyName ? (
        <div className="relative z-10 mt-auto flex items-center gap-1 text-[10px] text-muted-foreground">
          <IconKey className="size-3 shrink-0 opacity-70" stroke={1.75} />
          <span className="truncate">{keyName}</span>
        </div>
      ) : null}
    </button>
  )

  return (
    <RecordContextMenu
      section={section}
      record={entry.access}
      onView={
        onViewRecord ? () => onViewRecord(entry.access) : undefined
      }
    >
      {card}
    </RecordContextMenu>
  )
}

export function ServerAccessSectionView({
  accessRows,
  section,
  groupBy,
  search,
  onViewRecord,
}: ServerAccessSectionViewProps) {
  const { openRecord } = useEntityRecordPopup()

  const { data: servers = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/servers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/servers'),
    staleTime: 30_000,
  })

  const { data: people = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/people'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/people'),
    staleTime: 30_000,
  })

  const { data: personKeys = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/person-keys'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/person-keys'),
    staleTime: 30_000,
  })

  const groups = React.useMemo(
    () =>
      groupServerAccess(
        accessRows,
        servers,
        people,
        personKeys,
        groupBy,
        search,
      ),
    [accessRows, groupBy, people, personKeys, search, servers],
  )

  if (accessRows.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-xl border border-dashed border-border/80 bg-card p-12 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(99,102,241,0.12)_0%,transparent_72%)]"
        />
        <div className="relative mx-auto flex max-w-sm flex-col items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
            <IconLock className="size-6" stroke={1.5} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              No access grants yet
            </p>
            <p className="text-sm text-muted-foreground">
              Add a grant to track who can reach each server — SSH keys,
              passwords, or certificates.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
        No access grants match your search.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => {
        const HeaderIcon =
          group.headerSectionId === 'servers' ? IconServer : IconUser

        return (
          <section key={group.key} className="space-y-3">
            <div className="space-y-1 px-0.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <HeaderIcon
                  className="size-4 shrink-0 text-muted-foreground"
                  stroke={1.75}
                />
                <Link
                  {...entityRecordRoute(
                    group.headerSectionId,
                    group.headerRecordId,
                  )}
                  className="text-base font-semibold text-foreground transition-colors hover:text-primary"
                  onClick={(event) => {
                    if (event.altKey) {
                      event.preventDefault()
                      event.stopPropagation()
                      openRecord(
                        group.headerSectionId,
                        group.headerRecordId,
                      )
                    }
                  }}
                >
                  {group.headerSectionId === 'people'
                    ? personDisplayName(
                        group.items[0]?.person ?? { full_name: group.title },
                      )
                    : group.title}
                </Link>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {group.items.length}
                </span>
              </div>

              {group.subtitle ? (
                <p className="pl-6 text-xs text-muted-foreground">
                  {group.subtitle}
                </p>
              ) : null}
            </div>

            <div className="flex min-w-0 flex-wrap gap-3 px-0.5">
              {group.items.map((entry) => (
                <AccessEntryCard
                  key={entry.accessId}
                  entry={entry}
                  groupBy={groupBy}
                  section={section}
                  onViewRecord={onViewRecord}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}