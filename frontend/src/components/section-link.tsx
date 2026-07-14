import * as React from 'react'
import { Link } from '@tanstack/react-router'

import { useSectionPopup } from '@/hooks/use-section-popup'
import {
  sectionRoute,
  type SectionSearch,
} from '@/lib/section-route'

type SectionLinkProps = {
  sectionId: string
  search?: SectionSearch
  className?: string
  style?: React.CSSProperties
  title?: string
  children: React.ReactNode
  onClick?: React.MouseEventHandler<HTMLAnchorElement>
}

export const SectionLink = React.forwardRef<HTMLAnchorElement, SectionLinkProps>(
  function SectionLink(
    { sectionId, search, className, style, title, children, onClick },
    ref,
  ) {
    const { openSection } = useSectionPopup()

    return (
      <Link
        ref={ref}
        {...sectionRoute(sectionId, search)}
        className={className}
        style={style}
        title={title}
        activeOptions={{ exact: true, includeSearch: false }}
        onClick={(event) => {
          if (event.altKey) {
            event.preventDefault()
            event.stopPropagation()
            openSection(sectionId)
            return
          }
          onClick?.(event)
        }}
      >
        {children}
      </Link>
    )
  },
)

SectionLink.displayName = 'SectionLink'