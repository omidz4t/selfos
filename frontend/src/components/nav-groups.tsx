import * as React from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { IconRocket, type Icon } from '@tabler/icons-react'

import { groupRoute } from '@/lib/group-route'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

type NavGroupItem = {
  id: string
  title: string
  icon: Icon
  isActive?: boolean
  /** When true, render Deploy immediately after this group (Finance). */
  showDeployAfter?: boolean
}

export function NavGroups({
  items,
  showDeployStandalone = false,
}: {
  items: NavGroupItem[]
  /** Deploy when Finance is hidden but the Deploy module is still enabled. */
  showDeployStandalone?: boolean
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const deployActive =
    pathname === '/deploy' || pathname.startsWith('/deploy/')
  const activeRef = React.useRef<HTMLAnchorElement>(null)
  const activeGroupId = items.find((item) => item.isActive)?.id
  const deployAfterFinance = items.some((item) => item.showDeployAfter)

  React.useEffect(() => {
    if (!activeGroupId) {
      return
    }
    activeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeGroupId])

  return (
    <SidebarGroup className="min-h-0 flex-1">
      <SidebarGroupContent className="overflow-y-auto">
        <SidebarMenu>
          {items.map((item) => (
            <React.Fragment key={item.id}>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip={item.title}
                  isActive={item.isActive}
                >
                  <Link
                    ref={item.isActive ? activeRef : undefined}
                    {...groupRoute(item.id)}
                    activeOptions={{ exact: true, includeSearch: false }}
                    aria-current={item.isActive ? 'page' : undefined}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {item.showDeployAfter ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    tooltip="Quick Deploy"
                    isActive={deployActive}
                  >
                    <Link
                      to="/deploy"
                      activeOptions={{ exact: true, includeSearch: false }}
                      aria-current={deployActive ? 'page' : undefined}
                    >
                      <IconRocket />
                      <span>Deploy</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
            </React.Fragment>
          ))}
          {showDeployStandalone && !deployAfterFinance ? (
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                tooltip="Quick Deploy"
                isActive={deployActive}
              >
                <Link
                  to="/deploy"
                  activeOptions={{ exact: true, includeSearch: false }}
                  aria-current={deployActive ? 'page' : undefined}
                >
                  <IconRocket />
                  <span>Deploy</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : null}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}