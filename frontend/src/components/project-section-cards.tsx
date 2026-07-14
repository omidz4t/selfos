import type { ReactNode } from 'react'
import { IconCalendar, IconFolder, IconNotes } from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { entityIdFrom } from '@/lib/entity-id'
import { projectColor, projectWatermarkStyle } from '@/lib/project-color'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type ProjectSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function projectStatus(row: Record<string, unknown>): string {
  const value = String(row.status ?? 'active').trim()
  return value || 'active'
}

function projectDescription(row: Record<string, unknown>): string | null {
  const value = String(row.description ?? '').trim()
  return value || null
}

function projectDateRange(row: Record<string, unknown>): string | null {
  const start = String(row.start_date ?? '').trim()
  const end = String(row.end_date ?? '').trim()

  if (start && end) {
    return `${start} → ${end}`
  }
  if (start) {
    return `From ${start}`
  }
  if (end) {
    return `Until ${end}`
  }

  return null
}

function statusVariant(
  status: string,
): 'default' | 'secondary' | 'outline' | 'destructive' {
  switch (status.toLowerCase()) {
    case 'active':
      return 'default'
    case 'paused':
    case 'on_hold':
      return 'secondary'
    case 'archived':
    case 'completed':
      return 'outline'
    case 'cancelled':
      return 'destructive'
    default:
      return 'secondary'
  }
}

type DetailRowProps = {
  icon: typeof IconNotes
  children: ReactNode
}

function DetailRow({ icon: Icon, children }: DetailRowProps) {
  return (
    <div className="flex h-3.5 min-h-3.5 items-center gap-1.5 text-[11px] leading-none text-muted-foreground">
      <Icon className="size-3 shrink-0 opacity-70" stroke={1.75} />
      <span className="min-w-0 truncate">{children}</span>
    </div>
  )
}

export function ProjectSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: ProjectSectionCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No projects yet. Add one to organize servers and work.
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {rows.map((row, index) => {
        const title = recordTitle(row)
        const status = projectStatus(row)
        const description = projectDescription(row)
        const dateRange = projectDateRange(row)
        const color = projectColor(row)
        const validRecordId = entityIdFrom(row.id)

        const card = (
          <button
            type="button"
            style={{
              width: CARD_WIDTH,
              height: CARD_HEIGHT,
              maxWidth: '100%',
              flex: 'none',
              borderColor: `${color}33`,
            }}
            className={cn(
              'group relative flex h-[180px] w-[225px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border bg-card px-4 py-3.5 text-left shadow-xs transition-all',
              'hover:border-primary/30 hover:shadow-sm',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
            )}
            onClick={() => onViewRecord?.(row)}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(ellipse 55% 45% at 100% 0%, ${color}18 0%, transparent 72%)`,
              }}
            />
            <IconFolder
              aria-hidden
              className="pointer-events-none absolute -right-5 -bottom-5 size-44 transition-opacity"
              style={projectWatermarkStyle(row, false)}
              stroke={1}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-card via-card/95 to-transparent"
            />
            <div className="relative z-10 flex h-full w-full flex-col">
              <div className="flex shrink-0 items-start justify-between gap-2">
                <span className="line-clamp-2 text-sm font-medium leading-tight tracking-tight">
                  {title}
                </span>
                <Badge
                  variant={statusVariant(status)}
                  className="h-5 max-w-[45%] shrink-0 truncate px-1.5 text-[10px] capitalize"
                >
                  {status.replace(/_/g, ' ')}
                </Badge>
              </div>

              <div className="mt-auto space-y-1 pt-2">
                {description ? (
                  <DetailRow icon={IconNotes}>{description}</DetailRow>
                ) : null}
                {dateRange ? (
                  <DetailRow icon={IconCalendar}>{dateRange}</DetailRow>
                ) : null}
              </div>
            </div>
          </button>
        )

        return (
          <RecordContextMenu
            key={String(row.id ?? index)}
            section={section}
            record={row}
            onView={onViewRecord ? () => onViewRecord(row) : undefined}
            assignments={
              validRecordId
                ? (assignmentMap?.get(validRecordId) ?? [])
                : undefined
            }
            assignmentsLoading={assignmentsLoading}
          >
            {card}
          </RecordContextMenu>
        )
      })}
    </div>
  )
}