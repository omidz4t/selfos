import * as React from 'react'
import type { ReactNode } from 'react'
import {
  IconBriefcase,
  IconMail,
  IconPhone,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import type { Section } from '@/sections'
import { entityIdFrom } from '@/lib/entity-id'
import {
  personName,
  PersonWatermark,
} from '@/lib/person-visual'
import { PersonContextMenu } from '@/components/person-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type PeopleSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (
    row: Record<string, unknown>,
    event?: React.MouseEvent | React.KeyboardEvent,
  ) => void
}

function personRole(row: Record<string, unknown>): string | null {
  const value = String(row.role ?? '').trim()
  return value || null
}

function personEmail(row: Record<string, unknown>): string | null {
  const value = String(row.email ?? '').trim()
  return value || null
}

function personPhone(row: Record<string, unknown>): string | null {
  const value = String(row.phone ?? '').trim()
  return value || null
}

type DetailRowProps = {
  icon: typeof IconMail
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

export function PeopleSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: PeopleSectionCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No people yet. Add someone to track contacts and access.
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {rows.map((row, index) => {
        const name = personName(row)
        const role = personRole(row)
        const email = personEmail(row)
        const phone = personPhone(row)
        const validRecordId = entityIdFrom(row.id)

        const card = (
          <button
            type="button"
            style={{
              width: CARD_WIDTH,
              height: CARD_HEIGHT,
              maxWidth: '100%',
              flex: 'none',
            }}
            className={cn(
              'group relative flex h-[180px] w-[225px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border bg-card px-4 py-3.5 text-left shadow-xs transition-all',
              'hover:border-primary/30 hover:shadow-sm',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
            )}
            onClick={(event) => onViewRecord?.(row, event)}
            onKeyDown={(event) => {
              if (event.altKey && event.key === 'Enter') {
                event.preventDefault()
                event.stopPropagation()
                onViewRecord?.(row, event)
              }
            }}
            title="Click to open · Alt+click to preview"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
            />
            <PersonWatermark record={row} />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-card via-card/95 to-transparent"
            />
            <div className="relative z-10 flex h-full w-full flex-col">
              <div className="flex shrink-0 items-start justify-between gap-2">
                <span className="line-clamp-2 text-sm font-medium leading-tight tracking-tight">
                  {name}
                </span>
                {role ? (
                  <Badge
                    variant="secondary"
                    className="h-5 max-w-[45%] shrink-0 truncate px-1.5 text-[10px] capitalize"
                  >
                    {role}
                  </Badge>
                ) : null}
              </div>

              <div className="mt-auto space-y-1 pt-2">
                {email ? <DetailRow icon={IconMail}>{email}</DetailRow> : null}
                {phone ? <DetailRow icon={IconPhone}>{phone}</DetailRow> : null}
                {!email && !phone && role ? (
                  <DetailRow icon={IconBriefcase}>{role}</DetailRow>
                ) : null}
              </div>
            </div>
          </button>
        )

        return (
          <PersonContextMenu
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
          </PersonContextMenu>
        )
      })}
    </div>
  )
}