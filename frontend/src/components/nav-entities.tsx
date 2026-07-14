import * as React from 'react'
import { type Icon } from '@tabler/icons-react'

import { SectionLink } from '@/components/section-link'
import { SectionNavContextMenu } from '@/components/section-nav-context-menu'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

type NavEntityItem = {
  name: string
  sectionId: string
  icon: Icon
  isActive?: boolean
}

type NavEntityGroup = {
  label: string
  items: NavEntityItem[]
}

export function NavEntities({ groups }: { groups: NavEntityGroup[] }) {
  const activeRef = React.useRef<HTMLAnchorElement>(null)
  const activeSectionId = groups
    .flatMap((group) => group.items)
    .find((item) => item.isActive)?.sectionId

  React.useEffect(() => {
    if (!activeSectionId) {
      return
    }
    activeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeSectionId])

  return (
    <SidebarGroup className="min-h-0 flex-1">
      <SidebarGroupContent className="overflow-y-auto">
        {groups.map((group) => (
          <div key={group.label} className="mb-2 last:mb-0">
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => (
                <SidebarMenuItem key={item.sectionId}>
                  <SectionNavContextMenu
                    sectionId={item.sectionId}
                    title={item.name}
                  >
                    <SidebarMenuButton
                      asChild
                      tooltip={item.name}
                      isActive={item.isActive}
                    >
                      <SectionLink
                        ref={item.isActive ? activeRef : undefined}
                        sectionId={item.sectionId}
                        aria-current={item.isActive ? 'page' : undefined}
                      >
                        <item.icon />
                        <span>{item.name}</span>
                      </SectionLink>
                    </SidebarMenuButton>
                  </SectionNavContextMenu>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </div>
        ))}
      </SidebarGroupContent>
    </SidebarGroup>
  )
}