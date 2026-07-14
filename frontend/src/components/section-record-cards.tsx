import * as React from 'react'

import {
  formatCellValue,
  listColumns,
  recordTitle,
  recordTitleKey,
} from '@/form-builder/values'
import type { TagAssignment } from '@/form-builder/tags'
import { isEntityId } from '@/lib/entity-id'
import type { Section } from '@/sections'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type SectionRecordCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (
    row: Record<string, unknown>,
    event?: React.MouseEvent | React.KeyboardEvent,
  ) => void
}

export function SectionRecordCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: SectionRecordCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No records found.
      </div>
    )
  }

  const columns = listColumns(rows)

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {rows.map((row, index) => {
        const titleKey = recordTitleKey(row)
        const detailKeys = columns
          .filter((key) => key !== titleKey)
          .slice(0, 6)
        const recordId =
          typeof row.id === 'string' ? row.id : String(row.id ?? '')
        const validRecordId = isEntityId(recordId) ? recordId : null

        const interactive = Boolean(onViewRecord)

        const card = (
          <Card
            className={
              interactive
                ? 'cursor-pointer gap-0 py-0 transition-colors hover:border-primary/40 hover:bg-muted/20'
                : 'gap-0 py-0'
            }
            onClick={(event) => onViewRecord?.(row, event)}
            title={
              interactive ? 'Click to open · Alt+click to preview' : undefined
            }
          >
            <CardHeader className="gap-1 border-b px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="line-clamp-2 text-sm leading-snug font-semibold">
                  {recordTitle(row)}
                </CardTitle>
                {row.id !== undefined && row.id !== null ? (
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    #{String(row.id)}
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 px-4 py-3">
              {detailKeys.map((key) => (
                <div
                  key={key}
                  className="flex items-start justify-between gap-3 text-xs"
                >
                  <span className="shrink-0 text-muted-foreground capitalize">
                    {key.replace(/_/g, ' ')}
                  </span>
                  <span className="truncate text-right font-medium">
                    {formatCellValue(key, row[key])}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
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