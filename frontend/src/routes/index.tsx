import * as React from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'

import { ClientOnly } from '@/components/client-only'
import { ChartAreaInteractive } from '@/components/chart-area-interactive'
import { DashboardAttentionPanel } from '@/components/dashboard-attention-panel'
import {
  SectionCards,
  type DashboardTileId,
} from '@/components/section-cards'
import {
  DashboardSectionCards,
  type DashboardSectionFilter,
} from '@/components/dashboard-section-cards'
import { useDashboardStats } from '@/hooks/use-dashboard-stats'
import { cn } from '@/lib/utils'

const searchSchema = z.object({
  mapServer: z.string().optional(),
})

export const Route = createFileRoute('/')({
  validateSearch: searchSchema,
  component: DashboardPage,
})

const DashboardWorldMap = React.lazy(() =>
  import('@/components/dashboard-world-map').then((module) => ({
    default: module.DashboardWorldMap,
  })),
)

const mapFallback = (
  <div className="m-4 aspect-[2/1] rounded-lg bg-muted/20" />
)

type DashboardPanel = 'map' | 'status' | 'attention' | 'sections'

function DashboardPage() {
  const navigate = useNavigate()
  const { mapServer } = Route.useSearch()
  const { data: stats } = useDashboardStats()
  const [activeTile, setActiveTile] = React.useState<DashboardTileId | null>(
    null,
  )
  const [sectionFilter, setSectionFilter] =
    React.useState<DashboardSectionFilter>('all')
  const [highlightedPanel, setHighlightedPanel] =
    React.useState<DashboardPanel | null>(null)

  const mapRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!mapServer?.trim()) {
      return
    }
    mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [mapServer])
  const statusRef = React.useRef<HTMLDivElement>(null)
  const attentionRef = React.useRef<HTMLDivElement>(null)
  const sectionsRef = React.useRef<HTMLDivElement>(null)

  const focusPanel = React.useCallback(
    (
      panel: DashboardPanel,
      tile: DashboardTileId,
      filter: DashboardSectionFilter = 'all',
    ) => {
      setActiveTile(tile)
      setSectionFilter(filter)
      setHighlightedPanel(panel)

      const target =
        panel === 'map'
          ? mapRef.current
          : panel === 'status'
            ? statusRef.current
            : panel === 'attention'
              ? attentionRef.current
              : sectionsRef.current

      target?.scrollIntoView({ behavior: 'smooth', block: 'start' })

      window.setTimeout(() => {
        setHighlightedPanel((current) => (current === panel ? null : current))
      }, 1800)
    },
    [],
  )

  function handleTileClick(tile: DashboardTileId) {
    switch (tile) {
      case 'servers':
        focusPanel('map', tile)
        break
      case 'domains':
      case 'issues':
        focusPanel('attention', tile)
        break
      case 'projects':
        navigate({ to: '/$sectionId', params: { sectionId: 'projects' } })
        break
      case 'providers':
        navigate({
          to: '/$sectionId',
          params: { sectionId: 'provider-accounts' },
        })
        break
      case 'websites':
        navigate({ to: '/$sectionId', params: { sectionId: 'websites' } })
        break
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 px-4 py-3 lg:px-6">
      <div ref={sectionsRef} className="scroll-mt-20">
        <DashboardSectionCards
          sections={stats?.sectionCounts}
          filter={sectionFilter}
          onFilterChange={(nextFilter) => {
            setSectionFilter(nextFilter)
            if (nextFilter === 'all') {
              setActiveTile(null)
            }
          }}
          highlighted={highlightedPanel === 'sections'}
        />
      </div>

      <SectionCards
        stats={stats}
        activeTile={activeTile}
        onTileClick={handleTileClick}
      />

      <div
        ref={mapRef}
        className={cn(
          'min-w-0 scroll-mt-20 rounded-xl transition-shadow',
          highlightedPanel === 'map' && 'ring-2 ring-primary/30',
        )}
      >
        <ClientOnly fallback={mapFallback}>
          <React.Suspense fallback={mapFallback}>
            <DashboardWorldMap focusServerId={mapServer} />
          </React.Suspense>
        </ClientOnly>
      </div>

      <div className="grid min-w-0 gap-3 lg:grid-cols-5">
        <div
          ref={statusRef}
          className={cn(
            'min-w-0 scroll-mt-20 rounded-xl transition-shadow lg:col-span-3',
            highlightedPanel === 'status' && 'ring-2 ring-primary/30',
          )}
        >
          <ClientOnly
            fallback={
              <div className="mx-2 mb-2 aspect-auto h-[180px] rounded-lg bg-muted/20 sm:mx-4" />
            }
          >
            <ChartAreaInteractive serverStatus={stats?.serverStatusCounts} />
          </ClientOnly>
        </div>
        <div
          ref={attentionRef}
          className={cn(
            'min-w-0 scroll-mt-20 rounded-xl transition-shadow lg:col-span-2',
            highlightedPanel === 'attention' && 'ring-2 ring-primary/30',
          )}
        >
          <DashboardAttentionPanel stats={stats} />
        </div>
      </div>
    </div>
  )
}