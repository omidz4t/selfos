import type { KeyboardEvent, MouseEvent } from 'react'
import { Link } from '@tanstack/react-router'

import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { recordTitle } from '@/form-builder/values'
import {
  entityRecordRoute,
  supportsEntityRecordPage,
} from '@/lib/entity-record-route'
import { PersonAvatar } from '@/lib/person-visual'
import { iconForSectionId } from '@/lib/section-icons'
import { findSection } from '@/sections'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type EntityRelationLinkProps = {
  sectionId: string
  recordId: string
  record: Record<string, unknown>
  badge?: string
  compact?: boolean
  className?: string
}

export function EntityRelationLink({
  sectionId,
  recordId,
  record,
  badge,
  compact = false,
  className,
}: EntityRelationLinkProps) {
  const { openRecord } = useEntityRecordPopup()
  const section = findSection(sectionId)
  const Icon = iconForSectionId(sectionId)
  const isPerson = sectionId === 'people'
  const canOpenPopup = supportsEntityRecordPage(sectionId)

  const openPopup = (event: MouseEvent | KeyboardEvent) => {
    if (!canOpenPopup) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    openRecord(sectionId, recordId)
  }

  return (
    <Link
      {...entityRecordRoute(sectionId, recordId)}
      className={cn(
        'group flex items-start gap-2.5 rounded-lg border border-border/60 bg-card px-3 py-2.5 transition-colors hover:border-primary/35 hover:bg-muted/40',
        compact && 'px-2.5 py-2',
        className,
      )}
      onClick={(event) => {
        if (event.altKey) {
          openPopup(event)
        }
      }}
      onKeyDown={(event) => {
        if (event.altKey && event.key === 'Enter') {
          openPopup(event)
        }
      }}
    >
      {isPerson ? (
        <PersonAvatar
          record={record}
          className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
        />
      ) : (
        <Icon
          className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
          stroke={1.75}
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-medium group-hover:text-foreground">
            {recordTitle(record)}
          </p>
          {badge ? (
            <Badge variant="secondary" className="shrink-0 text-[10px]">
              {badge}
            </Badge>
          ) : null}
        </div>
        {section ? (
          <p className="truncate text-xs text-muted-foreground">
            {section.title}
          </p>
        ) : null}
      </div>
    </Link>
  )
}