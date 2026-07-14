import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  IconArrowLeft,
  IconLayoutGrid,
  IconLoader2,
  IconSearch,
} from '@tabler/icons-react'
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { EntityRelationGraphCanvas } from '@/components/entity-relation-graph-canvas'
import { SchemaRelationGraphCanvas } from '@/components/schema-relation-graph-canvas'
import { recordTitle } from '@/form-builder/values'
import { useEntityDetail } from '@/hooks/use-entity-detail'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fetchGlobalSearch } from '@/lib/global-search-api'
import { cn } from '@/lib/utils'

type GraphMode = 'schema' | 'entity'

type SearchHit = {
  sectionId: string
  recordId: string
  label: string
  group: string
}

function hitsFromSearch(response: Awaited<ReturnType<typeof fetchGlobalSearch>>): SearchHit[] {
  return [
    ...response.servers.map((item) => ({
      sectionId: 'servers',
      recordId: item.id,
      label: item.name || item.hostname || item.ipv4 || item.id,
      group: 'Servers',
    })),
    ...response.domains.map((item) => ({
      sectionId: 'domains',
      recordId: item.id,
      label: item.name,
      group: 'Domains',
    })),
    ...response.websites.map((item) => ({
      sectionId: 'websites',
      recordId: item.id,
      label: item.name,
      group: 'Websites',
    })),
    ...response.projects.map((item) => ({
      sectionId: 'projects',
      recordId: item.id,
      label: item.name,
      group: 'Projects',
    })),
    ...response.people.map((item) => ({
      sectionId: 'people',
      recordId: item.id,
      label: item.full_name,
      group: 'People',
    })),
  ]
}

export function RelationGraphWorkspace() {
  const [mode, setMode] = React.useState<GraphMode>('schema')
  const [search, setSearch] = React.useState('')
  const [entityRoot, setEntityRoot] = React.useState<{
    sectionId: string
    recordId: string
    label: string
  } | null>(null)

  const trimmedSearch = search.trim()
  const { data: searchResults, isFetching: searchLoading } = useQuery({
    queryKey: ['relation-graph-search', trimmedSearch],
    queryFn: () => fetchGlobalSearch(trimmedSearch),
    enabled: trimmedSearch.length >= 2,
    staleTime: 20_000,
  })

  const searchHits = React.useMemo(
    () => (searchResults ? hitsFromSearch(searchResults) : []),
    [searchResults],
  )

  const { data: entityDetail, isLoading: entityDetailLoading } = useEntityDetail(
    entityRoot?.sectionId ?? '',
    entityRoot?.recordId ?? '',
  )

  const focusRecord = React.useCallback(
    (sectionId: string, recordId: string, label?: string) => {
      setEntityRoot({
        sectionId,
        recordId,
        label: label ?? recordId,
      })
      setMode('entity')
      setSearch('')
    },
    [],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-2 h-8 px-2 text-muted-foreground">
            <Link to="/groups/$groupId" params={{ groupId: 'relations' }}>
              <IconArrowLeft className="size-4" />
              Relations
            </Link>
          </Button>
          <h2 className="text-lg font-semibold tracking-tight">Relation graph</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Explore the full database schema, expand entity types into records, then drill
            into live relations. Click to expand · Alt+click to preview a record.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'entity' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setMode('schema')
                setEntityRoot(null)
              }}
            >
              <IconLayoutGrid className="size-4" />
              Database overview
            </Button>
          ) : null}
        </div>
      </div>

      <div className="relative max-w-xl">
        <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search servers, domains, people, projects…"
          className="h-9 pl-9"
        />
        {trimmedSearch.length >= 2 ? (
          <div className="absolute top-[calc(100%+0.35rem)] z-20 w-full overflow-hidden rounded-lg border border-border/70 bg-popover shadow-md">
            {searchLoading ? (
              <div className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground">
                <IconLoader2 className="size-4 animate-spin" />
                Searching…
              </div>
            ) : searchHits.length === 0 ? (
              <p className="px-3 py-2.5 text-sm text-muted-foreground">No matches.</p>
            ) : (
              <ul className="max-h-64 overflow-y-auto py-1">
                {searchHits.map((hit) => (
                  <li key={`${hit.sectionId}:${hit.recordId}`}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted/60"
                      onClick={() => focusRecord(hit.sectionId, hit.recordId, hit.label)}
                    >
                      <span className="truncate font-medium">{hit.label}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {hit.group}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      {mode === 'entity' && entityRoot ? (
        <p className="text-sm text-muted-foreground">
          Focused on{' '}
          <span className="font-medium text-foreground">
            {entityRoot.label}
          </span>
          {entityDetail ? (
            <span> · {recordTitle(entityDetail.record)}</span>
          ) : null}
        </p>
      ) : null}

      <div
        className={cn(
          'min-h-[28rem] flex-1 overflow-hidden rounded-xl border border-border/60 bg-card shadow-xs',
          'h-[calc(100svh-var(--header-height)-14rem)]',
        )}
      >
        <ReactFlowProvider>
          {mode === 'schema' ? (
            <SchemaRelationGraphCanvas
              className="h-full w-full"
              onFocusRecord={(sectionId, recordId) => focusRecord(sectionId, recordId)}
            />
          ) : entityDetailLoading || !entityDetail || !entityRoot ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              <IconLoader2 className="mr-2 size-4 animate-spin" />
              Loading graph…
            </div>
          ) : (
            <EntityRelationGraphCanvas
              sectionId={entityRoot.sectionId}
              recordId={entityRoot.recordId}
              detail={entityDetail}
              className="h-full w-full"
            />
          )}
        </ReactFlowProvider>
      </div>
    </div>
  )
}