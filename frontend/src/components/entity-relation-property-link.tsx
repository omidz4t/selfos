import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { IconLink } from '@tabler/icons-react'

import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { cn } from '@/lib/utils'

type EntityRelationPropertyLinkProps = {
  sectionId: string
  recordId: string
  children: React.ReactNode
  className?: string
  leading?: React.ReactNode
}

export function EntityRelationPropertyLink({
  sectionId,
  recordId,
  children,
  className,
  leading,
}: EntityRelationPropertyLinkProps) {
  const { openRecord } = useEntityRecordPopup()

  return (
    <Link
      {...entityRecordRoute(sectionId, recordId)}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:border-primary/30 hover:bg-muted/50',
        className,
      )}
      onClick={(event) => {
        if (event.altKey) {
          event.preventDefault()
          event.stopPropagation()
          openRecord(sectionId, recordId)
        }
      }}
    >
      {leading ?? (
        <IconLink className="size-3 shrink-0 text-muted-foreground" stroke={1.75} />
      )}
      <span className="truncate">{children}</span>
    </Link>
  )
}