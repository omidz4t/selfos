import * as React from 'react'
import { Link } from '@tanstack/react-router'

import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import {
  entityRecordRoute,
  supportsEntityRecordPage,
} from '@/lib/entity-record-route'

type EntityRecordLinkProps = {
  sectionId: string
  recordId: string
  className?: string
  style?: React.CSSProperties
  title?: string
  children: React.ReactNode
  onClick?: React.MouseEventHandler<HTMLAnchorElement>
}

/**
 * Navigate to `/$sectionId/$recordId` on click.
 * Alt+click (or Alt+Enter) opens the record popup modal instead.
 *
 * Prefer this over raw `<Link {...entityRecordRoute(...)}>` so Alt+click
 * works everywhere. For relation cards with icon + title, use
 * `EntityRelationLink` instead.
 */
export const EntityRecordLink = React.forwardRef<
  HTMLAnchorElement,
  EntityRecordLinkProps
>(function EntityRecordLink(
  { sectionId, recordId, className, style, title, children, onClick },
  ref,
) {
  const { openRecord } = useEntityRecordPopup()
  const canOpenPopup = supportsEntityRecordPage(sectionId)

  const openPopup = (
    event: React.MouseEvent | React.KeyboardEvent,
  ) => {
    if (!canOpenPopup) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    openRecord(sectionId, recordId)
  }

  return (
    <Link
      ref={ref}
      {...entityRecordRoute(sectionId, recordId)}
      className={className}
      style={style}
      title={title}
      onClick={(event) => {
        if (event.altKey) {
          openPopup(event)
          return
        }
        onClick?.(event)
      }}
      onKeyDown={(event) => {
        if (event.altKey && event.key === 'Enter') {
          openPopup(event)
        }
      }}
    >
      {children}
    </Link>
  )
})

EntityRecordLink.displayName = 'EntityRecordLink'
