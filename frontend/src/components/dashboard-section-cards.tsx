import type { SectionCount } from '@/hooks/use-dashboard-stats'
import { SectionLink } from '@/components/section-link'
import { SectionNavContextMenu } from '@/components/section-nav-context-menu'
import { dashboardAreas } from '@/lib/dashboard-sections'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type DashboardSectionFilter = 'all' | 'error' | 'empty' | 'tags'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type DashboardSectionCardsProps = {
  sections?: SectionCount[]
  filter?: DashboardSectionFilter
  onFilterChange?: (filter: DashboardSectionFilter) => void
  highlighted?: boolean
}

type AreaStats = {
  count: number
  hasError: boolean
  isEmpty: boolean
}

function filterLabel(filter: DashboardSectionFilter): string | null {
  switch (filter) {
    case 'error':
      return 'Errors only'
    case 'empty':
      return 'Empty only'
    case 'tags':
      return 'Tags'
    default:
      return null
  }
}

function buildAreaStats(sections: SectionCount[]): Map<string, AreaStats> {
  const byId = new Map(sections.map((section) => [section.id, section]))
  const stats = new Map<string, AreaStats>()

  for (const area of dashboardAreas) {
    const sectionCounts = area.sectionIds
      .map((id) => byId.get(id))
      .filter((section): section is SectionCount => section !== undefined)

    const count = sectionCounts.reduce((sum, section) => sum + section.count, 0)
    const hasError = sectionCounts.some((section) => section.error)
    const isEmpty = !hasError && count === 0

    stats.set(area.id, { count, hasError, isEmpty })
  }

  return stats
}

function applyAreaFilter(
  areas: typeof dashboardAreas,
  stats: Map<string, AreaStats>,
  filter: DashboardSectionFilter,
) {
  switch (filter) {
    case 'error':
      return areas.filter((area) => stats.get(area.id)?.hasError)
    case 'empty':
      return areas.filter((area) => stats.get(area.id)?.isEmpty)
    case 'tags':
      return []
    default:
      return areas
  }
}

export function DashboardSectionCards({
  sections = [],
  filter = 'all',
  onFilterChange,
  highlighted = false,
}: DashboardSectionCardsProps) {
  const areaStats = buildAreaStats(sections)
  const visibleAreas = applyAreaFilter(dashboardAreas, areaStats, filter)
  const activeFilterLabel = filterLabel(filter)

  return (
    <div
      className={cn(
        'space-y-3 rounded-xl transition-shadow',
        highlighted && 'ring-2 ring-primary/30',
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
        <h2 className="text-sm font-medium">Sections</h2>
        {activeFilterLabel ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{activeFilterLabel}</span>
            <Badge
              variant="outline"
              className="cursor-pointer text-[10px]"
              onClick={() => onFilterChange?.('all')}
            >
              Clear
            </Badge>
          </div>
        ) : null}
      </div>

      {filter === 'tags' ? (
        <p className="px-0.5 text-sm text-muted-foreground">
          <SectionLink sectionId="tags" className="text-foreground hover:underline">
            Open tags
          </SectionLink>
        </p>
      ) : visibleAreas.length === 0 ? (
        <p className="px-0.5 text-sm text-muted-foreground">
          No sections match this filter.
        </p>
      ) : (
        <div className="flex min-w-0 flex-wrap gap-4">
          {visibleAreas.map((area) => {
            const stats = areaStats.get(area.id)
            if (!stats) return null

            return (
              <SectionNavContextMenu
                key={area.id}
                sectionId={area.primarySectionId}
                title={area.label}
              >
                <SectionLink
                  sectionId={area.primarySectionId}
                  style={{
                    width: CARD_WIDTH,
                    height: CARD_HEIGHT,
                    maxWidth: '100%',
                    flex: 'none',
                  }}
                  className={cn(
                    'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
                    'hover:border-primary/30 hover:shadow-sm',
                    'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                    stats.hasError && 'border-destructive/40',
                  )}
                >
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
                  />
                  <area.icon
                    aria-hidden
                    className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]"
                    stroke={1}
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
                  />
                  <span className="relative z-10 text-base font-medium tracking-tight">
                    {area.label}
                  </span>
                </SectionLink>
              </SectionNavContextMenu>
            )
          })}
        </div>
      )}
    </div>
  )
}