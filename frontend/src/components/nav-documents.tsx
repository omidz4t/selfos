import { Link } from '@tanstack/react-router'
import { type Icon } from '@tabler/icons-react'

import { sectionRoute } from '@/lib/section-route'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

export function NavDocuments({
  label,
  items,
}: {
  label: string
  items: {
    name: string
    sectionId: string
    icon: Icon
    isActive?: boolean
  }[]
}) {
  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => (
          <SidebarMenuItem key={item.sectionId}>
            <SidebarMenuButton asChild isActive={item.isActive}>
              <Link {...sectionRoute(item.sectionId)}>
                <item.icon />
                <span>{item.name}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}