import * as React from 'react'

import { SectionLink } from '@/components/section-link'
import { SectionNavContextMenu } from '@/components/section-nav-context-menu'
import { useSidebarModules } from '@/hooks/use-sidebar-modules'
import { brandForProviderSection } from '@/lib/provider-section-brand'
import {
  accentForSectionId,
  iconForSectionId,
} from '@/lib/section-icons'
import { findSectionGroup } from '@/lib/section-groups'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type GroupSectionCardsProps = {
  groupId: string
  prepend?: React.ReactNode
}

export function GroupSectionCards({ groupId, prepend }: GroupSectionCardsProps) {
  const group = findSectionGroup(groupId)
  const { isSectionVisible } = useSidebarModules()

  if (!group) {
    return (
      <p className="text-sm text-muted-foreground">Group not found.</p>
    )
  }

  const visibleSections = group.sections.filter((section) =>
    isSectionVisible(section.id),
  )

  if (group.sections.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No sections in this group.</p>
    )
  }

  if (visibleSections.length === 0) {
    return (
      <div className="space-y-3">
        {prepend}
        <p className="text-sm text-muted-foreground">
          All sections in this group are hidden from navigation. Re-enable them
          under Settings → Sidebar modules. Direct URLs still work.
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {prepend}
      {visibleSections.map((section) => {
        const brand = brandForProviderSection(section.id)
        const accent = brand ? undefined : accentForSectionId(section.id)
        const SectionIcon = iconForSectionId(section.id)

        return (
        <SectionNavContextMenu
          key={section.id}
          sectionId={section.id}
          title={section.title}
        >
          <SectionLink
            sectionId={section.id}
            style={{
              width: CARD_WIDTH,
              height: CARD_HEIGHT,
              maxWidth: '100%',
              flex: 'none',
            }}
            className={cn(
              'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
              'hover:border-primary/30 hover:shadow-sm',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
              brand?.hoverBorderClass,
              accent?.hoverBorderClass,
            )}
          >
            <div
              aria-hidden
              className={cn(
                'pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70',
                brand?.hoverGradientClass,
                accent?.hoverGradientClass,
              )}
            />
            {brand ? (
              <brand.BrandIcon
                aria-hidden
                className={cn(
                  'pointer-events-none absolute -right-5 -bottom-5 size-44',
                  brand.watermarkIconClass,
                )}
              />
            ) : (
              <SectionIcon
                aria-hidden
                className={cn(
                  'pointer-events-none absolute -right-5 -bottom-5 size-44',
                  accent?.watermarkIconClass ??
                    'text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
                )}
                stroke={1}
              />
            )}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
            />
            <span className="relative z-10 text-base font-medium tracking-tight">
              {section.title}
            </span>
          </SectionLink>
        </SectionNavContextMenu>
        )
      })}
    </div>
  )
}