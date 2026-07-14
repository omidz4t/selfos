import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { IconBuildingStore } from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import type { ServerGroupBy } from '@/hooks/use-server-group-by'
import { entityIdFrom } from '@/lib/entity-id'
import { apiGet } from '@/lib/api'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import { providerFaviconFromRecord } from '@/lib/provider-favicon'
import { buildServerGroups } from '@/lib/server-grouping'
import type { Section } from '@/sections'
import { ServerSectionCards } from '@/components/server-section-cards'

type ServerSectionViewProps = {
  servers: Record<string, unknown>[]
  section: Section
  groupBy: ServerGroupBy
  search: string
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (
    row: Record<string, unknown>,
    event?: React.MouseEvent | React.KeyboardEvent,
  ) => void
}

export function ServerSectionView({
  servers,
  section,
  groupBy,
  search,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: ServerSectionViewProps) {
  const { data: providerAccounts = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/provider-accounts'],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>('/api/v1/provider-accounts'),
    staleTime: 30_000,
  })

  const { data: providers = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/providers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/providers'),
    staleTime: 30_000,
  })

  const lookups = React.useMemo(
    () => ({
      providerAccountById: new Map(
        providerAccounts.flatMap((row) => {
          const id = entityIdFrom(row.id)
          return id ? [[id, row] as const] : []
        }),
      ),
      providerById: new Map(
        providers.flatMap((row) => {
          const id = entityIdFrom(row.id)
          return id ? [[id, row] as const] : []
        }),
      ),
    }),
    [providerAccounts, providers],
  )

  const groups = React.useMemo(
    () => buildServerGroups(servers, groupBy, search, lookups),
    [groupBy, lookups, search, servers],
  )

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        {search.trim()
          ? 'No servers match your search.'
          : 'No servers yet. Add one to get started.'}
      </div>
    )
  }

  const showGroupHeaders = groupBy !== 'server'

  return (
    <div className="space-y-6">
      {groups.map((group) => {
        const provider =
          group.providerId !== null
            ? lookups.providerById.get(group.providerId)
            : undefined
        const favicon = providerFaviconFromRecord(provider)

        return (
          <section key={group.key} className="space-y-3">
            {showGroupHeaders ? (
              <div className="flex items-center gap-2 px-0.5 text-sm text-muted-foreground">
                {group.isLinode ? (
                  <LinodeBrandIcon size="md" />
                ) : favicon ? (
                  <img
                    src={favicon}
                    alt=""
                    className="size-4 shrink-0 object-contain"
                  />
                ) : (
                  <IconBuildingStore
                    className="size-3.5 shrink-0"
                    stroke={1.75}
                  />
                )}
                <h3 className="font-medium text-foreground">{group.label}</h3>
                <span className="text-xs tabular-nums">{group.items.length}</span>
              </div>
            ) : null}

            <ServerSectionCards
              rows={group.items}
              section={section}
              assignmentMap={assignmentMap}
              assignmentsLoading={assignmentsLoading}
              onViewRecord={onViewRecord}
            />
          </section>
        )
      })}
    </div>
  )
}