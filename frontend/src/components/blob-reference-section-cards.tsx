import * as React from 'react'
import {
  IconArrowRight,
  IconDatabase,
  IconLink,
} from '@tabler/icons-react'

import type { TagAssignment } from '@/form-builder/tags'
import { useBlobReferenceLookups } from '@/hooks/use-blob-reference-lookups'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DEFAULT_APP_COLOR } from '@/lib/app-colors'
import {
  colorForReferenceType,
  referenceTypeLabel,
} from '@/lib/blob-reference-colors'
import { entityIdFrom } from '@/lib/entity-id'
import { iconForTaggableType } from '@/lib/section-icons'
import type { Section } from '@/sections'
import { cn } from '@/lib/utils'

type BlobReferenceSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

type ReferenceGroup = {
  key: string
  label: string
  referenceType: string
  color: string
  items: Record<string, unknown>[]
}

function roleLabel(row: Record<string, unknown>): string | null {
  const role = String(row.role ?? '').trim()
  return role || null
}

function buildGroups(rows: Record<string, unknown>[]): ReferenceGroup[] {
  const bucket = new Map<string, ReferenceGroup>()

  for (const row of rows) {
    const referenceType = String(row.reference_type ?? '').trim() || 'unknown'
    const key = referenceType
    const existing = bucket.get(key)
    if (existing) {
      existing.items.push(row)
      continue
    }

    bucket.set(key, {
      key,
      referenceType,
      label: referenceTypeLabel(referenceType),
      color: colorForReferenceType(referenceType),
      items: [row],
    })
  }

  return [...bucket.values()].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }),
  )
}

export function BlobReferenceSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: BlobReferenceSectionCardsProps) {
  const { lookup } = useBlobReferenceLookups(rows)
  const groups = React.useMemo(() => buildGroups(rows), [rows])

  if (rows.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-xl border border-dashed border-border/80 bg-card p-12 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 60% 50% at 50% 0%, ${DEFAULT_APP_COLOR}18 0%, transparent 72%)`,
          }}
        />
        <div className="relative mx-auto flex max-w-sm flex-col items-center gap-3">
          <div
            className="flex size-12 items-center justify-center rounded-2xl border shadow-xs"
            style={{
              borderColor: `${DEFAULT_APP_COLOR}55`,
              backgroundColor: `${DEFAULT_APP_COLOR}1a`,
              color: DEFAULT_APP_COLOR,
            }}
          >
            <IconLink className="size-6" stroke={1.5} />
          </div>
          <p className="text-sm font-medium text-foreground">
            No blob references yet
          </p>
          <p className="text-sm text-muted-foreground">
            Link uploaded files to invoices, records, and other entities.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {groups.map((group) => {
        const GroupIcon = iconForTaggableType(group.referenceType)

        return (
          <section key={group.key} className="space-y-3">
            <div className="flex items-center gap-2.5 px-0.5">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full shadow-xs"
                style={{ backgroundColor: group.color }}
              />
              <GroupIcon
                className="size-4 shrink-0"
                stroke={1.75}
                style={{ color: group.color }}
              />
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                {group.label}
              </h3>
              <span className="text-xs tabular-nums text-muted-foreground">
                {group.items.length}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {group.items.map((row, index) => {
                const recordId = entityIdFrom(row.id)
                const resolved = recordId ? lookup.get(recordId) : undefined
                const role = roleLabel(row)
                const EntityIcon = iconForTaggableType(group.referenceType)
                const interactive = Boolean(onViewRecord)

                const card = (
                  <Card
                    className={cn(
                      'group relative gap-0 overflow-hidden border-border/70 py-0 transition-[border-color,box-shadow,transform]',
                      interactive &&
                        'cursor-pointer hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md',
                    )}
                    style={{ borderColor: `${group.color}33` }}
                    onClick={() => onViewRecord?.(row)}
                  >
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(ellipse 55% 45% at 100% 0%, ${group.color}16 0%, transparent 72%)`,
                      }}
                    />

                    <CardHeader className="relative gap-3 px-4 pt-4 pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="flex size-10 shrink-0 items-center justify-center rounded-xl border shadow-xs"
                          style={{
                            borderColor: `${group.color}55`,
                            backgroundColor: `${group.color}1a`,
                            color: group.color,
                          }}
                        >
                          <IconDatabase className="size-5" stroke={1.75} />
                        </div>
                        {role ? (
                          <Badge
                            variant="secondary"
                            className="shrink-0 text-[10px] font-medium uppercase tracking-wide"
                            style={{
                              borderColor: `${group.color}44`,
                              backgroundColor: `${group.color}14`,
                              color: group.color,
                            }}
                          >
                            {role}
                          </Badge>
                        ) : null}
                      </div>

                      <CardTitle className="line-clamp-2 text-base leading-snug font-semibold tracking-tight">
                        {resolved?.blobLabel ?? 'Linked blob'}
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="relative space-y-3 px-4 pt-0 pb-4">
                      <div className="flex items-center gap-2 rounded-lg border border-border/50 bg-muted/20 px-3 py-2.5">
                        <div
                          className="flex size-7 shrink-0 items-center justify-center rounded-lg border"
                          style={{
                            borderColor: `${group.color}44`,
                            backgroundColor: `${group.color}12`,
                            color: group.color,
                          }}
                        >
                          <EntityIcon className="size-3.5" stroke={1.75} />
                        </div>
                        <IconArrowRight
                          className="size-3.5 shrink-0 text-muted-foreground/70"
                          stroke={1.75}
                        />
                        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                          {resolved?.entityLabel ?? 'Linked record'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <IconLink className="size-3 shrink-0" stroke={1.75} />
                          Attachment link
                        </span>
                        {recordId ? (
                          <span className="font-mono tabular-nums opacity-70">
                            #{recordId}
                          </span>
                        ) : null}
                      </div>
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
                      recordId
                        ? (assignmentMap?.get(recordId) ?? [])
                        : undefined
                    }
                    assignmentsLoading={assignmentsLoading}
                  >
                    {card}
                  </RecordContextMenu>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}