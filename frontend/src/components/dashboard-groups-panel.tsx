import type { DashboardStats } from '@/hooks/use-dashboard-stats'
import { SectionLink } from '@/components/section-link'
import { SectionNavContextMenu } from '@/components/section-nav-context-menu'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
type DashboardGroupsPanelProps = {
  stats?: DashboardStats
}

export function DashboardGroupsPanel({ stats }: DashboardGroupsPanelProps) {
  const groupCounts = stats?.groupCounts ?? []
  const sectionCounts = stats?.sectionCounts ?? []
  const maxGroupCount = Math.max(...groupCounts.map((group) => group.count), 1)
  const topSections = [...sectionCounts]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="gap-1 border-b px-4 py-3">
        <CardTitle className="text-sm">Groups & Top Sections</CardTitle>
        <CardDescription className="text-xs">
          Distribution across {groupCounts.length} navigation groups
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-4 py-3">
        <div className="space-y-2">
          {groupCounts.map((group) => {
            const width = Math.max((group.count / maxGroupCount) * 100, 4)
            return (
              <div key={group.group} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium">{group.group}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {group.count}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/80"
                    style={{ width: `${width}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>

        <div className="space-y-1.5 border-t pt-3">
          <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Top sections
          </div>
          {topSections.map((section) => (
            <SectionNavContextMenu
              key={section.id}
              sectionId={section.id}
              title={section.title}
            >
              <div className="flex items-center justify-between gap-2 rounded-sm px-1 py-0.5 text-xs">
                <SectionLink
                  sectionId={section.id}
                  className="truncate font-medium hover:underline"
                >
                  {section.title}
                </SectionLink>
                <div className="flex shrink-0 items-center gap-1.5">
                  {section.error ? (
                    <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                      Err
                    </Badge>
                  ) : null}
                  <span className="tabular-nums text-muted-foreground">
                    {section.count}
                  </span>
                </div>
              </div>
            </SectionNavContextMenu>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}