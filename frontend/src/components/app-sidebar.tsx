import {
  IconDashboard,
  IconDatabase,
  IconFolder,
  IconSettings,
  IconTerminal2,
} from '@tabler/icons-react'
import { Link, useRouterState } from '@tanstack/react-router'

import { ArvanManagerSidebar } from '@/components/arvan-manager-sidebar'
import { DnsManagerSidebar } from '@/components/dns-manager-sidebar'
import { LinodeManagerSidebar } from '@/components/linode-manager-sidebar'
import { ProjectManagerSidebar } from '@/components/project-manager-sidebar'
import { NavGroups } from '@/components/nav-groups'
import { NavMain } from '@/components/nav-main'
import { SidebarPanelTransition } from '@/components/sidebar-panel-transition'
import { Badge } from '@/components/ui/badge'
import { useSidebarModules } from '@/hooks/use-sidebar-modules'
import { useSshSessionCount } from '@/hooks/use-ssh-sessions'
import { isArvanManagerPath } from '@/lib/arvan-manager-path'
import { isDnsManagerPath } from '@/lib/dns-manager-path'
import { isLinodeManagerPath } from '@/lib/linode-manager-path'
import { isProjectManagerPath } from '@/lib/project-manager-path'
import {
  isSectionGroupActive,
  sectionGroups,
} from '@/lib/section-groups'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  // Count-only subscription — avoids re-rendering the whole sidebar when a
  // session status changes (and never on terminal keypresses).
  const sshSessionCount = useSshSessionCount()
  const { isGroupVisible, isExtraVisible } = useSidebarModules()
  const terminalActive = pathname === '/ssh' || pathname.startsWith('/ssh/')
  const settingsActive =
    pathname === '/settings' || pathname.startsWith('/settings/')
  const dnsManagerActive = isDnsManagerPath(pathname)
  const linodeManagerActive = isLinodeManagerPath(pathname)
  const arvanManagerActive = isArvanManagerPath(pathname)
  const projectManagerActive = isProjectManagerPath(pathname)
  const managerSidebarActive = dnsManagerActive
    ? 'dns-manager'
    : linodeManagerActive
      ? 'linode-manager'
      : arvanManagerActive
        ? 'arvan-manager'
        : projectManagerActive
          ? 'project-manager'
          : 'main'

  const showProjects = isExtraVisible('projects')
  const showDeploy = isExtraVisible('deploy')

  const navMain = [
    {
      title: 'Dashboard',
      url: '/',
      icon: IconDashboard,
      isActive: pathname === '/',
    },
    ...(showProjects
      ? [
          {
            title: 'Projects',
            url: '/projects/manager',
            icon: IconFolder,
            isActive: projectManagerActive,
          },
        ]
      : []),
  ]

  const navGroups = sectionGroups
    .filter((group) => isGroupVisible(group.id))
    .map((group) => ({
      id: group.id,
      title: group.label,
      icon: group.icon,
      isActive: isSectionGroupActive(group, pathname),
      showDeployAfter: group.id === 'finance' && showDeploy,
    }))

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              className="data-[slot=sidebar-menu-button]:p-1.5!"
            >
              <Link to="/">
                <IconDatabase className="size-5!" />
                <span className="text-base font-semibold">SelfOS</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-0 overflow-hidden">
        <SidebarPanelTransition panel={managerSidebarActive}>
          {dnsManagerActive ? (
            <DnsManagerSidebar />
          ) : linodeManagerActive ? (
            <LinodeManagerSidebar />
          ) : arvanManagerActive ? (
            <ArvanManagerSidebar />
          ) : projectManagerActive ? (
            <ProjectManagerSidebar />
          ) : (
            <>
              <NavMain items={navMain} />
              <NavGroups
                items={navGroups}
                showDeployStandalone={showDeploy}
              />
            </>
          )}
        </SidebarPanelTransition>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="SSH Terminal"
              isActive={terminalActive}
            >
              <Link
                to="/ssh"
                activeOptions={{ exact: false, includeSearch: false }}
                aria-current={terminalActive ? 'page' : undefined}
              >
                <IconTerminal2 />
                <span>Terminal</span>
                {sshSessionCount > 0 ? (
                  <Badge
                    variant="secondary"
                    className="ml-auto h-5 min-w-5 justify-center px-1.5 text-[10px]"
                  >
                    {sshSessionCount}
                  </Badge>
                ) : null}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="Settings"
              isActive={settingsActive}
            >
              <Link
                to="/settings"
                activeOptions={{ exact: false, includeSearch: false }}
                aria-current={settingsActive ? 'page' : undefined}
              >
                <IconSettings />
                <span>Settings</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}