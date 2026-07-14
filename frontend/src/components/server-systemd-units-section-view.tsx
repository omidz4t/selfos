import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { IconServer } from '@tabler/icons-react'

import type { Section } from '@/sections'
import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import { groupServerSystemdUnits } from '@/lib/server-systemd-unit-grouping'
import { Link } from '@tanstack/react-router'

import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type ServerSystemdUnitsSectionViewProps = {
  units: Record<string, unknown>[]
  section: Section
  search: string
  onViewRecord?: (row: Record<string, unknown>) => void
}

export function ServerSystemdUnitsSectionView({
  units,
  section,
  search,
  onViewRecord,
}: ServerSystemdUnitsSectionViewProps) {
  const { openRecord } = useEntityRecordPopup()
  const { data: servers = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/servers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/servers'),
    staleTime: 30_000,
  })

  const { data: accessRows = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/server-access'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/server-access'),
    staleTime: 30_000,
  })

  const { data: people = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/people'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/people'),
    staleTime: 30_000,
  })

  const groups = React.useMemo(
    () => groupServerSystemdUnits(units, servers, accessRows, people, search),
    [accessRows, people, search, servers, units],
  )

  if (units.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
        No systemd units yet. Run server introspect to discover units on your
        VMs.
      </div>
    )
  }

  if (groups.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
        No systemd units match your search.
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.key} className="space-y-2">
          <div className="space-y-1 px-0.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <IconServer
                className="size-4 shrink-0 text-muted-foreground"
                stroke={1.75}
              />
              <Link
                {...entityRecordRoute('servers', group.serverId)}
                className="text-base font-semibold text-foreground transition-colors hover:text-primary"
                onClick={(event) => {
                  if (event.altKey) {
                    event.preventDefault()
                    event.stopPropagation()
                    openRecord('servers', group.serverId)
                  }
                }}
              >
                {group.title}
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

            {group.access.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pl-6">
                <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                  Access
                </span>
                {group.access.map((entry, index) => (
                  <Badge
                    key={`${entry.personLabel}:${entry.username}:${index}`}
                    variant="secondary"
                    className="h-5 rounded-md px-2 text-[10px] font-normal"
                  >
                    <span className="font-medium">{entry.personLabel}</span>
                    <span className="text-muted-foreground">·</span>
                    <span className="font-mono">{entry.username}</span>
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1.5 px-0.5">
            {group.items.map((unit) => {
              const recordId = entityIdFrom(unit.id)
              const unitName = String(unit.unit_name ?? '—')

              const chip = (
                <Badge
                  variant="outline"
                  asChild
                  className={cn(
                    'h-5 max-w-full cursor-pointer rounded-md px-2 font-mono text-[10px] font-normal',
                    'border-border/60 bg-muted/30 hover:border-primary/30 hover:bg-muted/50',
                  )}
                >
                  <button
                    type="button"
                    className="max-w-full truncate"
                    onClick={() => onViewRecord?.(unit)}
                    title={unitName}
                  >
                    {unitName}
                  </button>
                </Badge>
              )

              if (!recordId) {
                return <span key={unitName}>{chip}</span>
              }

              return (
                <RecordContextMenu
                  key={recordId}
                  section={section}
                  record={unit}
                  onView={() => onViewRecord?.(unit)}
                >
                  {chip}
                </RecordContextMenu>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}