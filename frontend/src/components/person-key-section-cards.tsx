import type { TagAssignment } from '@/form-builder/tags'

import type { Section } from '@/sections'
import { entityIdFrom } from '@/lib/entity-id'
import { RecordContextMenu } from '@/components/record-context-menu'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 150
const CARD_HEIGHT = 96

type PersonKeySectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function keyName(row: Record<string, unknown>): string {
  const value = String(row.key_name ?? '').trim()
  return value || 'Untitled key'
}

export function PersonKeySectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: PersonKeySectionCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No keys yet.
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-3">
      {rows.map((row, index) => {
        const name = keyName(row)
        const recordId = entityIdFrom(row.id)
        const interactive = Boolean(onViewRecord)

        const card = (
          <button
            type="button"
            className={cn(
              'flex flex-none flex-col items-center justify-center rounded-lg border border-border/70 bg-card px-3 text-center shadow-xs transition-[border-color,box-shadow,transform]',
              interactive &&
                'cursor-pointer hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-sm',
            )}
            style={{ width: CARD_WIDTH, height: CARD_HEIGHT }}
            onClick={() => onViewRecord?.(row)}
          >
            <span className="line-clamp-3 text-xs leading-snug font-medium text-foreground">
              {name}
            </span>
          </button>
        )

        return (
          <RecordContextMenu
            key={String(row.id ?? index)}
            section={section}
            record={row}
            onView={onViewRecord ? () => onViewRecord(row) : undefined}
            assignments={
              recordId ? (assignmentMap?.get(recordId) ?? []) : undefined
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