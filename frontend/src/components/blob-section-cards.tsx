import type { TagAssignment } from '@/form-builder/tags'

import { isEntityId } from '@/lib/entity-id'
import { formatBlobBytes } from '@/lib/blob-upload-api'
import type { Section } from '@/sections'
import { RecordContextMenu } from '@/components/record-context-menu'
import { cn } from '@/lib/utils'

type BlobSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function blobName(row: Record<string, unknown>): string {
  const name = String(row.original_filename ?? '').trim()
  return name || 'Untitled blob'
}

function blobMimeType(row: Record<string, unknown>): string {
  const mime = String(row.mime_type ?? '').trim()
  return mime || 'application/octet-stream'
}

function blobSize(row: Record<string, unknown>): string {
  const bytes = row.size_bytes
  return typeof bytes === 'number' ? formatBlobBytes(bytes) : '—'
}

export function BlobSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: BlobSectionCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No blobs yet. Add one to store a file.
      </div>
    )
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {rows.map((row, index) => {
        const recordId =
          typeof row.id === 'string' ? row.id : String(row.id ?? '')
        const validRecordId = isEntityId(recordId) ? recordId : null
        const interactive = Boolean(onViewRecord)

        const card = (
          <button
            type="button"
            className={cn(
              'flex w-full flex-col gap-1 rounded-lg border border-border/70 bg-card px-3 py-2.5 text-left transition-colors',
              interactive &&
                'cursor-pointer hover:border-primary/35 hover:bg-muted/30',
            )}
            onClick={() => onViewRecord?.(row)}
          >
            <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground">
              {blobName(row)}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {blobMimeType(row)}
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {blobSize(row)}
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